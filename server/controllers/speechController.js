import { SarvamAIClient } from "sarvamai";

const MAX_TEXT_CHARACTERS = 10_000;
const MAX_CHUNK_CHARACTERS = 2_400;
const DEFAULT_SPEAKER = "mani_hi_devotional";
const VALID_SPEAKERS = new Set([
  "mani_hi_devotional", "ishita_hi_devotional", "shubh_hi_devotional",
  "nachiket_hi_devotional", "ratan_hi_devotional",
]);

const speechAccountConfig = (index) => {
  const suffix = index === 1 ? "" : String(index);
  return { id: String(index), apiKey: process.env[`SARVAM_API_KEY${suffix}`] };
};

const configuredSpeechAccountIndexes = () => {
  const indexes = new Set([1]);
  for (const key of Object.keys(process.env)) {
    const match = key.match(/^SARVAM_API_KEY(\d+)$/);
    if (match) indexes.add(Number(match[1]));
  }
  return [...indexes].filter((index) => Number.isSafeInteger(index) && index > 0 && index <= 9999).sort((a, b) => a - b);
};

export const getSarvamSpeechAccounts = (_req, res) => {
  const accounts = configuredSpeechAccountIndexes().map(speechAccountConfig).filter((account) => account.apiKey).map(({ id, apiKey }) => ({ id, label: `Account ${id}`, accountHint: `${apiKey.slice(0, 3)}…${apiKey.slice(-3)}` }));
  return res.json({ success: true, data: accounts });
};

function splitText(text) {
  const chars = Array.from(text.trim());
  const parts = [];
  let cursor = 0;
  while (cursor < chars.length) {
    let end = Math.min(cursor + MAX_CHUNK_CHARACTERS, chars.length);
    if (end < chars.length) {
      const boundary = Math.max(cursor + Math.floor(MAX_CHUNK_CHARACTERS * 0.55), end - 300);
      for (let index = end - 1; index >= boundary; index -= 1) {
        if (/[.!?।॥\n]/u.test(chars[index])) { end = index + 1; break; }
      }
      if (end === Math.min(cursor + MAX_CHUNK_CHARACTERS, chars.length)) {
        for (let index = end - 1; index >= boundary; index -= 1) {
          if (/\s/u.test(chars[index])) { end = index; break; }
        }
      }
    }
    const part = chars.slice(cursor, end).join("").trim();
    if (part) parts.push(part);
    cursor = end;
  }
  return parts;
}

function parseWav(wav) {
  if (wav.toString("ascii", 0, 4) !== "RIFF" || wav.toString("ascii", 8, 12) !== "WAVE") throw new Error("Sarvam returned audio in an unsupported format.");
  let format = null;
  const data = [];
  for (let offset = 12; offset + 8 <= wav.length;) {
    const id = wav.toString("ascii", offset, offset + 4);
    const length = wav.readUInt32LE(offset + 4);
    const start = offset + 8;
    const end = start + length;
    if (end > wav.length) throw new Error("Sarvam returned an incomplete audio file.");
    if (id === "fmt ") format = wav.subarray(start, end);
    if (id === "data") data.push(wav.subarray(start, end));
    offset = end + (length % 2);
  }
  if (!format || !data.length) throw new Error("Sarvam returned an incomplete WAV file.");
  return { format, data: Buffer.concat(data) };
}

function joinWavFiles(wavFiles) {
  const parsed = wavFiles.map(parseWav);
  const format = parsed[0].format;
  if (parsed.some((part) => !part.format.equals(format))) throw new Error("Generated audio sections used incompatible WAV formats.");
  const audio = Buffer.concat(parsed.map((part) => part.data));
  const padding = audio.length % 2;
  const fmtPadding = format.length % 2;
  const file = Buffer.alloc(12 + 8 + format.length + fmtPadding + 8 + audio.length + padding);
  file.write("RIFF", 0);
  file.writeUInt32LE(file.length - 8, 4);
  file.write("WAVE", 8);
  file.write("fmt ", 12);
  file.writeUInt32LE(format.length, 16);
  format.copy(file, 20);
  let offset = 20 + format.length + fmtPadding;
  file.write("data", offset);
  file.writeUInt32LE(audio.length, offset + 4);
  audio.copy(file, offset + 8);
  return file;
}

export const generateSarvamSpeech = async (req, res) => {
  const accountIndex = String(req.body?.accountIndex || "1");
  if (!/^[1-9]\d{0,3}$/.test(accountIndex)) return res.status(400).json({ success: false, message: "Choose a configured Sarvam account." });
  const apiKey = speechAccountConfig(Number(accountIndex)).apiKey;
  if (!apiKey) return res.status(503).json({ success: false, message: `Sarvam Account ${accountIndex} is not configured. Add SARVAM_API_KEY${accountIndex === "1" ? "" : accountIndex} to server/.env, then restart the server.` });

  const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
  const speaker = typeof req.body?.speaker === "string" ? req.body.speaker : DEFAULT_SPEAKER;
  const pace = Number(req.body?.pace ?? 1.7);
  const pitch = Number(req.body?.pitch ?? 0.4);
  if (!text) return res.status(400).json({ success: false, message: "Enter a video script before generating narration." });
  if (Array.from(text).length > MAX_TEXT_CHARACTERS) return res.status(400).json({ success: false, message: `The script can contain up to ${MAX_TEXT_CHARACTERS.toLocaleString()} characters for speech generation.` });
  if (!VALID_SPEAKERS.has(speaker)) return res.status(400).json({ success: false, message: "Choose a supported Hindi devotional voice." });
  if (!Number.isFinite(pace) || pace < 0.5 || pace > 2) return res.status(400).json({ success: false, message: "Pace must be between 0.5 and 2." });
  if (!Number.isFinite(pitch) || pitch < -0.5 || pitch > 0.5) return res.status(400).json({ success: false, message: "Pitch must be between -0.5 and 0.5." });

  try {
    const client = new SarvamAIClient({ apiSubscriptionKey: apiKey, timeoutInSeconds: 180 });
    const chunks = splitText(text);
    const wavFiles = [];
    for (const chunk of chunks) {
      const response = await client.textToSpeech.convert({
        text: chunk,
        language_code: "hi-IN",
        speaker,
        model: "bulbul:v4-flash",
        pace,
        pitch,
        speech_sample_rate: 44100,
      });
      if (!response.audios?.[0]) throw new Error("Sarvam returned no speech audio.");
      wavFiles.push(Buffer.from(response.audios[0], "base64"));
    }
    const wav = wavFiles.length === 1 ? wavFiles[0] : joinWavFiles(wavFiles);
    res.set({ "Content-Type": "audio/wav", "Content-Length": wav.length, "Cache-Control": "no-store" });
    return res.send(wav);
  } catch (error) {
    const rawStatus = error.statusCode || error.status || error.response?.status;
    const quotaExhausted = rawStatus === 402;
    const status = rawStatus === 429 ? 429 : 502;
    console.error("Sarvam speech generation failed:", error.message);
    return res.status(status).json({ success: false, code: quotaExhausted ? "insufficient_credits" : undefined, message: quotaExhausted ? "Sarvam reported that this account has no credits remaining (HTTP 402)." : rawStatus === 429 ? "Sarvam is receiving too many requests. Please wait and try again." : rawStatus === 403 ? "Sarvam rejected the API key. Check SARVAM_API_KEY in server/.env." : "Sarvam could not generate narration. Check the script and try again." });
  }
};
