import crypto from "node:crypto";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { getProject, saveProject } from "./projectStore.js";
import {
  analyzeAndGenerate,
  projectSourceSignature,
} from "./audioAnalysisService.js";
import { ensureAudioWorker } from "./audioWorkerManager.js";

const execFileAsync = promisify(execFile);
const serverRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const storageRoot = path.join(serverRoot, "storage");
const jobsDirectory = path.join(storageRoot, "jobs");
const rendersDirectory = path.join(storageRoot, "renders");
const engineEntry = path.join(serverRoot, "video-engine", "index.jsx");
const jobsInProgress = new Map();
const startsInProgress = new Map();
const instanceId = crypto.randomUUID();
const jobSaveChains = new Map();
const queue = [];
let queueRunning = false;
let bundlePromise;

await Promise.all([
  fs.mkdir(jobsDirectory, { recursive: true }),
  fs.mkdir(rendersDirectory, { recursive: true }),
]);

const jobPath = (projectId) => path.join(jobsDirectory, `${projectId}.json`);
const saveJob = async (job) => {
  const destination = jobPath(job.projectId);
  const temporary = `${destination}.${process.pid}.tmp`;
  await fs.writeFile(temporary, JSON.stringify(job, null, 2), "utf8");
  await fs.rename(temporary, destination);
};
const readJob = async (projectId) => {
  try {
    return JSON.parse(await fs.readFile(jobPath(projectId), "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
};
const publicJob = (job) => ({
  jobId: job.jobId,
  projectId: job.projectId,
  status: job.status,
  progress: job.progress,
  message: job.message,
  error: job.error || null,
  resultUrl: job.status === "completed" ? job.resultUrl : null,
  createdAt: job.createdAt,
  updatedAt: job.updatedAt,
  duration: job.duration || null,
  alignment: job.alignment || null,
  warnings: job.warnings || [],
});

function runnerIsAlive(job) {
  if (!Number.isInteger(job?.runnerPid) || job.runnerPid <= 0) return false;
  try {
    process.kill(job.runnerPid, 0);
    return true;
  } catch (error) {
    return error.code === "EPERM";
  }
}

function isFreshLegacyJob(job) {
  if (Number.isInteger(job?.runnerPid)) return false;
  const updatedAt = Date.parse(job?.updatedAt || job?.createdAt || "");
  return Number.isFinite(updatedAt) && Date.now() - updatedAt < 10_000;
}

const activeJobStates = [
  "queued",
  "analyzing",
  "generating",
  "bundling",
  "rendering",
  "validating",
];

function applyAdvancedSceneEdits(generated, projectScenes) {
  const baseScenes = new Map(
    (generated.scenes || []).map((scene) => [scene.id, scene]),
  );
  const fps = generated.fps || 30;
  let nextFrame = 0;
  const scenes = (projectScenes?.length ? projectScenes : generated.scenes).map(
    (savedScene, order) => {
      const base = baseScenes.get(savedScene.id) || {};
      const durationInFrames = Math.max(
        1,
        Math.round((Number(savedScene.duration) || base.duration || 1) * fps),
      );
      const subtitleText =
        typeof savedScene.subtitle === "string"
          ? savedScene.subtitle
          : (savedScene.subtitle?.text ?? base.subtitle ?? "");
      const captionCues =
        subtitleText === base.subtitle && base.captionCues?.length
          ? base.captionCues.map((cue) => ({ ...cue }))
          : subtitleText.trim()
            ? [
                {
                  fromFrame: 0,
                  toFrame: durationInFrames,
                  words: subtitleText.trim().split(/\s+/u),
                },
              ]
            : [];
      const scene = {
        ...base,
        id: savedScene.id || base.id,
        image: savedScene.image || base.image,
        startFrame: nextFrame,
        endFrame: nextFrame + durationInFrames,
        durationInFrames,
        duration: durationInFrames / fps,
        subtitle: subtitleText,
        subtitleStyle:
          typeof savedScene.subtitle === "object"
            ? savedScene.subtitle
            : base.subtitleStyle,
        captionCues,
        imageSettings: savedScene.imageSettings ||
          base.imageSettings || {
            fit: "cover",
            horizontal: 50,
            vertical: 50,
            zoom: 1,
            brightness: 1,
            saturation: 1.2,
          },
        animation: savedScene.animation || base.animation || "none",
        transition: savedScene.transition || base.transition || "none",
        atmosphere: savedScene.atmosphere ?? base.atmosphere ?? "none",
        atmosphereSettings: savedScene.atmosphereSettings || base.atmosphereSettings || {},
        order,
      };
      nextFrame += durationInFrames;
      return scene;
    },
  );
  if (scenes.length && nextFrame < generated.durationInFrames) {
    const last = scenes[scenes.length - 1];
    const extension = generated.durationInFrames - nextFrame;
    last.durationInFrames += extension;
    last.endFrame += extension;
    last.duration = last.durationInFrames / fps;
    if (last.captionCues.length)
      last.captionCues[last.captionCues.length - 1].toFrame =
        last.durationInFrames;
  }
  const durationInFrames = Math.max(generated.durationInFrames, nextFrame);
  return {
    ...generated,
    scenes,
    durationInFrames,
    duration: durationInFrames / fps,
  };
}

async function persistJob(projectId, patch, force = true) {
  const job = jobsInProgress.get(projectId);
  if (!job) return null;
  Object.assign(job, patch, { updatedAt: new Date().toISOString() });
  if (force) {
    const snapshot = structuredClone(job);
    const previous = jobSaveChains.get(projectId) || Promise.resolve();
    const save = previous.catch(() => {}).then(() => saveJob(snapshot));
    jobSaveChains.set(projectId, save);
    await save;
  }
  return job;
}

async function getRenderBundle(onProgress) {
  if (!bundlePromise) {
    bundlePromise = bundle({
      entryPoint: engineEntry,
      publicDir: null,
      onProgress,
    }).catch((error) => {
      bundlePromise = null;
      throw error;
    });
  }
  return bundlePromise;
}

async function verifyRenderedVideo(filePath, expectedWidth, expectedHeight) {
  const stat = await fs.stat(filePath).catch(() => null);
  if (!stat?.isFile() || stat.size < 10_000)
    throw new Error("The renderer finished without creating a valid MP4 file.");
  let probe;
  try {
    const { stdout } = await execFileAsync(
      process.env.FFPROBE_PATH || (process.platform === "darwin" && existsSync("/opt/homebrew/bin/ffprobe") ? "/opt/homebrew/bin/ffprobe" : "ffprobe"),
      [
        "-v",
        "error",
        "-show_entries",
        "stream=codec_type,codec_name,width,height",
        "-show_entries",
        "format=duration,format_name",
        "-of",
        "json",
        filePath,
      ],
      { timeout: 30_000, maxBuffer: 2 * 1024 * 1024 },
    );
    probe = JSON.parse(stdout);
  } catch (error) {
    if (error.code === "ENOENT")
      throw new Error(
        "ffprobe is required to validate renders. Install ffmpeg and ffprobe, then retry.",
      );
    throw new Error(`Could not validate the rendered MP4: ${error.message}`);
  }
  const video = probe.streams?.find((stream) => stream.codec_type === "video");
  const audio = probe.streams?.find((stream) => stream.codec_type === "audio");
  const duration = Number(probe.format?.duration);
  if (
    !video ||
    video.codec_name !== "h264" ||
    video.width !== expectedWidth ||
    video.height !== expectedHeight ||
    !audio ||
    audio.codec_name !== "aac" ||
    !Number.isFinite(duration) ||
    duration <= 0 ||
    !probe.format?.format_name?.includes("mp4")
  ) {
    throw new Error(
      `The rendered file failed MP4 validation (expected ${expectedWidth}×${expectedHeight} H.264 video with narration audio).`,
    );
  }
  return {
    size: stat.size,
    duration,
    videoCodec: video.codec_name,
    audioCodec: audio.codec_name,
  };
}

async function renderJob(projectId, project) {
  const projectJob = jobsInProgress.get(projectId);
  const jobId = projectJob.jobId;
  let activeOutputPath = null;
  try {
    await persistJob(projectId, {
      status: "analyzing",
      progress: 4,
      message: "Analyzing Narration",
    });
    const generated =
      project.generated?.sourceSignature === projectSourceSignature(project)
        ? applyAdvancedSceneEdits(project.generated, project.scenes)
        : await analyzeAndGenerate(project);
    if (generated !== project.generated) {
      const atmosphereByImage = new Map((project.scenes || []).map((scene) => [scene.image?.storedFilename, scene.atmosphere || "none"]));
      const atmosphereSettingsByImage = new Map((project.scenes || []).map((scene) => [scene.image?.storedFilename, scene.atmosphereSettings || project.atmosphereSettings || {}]));
      generated.scenes = generated.scenes.map((scene) => ({
        ...scene,
        atmosphere: scene.atmosphere ?? atmosphereByImage.get(scene.image?.storedFilename) ?? "none",
        atmosphereSettings: scene.atmosphereSettings ?? atmosphereSettingsByImage.get(scene.image?.storedFilename) ?? project.atmosphereSettings ?? {},
      }));
      project.scenes = generated.scenes.map((scene) => ({
        id: scene.id,
        image: { ...scene.image },
        duration: scene.duration,
        subtitle: {
          text: scene.subtitle,
          fontSize: scene.subtitleStyle?.fontSize || 32,
          color: scene.subtitleStyle?.color || "#ffffff",
          position: scene.subtitleStyle?.position || "bottom",
          background: scene.subtitleStyle?.background !== false,
        },
        imageSettings: { ...scene.imageSettings },
        animation: scene.animation,
        transition: scene.transition,
        atmosphere: scene.atmosphere,
        atmosphereSettings: scene.atmosphereSettings || {},
      }));
    }
    await persistJob(projectId, {
      status: "generating",
      progress: 28,
      message: "Aligning script and arranging scenes…",
    });
    project.generated = generated;
    await saveProject(project);

    const serveUrl = await getRenderBundle((progress) => {
      const job = jobsInProgress.get(projectId);
      if (job && progress - (job.bundleProgress || 0) >= 0.05) {
        job.bundleProgress = progress;
        void persistJob(projectId, {
          status: "bundling",
          progress: 30 + Math.round(progress * 15),
          message: "Preparing the video composition…",
        }).catch((error) =>
          console.error("Render progress save failed:", error),
        );
      }
    });
    await persistJob(projectId, {
      status: "rendering",
      progress: 46,
      message: `Rendering your ${project.videoType === "long" ? "landscape" : "vertical"} video…`,
    });
    const assetBase = (
      process.env.ASSET_PUBLIC_URL ||
      `http://127.0.0.1:${process.env.PORT || 5000}`
    ).replace(/\/$/, "");
    const inputProps = {
      width: generated.width || (project.videoType === "long" ? 1920 : 1080),
      height: generated.height || (project.videoType === "long" ? 1080 : 1920),
      fps: generated.fps,
      durationInFrames: generated.durationInFrames,
      audioUrl: new URL(project.audio.url, `${assetBase}/`).href,
      musicUrl: project.backgroundMusic?.url ? new URL(project.backgroundMusic.url, `${assetBase}/`).href : "",
      ...(project.backgroundMusic?.soundId ? { musicUrl: new URL(`/api/videos/sounds/${project.backgroundMusic.soundId}`, `${assetBase}/`).href } : {}),
      musicVolume: Math.max(0, Math.min(0.4, Number(project.backgroundMusic?.volume) || 0.2)),
      watermarkText: typeof project.watermarkText === "string" ? project.watermarkText : "Bhakti Aradhna",
      watermarkSettings: project.watermarkSettings || {},
      progressBarSettings: project.progressBarSettings || {},
      scenes: generated.scenes.map((scene, order) => ({
        ...scene,
        order,
        imageUrl: new URL(scene.image.url, `${assetBase}/`).href,
      })),
    };
    const composition = await selectComposition({
      serveUrl,
      id: "AutoShorts",
      inputProps,
    });
    const projectRenderDirectory = path.join(rendersDirectory, projectId);
    await fs.mkdir(projectRenderDirectory, { recursive: true });
    const outputPath = path.join(projectRenderDirectory, `${jobId}.mp4`);
    activeOutputPath = outputPath;
    let lastProgressAt = 0;
    await renderMedia({
      serveUrl,
      composition,
      inputProps,
      outputLocation: outputPath,
      codec: "h264",
      audioCodec: "aac",
      crf: 20,
      pixelFormat: "yuv420p",
      concurrency: Math.max(
        1,
        Math.min(4, Number(process.env.REMOTION_CONCURRENCY) || 2),
      ),
      chromiumOptions: { gl: "angle", enableMultiProcessOnLinux: true },
      browserExecutable: process.env.REMOTION_BROWSER_EXECUTABLE || undefined,
      onProgress: ({ progress }) => {
        const now = Date.now();
        if (now - lastProgressAt < 1500 && progress < 1) return;
        lastProgressAt = now;
        void persistJob(projectId, {
          status: "rendering",
          progress: 46 + Math.floor(progress * 50),
          message: `Rendering video… ${Math.floor(progress * 100)}%`,
        }).catch((error) =>
          console.error("Render progress save failed:", error),
        );
      },
    });
    await persistJob(projectId, {
      status: "validating",
      progress: 98,
      message: "Checking the rendered MP4…",
    });
    const validation = await verifyRenderedVideo(outputPath, inputProps.width, inputProps.height);
    const resultUrl = `/renders/${projectId}/${jobId}.mp4`;
    project.generatedVideo = {
      jobId,
      url: resultUrl,
      ...validation,
      generatedAt: new Date().toISOString(),
    };
    await saveProject(project);
    await persistJob(projectId, {
      status: "completed",
      progress: 100,
      message: "Your video is ready.",
      resultUrl,
      validation,
      duration: generated.duration,
      alignment: generated.alignment,
      warnings: generated.alignment.warnings,
    });
  } catch (error) {
    if (activeOutputPath) await fs.unlink(activeOutputPath).catch(() => {});
    console.error(`Video generation failed for ${projectId}:`, error);
    await persistJob(projectId, {
      status: "failed",
      progress: 100,
      message: "Video generation failed.",
      error: error.message || "Unexpected rendering error.",
    });
  } finally {
    await (jobSaveChains.get(projectId) || Promise.resolve()).catch(() => {});
    jobSaveChains.delete(projectId);
    jobsInProgress.delete(projectId);
    void processQueue();
  }
}

async function processQueue() {
  if (queueRunning) return;
  queueRunning = true;
  try {
    while (queue.length) {
      const task = queue.shift();
      await renderJob(task.project.projectId, task.project);
    }
  } finally {
    queueRunning = false;
    if (queue.length) void processQueue();
  }
}

async function queueVideoGeneration(projectId) {
  const previous = await readJob(projectId);
  if (previous && activeJobStates.includes(previous.status)) {
    if (runnerIsAlive(previous) || isFreshLegacyJob(previous))
      return publicJob(previous);
    previous.status = "failed";
    previous.error =
      "The server restarted before this render completed. Start a new render.";
    previous.message = "Previous render interrupted.";
    previous.updatedAt = new Date().toISOString();
    await saveJob(previous);
  }
  const project = await getProject(projectId);
  if (!project) return null;
  if (
    !project.script?.trim() ||
    !project.audio?.storedFilename ||
    !project.images?.length
  )
    throw new Error(
      "This project is missing its script, narration, or images.",
    );
  const needsAnalysis =
    project.generated?.sourceSignature !== projectSourceSignature(project);
  if (needsAnalysis) await ensureAudioWorker();
  const job = {
    jobId: crypto.randomUUID(),
    projectId,
    status: "queued",
    progress: 0,
    message: "Waiting for the render worker…",
    error: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    runnerInstance: instanceId,
    runnerPid: process.pid,
  };
  jobsInProgress.set(projectId, job);
  await saveJob(job);
  queue.push({ project });
  void processQueue();
  return publicJob(job);
}

export function startVideoGeneration(projectId) {
  const existing = jobsInProgress.get(projectId);
  if (existing) return Promise.resolve(publicJob(existing));
  const starting = startsInProgress.get(projectId);
  if (starting) return starting;
  const promise = queueVideoGeneration(projectId).finally(() =>
    startsInProgress.delete(projectId),
  );
  startsInProgress.set(projectId, promise);
  return promise;
}

export async function getVideoGenerationStatus(projectId) {
  const job = jobsInProgress.get(projectId) || (await readJob(projectId));
  if (job && activeJobStates.includes(job.status)) {
    if (runnerIsAlive(job) || isFreshLegacyJob(job)) return publicJob(job);
    job.status = "failed";
    job.progress = 100;
    job.message = "Previous render interrupted.";
    job.error =
      "The server restarted before this render completed. Start a new render.";
    job.updatedAt = new Date().toISOString();
    await saveJob(job);
  }
  const wasInterrupted =
    job?.status === "failed" &&
    job.error?.includes("server restarted before this render completed");
  if (wasInterrupted) {
    try {
      const restarted = await startVideoGeneration(projectId);
      if (restarted) return restarted;
    } catch (error) {
      job.message = "Could not resume the interrupted render.";
      job.error = error.message || "Could not restart video generation.";
      job.runnerInstance = instanceId;
      job.updatedAt = new Date().toISOString();
      await saveJob(job);
      return publicJob(job);
    }
  }
  return job ? publicJob(job) : null;
}

export async function getVideoGenerationResult(projectId) {
  const job = jobsInProgress.get(projectId) || (await readJob(projectId));
  if (!job) return null;
  if (job.status !== "completed" || !job.resultUrl)
    return { pending: true, job: publicJob(job) };
  const outputPath = path.join(rendersDirectory, projectId, `${job.jobId}.mp4`);
  const stat = await fs.stat(outputPath).catch(() => null);
  if (!stat?.isFile() || stat.size < 10_000) return null;
  return { pending: false, url: job.resultUrl, validation: job.validation };
}
