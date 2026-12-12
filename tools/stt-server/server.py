"""Thai speech-to-text for ภัยมา-ช่วยมา, on Donnie's Mac (Apple Silicon). NOT deployed: start.sh opens a tunnel.

    POST /transcribe   multipart "audio" + header X-STT-Secret  →  {"text": "...", "seconds": 7.4}
    GET  /health       → {"ok": true, "ready": true, "model": "..."}

- Accepts webm/opus (Android Chrome), mp4/aac (iPhone Safari), m4a (LINE), ogg, wav: ffmpeg decodes to 16 kHz mono.
- 413 over 5 MB or over 60 s · 401 wrong secret · 415 not audio · 503 queue full.
- The model is loaded and warmed once at start; requests run one at a time (MLX on one GPU).
- Keeps nothing: the upload is a temp file deleted in `finally`; audio and text are never logged
  (the log line has status, seconds of audio and milliseconds only). The access log is off.
Run with the mlx-whisper tool's Python:  ~/.local/share/uv/tools/mlx-whisper/bin/python server.py   (or ./start.sh)
"""
from __future__ import annotations

import asyncio
import hmac
import logging
import os
import subprocess
import sys
import tempfile
import time
from concurrent.futures import ThreadPoolExecutor
from contextlib import asynccontextmanager
from pathlib import Path

import numpy as np
from fastapi import FastAPI, File, Header, Request, UploadFile
from fastapi.responses import JSONResponse

sys.path.insert(0, str(Path(__file__).resolve().parent))
from filters import MAX_BYTES, SAMPLE_RATE, join_segments, too_long  # noqa: E402

MODEL = os.environ.get("STT_MODEL", "mlx-community/whisper-large-v3-turbo")
FFMPEG = os.environ.get("FFMPEG", "/opt/homebrew/bin/ffmpeg")
HOST = os.environ.get("STT_HOST", "127.0.0.1")  # only the tunnel reaches it
PORT = int(os.environ.get("STT_PORT", "8790"))
MAX_WAITING = int(os.environ.get("STT_MAX_WAITING", "4"))
SECRET = os.environ.get("STT_SHARED_SECRET", "")
SILENCE_RMS = float(os.environ.get("STT_SILENCE_RMS", "0.003"))  # whole clip quieter than this = no speech

log = logging.getLogger("stt")
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s")

_worker = ThreadPoolExecutor(max_workers=1)  # one transcription at a time = the queue
_waiting = 0
_ready = False


def _transcribe(audio: np.ndarray) -> str:
    import mlx_whisper

    r = mlx_whisper.transcribe(
        audio,
        path_or_hf_repo=MODEL,
        language="th",
        condition_on_previous_text=False,
        no_speech_threshold=0.6,
        compression_ratio_threshold=1.8,
        verbose=None,  # verbose=False still prints a progress bar; None prints nothing (no text on the console)
    )
    return join_segments(r.get("segments") or [])


def decode(path: str) -> np.ndarray:
    """Any audio file → float32 mono 16 kHz. Reads at most a little over 60 s, so a long clip costs little."""
    cmd = [FFMPEG, "-nostdin", "-v", "error", "-i", path, "-t", "61", "-ac", "1", "-ar", str(SAMPLE_RATE), "-f", "s16le", "-"]
    p = subprocess.run(cmd, capture_output=True, timeout=30)
    if p.returncode != 0 or not p.stdout:
        raise ValueError("not audio")
    return np.frombuffer(p.stdout, np.int16).astype(np.float32) / 32768.0


@asynccontextmanager
async def lifespan(_app: FastAPI):
    global _ready
    if len(SECRET) < 16:
        raise SystemExit("set STT_SHARED_SECRET (16+ characters) first; start.sh reads it from the Keychain")
    t = time.time()
    await asyncio.get_running_loop().run_in_executor(_worker, _transcribe, np.zeros(SAMPLE_RATE, np.float32))
    _ready = True
    log.info("model %s ready in %.1f s, listening on %s:%d", MODEL, time.time() - t, HOST, PORT)
    yield


app = FastAPI(title="phaima STT", docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan)


def err(status: int, code: str, msg: str) -> JSONResponse:
    return JSONResponse({"error": msg, "code": code}, status_code=status)


@app.get("/health")
def health():
    return {"ok": True, "ready": _ready, "model": MODEL}


@app.post("/transcribe")
async def transcribe(request: Request, audio: UploadFile = File(...), x_stt_secret: str | None = Header(default=None)):
    global _waiting
    t0 = time.time()
    status, seconds = 200, 0.0
    tmp = None
    try:
        if not x_stt_secret or not hmac.compare_digest(x_stt_secret.encode(), SECRET.encode()):
            status = 401
            return err(401, "UNAUTHORIZED", "wrong or missing X-STT-Secret")
        if int(request.headers.get("content-length") or 0) > MAX_BYTES + 64 * 1024:
            status = 413
            return err(413, "TOO_LARGE", "audio over 5 MB")
        if _waiting >= MAX_WAITING:
            status = 503
            return err(503, "BUSY", "too many requests waiting, try again")
        suffix = Path(audio.filename or "a").suffix[:8] or ".bin"
        with tempfile.NamedTemporaryFile(prefix="stt-", suffix=suffix, delete=False) as f:
            tmp = f.name
            size = 0
            while chunk := await audio.read(256 * 1024):
                size += len(chunk)
                if size > MAX_BYTES:
                    status = 413
                    return err(413, "TOO_LARGE", "audio over 5 MB")
                f.write(chunk)
        try:
            pcm = decode(tmp)
        except (ValueError, subprocess.TimeoutExpired):
            status = 415
            return err(415, "NOT_AUDIO", "could not read this file as audio")
        seconds = round(len(pcm) / SAMPLE_RATE, 1)
        if too_long(len(pcm)):
            status = 413
            return err(413, "TOO_LONG", "audio over 60 seconds")
        if float(np.sqrt(np.mean(np.square(pcm)))) < SILENCE_RMS:
            return {"text": "", "seconds": seconds}  # silence: Whisper would spend ~10 s inventing text
        _waiting += 1
        try:
            text = await asyncio.get_running_loop().run_in_executor(_worker, _transcribe, pcm)
        finally:
            _waiting -= 1
        return {"text": text, "seconds": seconds}
    except Exception as e:  # never the text or the audio in the log
        status = 500
        log.error("transcribe failed: %s", type(e).__name__)
        return err(500, "INTERNAL", "transcribe failed")
    finally:
        await audio.close()
        if tmp:
            try:
                os.unlink(tmp)
            except FileNotFoundError:
                pass
        log.info("transcribe status=%d seconds=%.1f ms=%d", status, seconds, (time.time() - t0) * 1000)


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host=HOST, port=PORT, access_log=False, log_level="warning")
