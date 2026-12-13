import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { deleteProject, getProject, listProjects, saveProject } from "../services/projectStore.js";
import { storageRoot } from "../middleware/uploadMiddleware.js";
import { getVideoGenerationResult, getVideoGenerationStatus, startVideoGeneration } from "../services/videoEngineService.js";
import { findAvailableImage, findAvailableSound } from "../services/mediaLibraryStore.js";
import { projectSourceSignature } from "../services/audioAnalysisService.js";

const makeScene = (image, atmosphere = "none", atmosphereSettings = {}) => ({
  id: crypto.randomUUID(), image: { ...image }, duration: 5,
  subtitle: { text: "", fontSize: 32, color: "#ffffff", position: "bottom", background: true },
  imageSettings: { fit: "cover", horizontal: 50, vertical: 50, zoom: 1, brightness: 1, saturation: 1.2 },
  animation: "none", transition: "none",
  atmosphere, atmosphereSettings,
});

const validProjectId = (value) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value || "");
const normalizeTags = (value) => {
  const source = Array.isArray(value) ? value : [];
  return [...new Set(source.map((tag) => String(tag).trim().toLowerCase()).filter(Boolean))].slice(0, 15);
};
const parseSettings = (value) => { try { const data = JSON.parse(value || "{}"); return data && typeof data === "object" && !Array.isArray(data) ? data : {}; } catch { return {}; } };
const boundedSetting = (value, fallback, min, max) => Number.isFinite(Number(value)) ? Math.min(max, Math.max(min, Number(value))) : fallback;
const normalizeAtmosphereSettings = (value) => {
  const settings = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  const bounded = (input, fallback, min, max) => Number.isFinite(Number(input)) ? Math.min(max, Math.max(min, Number(input))) : fallback;
  return {
    size: bounded(settings.size, 1, 0.5, 5),
    speed: bounded(settings.speed, 1, 0.3, 2),
    density: Math.round(bounded(settings.density, 34, 8, 80)),
    color: /^#[0-9a-f]{6}$/i.test(settings.color || "") ? settings.color : "#ffffff",
    symbol: typeof settings.symbol === "string" ? settings.symbol.slice(0, 4) : "",
  };
};
const projectPublicationStatus = (project) => project.publicationStatus || (project.youtube?.videoId ? "published" : project.generatedVideo ? "ready" : "draft");
const projectSceneStats = (project) => {
  const scenes = project.scenes?.length ? project.scenes : project.generated?.scenes || [];
  const sceneDuration = scenes.reduce((sum, scene) => sum + (Number(scene.duration) || 0), 0);
  return { sceneCount: scenes.length, totalDuration: sceneDuration || project.totalDuration || project.generated?.duration || 0 };
};

export const uploadVideoAssets = async (req, res) => {
  const uploadedFiles = [...(req.files?.audio || []), ...(req.files?.music || []), ...(req.files?.images || []), ...(req.files?.videos || []), ...(req.files?.thumbnail || [])];
  const copiedFiles = [];
  const cleanup = () => Promise.all([...uploadedFiles.map((file) => file.path), ...copiedFiles].map((filePath) => fs.unlink(filePath).catch(() => {})));
  const script = typeof req.body.script === "string" ? req.body.script.trim() : "";
  const title = typeof req.body.title === "string" ? req.body.title.trim() : "";
  let tags = [];
  try { tags = normalizeTags(JSON.parse(req.body.tags || "[]")); } catch { tags = []; }
  if (tags.some((tag) => tag.length > 30)) {
    await cleanup();
    return res.status(400).json({ success: false, message: "Each tag must be 30 characters or fewer." });
  }
  if (!title || title.length > 120) {
    await cleanup();
    return res.status(400).json({ success: false, message: "Title is required and must be 120 characters or fewer." });
  }
  if (!script || script.length > 10000) {
    await cleanup();
    return res.status(400).json({ success: false, message: "Script is required and must be 10,000 characters or fewer." });
  }
  const audio = req.files?.audio?.[0];
  const music = req.files?.music?.[0] || null;
  const selectedSoundId = typeof req.body.soundId === "string" ? req.body.soundId : "";
  let selectedSound = null;
  if (selectedSoundId) selectedSound = await findAvailableSound(selectedSoundId);
  if (selectedSoundId && !selectedSound) { await cleanup(); return res.status(400).json({ success: false, message: "Choose a sound from the library or upload your own." }); }
  const images = req.files?.images || [];
  const videos = req.files?.videos || [];
  let libraryImageIds = [];
  try { libraryImageIds = [...new Set(JSON.parse(req.body.libraryImageIds || "[]"))].filter((id) => typeof id === "string"); } catch { libraryImageIds = []; }
  const thumbnail = req.files?.thumbnail?.[0] || null;
  if (!audio || images.length + videos.length + libraryImageIds.length === 0) {
    await cleanup();
    return res.status(400).json({ success: false, message: "Provide one narration file and at least one uploaded or library image." });
  }
  if (images.length + videos.length + libraryImageIds.length > 30) { await cleanup(); return res.status(400).json({ success: false, message: "Choose no more than 30 story visuals for a video." }); }
  if (images.some((image) => image.size > 20 * 1024 * 1024)) {
    await cleanup();
    return res.status(413).json({ success: false, message: "Each image must be 20 MB or smaller." });
  }
  if (thumbnail && thumbnail.size > 5 * 1024 * 1024) {
    await cleanup();
    return res.status(413).json({ success: false, message: "Thumbnail must be 5 MB or smaller." });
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
    title,
    videoType: req.body.videoType === "long" ? "long" : "shorts",
    tags,
    script,
    watermarkText: typeof req.body.watermarkText === "string" ? req.body.watermarkText.trim().slice(0, 40) : "Bhakti Aradhna",
    watermarkSettings: parseSettings(req.body.watermarkSettings),
    progressBarSettings: (() => { const s = parseSettings(req.body.progressBarSettings); return { enabled: s.enabled !== false, position: s.position === "bottom" ? "bottom" : "top", margin: boundedSetting(s.margin, 48, 0, 160), padding: boundedSetting(s.padding, 48, 0, 240), height: boundedSetting(s.height, 14, 4, 32), style: ["gradient", "neon", "solid", "segmented"].includes(s.style) ? s.style : "gradient", color: /^#[0-9a-f]{6}$/i.test(s.color || "") ? s.color : "#a78bfa", accentColor: /^#[0-9a-f]{6}$/i.test(s.accentColor || "") ? s.accentColor : "#22d3ee" }; })(),
    audio: publicAsset(audio, "audio"),
    backgroundMusic: null,
    images: [],
    thumbnail: thumbnail ? publicAsset(thumbnail, "images") : null,
  };
  const requestedAtmosphere = typeof req.body.atmosphere === "string" ? req.body.atmosphere : "none";
  const defaultAtmosphere = ["none", "snow", "rain", "sunlight", "starsDown", "starsUp", "sparkles", "petals", "fireflies", "mist"].includes(requestedAtmosphere) ? requestedAtmosphere : "none";
  project.atmosphereSettings = normalizeAtmosphereSettings(parseSettings(req.body.atmosphereSettings));
  if (music) project.backgroundMusic = { ...publicAsset(music, "audio"), volume: Math.max(0.05, Math.min(0.4, Number(req.body.musicVolume) || 0.2)) };
  else if (selectedSound?.builtin) project.backgroundMusic = { soundId: selectedSoundId, volume: Math.max(0.05, Math.min(0.4, Number(req.body.musicVolume) || 0.2)) };
  else if (selectedSound) {
    const filename = `${crypto.randomUUID()}${path.extname(selectedSound.storedFilename).toLowerCase()}`;
    const destination = path.join(storageRoot, "audio", filename);
    await fs.copyFile(selectedSound.path, destination);
    copiedFiles.push(destination);
    project.backgroundMusic = { filename: selectedSound.filename, storedFilename: filename, mimeType: selectedSound.mimeType, size: selectedSound.size, url: `/uploads/audio/${encodeURIComponent(filename)}`, volume: Math.max(0.05, Math.min(0.4, Number(req.body.musicVolume) || 0.2)) };
  }
  const projectLibraryImages = new Map();
  for (const imageId of libraryImageIds) {
    const libraryImage = await findAvailableImage(imageId);
    if (!libraryImage) { await cleanup(); return res.status(400).json({ success: false, message: "One of the selected library images is no longer available." }); }
    const filename = `${crypto.randomUUID()}${path.extname(libraryImage.storedFilename).toLowerCase()}`;
    const destination = path.join(storageRoot, "images", filename);
    await fs.copyFile(libraryImage.path, destination);
    copiedFiles.push(destination);
    projectLibraryImages.set(imageId, { filename: libraryImage.filename, storedFilename: filename, mimeType: libraryImage.mimeType, size: libraryImage.size, tags: libraryImage.tags, url: `/uploads/images/${encodeURIComponent(filename)}` });
  }
  const uploadedImageAssets = images.map((file) => publicAsset(file, "images"));
  const uploadedVideoAssets = videos.map((file) => ({ ...publicAsset(file, "videos"), mediaType: "video" }));
  let imageOrder = [];
  try { imageOrder = JSON.parse(req.body.imageOrder || "[]"); } catch { imageOrder = []; }
  const orderedImages = [];
  const usedImageKeys = new Set();
  for (const token of Array.isArray(imageOrder) ? imageOrder : []) {
    if (typeof token !== "string") continue;
    const [kind, value] = token.split(":");
    const key = `${kind}:${value}`;
    if (usedImageKeys.has(key)) continue;
    if (kind === "upload" && /^\d+$/.test(value || "") && uploadedImageAssets[Number(value)]) {
      orderedImages.push(uploadedImageAssets[Number(value)]); usedImageKeys.add(key);
    } else if (kind === "video" && /^\d+$/.test(value || "") && uploadedVideoAssets[Number(value)]) {
      orderedImages.push(uploadedVideoAssets[Number(value)]); usedImageKeys.add(key);
    } else if (kind === "library" && projectLibraryImages.has(value)) {
      orderedImages.push(projectLibraryImages.get(value)); usedImageKeys.add(key);
    }
  }
  uploadedImageAssets.forEach((image, index) => { if (!usedImageKeys.has(`upload:${index}`)) orderedImages.push(image); });
  uploadedVideoAssets.forEach((video, index) => { if (!usedImageKeys.has(`video:${index}`)) orderedImages.push(video); });
  for (const [id, image] of projectLibraryImages) if (!usedImageKeys.has(`library:${id}`)) orderedImages.push(image);
  project.images = orderedImages.map((image, order) => ({ ...image, order }));
  project.scenes = project.images.map((image) => makeScene(image, defaultAtmosphere, project.atmosphereSettings));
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
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(48, Math.max(1, Number.parseInt(req.query.limit, 10) || 12));
    const query = typeof req.query.q === "string" ? req.query.q.trim().toLowerCase() : "";
    const sort = ["recent", "oldest", "duration"].includes(req.query.sort) ? req.query.sort : "recent";
    const status = ["all", "published", "draft", "scheduled"].includes(req.query.status) ? req.query.status : "all";
    let projects = await listProjects();
    if (status !== "all") {
      projects = projects.filter((project) => {
        const publicationStatus = projectPublicationStatus(project);
        return status === "draft" ? !["published", "scheduled"].includes(publicationStatus) : publicationStatus === status;
      });
    }
    if (query) {
      projects = projects.filter((project) => `${project.title || ""} ${project.script || ""} ${(project.tags || []).join(" ")}`.toLowerCase().includes(query));
    }
    projects.sort((a, b) => sort === "oldest"
      ? new Date(a.createdAt) - new Date(b.createdAt)
      : sort === "duration"
        ? projectSceneStats(b).totalDuration - projectSceneStats(a).totalDuration
        : new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt));
    const total = projects.length;
    const summary = projects.reduce((counts, project) => {
      const publicationStatus = projectPublicationStatus(project);
      counts.total += 1;
      if (publicationStatus === "draft") counts.drafts += 1;
      if (publicationStatus === "ready") counts.ready += 1;
      if (publicationStatus === "scheduled") counts.scheduled += 1;
      if (publicationStatus === "published") counts.published += 1;
      return counts;
    }, { total: 0, drafts: 0, ready: 0, scheduled: 0, published: 0 });
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const currentPage = Math.min(page, totalPages);
    const start = (currentPage - 1) * limit;
    const pageProjects = projects.slice(start, start + limit);
    return res.json({ success: true, data: {
      projects: pageProjects.map((project) => ({
      projectId: project.projectId,
      title: project.title || "Untitled video project",
      videoType: project.videoType === "long" ? "long" : "shorts",
      tags: project.tags || [],
      script: project.script,
      audio: project.audio,
      thumbnail: project.thumbnail || project.scenes?.find((scene) => scene.image?.mediaType !== "video")?.image || project.images?.find((asset) => asset.mediaType !== "video") || null,
      ...projectSceneStats(project),
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
      publicationStatus: projectPublicationStatus(project),
      youtubeVideoId: project.youtube?.videoId || null,
      youtubeUrl: project.youtube?.url || null,
      publishedAt: project.youtube?.publishedAt || null,
      scheduledAt: project.youtube?.publishAt || null,
      visibility: project.youtube?.privacyStatus || null,
      generatedAt: project.generatedVideo?.generatedAt || project.generatedAt || null,
      })),
      summary,
      pagination: { page: currentPage, limit, total, totalPages },
    } });
  } catch (error) {
    console.error("Project list failed:", error);
    return res.status(500).json({ success: false, message: "Could not load projects." });
  }
};

export const getVideoTags = async (req, res) => {
  try {
    const counts = new Map();
    for (const project of await listProjects()) {
      for (const tag of normalizeTags(project.tags)) counts.set(tag, (counts.get(tag) || 0) + 1);
    }
    const tags = [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([name, count]) => ({ name, count }));
    return res.json({ success: true, data: tags });
  } catch (error) {
    console.error("Project tags lookup failed:", error);
    return res.status(500).json({ success: false, message: "Could not load tag suggestions." });
  }
};

export const deleteVideoProject = async (req, res) => {
  if (!validProjectId(req.params.projectId)) return res.status(404).json({ success: false, message: "Project not found." });
  try {
    const project = await getProject(req.params.projectId);
    if (!project) return res.status(404).json({ success: false, message: "Project not found." });
    const audioFilename = project.audio?.storedFilename ? path.basename(project.audio.storedFilename) : null;
    const musicFilename = project.backgroundMusic?.storedFilename ? path.basename(project.backgroundMusic.storedFilename) : null;
    const mediaFiles = (project.images || []).filter((asset) => asset?.storedFilename).map((asset) => ({ directory: asset.mediaType === "video" ? "videos" : "images", filename: path.basename(asset.storedFilename) }));
    if (project.thumbnail?.storedFilename) mediaFiles.push({ directory: "images", filename: path.basename(project.thumbnail.storedFilename) });
    await deleteProject(req.params.projectId);
    await Promise.all([
      ...(audioFilename ? [fs.unlink(path.join(storageRoot, "audio", audioFilename)).catch(() => {})] : []),
      ...(musicFilename ? [fs.unlink(path.join(storageRoot, "audio", musicFilename)).catch(() => {})] : []),
      ...mediaFiles.map(({ directory, filename }) => fs.unlink(path.join(storageRoot, directory, filename)).catch(() => {})),
      fs.rm(path.join(storageRoot, "renders", req.params.projectId), { recursive: true, force: true }),
    ]);
    return res.json({ success: true, data: { projectId: req.params.projectId } });
  } catch (error) {
    console.error("Project deletion failed:", error);
    return res.status(500).json({ success: false, message: "Could not delete this project." });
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

export const streamGenerationStatus = async (req, res) => {
  if (!validProjectId(req.params.projectId)) return res.status(404).end();
  try {
    const project = await getProject(req.params.projectId);
    if (!project) return res.status(404).end();

    res.status(200);
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();

    let closed = false;
    let nextCheck;
    let heartbeat;
    let lastPayload = "";
    const cleanup = () => {
      if (closed) return;
      closed = true;
      clearTimeout(nextCheck);
      clearInterval(heartbeat);
    };
    const finish = () => {
      cleanup();
      if (!res.writableEnded) res.end();
    };
    const sendStatus = (status) => {
      if (closed || !status) return;
      const payload = JSON.stringify(status);
      if (payload === lastPayload) return;
      lastPayload = payload;
      res.write(`event: status\ndata: ${payload}\n\n`);
      if (["completed", "failed"].includes(status.status)) finish();
    };
    const checkStatus = async () => {
      if (closed) return;
      try {
        const status = await getVideoGenerationStatus(req.params.projectId);
        if (!status) return finish();
        sendStatus(status);
        if (!closed) nextCheck = setTimeout(checkStatus, 2000);
      } catch (error) {
        console.error("Generation status stream failed:", error);
        if (!closed) {
          res.write(`event: error\ndata: ${JSON.stringify({ message: "Could not load render status." })}\n\n`);
          finish();
        }
      }
    };

    heartbeat = setInterval(() => {
      if (!closed) res.write(": keep-alive\n\n");
    }, 15000);
    req.on("close", cleanup);
    await checkStatus();
  } catch (error) {
    console.error("Generation status stream setup failed:", error);
    if (!res.headersSent) return res.status(500).end();
    res.end();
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
      if (!image || typeof input.id !== "string" || !input.id || seenIds.has(input.id) || !Number.isFinite(duration) || duration > 600) {
        return res.status(400).json({ success: false, message: "Scene data is invalid. Check each scene image, ID, and duration (1–600 seconds)." });
      }
      seenIds.add(input.id);
      const normalizedDuration = Math.max(1, duration);
      const numberSetting = (value, fallback, min, max) => Number.isFinite(Number(value)) ? Math.min(max, Math.max(min, Number(value))) : fallback;
      normalizedScenes.push({
        id: input.id, image: { ...image }, duration: normalizedDuration,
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
          brightness: numberSetting(imageSettings.brightness, 1, 0.5, 1.5),
          saturation: numberSetting(imageSettings.saturation, 1.2, 0.5, 2),
        },
        animation: ["none", "slowZoomIn", "slowZoomOut", "panLeft", "panRight", "panUp", "panDown"].includes(input.animation) ? input.animation : "none",
        transition: ["none", "fade", "slideLeft", "slideRight"].includes(input.transition) ? input.transition : "none",
        atmosphere: ["none", "snow", "rain", "sunlight", "starsDown", "starsUp", "sparkles", "petals", "fireflies", "mist"].includes(input.atmosphere) ? input.atmosphere : "none",
        atmosphereSettings: normalizeAtmosphereSettings(input.atmosphereSettings ?? project.atmosphereSettings),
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

export const addVideoProjectImages = async (req, res) => {
  if (!validProjectId(req.params.projectId)) return res.status(404).json({ success: false, message: "Project not found." });
  const uploads = req.files?.images || [];
  const videoUploads = req.files?.videos || [];
  const allUploads = [...uploads, ...videoUploads];
  const copiedPaths = [];
  const cleanup = () => Promise.all([...allUploads.map((file) => file.path), ...copiedPaths].map((filePath) => fs.unlink(filePath).catch(() => {})));
  let libraryImageIds = [];
  try {
    const rawIds = Array.isArray(req.body?.libraryImageIds) ? req.body.libraryImageIds : JSON.parse(req.body?.libraryImageIds || "[]");
    libraryImageIds = [...new Set(rawIds.filter((id) => typeof id === "string" && id.trim()))];
  } catch { libraryImageIds = []; }
  if (!allUploads.length && !libraryImageIds.length) return res.status(400).json({ success: false, message: "Choose project visuals, saved library images, or upload new media." });
  try {
    const project = await getProject(req.params.projectId);
    if (!project) { await cleanup(); return res.status(404).json({ success: false, message: "Project not found." }); }
    const currentImages = project.images || [];
    if (currentImages.length + allUploads.length + libraryImageIds.length > 60) {
      await cleanup();
      return res.status(400).json({ success: false, message: `This project can store up to 60 visuals. There are ${Math.max(0, 60 - currentImages.length)} visual slots left.` });
    }
    if (uploads.some((image) => image.size > 20 * 1024 * 1024)) {
      await cleanup();
      return res.status(413).json({ success: false, message: "Each image must be 20 MB or smaller." });
    }
    const addedImages = uploads.map((image) => ({
      filename: image.originalname,
      storedFilename: path.basename(image.filename),
      mimeType: image.mimetype,
      size: image.size,
      url: `/uploads/images/${encodeURIComponent(image.filename)}`,
    }));
    const addedVideos = videoUploads.map((video) => ({
      filename: video.originalname,
      storedFilename: path.basename(video.filename),
      mimeType: video.mimetype,
      mediaType: "video",
      size: video.size,
      url: `/uploads/videos/${encodeURIComponent(video.filename)}`,
    }));
    const addedLibraryImages = [];
    for (const libraryImageId of libraryImageIds) {
      const libraryImage = await findAvailableImage(libraryImageId);
      if (!libraryImage) { await cleanup(); return res.status(400).json({ success: false, message: "One of the selected library images is no longer available." }); }
      const storedFilename = `${crypto.randomUUID()}${path.extname(libraryImage.storedFilename).toLowerCase()}`;
      const destination = path.join(storageRoot, "images", storedFilename);
      await fs.copyFile(libraryImage.path, destination);
      copiedPaths.push(destination);
      addedLibraryImages.push({
        sourceId: libraryImageId,
        image: { filename: libraryImage.filename, storedFilename, mimeType: libraryImage.mimeType, size: libraryImage.size, tags: libraryImage.tags || [], url: `/uploads/images/${encodeURIComponent(storedFilename)}` },
      });
    }
    const allAddedImages = [...addedImages, ...addedVideos, ...addedLibraryImages.map((entry) => entry.image)];
    project.images = [...currentImages, ...allAddedImages];
    if (project.generated) project.generated.sourceSignature = projectSourceSignature(project);
    project.updatedAt = new Date().toISOString();
    await saveProject(project);
    return res.status(201).json({ success: true, data: { images: project.images, addedImages: allAddedImages, addedMedia: allAddedImages, addedLibraryImages } });
  } catch (error) {
    await cleanup();
    console.error("Project image upload failed:", error);
    return res.status(500).json({ success: false, message: "Could not add images to this project." });
  }
};

export const updateVideoProjectDetails = async (req, res) => {
  if (!validProjectId(req.params.projectId)) return res.status(404).json({ success: false, message: "Project not found." });
  try {
    const project = await getProject(req.params.projectId);
    if (!project) return res.status(404).json({ success: false, message: "Project not found." });
    const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
    const script = typeof req.body?.script === "string" ? req.body.script.trim() : "";
    let tags = [];
    try { tags = normalizeTags(typeof req.body?.tags === "string" ? JSON.parse(req.body.tags) : req.body?.tags); } catch { tags = []; }
    const thumbnail = req.files?.thumbnail?.[0] || null;
    const unusedMusic = req.files?.music?.[0] || null;
    const removeThumbnail = async () => { if (thumbnail) await fs.unlink(thumbnail.path).catch(() => {}); if (unusedMusic) await fs.unlink(unusedMusic.path).catch(() => {}); };
    if (!title || title.length > 120) { await removeThumbnail(); return res.status(400).json({ success: false, message: "Title is required and must be 120 characters or fewer." }); }
    if (!script || script.length > 10000) { await removeThumbnail(); return res.status(400).json({ success: false, message: "Script is required and must be 10,000 characters or fewer." }); }
    if (tags.some((tag) => tag.length > 30)) { await removeThumbnail(); return res.status(400).json({ success: false, message: "Each tag must be 30 characters or fewer." }); }
    if (thumbnail && thumbnail.size > 5 * 1024 * 1024) { await removeThumbnail(); return res.status(413).json({ success: false, message: "Thumbnail must be 5 MB or smaller." }); }
    const previousThumbnail = project.thumbnail?.storedFilename;
    project.title = title;
    project.script = script;
    project.tags = tags;
    if (thumbnail) {
      project.thumbnail = {
        filename: thumbnail.originalname,
        storedFilename: path.basename(thumbnail.filename),
        mimeType: thumbnail.mimetype,
        size: thumbnail.size,
        url: `/uploads/images/${encodeURIComponent(thumbnail.filename)}`,
      };
    }
    project.updatedAt = new Date().toISOString();
    await saveProject(project);
    if (unusedMusic) await fs.unlink(unusedMusic.path).catch(() => {});
    if (thumbnail && previousThumbnail && previousThumbnail !== project.thumbnail.storedFilename) {
      await fs.unlink(path.join(storageRoot, "images", path.basename(previousThumbnail))).catch(() => {});
    }
    return res.json({ success: true, data: project });
  } catch (error) {
    const thumbnail = req.files?.thumbnail?.[0];
    const music = req.files?.music?.[0];
    if (thumbnail) await fs.unlink(thumbnail.path).catch(() => {});
    if (music) await fs.unlink(music.path).catch(() => {});
    console.error("Project details update failed:", error);
    return res.status(500).json({ success: false, message: "Could not update project details." });
  }
};

export const updateVideoProjectPublication = async (req, res) => {
  if (!validProjectId(req.params.projectId)) return res.status(404).json({ success: false, message: "Project not found." });
  try {
    const project = await getProject(req.params.projectId);
    if (!project) return res.status(404).json({ success: false, message: "Project not found." });
    const videoId = typeof req.body?.videoId === "string" ? req.body.videoId.trim() : "";
    const url = typeof req.body?.url === "string" ? req.body.url.trim() : "";
    const publishAt = typeof req.body?.publishAt === "string" && req.body.publishAt ? new Date(req.body.publishAt) : null;
    if (!videoId || !url || (publishAt && Number.isNaN(publishAt.getTime()))) return res.status(400).json({ success: false, message: "Valid YouTube publication details are required." });
    const scheduled = Boolean(publishAt);
    const privacyStatus = ["private", "unlisted", "public"].includes(req.body?.privacyStatus) ? req.body.privacyStatus : scheduled ? "private" : "public";
    project.youtube = { videoId, url, privacyStatus, publishAt: scheduled ? publishAt.toISOString() : null, publishedAt: scheduled ? null : new Date().toISOString() };
    project.publicationStatus = scheduled ? "scheduled" : "published";
    project.updatedAt = new Date().toISOString();
    await saveProject(project);
    return res.json({ success: true, data: project });
  } catch (error) {
    console.error("Project publication update failed:", error);
    return res.status(500).json({ success: false, message: "Could not save publication details." });
  }
};

export const uploadErrorHandler = async (error, req, res, next) => {
  if (!error) return next();
  const files = [...(req.file ? [req.file] : []), ...(req.files?.audio || []), ...(req.files?.music || []), ...(req.files?.images || []), ...(req.files?.videos || []), ...(req.files?.thumbnail || [])];
  await Promise.all(files.map((file) => fs.unlink(file.path).catch(() => {})));
  if (error.code === "LIMIT_FILE_SIZE") return res.status(413).json({ success: false, message: "Each file must be 50 MB or smaller." });
  if (error.code === "LIMIT_FILE_COUNT") return res.status(400).json({ success: false, message: "Too many files. Upload one narration, one optional music track, up to 30 story visuals, and one optional thumbnail." });
  if (error.code === "LIMIT_FIELD_COUNT") return res.status(400).json({ success: false, message: "Too many form fields. Refresh the page and try again." });
  if (error.code === "LIMIT_UNEXPECTED_FILE") return res.status(400).json({ success: false, message: error.field === "thumbnail" ? "Unsupported thumbnail. Use a JPG, PNG, or WEBP image." : error.field === "videos" ? "Unsupported video. Use MP4, MOV, or WEBM clips." : "Unsupported file. Upload audio and supported image or video visuals." });
  return res.status(400).json({ success: false, message: "Upload could not be processed. Check the files and try again." });
};

