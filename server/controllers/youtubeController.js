import crypto from "node:crypto";
import fsSync from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const serverRoot = path.dirname(fileURLToPath(import.meta.url));
const tokenDirectory = path.resolve(serverRoot, "../storage/youtube");
const tokenPath = path.join(tokenDirectory, "oauth-token.json");
const pendingStates = new Map();
const scopes = [
  "https://www.googleapis.com/auth/youtube.readonly",
  "https://www.googleapis.com/auth/youtube.upload",
  "https://www.googleapis.com/auth/youtube.force-ssl",
  "https://www.googleapis.com/auth/yt-analytics.readonly",
];
const managementScope = "https://www.googleapis.com/auth/youtube.force-ssl";

const clientUrl = () => process.env.CLIENT_URL || "http://localhost:5173";
const redirectUri = () => process.env.YOUTUBE_REDIRECT_URI || "http://localhost:5000/api/youtube/callback";
const clientSecret = () => process.env.YOUTUBE_CLIENT_SECRET
  ?.replace(/^yt-secret-key:\s*/i, "")
  .trim();
const configured = () => Boolean(
  process.env.YOUTUBE_CLIENT_ID?.endsWith(".apps.googleusercontent.com")
  && clientSecret(),
);

const readToken = async () => JSON.parse(await fs.readFile(tokenPath, "utf8"));

const tokenHasManagementScope = (token) => String(token.scope || "").split(/\s+/).includes(managementScope);

const saveToken = async (token) => {
  await fs.mkdir(tokenDirectory, { recursive: true });
  await fs.writeFile(tokenPath, JSON.stringify({ ...token, savedAt: new Date().toISOString() }, null, 2), { encoding: "utf8", mode: 0o600 });
};

const getAccessToken = async () => {
  const token = await readToken();
  if (!tokenHasManagementScope(token)) throw new Error("YouTube permissions need to be renewed. Click Connect YouTube and approve channel management access.");
  const savedAt = Date.parse(token.savedAt || 0);
  const expiresAt = savedAt + Number(token.expires_in || 0) * 1000;
  if (token.access_token && (!expiresAt || expiresAt > Date.now() + 60_000)) return token.access_token;
  if (!token.refresh_token) throw new Error("YouTube authorization expired. Please reconnect YouTube.");

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: process.env.YOUTUBE_CLIENT_ID, client_secret: clientSecret(), refresh_token: token.refresh_token, grant_type: "refresh_token" }),
  });
  const refreshed = await response.json();
  if (!response.ok || !refreshed.access_token) throw new Error(refreshed.error_description || "YouTube authorization expired. Please reconnect YouTube.");
  await saveToken({ ...token, ...refreshed, refresh_token: token.refresh_token });
  return refreshed.access_token;
};

const youtubeApi = async (endpoint, params = {}) => {
  const accessToken = await getAccessToken();
  const url = new URL(`https://www.googleapis.com/youtube/v3/${endpoint}`);
  Object.entries(params).forEach(([key, value]) => url.searchParams.set(key, value));
  const response = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error?.message || "YouTube API request failed.");
  return result;
};

const mapVideo = (video) => ({
  id: video.id,
  title: video.snippet?.title || "Untitled video",
  status: video.status?.privacyStatus === "private" ? "Private" : video.status?.privacyStatus === "unlisted" ? "Unlisted" : "Published",
  views: Number(video.statistics?.viewCount || 0),
  likes: Number(video.statistics?.likeCount || 0),
  comments: Number(video.statistics?.commentCount || 0),
  date: video.snippet?.publishedAt || null,
  thumbnail: video.snippet?.thumbnails?.medium?.url || video.snippet?.thumbnails?.default?.url || null,
  description: video.snippet?.description || "",
  tags: video.snippet?.tags || [],
  categoryId: video.snippet?.categoryId || "22",
  privacyStatus: video.status?.privacyStatus || "private",
  publishAt: video.status?.publishAt || null,
});

export const getYoutubeDashboard = async (req, res) => {
  try {
    const channelResult = await youtubeApi("channels", { part: "snippet,statistics,contentDetails", mine: "true" });
    const channel = channelResult.items?.[0];
    if (!channel) return res.status(404).json({ success: false, message: "No YouTube channel was found for this account." });
    const uploads = channel.contentDetails?.relatedPlaylists?.uploads;
    const playlist = uploads ? await youtubeApi("playlistItems", { part: "snippet,contentDetails", playlistId: uploads, maxResults: "50" }) : { items: [] };
    const ids = playlist.items?.map((item) => item.contentDetails?.videoId).filter(Boolean).join(",");
    const videoResult = ids ? await youtubeApi("videos", { part: "snippet,statistics,status", id: ids }) : { items: [] };
    const videos = videoResult.items?.map(mapVideo) || [];
    return res.json({ success: true, data: {
      channel: { id: channel.id, title: channel.snippet?.title, description: channel.snippet?.description, thumbnail: channel.snippet?.thumbnails?.default?.url, subscribers: Number(channel.statistics?.subscriberCount || 0), views: Number(channel.statistics?.viewCount || 0), videoCount: Number(channel.statistics?.videoCount || 0) },
      videos,
    } });
  } catch (error) {
    console.error("YouTube dashboard request failed:", error.message);
    return res.status(502).json({ success: false, message: error.message });
  }
};

export const getYoutubeAnalytics = async (req, res) => {
  try {
    const days = Math.min(Math.max(Number(req.query.days) || 28, 1), 365);
    const end = new Date();
    const start = new Date(end);
    start.setDate(end.getDate() - days);
    const formatDate = (date) => date.toISOString().slice(0, 10);
    const accessToken = await getAccessToken();
    const analyticsApi = async (dimensions, metrics, extra = {}) => {
      const url = new URL("https://youtubeanalytics.googleapis.com/v2/reports");
      Object.entries({ ids: "channel==MINE", startDate: formatDate(start), endDate: formatDate(end), metrics, dimensions, sort: dimensions === "day" ? "day" : "-views", ...extra }).forEach(([key, value]) => url.searchParams.set(key, value));
      const response = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message || "YouTube Analytics request failed.");
      return result;
    };
    const [dailyResult, trafficResult, devicesResult, countriesResult] = await Promise.allSettled([
      analyticsApi("day", "views,estimatedMinutesWatched,subscribersGained,likes"),
      analyticsApi("insightTrafficSourceType", "views,estimatedMinutesWatched"),
      analyticsApi("deviceType", "views,estimatedMinutesWatched"),
      analyticsApi("country", "views,estimatedMinutesWatched", { maxResults: "8" }),
    ]);
    if (dailyResult.status === "rejected") throw dailyResult.reason;
    const rowsFrom = (result) => result.status === "fulfilled" ? result.value.rows || [] : [];
    const breakdownErrors = {
      trafficSources: trafficResult.status === "rejected" ? trafficResult.reason.message : null,
      devices: devicesResult.status === "rejected" ? devicesResult.reason.message : null,
      countries: countriesResult.status === "rejected" ? countriesResult.reason.message : null,
    };
    Object.entries(breakdownErrors).forEach(([name, error]) => { if (error) console.warn(`[youtube-analytics] ${name} unavailable: ${error}`); });
    return res.json({ success: true, data: { ...dailyResult.value, trafficSources: rowsFrom(trafficResult), devices: rowsFrom(devicesResult), countries: rowsFrom(countriesResult), breakdownErrors } });
  } catch (error) {
    console.error("YouTube analytics request failed:", error.message);
    return res.status(502).json({ success: false, message: error.message });
  }
};

const redirectWithError = (res, message) => res.redirect(`${clientUrl()}/youtube-studio?youtube=error&message=${encodeURIComponent(message)}`);

export const startYoutubeAuth = async (req, res) => {
  if (!configured()) return redirectWithError(res, "Invalid YouTube OAuth credentials. Use the Client ID and Client Secret from a Google OAuth Web application credential, then restart the server.");
  const state = crypto.randomBytes(32).toString("hex");
  pendingStates.set(state, Date.now() + 10 * 60 * 1000);
  const params = new URLSearchParams({
    client_id: process.env.YOUTUBE_CLIENT_ID,
    redirect_uri: redirectUri(),
    response_type: "code",
    access_type: "offline",
    prompt: "consent",
    scope: scopes.join(" "),
    state,
  });
  return res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
};

export const youtubeAuthCallback = async (req, res) => {
  const { code, state, error } = req.query;
  console.info("[youtube-oauth] callback received", {
    hasCode: Boolean(code),
    hasState: Boolean(state),
    providerError: error || null,
  });
  if (error) return redirectWithError(res, "Google authorization was cancelled.");
  const expiresAt = pendingStates.get(state);
  pendingStates.delete(state);
  if (!state || !expiresAt || expiresAt < Date.now()) return redirectWithError(res, "The authorization session expired. Please try again.");
  if (!code || !configured()) return redirectWithError(res, "YouTube authorization could not be completed.");
  try {
    const response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ code, client_id: process.env.YOUTUBE_CLIENT_ID, client_secret: clientSecret(), redirect_uri: redirectUri(), grant_type: "authorization_code" }),
    });
    const token = await response.json();
    console.info("[youtube-oauth] token exchange response", {
      status: response.status,
      ok: response.ok,
      hasAccessToken: Boolean(token.access_token),
      hasRefreshToken: Boolean(token.refresh_token),
      error: token.error || null,
      errorDescription: token.error_description || null,
    });
    if (!response.ok || !token.access_token) {
      const reason = token.error_description || token.error || "Google did not return a valid token.";
      throw new Error(reason);
    }
    await saveToken(token);
    return res.redirect(`${clientUrl()}/youtube-studio?youtube=connected`);
  } catch (callbackError) {
    console.error("YouTube OAuth callback failed:", callbackError);
    return redirectWithError(res, `YouTube authorization failed: ${callbackError.message}`);
  }
};

export const getYoutubeConnection = async (req, res) => {
  try {
    const token = JSON.parse(await fs.readFile(tokenPath, "utf8"));
    return res.json({ success: true, data: { connected: Boolean((token.refresh_token || token.access_token) && tokenHasManagementScope(token)), connectedAt: token.savedAt || null } });
  } catch (error) {
    if (error.code === "ENOENT") return res.json({ success: true, data: { connected: false } });
    return res.status(500).json({ success: false, message: "Could not check YouTube connection." });
  }
};

export const disconnectYoutube = async (req, res) => {
  try {
    await fs.rm(tokenPath, { force: true });
    return res.json({ success: true, data: { connected: false } });
  } catch {
    return res.status(500).json({ success: false, message: "Could not disconnect YouTube." });
  }
};

export const uploadYoutubeVideo = async (req, res) => {
  const video = req.files?.video?.[0];
  const thumbnail = req.files?.thumbnail?.[0];
  const cleanup = () => Promise.all([video, thumbnail].filter(Boolean).map((file) => fs.unlink(file.path).catch(() => {})));
  if (!video) return res.status(400).json({ success: false, message: "Choose an MP4, MOV, or WEBM video file." });
  if (thumbnail && thumbnail.size > 5 * 1024 * 1024) {
    await cleanup();
    return res.status(413).json({ success: false, message: "Thumbnail must be 5 MB or smaller." });
  }
  const title = typeof req.body.title === "string" ? req.body.title.trim() : "";
  const description = typeof req.body.description === "string" ? req.body.description.trim() : "";
  const privacyStatus = ["private", "unlisted", "public"].includes(req.body.privacyStatus) ? req.body.privacyStatus : "private";
  const publishAt = typeof req.body.publishAt === "string" && req.body.publishAt ? new Date(req.body.publishAt) : null;
  let tags = [];
  try {
    const rawTags = Array.isArray(req.body.tags) ? req.body.tags : JSON.parse(req.body.tags || "[]");
    tags = [...new Set(rawTags.map((tag) => String(tag).trim()).filter(Boolean))].slice(0, 30);
  } catch { tags = []; }
  if (!title || title.length > 100) {
    await cleanup();
    return res.status(400).json({ success: false, message: "Title is required and must be 100 characters or fewer." });
  }
  if (description.length > 5000) {
    await cleanup();
    return res.status(400).json({ success: false, message: "Description must be 5,000 characters or fewer." });
  }
  if (publishAt && (Number.isNaN(publishAt.getTime()) || publishAt.getTime() <= Date.now())) {
    await cleanup();
    return res.status(400).json({ success: false, message: "Choose a future date and time for scheduled publishing." });
  }
  try {
    const accessToken = await getAccessToken();
    const scheduled = Boolean(publishAt);
    const metadata = { snippet: { title, description, tags, categoryId: "22" }, status: { privacyStatus: scheduled ? "private" : privacyStatus, selfDeclaredMadeForKids: false, ...(scheduled ? { publishAt: publishAt.toISOString() } : {}) } };
    const initResponse = await fetch("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json; charset=UTF-8",
        "X-Upload-Content-Type": video.mimetype,
        "X-Upload-Content-Length": String(video.size),
      },
      body: JSON.stringify(metadata),
    });
    const uploadUrl = initResponse.headers.get("location");
    if (!initResponse.ok || !uploadUrl) {
      const error = await initResponse.json().catch(() => ({}));
      throw new Error(error.error?.message || "YouTube could not initialize the upload.");
    }
    const uploadResponse = await fetch(uploadUrl, {
      method: "PUT",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": video.mimetype, "Content-Length": String(video.size) },
      body: fsSync.createReadStream(video.path),
      duplex: "half",
    });
    const uploaded = await uploadResponse.json().catch(() => ({}));
    if (!uploadResponse.ok || !uploaded.id) throw new Error(uploaded.error?.message || "YouTube rejected the video upload.");
    let thumbnailError = null;
    if (thumbnail) {
      try {
        const thumbnailBody = new FormData();
        thumbnailBody.append("media", new Blob([await fs.readFile(thumbnail.path)], { type: thumbnail.mimetype }), thumbnail.originalname);
        const thumbnailResponse = await fetch(`https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${encodeURIComponent(uploaded.id)}`, { method: "POST", headers: { Authorization: `Bearer ${accessToken}` }, body: thumbnailBody });
        if (!thumbnailResponse.ok) {
          const thumbnailResult = await thumbnailResponse.json().catch(() => ({}));
          throw new Error(thumbnailResult.error?.message || "YouTube rejected the thumbnail.");
        }
      } catch (error) {
        thumbnailError = error.message;
        console.warn("YouTube thumbnail upload failed:", error.message);
      }
    }
    return res.status(201).json({ success: true, data: { videoId: uploaded.id, title, privacyStatus: scheduled ? "scheduled" : privacyStatus, publishAt: scheduled ? publishAt.toISOString() : null, url: `https://www.youtube.com/watch?v=${uploaded.id}`, thumbnailUploaded: Boolean(thumbnail && !thumbnailError), thumbnailError } });
  } catch (error) {
    console.error("YouTube video upload failed:", error.message);
    return res.status(502).json({ success: false, message: error.message });
  } finally {
    await cleanup();
  }
};

export const updateYoutubeVideo = async (req, res) => {
  const thumbnail = req.file;
  const cleanupThumbnail = () => thumbnail ? fs.unlink(thumbnail.path).catch(() => {}) : Promise.resolve();
  const videoId = String(req.params.videoId || "").trim();
  const title = typeof req.body.title === "string" ? req.body.title.trim() : "";
  const description = typeof req.body.description === "string" ? req.body.description.trim() : "";
  const privacyStatus = ["private", "unlisted", "public"].includes(req.body.privacyStatus) ? req.body.privacyStatus : "private";
  const publishAt = typeof req.body.publishAt === "string" && req.body.publishAt ? new Date(req.body.publishAt) : null;
  let tags = [];
  try {
    const rawTags = Array.isArray(req.body.tags) ? req.body.tags : JSON.parse(req.body.tags || "[]");
    tags = [...new Set(rawTags.map((tag) => String(tag).trim()).filter(Boolean))].slice(0, 30);
  } catch { tags = []; }
  if (!videoId || !title || title.length > 100) { await cleanupThumbnail(); return res.status(400).json({ success: false, message: "A title is required and must be 100 characters or fewer." }); }
  if (description.length > 5000) { await cleanupThumbnail(); return res.status(400).json({ success: false, message: "Description must be 5,000 characters or fewer." }); }
  if (publishAt && (Number.isNaN(publishAt.getTime()) || publishAt.getTime() <= Date.now())) { await cleanupThumbnail(); return res.status(400).json({ success: false, message: "Choose a future date and time for scheduled publishing." }); }
  try {
    const accessToken = await getAccessToken();
    const response = await fetch("https://www.googleapis.com/youtube/v3/videos?part=snippet,status", {
      method: "PUT",
      headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ id: videoId, snippet: { title, description, tags, categoryId: req.body.categoryId || "22" }, status: { privacyStatus: publishAt ? "private" : privacyStatus, ...(publishAt ? { publishAt: publishAt.toISOString() } : {}) } }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error?.message || "YouTube could not update this video.");
    let thumbnailError = null;
    if (thumbnail) {
      try {
        const thumbnailResponse = await fetch(`https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${encodeURIComponent(videoId)}`, {
          method: "POST",
          headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": thumbnail.mimetype },
          body: await fs.readFile(thumbnail.path),
        });
        if (!thumbnailResponse.ok) {
          const thumbnailResult = await thumbnailResponse.json().catch(() => ({}));
          throw new Error(thumbnailResult.error?.message || "YouTube rejected the thumbnail.");
        }
      } catch (error) {
        thumbnailError = error.message;
        console.warn("YouTube thumbnail update failed:", error.message);
      }
    }
    return res.json({ success: true, data: { ...mapVideo(result), thumbnailError } });
  } catch (error) {
    console.error("YouTube video update failed:", error.message);
    return res.status(502).json({ success: false, message: error.message });
  } finally {
    await cleanupThumbnail();
  }
};

export const deleteYoutubeVideo = async (req, res) => {
  const videoId = String(req.params.videoId || "").trim();
  if (!videoId) return res.status(400).json({ success: false, message: "Video ID is required." });
  try {
    const accessToken = await getAccessToken();
    const response = await fetch(`https://www.googleapis.com/youtube/v3/videos?id=${encodeURIComponent(videoId)}`, { method: "DELETE", headers: { Authorization: `Bearer ${accessToken}` } });
    if (!response.ok) { const result = await response.json().catch(() => ({})); throw new Error(result.error?.message || "YouTube could not delete this video."); }
    return res.json({ success: true, data: { videoId } });
  } catch (error) {
    console.error("YouTube video deletion failed:", error.message);
    return res.status(502).json({ success: false, message: error.message });
  }
};
