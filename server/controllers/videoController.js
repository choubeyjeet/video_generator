import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { deleteProject, getProject, listProjects, saveProject } from "../services/projectStore.js";
import { storageRoot } from "../middleware/uploadMiddleware.js";
import { getVideoGenerationResult, getVideoGenerationStatus, startVideoGeneration } from "../services/videoEngineService.js";

const makeScene = (image) => ({
  id: crypto.randomUUID(), image: { ...image }, duration: 5,
  subtitle: { text: "", fontSize: 32, color: "#ffffff", position: "bottom", background: true },
  imageSettings: { fit: "cover", horizontal: 50, vertical: 50, zoom: 1 },
  animation: "none", transition: "none",
});

const validProjectId = (value) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value || "");
const normalizeTags = (value) => {
  const source = Array.isArray(value) ? value : [];
  return [...new Set(source.map((tag) => String(tag).trim().toLowerCase()).filter(Boolean))].slice(0, 15);
};

export const uploadVideoAssets = async (req, res) => {
  const uploadedFiles = [...(req.files?.audio || []), ...(req.files?.images || []), ...(req.files?.thumbnail || [])];
  const cleanup = () => Promise.all(uploadedFiles.map((file) => fs.unlink(file.path).catch(() => {})));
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
  const images = req.files?.images || [];
  const thumbnail = req.files?.thumbnail?.[0] || null;
  if (!audio || images.length === 0) {
    await cleanup();
    return res.status(400).json({ success: false, message: "Provide one audio file and at least one image." });
  }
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
    tags,
    script,
    audio: publicAsset(audio, "audio"),
    images: images.map((file, order) => ({ ...publicAsset(file, "images"), order })),
    thumbnail: thumbnail ? publicAsset(thumbnail, "images") : null,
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
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(48, Math.max(1, Number.parseInt(req.query.limit, 10) || 12));
    const query = typeof req.query.q === "string" ? req.query.q.trim().toLowerCase() : "";
    const sort = ["recent", "oldest", "duration"].includes(req.query.sort) ? req.query.sort : "recent";
    const status = ["all", "published", "draft", "scheduled"].includes(req.query.status) ? req.query.status : "all";
    let projects = await listProjects();
    if (status !== "all") {
      projects = projects.filter((project) => {
        const publicationStatus = project.publicationStatus || (project.youtube?.videoId ? "published" : project.generatedVideo ? "ready" : "draft");
        return status === "draft" ? !["published", "scheduled"].includes(publicationStatus) : publicationStatus === status;
      });
    }
    if (query) {
      projects = projects.filter((project) => `${project.title || ""} ${project.script || ""} ${(project.tags || []).join(" ")}`.toLowerCase().includes(query));
    }
    projects.sort((a, b) => sort === "oldest"
      ? new Date(a.createdAt) - new Date(b.createdAt)
      : sort === "duration"
        ? (b.generated?.duration || b.totalDuration || 0) - (a.generated?.duration || a.totalDuration || 0)
        : new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt));
    const total = projects.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const currentPage = Math.min(page, totalPages);
    const start = (currentPage - 1) * limit;
    const pageProjects = projects.slice(start, start + limit);
    return res.json({ success: true, data: {
      projects: pageProjects.map((project) => ({
      projectId: project.projectId,
      title: project.title || "Untitled video project",
      tags: project.tags || [],
      script: project.script,
      audio: project.audio,
      thumbnail: project.thumbnail || project.scenes?.[0]?.image || project.images?.[0] || null,
      sceneCount: project.generated?.scenes?.length || project.scenes?.length || 0,
      totalDuration: project.generated?.duration || project.totalDuration || 0,
      createdAt: project.createdAt,
      updatedAt: project.updatedAt,
      publicationStatus: project.publicationStatus || (project.youtube?.videoId ? "published" : project.generatedVideo ? "ready" : "draft"),
      youtubeVideoId: project.youtube?.videoId || null,
      youtubeUrl: project.youtube?.url || null,
      publishedAt: project.youtube?.publishedAt || null,
      scheduledAt: project.youtube?.publishAt || null,
      visibility: project.youtube?.privacyStatus || null,
      generatedAt: project.generatedVideo?.generatedAt || project.generatedAt || null,
      })),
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
    const imageFilenames = [...(project.images || []), project.thumbnail]
      .map((image) => image?.storedFilename)
      .filter(Boolean)
      .map((filename) => path.basename(filename));
    await deleteProject(req.params.projectId);
    await Promise.all([
      ...(audioFilename ? [fs.unlink(path.join(storageRoot, "audio", audioFilename)).catch(() => {})] : []),
      ...imageFilenames.map((filename) => fs.unlink(path.join(storageRoot, "images", filename)).catch(() => {})),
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
    const removeThumbnail = async () => { if (thumbnail) await fs.unlink(thumbnail.path).catch(() => {}); };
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
    if (thumbnail && previousThumbnail && previousThumbnail !== project.thumbnail.storedFilename) {
      await fs.unlink(path.join(storageRoot, "images", path.basename(previousThumbnail))).catch(() => {});
    }
    return res.json({ success: true, data: project });
  } catch (error) {
    const thumbnail = req.files?.thumbnail?.[0];
    if (thumbnail) await fs.unlink(thumbnail.path).catch(() => {});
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
  const files = [...(req.files?.audio || []), ...(req.files?.images || []), ...(req.files?.thumbnail || [])];
  await Promise.all(files.map((file) => fs.unlink(file.path).catch(() => {})));
  if (error.code === "LIMIT_FILE_SIZE") return res.status(413).json({ success: false, message: "Each file must be 50 MB or smaller." });
  if (error.code === "LIMIT_FILE_COUNT") return res.status(400).json({ success: false, message: "Too many files. Upload one audio file, up to 30 images, and one optional thumbnail." });
  if (error.code === "LIMIT_UNEXPECTED_FILE") return res.status(400).json({ success: false, message: error.field === "thumbnail" ? "Unsupported thumbnail. Use a JPG, PNG, or WEBP image." : "Unsupported file. Upload one audio file and up to 30 JPG, PNG, or WEBP images." });
  return res.status(400).json({ success: false, message: "Upload could not be processed. Check the files and try again." });
};

