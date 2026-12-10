# AI Shorts Studio

## Copy image prompts from Excel (macOS)

The helper in `tools/chatgpt_image_batch.py` reads prompts from the first column of an `.xlsx` file and copies them to the clipboard one at a time. Paste each into your regular ChatGPT conversation, then save the generated image as `scene_N.png` in Downloads. This avoids automating the sign-in flow.

Run from the project root; no extra Python packages are needed:

```bash
python3 tools/chatgpt_image_batch.py "/Users/jitendersingh/Downloads/Neem_Karoli_Baba_60sec_One_Column_Image_Prompts.xlsx"
```

Keep your regular ChatGPT conversation open. The script pauses after each prompt while you generate and save the image.

## Local automatic video generation

Video generation runs locally: Faster-Whisper analyzes the uploaded narration, then Remotion renders the script subtitles, ordered images, and the complete narration into a 1080 × 1920, 30 FPS H.264/AAC MP4. No external AI API is used.

### Linux prerequisites

Use a Linux distribution with glibc 2.35 or newer. Remotion needs FFmpeg/FFprobe and Chromium's shared libraries. On Debian or Ubuntu, install the media tools and Devanagari fonts:

```bash
sudo apt-get update
sudo apt-get install -y ffmpeg fonts-noto-core python3-venv
ffmpeg -version
ffprobe -version
```

If your distribution splits venv support by Python version, install the matching package (for this Python 3.10 environment: `sudo apt-get install python3.10-venv`).

If Chromium reports missing shared libraries, install the Linux packages listed in the [Remotion Linux setup guide](https://www.remotion.dev/docs).

Install the Node dependencies once:

```bash
cd server && npm ci
cd ../client && npm ci
```

### Install the local speech worker

```bash
cd server
python3 -m venv audio-worker/.venv
source audio-worker/.venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -r audio-worker/requirements.txt
```

Faster-Whisper downloads the configured model the first time it analyzes audio. The default is the multilingual `small` model with CPU `int8` inference. Set `WHISPER_MODEL=base` for a smaller, faster model or `WHISPER_MODEL=medium` for higher quality if the machine has enough memory. `WHISPER_DEVICE=cpu` and `WHISPER_COMPUTE_TYPE=int8` are the CPU defaults.

### Start the services

The backend automatically starts the local worker on first generation when no worker is already answering on `127.0.0.1:8765` and `audio-worker/.venv` exists. You may also run it explicitly in a separate terminal:

```bash
# Terminal 1: speech worker
cd server
source audio-worker/.venv/bin/activate
python audio-worker/worker.py
```

```bash
# Terminal 2: API and render queue
cd server
npm start
```

```bash
# Terminal 3: web app
cd client
npm run dev
```

Open the URL printed by Vite. After uploading the script, narration, and ordered images, choose **Generate My Video**. The browser polls the persisted job status and shows the MP4 player and download link when the file has been validated. The scene editor remains available as an advanced option. Set `AUDIO_WORKER_AUTOSTART=false` to require the worker to be started manually; set `AUDIO_WORKER_URL` when it runs on a different host.

### Test with the existing Hanuman Ji project

This workspace contains the uploaded sample project `cde3b60e-04de-483e-a6f1-0caf1c2f9e8a`. With all three services running, open:

```text
http://localhost:5173/video/cde3b60e-04de-483e-a6f1-0caf1c2f9e8a
```

Select **Generate My Video**. You can also call the API directly:

```bash
curl -X POST http://localhost:5000/api/videos/cde3b60e-04de-483e-a6f1-0caf1c2f9e8a/generate
curl http://localhost:5000/api/videos/cde3b60e-04de-483e-a6f1-0caf1c2f9e8a/status
curl http://localhost:5000/api/videos/cde3b60e-04de-483e-a6f1-0caf1c2f9e8a/result
```

Rendered videos are stored under `server/storage/renders/<projectId>/`; job state is stored under `server/storage/jobs/`.

## Generation API

- `POST /api/videos/:projectId/generate` starts or returns the active job (`202`).
- `GET /api/videos/:projectId/status` returns saved status and progress.
- `GET /api/videos/:projectId/result` returns the validated result URL after completion.
- `GET /renders/...` serves the resulting MP4.

## Limitations

- Speech alignment is best-effort. The supplied script remains the subtitle source; when its wording differs from transcription, the API records a warning that timing is approximate.
- The queue runs one render at a time in the Express process. A server restart marks an interrupted render failed; a new render can be started.
- The default CPU model and 1080 × 1920 rendering can take several minutes per video. The initial Whisper model and Remotion browser downloads also require internet access during setup.
- Render setup requires a Linux-compatible Chromium environment plus FFmpeg/FFprobe. A missing dependency produces a failed job with an actionable error; the app does not report a video as complete until FFprobe validates the MP4, dimensions, H.264 stream, and AAC narration track.
