import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const workerScript = path.join(serverRoot, "audio-worker", "worker.py");
const configuredUrl = process.env.AUDIO_WORKER_URL || "http://127.0.0.1:8765";
let childProcess = null;
let lastStartError = "";

async function isHealthy() {
  try {
    const response = await fetch(`${configuredUrl}/health`, { signal: AbortSignal.timeout(800) });
    if (!response.ok) return false;
    const result = await response.json();
    return result.ready === true;
  } catch {
    return false;
  }
}

function isLoopback(url) {
  return ["127.0.0.1", "localhost", "::1"].includes(url.hostname);
}

async function launchWorker() {
  if (childProcess || process.env.AUDIO_WORKER_AUTOSTART === "false") return false;
  const url = new URL(configuredUrl);
  if (!isLoopback(url)) return false;

  const virtualenvPython = path.join(serverRoot, "audio-worker", ".venv", "bin", "python3");
  let python = process.env.PYTHON_BIN || "python3";
  try { await fs.access(virtualenvPython); python = virtualenvPython; } catch { /* Use the configured system Python. */ }

  lastStartError = "";
  childProcess = spawn(python, [workerScript], {
    cwd: serverRoot,
    env: { ...process.env, AUDIO_WORKER_PORT: url.port || "8765" },
    stdio: ["ignore", "inherit", "inherit"],
    windowsHide: true,
  });
  childProcess.once("error", (error) => {
    lastStartError = `Could not start Python worker (${error.message}).`;
    childProcess = null;
  });
  childProcess.once("exit", (code, signal) => {
    if (code !== 0 && !lastStartError) lastStartError = `Python worker exited (${signal || code}). Check the Faster-Whisper installation.`;
    childProcess = null;
  });
  console.log(`Starting local Faster-Whisper worker with ${python}`);
  return true;
}

export async function ensureAudioWorker() {
  if (await isHealthy()) return true;
  const url = new URL(configuredUrl);
  if (process.env.AUDIO_WORKER_AUTOSTART === "false" || !isLoopback(url)) {
    throw new Error(`Faster-Whisper worker is not responding at ${configuredUrl}. Start the worker separately or configure AUDIO_WORKER_URL.`);
  }
  await launchWorker();
  const deadline = Date.now() + 8000;
  while (Date.now() < deadline) {
    if (await isHealthy()) return true;
    if (!childProcess && lastStartError) break;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  if (lastStartError) throw new Error(`Could not start the local Faster-Whisper worker: ${lastStartError} Install the dependencies from server/audio-worker/requirements.txt in audio-worker/.venv.`);
  throw new Error(`Faster-Whisper worker is not responding at ${configuredUrl}. Install the dependencies from server/audio-worker/requirements.txt, then retry.`);
}

process.once("exit", () => {
  if (childProcess && !childProcess.killed) childProcess.kill("SIGTERM");
});
