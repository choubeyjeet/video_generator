import multer from "multer";
import path from "node:path";
import crypto from "node:crypto";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
export const storageRoot = path.resolve(here, "../storage");
export const audioDirectory = path.join(storageRoot, "audio");
export const imageDirectory = path.join(storageRoot, "images");
export const videoDirectory = path.join(storageRoot, "videos");
for (const directory of [audioDirectory, imageDirectory, videoDirectory]) fs.mkdirSync(directory, { recursive: true });

const audioTypes = new Map([[".mp3", ["audio/mpeg", "audio/mp3"]], [".wav", ["audio/wav", "audio/x-wav"]], [".m4a", ["audio/mp4", "audio/x-m4a"]]]);
const imageTypes = new Map([[".jpg", ["image/jpeg"]], [".jpeg", ["image/jpeg"]], [".png", ["image/png"]], [".webp", ["image/webp"]]]);
const videoTypes = new Map([[".mp4", ["video/mp4"]], [".mov", ["video/quicktime"]], [".webm", ["video/webm"]]]);

const diskStorage = multer.diskStorage({
  destination(req, file, callback) { callback(null, ["audio", "music"].includes(file.fieldname) ? audioDirectory : file.fieldname === "videos" ? videoDirectory : imageDirectory); },
  filename(req, file, callback) {
    const extension = path.extname(file.originalname).toLowerCase();
    callback(null, `${crypto.randomUUID()}${extension}`);
  },
});

function fileFilter(req, file, callback) {
  const extension = path.extname(file.originalname).toLowerCase();
  const allowedTypes = ["audio", "music"].includes(file.fieldname) ? audioTypes : ["images", "thumbnail"].includes(file.fieldname) ? imageTypes : file.fieldname === "videos" ? videoTypes : null;
  if (!allowedTypes || !allowedTypes.has(extension) || !allowedTypes.get(extension).includes(file.mimetype.toLowerCase())) {
    return callback(new multer.MulterError("LIMIT_UNEXPECTED_FILE", file.fieldname));
  }
  callback(null, true);
}

export const uploadAssets = multer({
  storage: diskStorage,
  fileFilter,
  limits: { fileSize: 50 * 1024 * 1024, files: 64, fields: 30, fieldSize: 100 * 1024 },
}).fields([{ name: "audio", maxCount: 1 }, { name: "music", maxCount: 1 }, { name: "images", maxCount: 30 }, { name: "videos", maxCount: 30 }, { name: "thumbnail", maxCount: 1 }]);

function libraryUploader(kind) {
  const allowedTypes = kind === "sound" ? audioTypes : imageTypes;
  const destination = kind === "sound" ? audioDirectory : imageDirectory;
  return multer({
    storage: multer.diskStorage({
      destination(_req, _file, callback) { callback(null, destination); },
      filename(_req, file, callback) { callback(null, `${crypto.randomUUID()}${path.extname(file.originalname).toLowerCase()}`); },
    }),
    fileFilter(_req, file, callback) {
      const extension = path.extname(file.originalname).toLowerCase();
      if (!allowedTypes.has(extension) || !allowedTypes.get(extension).includes(file.mimetype.toLowerCase())) return callback(new multer.MulterError("LIMIT_UNEXPECTED_FILE", "file"));
      callback(null, true);
    },
    limits: { fileSize: kind === "sound" ? 50 * 1024 * 1024 : 20 * 1024 * 1024, files: 1, fields: 2, fieldSize: 100 * 1024 },
  }).single("file");
}

export const uploadLibrarySound = libraryUploader("sound");
export const uploadLibraryImage = libraryUploader("image");
