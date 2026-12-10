import multer from "multer";
import path from "node:path";
import crypto from "node:crypto";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
export const youtubeVideoDirectory = path.resolve(here, "../storage/youtube/uploads");
fs.mkdirSync(youtubeVideoDirectory, { recursive: true });

const allowedTypes = new Map([
  [".mp4", ["video/mp4"]],
  [".mov", ["video/quicktime"]],
  [".webm", ["video/webm"]],
]);
const allowedThumbnailTypes = new Map([
  [".jpg", ["image/jpeg"]],
  [".jpeg", ["image/jpeg"]],
  [".png", ["image/png"]],
]);

const storage = multer.diskStorage({
  destination: youtubeVideoDirectory,
  filename(req, file, callback) {
    callback(null, `${crypto.randomUUID()}${path.extname(file.originalname).toLowerCase()}`);
  },
});

const fileFilter = (req, file, callback) => {
  const extension = path.extname(file.originalname).toLowerCase();
  const allowed = file.fieldname === "thumbnail" ? allowedThumbnailTypes : allowedTypes;
  if (!allowed.has(extension) || !allowed.get(extension).includes(file.mimetype.toLowerCase())) {
    return callback(new multer.MulterError("LIMIT_UNEXPECTED_FILE", file.fieldname));
  }
  callback(null, true);
};

export const uploadYoutubeVideoFile = multer({
  storage,
  fileFilter,
  limits: { fileSize: 2 * 1024 * 1024 * 1024, files: 2, fields: 8, fieldSize: 200 * 1024 },
}).fields([{ name: "video", maxCount: 1 }, { name: "thumbnail", maxCount: 1 }]);

export const uploadYoutubeThumbnail = multer({
  storage,
  fileFilter,
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 8, fieldSize: 200 * 1024 },
}).single("thumbnail");
