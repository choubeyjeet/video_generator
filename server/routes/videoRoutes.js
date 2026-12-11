import express from "express";
import { addVideoProjectImages, deleteVideoProject, generateVideo, getGenerationResult, getGenerationStatus, getVideoProject, getVideoProjects, getVideoTags, streamGenerationStatus, updateVideoProject, updateVideoProjectDetails, updateVideoProjectPublication, uploadErrorHandler, uploadVideoAssets } from "../controllers/videoController.js";
import { uploadAssets } from "../middleware/uploadMiddleware.js";
import { rateLimit } from "../middleware/rateLimit.js";
import { getSoundAsset } from "../services/soundLibrary.js";
import { getMediaLibrary } from "../services/mediaLibraryStore.js";
import { deleteLibraryImageAsset, deleteLibrarySoundAsset, listMediaLibrary, serveLibraryImage, serveLibrarySound, uploadLibraryImageAsset, uploadLibrarySoundAsset } from "../controllers/mediaLibraryController.js";
import { uploadLibraryImage, uploadLibrarySound } from "../middleware/uploadMiddleware.js";
import { generateSarvamSpeech, getSarvamSpeechAccounts } from "../controllers/speechController.js";
import { generateCloudflareLibraryImage, getCloudflareImageAccounts, getCloudflareUsage } from "../controllers/cloudflareImageController.js";

const router = express.Router();
const handleSingleUpload = (middleware) => (req, res, next) => middleware(req, res, (error) => error ? uploadErrorHandler(error, req, res, next) : next());

router.post("/generate-speech", rateLimit({ windowMs: 15 * 60 * 1000, max: 10, keyPrefix: "sarvam-speech", message: "Speech generation limit reached. Please wait before trying again." }), generateSarvamSpeech);
router.get("/speech/accounts", getSarvamSpeechAccounts);
router.get("/usage/cloudflare", getCloudflareUsage);
router.post("/upload-assets", rateLimit({ windowMs: 15 * 60 * 1000, max: 10, keyPrefix: "uploads", message: "Upload limit reached. Please wait before uploading again." }), (req, res, next) => uploadAssets(req, res, (error) => error ? uploadErrorHandler(error, req, res, next) : next()), uploadVideoAssets);
router.get("/", getVideoProjects);
router.get("/tags", getVideoTags);
router.get("/library", listMediaLibrary);
router.post("/library/sounds", handleSingleUpload(uploadLibrarySound), uploadLibrarySoundAsset);
router.delete("/library/sounds/:assetId", deleteLibrarySoundAsset);
router.post("/library/images", handleSingleUpload(uploadLibraryImage), uploadLibraryImageAsset);
router.get("/library/images/accounts", getCloudflareImageAccounts);
router.post("/library/images/generate", rateLimit({ windowMs: 15 * 60 * 1000, max: 20, keyPrefix: "cloudflare-images", message: "Image generation limit reached. Please wait before generating more images." }), generateCloudflareLibraryImage);
router.delete("/library/images/:assetId", deleteLibraryImageAsset);
router.get("/library/images/:assetId", serveLibraryImage);
router.get("/sounds", async (_req, res) => {
  try { return res.json({ success: true, data: (await getMediaLibrary()).sounds }); }
  catch { return res.status(500).json({ success: false, message: "Could not load sounds." }); }
});
router.get("/sounds/:soundId", async (req, res) => {
  const asset = getSoundAsset(req.params.soundId);
  if (asset) return res.sendFile(asset.path, { headers: { "Cache-Control": "public, max-age=86400" } }, (error) => {
    if (error && !res.headersSent) res.status(error.statusCode || 500).json({ success: false, message: "Could not load this sound." });
  });
  return serveLibrarySound(req, res);
});
router.delete("/:projectId", deleteVideoProject);
router.post("/:projectId/generate", rateLimit({ windowMs: 15 * 60 * 1000, max: 12, keyPrefix: "generation", message: "Generation limit reached. Please wait before starting another render." }), generateVideo);
router.get("/:projectId/status/stream", streamGenerationStatus);
router.get("/:projectId/status", getGenerationStatus);
router.get("/:projectId/result", getGenerationResult);
router.get("/:projectId", getVideoProject);
router.post("/:projectId/images", (req, res, next) => uploadAssets(req, res, (error) => error ? uploadErrorHandler(error, req, res, next) : next()), addVideoProjectImages);
router.put("/:projectId/publication", updateVideoProjectPublication);
router.put("/:projectId/details", (req, res, next) => uploadAssets(req, res, (error) => error ? uploadErrorHandler(error, req, res, next) : next()), updateVideoProjectDetails);
router.put("/:projectId", updateVideoProject);

export default router;
