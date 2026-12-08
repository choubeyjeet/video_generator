import multer from "multer";
import path from "node:path";
import crypto from "node:crypto";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
export const storageRoot = path.resolve(here, "../storage");
export const audioDirectory = path.join(storageRoot, "audio");
export const imageDirectory = path.join(storageRoot, "images");
for (const directory of [audioDirectory, imageDirectory]) fs.mkdirSync(directory, { recursive: true });

const audioTypes = new Map([[".mp3", ["audio/mpeg", "audio/mp3"]], [".wav", ["audio/wav", "audio/x-wav"]], [".m4a", ["audio/mp4", "audio/x-m4a"]]]);
const imageTypes = new Map([[".jpg", ["image/jpeg"]], [".jpeg", ["image/jpeg"]], [".png", ["image/png"]], [".webp", ["image/webp"]]]);

const diskStorage = multer.diskStorage({
  destination(req, file, callback) { callback(null, file.fieldname === "audio" ? audioDirectory : imageDirectory); },
  filename(req, file, callback) {
    const extension = path.extname(file.originalname).toLowerCase();
    callback(null, `${crypto.randomUUID()}${extension}`);
  },
});

function fileFilter(req, file, callback) {
  const extension = path.extname(file.originalname).toLowerCase();
  const allowedTypes = file.fieldname === "audio" ? audioTypes : ["images", "thumbnail"].includes(file.fieldname) ? imageTypes : null;
  if (!allowedTypes || !allowedTypes.has(extension) || !allowedTypes.get(extension).includes(file.mimetype.toLowerCase())) {
    return callback(new multer.MulterError("LIMIT_UNEXPECTED_FILE", file.fieldname));
  }
  callback(null, true);
}

export const uploadAssets = multer({
  storage: diskStorage,
  fileFilter,
  limits: { fileSize: 50 * 1024 * 1024, files: 32, fields: 5, fieldSize: 100 * 1024 },
}).fields([{ name: "audio", maxCount: 1 }, { name: "images", maxCount: 30 }, { name: "thumbnail", maxCount: 1 }]);
