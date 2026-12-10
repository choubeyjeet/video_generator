import fs from "node:fs/promises";
import { deleteLibraryAsset, findAvailableSound, getLibraryImage, getMediaLibrary, saveLibraryAsset } from "../services/mediaLibraryStore.js";

export const listMediaLibrary = async (_req, res) => {
  try { return res.json({ success: true, data: await getMediaLibrary() }); }
  catch (error) { console.error("Media library load failed:", error); return res.status(500).json({ success: false, message: "Could not load the media library." }); }
};

async function addAsset(kind, req, res) {
  if (!req.file) return res.status(400).json({ success: false, message: "Choose a file to upload." });
  try {
    const asset = await saveLibraryAsset(kind, req.file, req.body.name, req.body.tags);
    return res.status(201).json({ success: true, data: asset });
  } catch (error) {
    await fs.unlink(req.file.path).catch(() => {});
    return res.status(400).json({ success: false, message: error.message || "Could not save this library item." });
  }
}

export const uploadLibrarySoundAsset = (req, res) => addAsset("sound", req, res);
export const uploadLibraryImageAsset = (req, res) => addAsset("image", req, res);

export const deleteLibrarySoundAsset = async (req, res) => {
  try {
    const removed = await deleteLibraryAsset("sound", req.params.assetId);
    return removed ? res.json({ success: true, data: { id: req.params.assetId } }) : res.status(404).json({ success: false, message: "Sound not found." });
  } catch (error) { console.error("Sound removal failed:", error); return res.status(500).json({ success: false, message: "Could not remove this sound." }); }
};

export const deleteLibraryImageAsset = async (req, res) => {
  try {
    const removed = await deleteLibraryAsset("image", req.params.assetId);
    return removed ? res.json({ success: true, data: { id: req.params.assetId } }) : res.status(404).json({ success: false, message: "Image not found." });
  } catch (error) { console.error("Image removal failed:", error); return res.status(500).json({ success: false, message: "Could not remove this image." }); }
};

export const serveLibraryImage = async (req, res) => {
  try {
    const image = await getLibraryImage(req.params.assetId);
    if (!image) return res.status(404).json({ success: false, message: "Image not found." });
    return res.sendFile(image.path, { headers: { "Cache-Control": "public, max-age=86400" } }, (error) => {
      if (error && !res.headersSent) res.status(error.statusCode || 500).json({ success: false, message: "Could not load this image." });
    });
  } catch (error) { console.error("Library image load failed:", error); return res.status(500).json({ success: false, message: "Could not load this image." }); }
};

export const serveLibrarySound = async (req, res) => {
  try {
    const sound = await findAvailableSound(req.params.soundId);
    if (!sound || sound.builtin) return res.status(404).json({ success: false, message: "Sound not found." });
    return res.sendFile(sound.path, { headers: { "Cache-Control": "public, max-age=86400" } }, (error) => {
      if (error && !res.headersSent) res.status(error.statusCode || 500).json({ success: false, message: "Could not load this sound." });
    });
  } catch (error) { console.error("Library sound load failed:", error); return res.status(500).json({ success: false, message: "Could not load this sound." }); }
};
