import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ensureAudioWorker } from "./audioWorkerManager.js";

const normalizeToken = (value) => value.trim().normalize("NFC").toLocaleLowerCase().replace(/[\p{P}\p{S}]/gu, "");

export const projectSourceSignature = (project) => crypto.createHash("sha256")
  .update(JSON.stringify({ script: project.script, ...(project.videoType === "long" ? { videoType: "long" } : {}), images: (project.images || []).map((image) => image.storedFilename) }))
  .digest("hex");

function similarity(left, right) {
  const a = normalizeToken(left); const b = normalizeToken(right);
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (Math.abs(a.length - b.length) > 4) return 0;
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const current = new Array(b.length + 1); current[0] = i;
    for (let j = 1; j <= b.length; j += 1) current[j] = Math.min(current[j - 1] + 1, previous[j] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    previous = current;
  }
  return 1 - previous[b.length] / Math.max(a.length, b.length);
}

function createTranscriptWords(transcription) {
  if (transcription.words?.length) return transcription.words.filter((word) => Number.isFinite(word.start) && Number.isFinite(word.end) && word.end >= word.start);
  const approximate = [];
  for (const segment of transcription.segments || []) {
    const words = segment.text.trim().split(/\s+/u).filter(Boolean);
    words.forEach((text, index) => approximate.push({
      text,
      start: segment.start + ((segment.end - segment.start) * index) / Math.max(1, words.length),
      end: segment.start + ((segment.end - segment.start) * (index + 1)) / Math.max(1, words.length),
    }));
  }
  return approximate;
}

function alignScript(script, transcriptWords, duration) {
  const rawTokens = script.match(/\S+/gu) || [];
  const tokens = rawTokens.map((text) => ({ text, normalized: normalizeToken(text) })).filter((token) => token.normalized);
  const transcript = transcriptWords.filter((word) => normalizeToken(word.text));
  const n = tokens.length; const m = transcript.length;
  const anchors = new Map(); let exactMatches = 0;
  if (n && m && n * m <= 20_000_000) {
    const width = m + 1;
    const directions = new Uint8Array((n + 1) * width);
    let previous = new Uint32Array(width); let current = new Uint32Array(width);
    for (let j = 1; j <= m; j += 1) { previous[j] = j; directions[j] = 2; }
    for (let i = 1; i <= n; i += 1) {
      current[0] = i; directions[i * width] = 1;
      for (let j = 1; j <= m; j += 1) {
        const tokenSimilarity = similarity(tokens[i - 1].text, transcript[j - 1].text);
        const diag = previous[j - 1] + (tokenSimilarity >= 0.62 ? 0 : 1);
        const up = previous[j] + 1;
        const left = current[j - 1] + 1;
        const index = i * width + j;
        if (diag <= up && diag <= left) { current[j] = diag; directions[index] = 0; }
        else if (up <= left) { current[j] = up; directions[index] = 1; }
        else { current[j] = left; directions[index] = 2; }
      }
      [previous, current] = [current, previous];
    }
    let i = n; let j = m;
    while (i > 0 || j > 0) {
      const direction = directions[i * width + j];
      if (i > 0 && j > 0 && direction === 0) {
        const score = similarity(tokens[i - 1].text, transcript[j - 1].text);
        if (score >= 0.45) {
          anchors.set(i - 1, { start: transcript[j - 1].start, end: transcript[j - 1].end });
          if (score === 1) exactMatches += 1;
        }
        i -= 1; j -= 1;
      } else if (i > 0 && (j === 0 || direction === 1)) i -= 1;
      else if (j > 0) j -= 1;
      else break;
    }
  }

  const points = [{ index: -1, time: 0 }, ...[...anchors.entries()].map(([index, value]) => ({ index, time: (value.start + value.end) / 2 })), { index: n, time: duration }].sort((a, b) => a.index - b.index);
  const aligned = tokens.map((token, index) => {
    const exact = anchors.get(index);
    if (exact) return { ...token, start: Math.max(0, exact.start), end: Math.min(duration, Math.max(exact.start, exact.end)) };
    const rightIndex = points.findIndex((point) => point.index > index);
    const left = points[Math.max(0, rightIndex - 1)]; const right = points[rightIndex] || { index: n, time: duration };
    const ratio = (index - left.index) / Math.max(1, right.index - left.index);
    const center = left.time + (right.time - left.time) * ratio;
    const span = Math.max(0.08, duration / Math.max(1, n));
    return { ...token, start: Math.max(0, center - span / 2), end: Math.min(duration, center + span / 2) };
  });
  for (let index = 1; index < aligned.length; index += 1) {
    if (aligned[index].start < aligned[index - 1].start) aligned[index].start = aligned[index - 1].start;
    if (aligned[index].end < aligned[index].start) aligned[index].end = aligned[index].start;
  }
  const ratio = n ? exactMatches / n : 0;
  return { tokens: aligned, exactMatchRatio: ratio, method: anchors.size === n ? "word-aligned" : "approximate" };
}

function splitScriptIntoSentences(script, tokens) {
  const sentences = script.split(/(?<=[.!?।॥])\s+|\n+/u).map((part) => part.trim()).filter(Boolean);
  if (!sentences.length) return tokens.length ? [tokens.map((token) => token.text).join(" ")] : [];
  const chunks = []; let cursor = 0;
  for (const sentence of sentences) {
    const count = (sentence.match(/\S+/gu) || []).filter((token) => normalizeToken(token)).length;
    if (count) { chunks.push(tokens.slice(cursor, cursor + count)); cursor += count; }
  }
  if (cursor < tokens.length) {
    if (chunks.length) chunks[chunks.length - 1].push(...tokens.slice(cursor));
    else chunks.push(tokens.slice(cursor));
  }
  return chunks.filter((chunk) => chunk.length);
}

function partitionWords(sentences, targetCount) {
  const count = sentences.reduce((sum, sentence) => sum + sentence.length, 0);
  if (targetCount <= sentences.length) return sentences;
  const flat = sentences.flat();
  return Array.from({ length: targetCount }, (_, index) => flat.slice(Math.floor(index * count / targetCount), Math.floor((index + 1) * count / targetCount)));
}

function createCaptionCues(tokens, sceneStartFrame, sceneEndFrame, fps) {
  const cues = [];
  for (let i = 0; i < tokens.length; i += 6) {
    const group = tokens.slice(i, i + 6);
    if (!group.length) continue;
    const startFrame = Math.max(sceneStartFrame, Math.round(group[0].start * fps));
    const nextStart = tokens[i + 6] ? Math.round(tokens[i + 6].start * fps) : sceneEndFrame;
    const endFrame = Math.min(sceneEndFrame, Math.max(startFrame + 1, nextStart));
    cues.push({ fromFrame: startFrame - sceneStartFrame, toFrame: endFrame - sceneStartFrame, words: group.map((word) => word.text) });
  }
  return cues;
}

export function buildAutomaticScenes(project, transcription, { width = 1080, height = 1920, fps = 30 } = {}) {
  const duration = Number(transcription.duration);
  if (!Number.isFinite(duration) || duration <= 0) throw new Error("Speech recognition did not return a valid audio duration.");
  const totalFrames = Math.max(1, Math.ceil(duration * fps));
  const transcriptWords = createTranscriptWords(transcription);
  const aligned = alignScript(project.script, transcriptWords, duration);
  const sentences = splitScriptIntoSentences(project.script, aligned.tokens);
  const imageCount = project.images.length;
  const sceneCount = Math.max(imageCount, sentences.length, 1);
  if (sceneCount > totalFrames) throw new Error("The narration is too short to allocate at least one frame to every generated scene.");
  const tokenGroups = partitionWords(sentences, sceneCount);
  const boundaries = [0];
  for (let index = 1; index < sceneCount; index += 1) {
    const groupStart = tokenGroups[index]?.[0]?.start ?? (duration * index) / sceneCount;
    const frame = Math.round(groupStart * fps);
    boundaries.push(Math.min(totalFrames - (sceneCount - index), Math.max(boundaries[index - 1] + 1, frame)));
  }
  boundaries.push(totalFrames);
  const motions = ["slowZoomIn", "slowZoomOut", "panRight", "panLeft", "panUp", "panDown"];
  const transitionKinds = ["fade", "none", "slideLeft", "none", "slideRight"];
  const scenes = Array.from({ length: sceneCount }, (_, index) => {
    const startFrame = boundaries[index]; const endFrame = boundaries[index + 1];
    const words = tokenGroups[index] || [];
    const image = project.images[Math.min(imageCount - 1, Math.floor(index * imageCount / sceneCount))];
    return {
      id: crypto.randomUUID(),
      image,
      startFrame,
      endFrame,
      durationInFrames: endFrame - startFrame,
      duration: (endFrame - startFrame) / fps,
      subtitle: words.map((word) => word.text).join(" "),
      captionCues: createCaptionCues(words, startFrame, endFrame, fps),
      animation: motions[index % motions.length],
      transition: transitionKinds[index % transitionKinds.length],
      imageSettings: { fit: "cover", horizontal: 50, vertical: 50, zoom: 1, brightness: 1, saturation: 1.2 },
    };
  });
  const warnings = [];
  if (aligned.method !== "word-aligned" || aligned.exactMatchRatio < 0.45) warnings.push("Script-to-speech alignment is approximate. Review subtitle timing before publishing.");
  if (!transcription.words?.length) warnings.push("The speech worker did not return word timestamps; timing was estimated from recognized speech segments.");
  return {
    width, height, fps, durationInFrames: totalFrames, duration,
    sourceSignature: projectSourceSignature(project),
    language: transcription.language || "unknown",
    languageProbability: transcription.languageProbability ?? null,
    alignment: { method: aligned.method, exactMatchRatio: aligned.exactMatchRatio, warnings },
    scenes,
    generatedAt: new Date().toISOString(),
  };
}

export async function analyzeAndGenerate(project) {
  await ensureAudioWorker();
  const workerUrl = process.env.AUDIO_WORKER_URL || "http://127.0.0.1:8765";
  const audioPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../storage/audio", project.audio.storedFilename);
  const response = await fetch(`${workerUrl}/transcribe`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ audioPath }),
    signal: AbortSignal.timeout(60 * 60 * 1000),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || `Speech analysis failed (${response.status}).`);
  const dimensions = project.videoType === "long" ? { width: 1920, height: 1080 } : { width: 1080, height: 1920 };
  return buildAutomaticScenes(project, result, dimensions);
}
