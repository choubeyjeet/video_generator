import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { imageDirectory } from "../middleware/uploadMiddleware.js";
import { saveLibraryAsset } from "../services/mediaLibraryStore.js";

const MODEL = "@cf/black-forest-labs/flux-1-schnell";
const MAX_PROMPT_LENGTH = 2048;

const safeName = (value, fallback) => String(value || fallback).trim().replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-").slice(0, 100) || fallback;

const accountConfig = (index) => {
  const suffix = index === 1 ? "" : String(index);
  return { id: String(index), accountId: process.env[`CLOUDFLARE_ACCOUNT_ID${suffix}`], apiToken: process.env[`CLOUDFLARE_API_TOKEN${suffix}`] };
};

const configuredAccountIndexes = () => {
  const indexes = new Set([1]);
  for (const key of Object.keys(process.env)) {
    const match = key.match(/^CLOUDFLARE_ACCOUNT_ID(\d+)$/);
    if (match) indexes.add(Number(match[1]));
  }
  return [...indexes].filter((index) => Number.isSafeInteger(index) && index > 0 && index <= 9999).sort((left, right) => left - right);
};

export const getCloudflareImageAccounts = (_req, res) => {
  const accounts = configuredAccountIndexes().map(accountConfig).filter((account) => account.accountId && account.apiToken).map(({ id, accountId }) => ({ id, label: `Account ${id}`, accountHint: `${accountId.slice(0, 4)}…${accountId.slice(-4)}` }));
  return res.json({ success: true, data: accounts });
};

export const getCloudflareUsage = async (_req, res) => {
  const accounts = configuredAccountIndexes().map(accountConfig).filter((account) => account.accountId && account.apiToken);
  const data = await Promise.all(accounts.map(async ({ id, accountId, apiToken }) => {
    try {
      const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${accountId}/billable-usage`, {
        headers: { Authorization: `Bearer ${apiToken}` }, signal: AbortSignal.timeout(15_000),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || result.success === false) {
        const message = response.status === 403 ? "Token needs Billing Read permission." : (result.errors || []).map((error) => error.message).filter(Boolean).join(", ") || `Cloudflare returned ${response.status}.`;
        return { id, label: `Account ${id}`, ok: false, message };
      }
      const records = result.result?.billableUsage || result.result?.usage || result.result || [];
      const rows = Array.isArray(records) ? records : [];
      const aiRows = rows.filter((row) => /workers.?ai|ai inference/i.test(`${row.serviceName || ""} ${row.service || ""} ${row.productName || ""}`));
      return { id, label: `Account ${id}`, ok: true, records: aiRows.map((row) => ({ service: row.serviceName || row.service || row.productName || "Workers AI", quantity: row.consumed || row.quantity || row.usage || null, unit: row.pricingUnit || row.unit || "", cost: row.billableCost ?? row.cost ?? row.amount ?? null })) };
    } catch (error) {
      return { id, label: `Account ${id}`, ok: false, message: error.name === "TimeoutError" ? "Cloudflare usage request timed out." : "Could not reach Cloudflare usage API." };
    }
  }));
  return res.json({ success: true, data });
};

export const generateCloudflareLibraryImage = async (req, res) => {
  const accountIndex = String(req.body?.accountIndex || "1");
  if (!/^[1-9]\d{0,3}$/.test(accountIndex)) return res.status(400).json({ success: false, message: "Choose a configured Cloudflare account." });
  const account = accountConfig(Number(accountIndex));
  const { accountId, apiToken } = account;
  if (!accountId || !apiToken) return res.status(503).json({ success: false, message: `Cloudflare Account ${accountIndex} is not configured. Add its account ID and API token to server/.env, then restart the server.` });

  const prompt = typeof req.body?.prompt === "string" ? req.body.prompt.trim() : "";
  const name = safeName(req.body?.name, "Generated image");
  const tags = Array.isArray(req.body?.tags) ? req.body.tags : [];
  if (!prompt) return res.status(400).json({ success: false, message: "Each spreadsheet row needs an image prompt." });
  if (prompt.length > MAX_PROMPT_LENGTH) return res.status(400).json({ success: false, message: `Image prompts must be ${MAX_PROMPT_LENGTH} characters or fewer.` });

  const storedFilename = `${crypto.randomUUID()}.jpg`;
  const destination = path.join(imageDirectory, storedFilename);
  try {
    const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${MODEL}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ prompt, steps: 4 }),
      signal: AbortSignal.timeout(120_000),
    });
    let image;
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      const message = error.errors?.map((item) => item.message).filter(Boolean).join(", ");
      return res.status(response.status === 429 ? 429 : 502).json({ success: false, message: message || "Cloudflare image generation failed." });
    }
    if (response.headers.get("content-type")?.includes("image/")) image = Buffer.from(await response.arrayBuffer());
    else {
      const data = await response.json().catch(() => ({}));
      if (data.success === false) return res.status(502).json({ success: false, message: data.errors?.map((item) => item.message).filter(Boolean).join(", ") || "Cloudflare image generation failed." });
      if (typeof data.result?.image !== "string") return res.status(502).json({ success: false, message: "Cloudflare did not return an image." });
      image = Buffer.from(data.result.image, "base64");
    }
    if (!image.length || image.length > 20 * 1024 * 1024 || image[0] !== 0xff || image[1] !== 0xd8) return res.status(502).json({ success: false, message: "Cloudflare returned an invalid or oversized JPEG image." });

    await fs.writeFile(destination, image, { flag: "wx" });
    const asset = await saveLibraryAsset("image", {
      originalname: `${name}.jpg`, filename: storedFilename, mimetype: "image/jpeg", size: image.length,
    }, name, [...new Set(["cloudflare", "ai-generated", ...tags])]);
    return res.status(201).json({ success: true, data: asset });
  } catch (error) {
    await fs.unlink(destination).catch(() => {});
    console.error("Cloudflare image generation failed:", error.message);
    const message = error.name === "TimeoutError" || error.name === "AbortError" ? "Cloudflare image generation timed out. Try again." : "Could not generate an image with Cloudflare.";
    return res.status(502).json({ success: false, message });
  }
};
