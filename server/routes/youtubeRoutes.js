import express from "express";
import { deleteYoutubeVideo, disconnectYoutube, getYoutubeAnalytics, getYoutubeConnection, getYoutubeDashboard, startYoutubeAuth, updateYoutubeVideo, uploadYoutubeVideo, youtubeAuthCallback } from "../controllers/youtubeController.js";
import { rateLimit } from "../middleware/rateLimit.js";
import { uploadYoutubeThumbnail, uploadYoutubeVideoFile } from "../middleware/youtubeUploadMiddleware.js";

const router = express.Router();

router.get("/auth", rateLimit({ windowMs: 15 * 60 * 1000, max: 10, keyPrefix: "youtube-auth" }), startYoutubeAuth);
router.get("/callback", youtubeAuthCallback);
router.get("/status", getYoutubeConnection);
router.get("/dashboard", getYoutubeDashboard);
router.get("/analytics", getYoutubeAnalytics);
router.delete("/connection", disconnectYoutube);
router.post("/upload", rateLimit({ windowMs: 15 * 60 * 1000, max: 5, keyPrefix: "youtube-video-upload", message: "Upload limit reached. Please wait before uploading again." }), (req, res, next) => uploadYoutubeVideoFile(req, res, (error) => {
  if (!error) return next();
  const status = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;
  return res.status(status).json({ success: false, message: status === 413 ? "Video must be 2 GB or smaller." : "Choose a valid MP4, MOV, or WEBM video file." });
}), uploadYoutubeVideo);
router.put("/videos/:videoId", rateLimit({ windowMs: 15 * 60 * 1000, max: 30, keyPrefix: "youtube-video-update" }), (req, res, next) => uploadYoutubeThumbnail(req, res, (error) => {
  if (!error) return next();
  const status = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;
  return res.status(status).json({ success: false, message: status === 413 ? "Thumbnail must be 5 MB or smaller." : "Choose a valid JPG or PNG thumbnail." });
}), updateYoutubeVideo);
router.delete("/videos/:videoId", rateLimit({ windowMs: 15 * 60 * 1000, max: 10, keyPrefix: "youtube-video-delete" }), deleteYoutubeVideo);

export default router;
