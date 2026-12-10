import express from "express";
import { closeActiveSession, getBrowserTestStatus, startBrowserTest, stopBrowserTest } from "../services/browserTestService.js";
import { rateLimit } from "../middleware/rateLimit.js";

const router = express.Router();

router.use((req, res, next) => {
  const remoteAddress = req.socket.remoteAddress || "";
  if (["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(remoteAddress)) return next();
  return res.status(403).json({ success: false, message: "The Playwright link tester is available only from this computer." });
});

function normalizeHttpUrl(value) {
  if (typeof value !== "string" || value.length > 2048) throw new Error("Enter a valid HTTP or HTTPS link.");
  let url;
  try { url = new URL(value.trim()); } catch { throw new Error("Enter a valid HTTP or HTTPS link."); }
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) throw new Error("Use an HTTP or HTTPS link without embedded credentials.");
  return url.toString();
}

router.get("/status", async (_req, res) => {
  return res.json({ success: true, data: await getBrowserTestStatus() });
});

router.post("/start", rateLimit({ windowMs: 5 * 60 * 1000, max: 10, keyPrefix: "browser-tests", message: "Browser test start limit reached. Wait a few minutes before starting another run." }), async (req, res) => {
  let url;
  try { url = normalizeHttpUrl(req.body?.url); } catch (error) { return res.status(400).json({ success: false, message: error.message }); }
  const durationSeconds = Number(req.body?.durationSeconds);
  if (!Number.isInteger(durationSeconds) || durationSeconds < 5 || durationSeconds > 1800) return res.status(400).json({ success: false, message: "Choose a duration from 5 seconds to 30 minutes." });
  const repeatCount = Number(req.body?.repeatCount ?? 1);
  if (!Number.isInteger(repeatCount) || repeatCount < 1 || repeatCount > 1000) return res.status(400).json({ success: false, message: "Choose between 1 and 1,000 runs." });
  try {
    const session = await startBrowserTest({ url, durationSeconds, repeatCount });
    return res.status(201).json({ success: true, data: session });
  } catch (error) {
    console.error("Playwright link test failed:", error.message);
    const missingBrowser = /executable doesn't exist|browserType\.launch/i.test(error.message);
    return res.status(503).json({ success: false, message: missingBrowser ? "Playwright Chromium is not installed. Run `npx playwright install chromium` from the server folder." : error.message || "Could not start the Playwright browser." });
  }
});

router.post("/stop", async (_req, res) => {
  await stopBrowserTest();
  return res.json({ success: true, data: { active: false } });
});

export default router;
