const API_URL = import.meta.env.VITE_API_URL || "/api";
export const builtinSoundUrl = (soundId) => `${API_URL}/videos/sounds/${encodeURIComponent(soundId)}`;

async function requestApi(path, options = {}) {
  const { timeoutMs = 15_000, signal: externalSignal, ...fetchOptions } = options;
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), timeoutMs);
  const abort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) controller.abort();
    else externalSignal.addEventListener("abort", abort, { once: true });
  }
  let response;
  try {
    response = await fetch(`${API_URL}${path}`, { ...fetchOptions, signal: controller.signal });
  } catch (error) {
    if (error.name === "AbortError") throw new Error("The request timed out or was cancelled.");
    throw new Error("Could not connect to the server. Check your connection and try again.");
  } finally {
    window.clearTimeout(timeout);
    externalSignal?.removeEventListener("abort", abort);
  }
  let result;
  try { result = await response.json(); } catch { throw new Error("The server returned an invalid response."); }
  if (!response.ok || !result.success) throw new Error(result.message || "Project request failed.");
  return result.data;
}

async function requestProject(path, options = {}) { return requestApi(`/videos/${path}`, options); }

export const getVideoProject = (projectId) => requestProject(encodeURIComponent(projectId));
export const getVideoProjects = (options = {}) => {
  const params = new URLSearchParams();
  Object.entries(options).forEach(([key, value]) => { if (value !== undefined && value !== "") params.set(key, value); });
  return requestProject(params.toString() ? `?${params.toString()}` : "");
};
export const deleteVideoProject = (projectId) => requestProject(encodeURIComponent(projectId), { method: "DELETE" });
export const getVideoTags = () => requestProject("tags");
export const getVideoSounds = () => requestProject("sounds");
export const getMediaLibrary = () => requestProject("library");
export const generateLibraryImage = (payload) => requestApi("/videos/library/images/generate", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  timeoutMs: 150_000,
  body: JSON.stringify(payload),
});
export const getCloudflareImageAccounts = () => requestApi("/videos/library/images/accounts");
export const getCloudflareUsage = () => requestApi("/videos/usage/cloudflare");
export const getSarvamSpeechAccounts = () => requestApi("/videos/speech/accounts");
export const getBrowserTestStatus = () => requestApi("/browser-test/status");
export const startBrowserTest = (payload) => requestApi("/browser-test/start", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(payload),
});
export const stopBrowserTest = () => requestApi("/browser-test/stop", { method: "POST" });
export const generateSarvamSpeech = async ({ text, speaker, pace, pitch, accountIndex }) => {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 300_000);
  let response;
  try {
    response = await fetch(`${API_URL}/videos/generate-speech`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, speaker, pace, pitch, accountIndex }),
      signal: controller.signal,
    });
  } catch (error) {
    if (error.name === "AbortError") throw new Error("Speech generation took too long. Try a shorter script.");
    throw new Error("Could not connect to the server. Check your connection and try again.");
  } finally { window.clearTimeout(timeout); }
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    const error = new Error(result.message || "Could not generate narration.");
    error.status = response.status;
    error.code = result.code;
    throw error;
  }
  return response.blob();
};
export const getLibraryAudioFile = async (sound) => {
  const path = sound.url.replace(/^\/api/, "");
  const response = await fetch(`${API_URL}${path}`);
  if (!response.ok) throw new Error("Could not load this saved narration.");
  return new File([await response.blob()], sound.filename || `${sound.name}.wav`, { type: sound.mimeType || "audio/wav" });
};
export const saveGeneratedAudio = (file, name) => uploadLibraryAsset("sounds", { file, name, tags: "sarvam,narration" });
export const deleteLibraryAsset = (type, assetId) => requestProject(`library/${type}/${encodeURIComponent(assetId)}`, { method: "DELETE" });
export const uploadLibraryAsset = (type, payload) => requestApi(`/videos/library/${type}`, {
  method: "POST",
  body: (() => {
    const form = new FormData();
    form.append("file", payload.file);
    form.append("name", payload.name || payload.file.name);
    form.append("tags", payload.tags || "");
    return form;
  })(),
});
export const getYoutubeConnection = () => requestApi("/youtube/status");
export const getYoutubeDashboard = () => requestApi("/youtube/dashboard", { timeoutMs: 30_000 });
export const getYoutubeAnalytics = (days = 28) => requestApi(`/youtube/analytics?days=${days}`, { timeoutMs: 30_000 });
export const disconnectYoutube = () => requestApi("/youtube/connection", { method: "DELETE" });
export const youtubeAuthUrl = `${API_URL}/youtube/auth`;
export const uploadYoutubeVideo = (payload, onProgress = () => {}) => new Promise((resolve, reject) => {
  const body = new FormData();
  body.append("video", payload.file);
  body.append("title", payload.title);
  body.append("description", payload.description || "");
  body.append("privacyStatus", payload.privacyStatus || "private");
  if (payload.publishAt) body.append("publishAt", payload.publishAt);
  body.append("tags", JSON.stringify(payload.tags || []));
  if (payload.thumbnail) body.append("thumbnail", payload.thumbnail);
  const request = new XMLHttpRequest();
  request.open("POST", `${API_URL}/youtube/upload`);
  request.upload.onprogress = (event) => { if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100)); };
  request.onerror = () => reject(new Error("Upload failed. Check your connection and try again."));
  request.onload = () => {
    let result;
    try { result = JSON.parse(request.responseText); } catch { reject(new Error("The server returned an invalid response.")); return; }
    if (request.status < 200 || request.status >= 300 || !result.success) { reject(new Error(result.message || "Unable to upload video.")); return; }
    resolve(result.data);
  };
  request.send(body);
});
export const updateYoutubeVideo = (videoId, payload) => {
  const body = new FormData();
  Object.entries({ ...payload, tags: JSON.stringify(payload.tags || []) }).forEach(([key, value]) => {
    if (key !== "thumbnail" && value !== undefined && value !== null) body.append(key, value);
  });
  if (payload.thumbnail) body.append("thumbnail", payload.thumbnail);
  return requestApi(`/youtube/videos/${encodeURIComponent(videoId)}`, { method: "PUT", body });
};
export const deleteYoutubeVideo = (videoId) => requestApi(`/youtube/videos/${encodeURIComponent(videoId)}`, { method: "DELETE" });
export const saveVideoProject = (projectId, scenes) => requestProject(encodeURIComponent(projectId), {
  method: "PUT",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ scenes }),
});
export const addVideoProjectImages = (projectId, files = [], libraryImageIds = []) => requestProject(`${encodeURIComponent(projectId)}/images`, {
  method: "POST",
  timeoutMs: 120_000,
  body: (() => {
    const form = new FormData();
    files.forEach((file) => form.append(file.type.startsWith("video/") ? "videos" : "images", file));
    form.append("libraryImageIds", JSON.stringify(libraryImageIds));
    return form;
  })(),
});
export const updateVideoProjectDetails = (projectId, payload) => requestProject(`${encodeURIComponent(projectId)}/details`, {
  method: "PUT",
  body: (() => {
    const form = new FormData();
    form.append("title", payload.title || "");
    form.append("script", payload.script || "");
    form.append("tags", JSON.stringify(payload.tags || []));
    if (payload.thumbnail) form.append("thumbnail", payload.thumbnail);
    return form;
  })(),
});
export const saveVideoPublication = (projectId, payload) => requestProject(`${encodeURIComponent(projectId)}/publication`, {
  method: "PUT",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(payload),
});
export const startVideoGeneration = (projectId) => requestProject(`${encodeURIComponent(projectId)}/generate`, { method: "POST" });
export const getVideoGenerationStatus = (projectId) => requestProject(`${encodeURIComponent(projectId)}/status`);
export const getVideoGenerationResult = (projectId) => requestProject(`${encodeURIComponent(projectId)}/result`);
export const streamVideoGeneration = (projectId, { onStatus, onError } = {}) => {
  const source = new EventSource(`${API_URL}/videos/${encodeURIComponent(projectId)}/status/stream`);
  let finished = false;
  const close = () => {
    finished = true;
    source.close();
  };
  source.addEventListener("status", (event) => {
    try {
      const status = JSON.parse(event.data);
      onStatus?.(status);
      if (["completed", "failed"].includes(status.status)) close();
    } catch {
      if (!finished) onError?.(new Error("The server returned an invalid render status."));
    }
  });
  source.addEventListener("error", (event) => {
    if (finished) return;
    close();
    let message = "The live render connection was interrupted.";
    try { message = JSON.parse(event.data)?.message || message; } catch { /* Native EventSource error. */ }
    onError?.(new Error(message));
  });
  return close;
};

export const uploadVideoAssets = (payload, onProgress = () => {}) => new Promise((resolve, reject) => {
  const body = new FormData();
  body.append("title", payload.title);
  body.append("tags", JSON.stringify(payload.tags || []));
  body.append("script", payload.script);
  body.append("videoType", payload.videoType || "shorts");
  body.append("atmosphere", payload.atmosphere || "none");
  body.append("audio", payload.audio);
  if (payload.music) body.append("music", payload.music);
  if (payload.soundId) body.append("soundId", payload.soundId);
  body.append("libraryImageIds", JSON.stringify(payload.libraryImageIds || []));
  body.append("musicVolume", String(payload.musicVolume ?? 0.2));
  body.append("watermarkText", payload.watermarkText ?? "Bhakti Aradhna");
  body.append("watermarkSettings", JSON.stringify(payload.watermarkSettings || {}));
  body.append("progressBarSettings", JSON.stringify(payload.progressBarSettings || {}));
  body.append("atmosphereSettings", JSON.stringify(payload.atmosphereSettings || {}));
  body.append("imageOrder", JSON.stringify(payload.imageOrder || []));
  if (payload.thumbnail) body.append("thumbnail", payload.thumbnail);
  payload.images.forEach((image) => body.append("images", image));
  (payload.videos || []).forEach((video) => body.append("videos", video));
  const request = new XMLHttpRequest();
  request.open("POST", `${API_URL}/videos/upload-assets`);
  request.upload.onprogress = (event) => { if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100)); };
  request.onerror = () => reject(new Error("Upload failed. Check your connection and try again."));
  request.onload = () => {
    let result;
    try { result = JSON.parse(request.responseText); } catch { reject(new Error("The server returned an invalid response.")); return; }
    if (request.status < 200 || request.status >= 300 || !result.success) { reject(new Error(result.message || "Unable to upload assets.")); return; }
    resolve(result);
  };
  request.send(body);
});
