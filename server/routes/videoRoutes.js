import express from "express";
import { generateVideo, getGenerationResult, getGenerationStatus, getVideoProject, getVideoProjects, updateVideoProject, uploadErrorHandler, uploadVideoAssets } from "../controllers/videoController.js";
import { uploadAssets } from "../middleware/uploadMiddleware.js";

const router = express.Router();

router.post("/upload-assets", (req, res, next) => uploadAssets(req, res, (error) => error ? uploadErrorHandler(error, req, res, next) : next()), uploadVideoAssets);
router.get("/", getVideoProjects);
router.post("/:projectId/generate", generateVideo);
router.get("/:projectId/status", getGenerationStatus);
router.get("/:projectId/result", getGenerationResult);
router.get("/:projectId", getVideoProject);
router.put("/:projectId", updateVideoProject);

export default router;
