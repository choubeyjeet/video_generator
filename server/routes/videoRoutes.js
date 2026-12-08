import express from "express";
import { deleteVideoProject, generateVideo, getGenerationResult, getGenerationStatus, getVideoProject, getVideoProjects, getVideoTags, streamGenerationStatus, updateVideoProject, updateVideoProjectDetails, updateVideoProjectPublication, uploadErrorHandler, uploadVideoAssets } from "../controllers/videoController.js";
import { uploadAssets } from "../middleware/uploadMiddleware.js";
import { rateLimit } from "../middleware/rateLimit.js";

const router = express.Router();

router.post("/upload-assets", rateLimit({ windowMs: 15 * 60 * 1000, max: 10, keyPrefix: "uploads", message: "Upload limit reached. Please wait before uploading again." }), (req, res, next) => uploadAssets(req, res, (error) => error ? uploadErrorHandler(error, req, res, next) : next()), uploadVideoAssets);
router.get("/", getVideoProjects);
router.get("/tags", getVideoTags);
router.delete("/:projectId", deleteVideoProject);
router.post("/:projectId/generate", rateLimit({ windowMs: 15 * 60 * 1000, max: 12, keyPrefix: "generation", message: "Generation limit reached. Please wait before starting another render." }), generateVideo);
router.get("/:projectId/status/stream", streamGenerationStatus);
router.get("/:projectId/status", getGenerationStatus);
router.get("/:projectId/result", getGenerationResult);
router.get("/:projectId", getVideoProject);
router.put("/:projectId/publication", updateVideoProjectPublication);
router.put("/:projectId/details", (req, res, next) => uploadAssets(req, res, (error) => error ? uploadErrorHandler(error, req, res, next) : next()), updateVideoProjectDetails);
router.put("/:projectId", updateVideoProject);

export default router;
