import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { storageRoot } from "../middleware/uploadMiddleware.js";
import { soundLibrary, getSoundAsset } from "./soundLibrary.js";

const libraryPath = path.join(storageRoot, "media-library.json");
const audioDirectory = path.join(storageRoot, "audio");
const imageDirectory = path.join(storageRoot, "images");
const cleanTags = (tags) => [...new Set((Array.isArray(tags) ? tags : []).map((tag) => String(tag).trim().toLowerCase()).filter(Boolean))].slice(0, 20);
const read = async () => {
  try {
    const library = JSON.parse(await fs.readFile(libraryPath, "utf8"));
    return { sounds: Array.isArray(library.sounds) ? library.sounds : [], images: Array.isArray(library.images) ? library.images : [], hiddenBuiltinSounds: Array.isArray(library.hiddenBuiltinSounds) ? library.hiddenBuiltinSounds : [] };
  } catch (error) { if (error.code === "ENOENT") return { sounds: [], images: [], hiddenBuiltinSounds: [] }; throw error; }
};
const write = async (library) => {
  const temporary = `${libraryPath}.${process.pid}.${crypto.randomUUID()}.tmp`;
  await fs.writeFile(temporary, JSON.stringify(library, null, 2), "utf8");
  await fs.rename(temporary, libraryPath);
};

export async function getMediaLibrary() {
  const library = await read();
  return {
    sounds: [
      ...soundLibrary.filter((sound) => !library.hiddenBuiltinSounds.includes(sound.id)).map((sound) => ({ ...sound, builtin: true, url: `/api/videos/sounds/${sound.id}` })),
      ...library.sounds.map((sound) => ({ ...sound, category: "Your uploads", builtin: false, url: `/api/videos/sounds/${sound.id}` })),
    ],
    images: library.images.map((image) => ({ ...image, url: `/api/videos/library/images/${image.id}` })),
  };
}

export async function saveLibraryAsset(type, file, name, tags) {
  const trimmedName = String(name || file.originalname || "").trim().slice(0, 120);
  if (!trimmedName) throw new Error("Enter a name for this library asset.");
  const normalizedTags = cleanTags(typeof tags === "string" ? tags.split(",") : tags);
  if (normalizedTags.some((tag) => tag.length > 30)) throw new Error("Tags must be 30 characters or fewer.");
  const library = await read();
  const record = {
    id: crypto.randomUUID(), name: trimmedName, tags: normalizedTags,
    filename: file.originalname, storedFilename: path.basename(file.filename),
    mimeType: file.mimetype, size: file.size, createdAt: new Date().toISOString(),
  };
  if (type === "sound") library.sounds.push(record);
  else library.images.push(record);
  await write(library);
  return { ...record, url: type === "sound" ? `/api/videos/sounds/${record.id}` : `/api/videos/library/images/${record.id}` };
}

export async function getLibrarySound(id) {
  const library = await read();
  const record = library.sounds.find((sound) => sound.id === id);
  return record ? { ...record, path: path.join(audioDirectory, path.basename(record.storedFilename)), builtin: false } : null;
}

export async function getLibraryImage(id) {
  const library = await read();
  const record = library.images.find((image) => image.id === id);
  return record ? { ...record, path: path.join(imageDirectory, path.basename(record.storedFilename)) } : null;
}

export async function findAvailableSound(id) {
  const library = await getMediaLibrary();
  const sound = library.sounds.find((item) => item.id === id);
  if (!sound) return null;
  if (sound.builtin) return { ...sound, asset: getSoundAsset(id), builtin: true };
  const custom = await getLibrarySound(id);
  return custom ? { ...sound, ...custom, builtin: false } : null;
}

export async function findAvailableImage(id) {
  const libraryImage = await getLibraryImage(id);
  return libraryImage ? { ...libraryImage, path: libraryImage.path } : null;
}

export async function deleteLibraryAsset(type, id) {
  const library = await read();
  if (type === "sound" && soundLibrary.some((sound) => sound.id === id)) {
    if (!library.hiddenBuiltinSounds.includes(id)) library.hiddenBuiltinSounds.push(id);
    await write(library);
    return true;
  }
  const key = type === "sound" ? "sounds" : "images";
  const index = library[key].findIndex((asset) => asset.id === id);
  if (index < 0) return false;
  const [asset] = library[key].splice(index, 1);
  await write(library);
  const directory = type === "sound" ? audioDirectory : imageDirectory;
  await fs.unlink(path.join(directory, path.basename(asset.storedFilename))).catch(() => {});
  return true;
}
