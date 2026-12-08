import json
import logging
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from faster_whisper import WhisperModel

SERVER_DIR = Path(__file__).resolve().parents[1]
AUDIO_DIR = (SERVER_DIR / "storage" / "audio").resolve()
MODEL_NAME = os.getenv("WHISPER_MODEL", "small")
DEVICE = os.getenv("WHISPER_DEVICE", "cpu")
COMPUTE_TYPE = os.getenv("WHISPER_COMPUTE_TYPE", "int8")
PORT = int(os.getenv("AUDIO_WORKER_PORT", "8765"))
MODEL = None

logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO"))
logger = logging.getLogger("audio-worker")


def load_model():
    global MODEL
    if MODEL is None:
        logger.info("Loading Faster-Whisper model %s (%s/%s)", MODEL_NAME, DEVICE, COMPUTE_TYPE)
        MODEL = WhisperModel(MODEL_NAME, device=DEVICE, compute_type=COMPUTE_TYPE)
    return MODEL


class Handler(BaseHTTPRequestHandler):
    def _respond(self, status, body):
        payload = json.dumps(body, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def do_GET(self):
        if self.path != "/health":
            return self._respond(404, {"error": "Not found"})
        return self._respond(200, {"ready": True, "model": MODEL_NAME, "device": DEVICE})

    def do_POST(self):
        if self.path != "/transcribe":
            return self._respond(404, {"error": "Not found"})
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length <= 0 or length > 16 * 1024:
                return self._respond(400, {"error": "Invalid request size"})
            request = json.loads(self.rfile.read(length))
            audio_path = Path(request.get("audioPath", "")).resolve()
            if AUDIO_DIR not in audio_path.parents or not audio_path.is_file():
                return self._respond(400, {"error": "Audio file is outside the permitted storage directory"})

            model = load_model()
            segments, info = model.transcribe(
                str(audio_path),
                word_timestamps=True,
                vad_filter=True,
                condition_on_previous_text=False,
            )
            output_segments = []
            output_words = []
            for segment in segments:
                output_segments.append({"start": segment.start, "end": segment.end, "text": segment.text})
                if segment.words:
                    for word in segment.words:
                        output_words.append({"text": word.word, "start": word.start, "end": word.end})
            return self._respond(200, {
                "language": info.language,
                "languageProbability": info.language_probability,
                "duration": info.duration,
                "segments": output_segments,
                "words": output_words,
            })
        except Exception as error:
            logger.exception("Transcription failed")
            return self._respond(500, {"error": str(error)[:500] or "Transcription failed"})

    def log_message(self, format, *args):
        logger.info("%s - %s", self.address_string(), format % args)


if __name__ == "__main__":
    server = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    logger.info("Faster-Whisper worker listening on 127.0.0.1:%s", PORT)
    server.serve_forever()
