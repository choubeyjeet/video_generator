const API_URL = import.meta.env.VITE_API_URL || "/api";

async function requestProject(path, options = {}) {
  const response = await fetch(`${API_URL}/videos/${path}`, options);
  let result;
  try { result = await response.json(); } catch { throw new Error("The server returned an invalid response."); }
  if (!response.ok || !result.success) throw new Error(result.message || "Project request failed.");
  return result.data;
}

export const getVideoProject = (projectId) => requestProject(encodeURIComponent(projectId));
export const getVideoProjects = () => requestProject("");
export const saveVideoProject = (projectId, scenes) => requestProject(encodeURIComponent(projectId), {
  method: "PUT",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ scenes }),
});
export const startVideoGeneration = (projectId) => requestProject(`${encodeURIComponent(projectId)}/generate`, { method: "POST" });
export const getVideoGenerationStatus = (projectId) => requestProject(`${encodeURIComponent(projectId)}/status`);
export const getVideoGenerationResult = (projectId) => requestProject(`${encodeURIComponent(projectId)}/result`);

export const uploadVideoAssets = (payload, onProgress = () => {}) => new Promise((resolve, reject) => {
  const body = new FormData();
  body.append("script", payload.script);
  body.append("audio", payload.audio);
  payload.images.forEach((image) => body.append("images", image));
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
