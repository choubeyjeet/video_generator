import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { getProject, listProjects, saveProject } from "../services/projectStore.js";
import { getVideoGenerationResult, getVideoGenerationStatus, startVideoGeneration } from "../services/videoEngineService.js";

const makeScene = (image) => ({
  id: crypto.randomUUID(), image: { ...image }, duration: 5,
  subtitle: { text: "", fontSize: 32, color: "#ffffff", position: "bottom", background: true },
  imageSettings: { fit: "cover", horizontal: 50, vertical: 50, zoom: 1 },
  animation: "none", transition: "none",
});

const validProjectId = (value) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value || "");

export const uploadVideoAssets = async (req, res) => {
  const uploadedFiles = [...(req.files?.audio || []), ...(req.files?.images || [])];
  const cleanup = () => Promise.all(uploadedFiles.map((file) => fs.unlink(file.path).catch(() => {})));
  const script = typeof req.body.script === "string" ? req.body.script.trim() : "";
  if (!script || script.length > 10000) {
    await cleanup();
    return res.status(400).json({ success: false, message: "Script is required and must be 10,000 characters or fewer." });
  }
  const audio = req.files?.audio?.[0];
  const images = req.files?.images || [];
  if (!audio || images.length === 0) {
    await cleanup();
    return res.status(400).json({ success: false, message: "Provide one audio file and at least one image." });
  }
  if (images.some((image) => image.size > 20 * 1024 * 1024)) {
    await cleanup();
    return res.status(413).json({ success: false, message: "Each image must be 20 MB or smaller." });
  }
  const projectId = crypto.randomUUID();
  const publicAsset = (file, kind) => ({
    filename: file.originalname,
    storedFilename: path.basename(file.filename),
    mimeType: file.mimetype,
    size: file.size,
    url: `/uploads/${kind}/${encodeURIComponent(file.filename)}`,
  });
  const project = {
    projectId,
    script,
    audio: publicAsset(audio, "audio"),
    images: images.map((file, order) => ({ ...publicAsset(file, "images"), order })),
  };
  project.scenes = project.images.map(makeScene);
  project.totalDuration = project.scenes.reduce((total, scene) => total + scene.duration, 0);
  project.createdAt = new Date().toISOString();
  project.updatedAt = project.createdAt;
  try {
    await saveProject(project);
  } catch (error) {
    await cleanup();
    console.error("Project save failed:", error);
    return res.status(500).json({ success: false, message: "Could not save the uploaded project. Please try again." });
  }
  return res.status(201).json({ success: true, ...project });
};

export const getVideoProject = async (req, res) => {
  if (!validProjectId(req.params.projectId)) return res.status(404).json({ success: false, message: "Project not found." });
  try {
    const project = await getProject(req.params.projectId);
    if (!project) return res.status(404).json({ success: false, message: "Project not found." });
    return res.json({ success: true, data: project });
  } catch (error) {
    console.error("Project load failed:", error);
    return res.status(500).json({ success: false, message: "Could not load this project." });
  }
};

export const getVideoProjects = async (req, res) => {
  try {
    const projects = await listProjects();
    return res.json({ success: true, data: projects.map((project) => ({
      projectId: project.projectId,
      script: project.script,
      audio: project.audio,
      thumbnail: project.scenes?.[0]?.image || project.images?.[0] || null,
      sceneCount: project.generated?.scenes?.length || project.scenes?.length || 0,
      totalDuration: project.generated?.duration || project.totalDuration || 0,
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
    })) });
  } catch (error) {
    console.error("Project list failed:", error);
    return res.status(500).json({ success: false, message: "Could not load projects." });
  }
};

export const generateVideo = async (req, res) => {
  if (!validProjectId(req.params.projectId)) return res.status(404).json({ success: false, message: "Project not found." });
  try {
    const job = await startVideoGeneration(req.params.projectId);
    if (!job) return res.status(404).json({ success: false, message: "Project not found." });
    return res.status(202).json({ success: true, data: job });
  } catch (error) {
    const workerUnavailable = error.message?.includes("Faster-Whisper worker") || error.message?.includes("local Faster-Whisper worker");
    return res.status(workerUnavailable ? 503 : 400).json({ success: false, message: error.message || "Could not start video generation." });
  }
};

export const getGenerationStatus = async (req, res) => {
  if (!validProjectId(req.params.projectId)) return res.status(404).json({ success: false, message: "Project not found." });
  try {
    const project = await getProject(req.params.projectId);
    if (!project) return res.status(404).json({ success: false, message: "Project not found." });
    return res.json({ success: true, data: await getVideoGenerationStatus(req.params.projectId) });
  } catch (error) {
    console.error("Generation status failed:", error);
    return res.status(500).json({ success: false, message: "Could not load render status." });
  }
};

export const getGenerationResult = async (req, res) => {
  if (!validProjectId(req.params.projectId)) return res.status(404).json({ success: false, message: "Project not found." });
  try {
    const result = await getVideoGenerationResult(req.params.projectId);
    if (!result) return res.status(404).json({ success: false, message: "No completed video is available yet." });
    if (result.pending) return res.status(409).json({ success: false, message: "Video rendering is still in progress.", data: result.job });
    return res.json({ success: true, data: result });
  } catch (error) {
    console.error("Generation result lookup failed:", error);
    return res.status(500).json({ success: false, message: "Could not verify the rendered video." });
  }
};

export const updateVideoProject = async (req, res) => {
  if (!validProjectId(req.params.projectId)) return res.status(404).json({ success: false, message: "Project not found." });
  try {
    const project = await getProject(req.params.projectId);
    if (!project) return res.status(404).json({ success: false, message: "Project not found." });
    const { scenes } = req.body || {};
    if (!Array.isArray(scenes) || scenes.length < 1 || scenes.length > 60) {
      return res.status(400).json({ success: false, message: "A project must contain between 1 and 60 scenes." });
    }
    const imageByName = new Map(project.images.map((image) => [image.storedFilename, image]));
    const seenIds = new Set();
    const normalizedScenes = [];
    for (const rawInput of scenes) {
      const input = rawInput && typeof rawInput === "object" ? rawInput : {};
      const imageName = input.image?.storedFilename;
      const image = imageByName.get(imageName);
      const duration = Number(input?.duration);
      const subtitle = input?.subtitle || {};
      const imageSettings = input?.imageSettings || {};
      if (!image || typeof input.id !== "string" || !input.id || seenIds.has(input.id) || !Number.isFinite(duration) || duration < 1 || duration > 600) {
        return res.status(400).json({ success: false, message: "Scene data is invalid. Check each scene image, ID, and duration (1–600 seconds)." });
      }
      seenIds.add(input.id);
      const numberSetting = (value, fallback, min, max) => Number.isFinite(Number(value)) ? Math.min(max, Math.max(min, Number(value))) : fallback;
      normalizedScenes.push({
        id: input.id, image: { ...image }, duration,
        subtitle: {
          text: typeof subtitle.text === "string" ? subtitle.text.slice(0, 2000) : "",
          fontSize: numberSetting(subtitle.fontSize, 32, 12, 120),
          color: /^#[0-9a-f]{6}$/i.test(subtitle.color || "") ? subtitle.color : "#ffffff",
          position: ["top", "center", "bottom"].includes(subtitle.position) ? subtitle.position : "bottom",
          background: subtitle.background !== false,
        },
        imageSettings: {
          fit: ["cover", "contain"].includes(imageSettings.fit) ? imageSettings.fit : "cover",
          horizontal: numberSetting(imageSettings.horizontal, 50, 0, 100),
          vertical: numberSetting(imageSettings.vertical, 50, 0, 100),
          zoom: numberSetting(imageSettings.zoom, 1, 0.5, 3),
        },
        animation: ["none", "slowZoomIn", "slowZoomOut", "panLeft", "panRight", "panUp", "panDown"].includes(input.animation) ? input.animation : "none",
        transition: ["none", "fade", "slideLeft", "slideRight"].includes(input.transition) ? input.transition : "none",
      });
    }
    project.scenes = normalizedScenes;
    project.totalDuration = normalizedScenes.reduce((total, scene) => total + scene.duration, 0);
    project.updatedAt = new Date().toISOString();
    await saveProject(project);
    return res.json({ success: true, data: project });
  } catch (error) {
    console.error("Project update failed:", error);
    return res.status(500).json({ success: false, message: "Could not save your scene changes." });
  }
};

export const uploadErrorHandler = async (error, req, res, next) => {
  if (!error) return next();
  const files = [...(req.files?.audio || []), ...(req.files?.images || [])];
  await Promise.all(files.map((file) => fs.unlink(file.path).catch(() => {})));
  if (error.code === "LIMIT_FILE_SIZE") return res.status(413).json({ success: false, message: "Each file must be 50 MB or smaller." });
  if (error.code === "LIMIT_FILE_COUNT" || error.code === "LIMIT_UNEXPECTED_FILE") return res.status(400).json({ success: false, message: "Unsupported file or too many files. Upload one audio file and up to 30 images in the supported formats." });
  return res.status(400).json({ success: false, message: "Upload could not be processed. Check the files and try again." });
};

