# STT server — Thai speech to text on Donnie's Mac (not deployed)

Whisper large-v3-turbo on Apple Silicon (mlx-whisper), behind FastAPI, reached by our servers through a Cloudflare
tunnel. Contract: `.kiro/specs/voice-intake/requirements.md` §1.

```
POST {WHISPER_URL}/transcribe   multipart "audio" + header X-STT-Secret   →  {"text": "...", "seconds": 7.4}
GET  {WHISPER_URL}/health                                                  →  {"ok": true, "ready": true, "model": "..."}
```
413 over 5 MB or 60 s · 401 secret · 415 not audio · 503 queue full (4 waiting).

## Setup (once)
```sh
uv tool install mlx-whisper                       # already done on Donnie's Mac
uv pip install --python ~/.local/share/uv/tools/mlx-whisper/bin/python fastapi uvicorn python-multipart
brew install cloudflared ffmpeg
security add-generic-password -U -s phaima-stt -a "$USER" -w "$(openssl rand -hex 24)"   # the shared secret, in the Keychain
```
Give the same secret to Film **face to face** for Vercel (`STT_SHARED_SECRET` in phaima-line). Never in chat, git or logs.

## Run
```sh
sh tools/stt-server/start.sh
```
It starts the server on `127.0.0.1:8790`, loads and warms the model (first time downloads ~1.6 GB), opens a tunnel and
prints `WHISPER_URL=https://….trycloudflare.com`. Ctrl-C stops both.

**A quick tunnel gets a new URL every time it starts.** Vercel only reads env at deploy time, so a new URL means Film
must update `WHISPER_URL` and redeploy phaima-line. **The Mac must be on, awake and online during the demo**
(System Settings → Battery → prevent sleep, or run `caffeinate -dims` in another terminal).

## Privacy
Nothing is kept. The upload is a temp file deleted in `finally`; decoding goes to memory. No audio and no text in any
log: the server logs `status`, `seconds`, `ms` only, the access log is off. Only our backend can call it (secret).

## On pitch day — so the mic still works
1. **Named tunnel = a URL that never changes** (best). Needs a domain on Cloudflare (does anyone on the team have one?):
   ```sh
   cloudflared tunnel login && cloudflared tunnel create phaima-stt
   cloudflared tunnel route dns phaima-stt stt.<your-domain>
   STT_TUNNEL_NAME=phaima-stt STT_PUBLIC_URL=https://stt.<your-domain> sh tools/stt-server/start.sh
   ```
   Set `WHISPER_URL` once, deploy once, done.
2. **No domain:** start the quick tunnel the morning of the pitch, Film sets `WHISPER_URL` and redeploys once, then do
   not restart the server or the tunnel.
3. **Always:** the web button falls back to the browser's own speech recognition (Web Speech, `th-TH`) or typing, and
   LINE falls back to the keyword rules (no Gemini since 21 Nov), then to "พิมพ์แทน / กรอกฟอร์ม". Keep a screen recording of the voice flow as a backup.

## Tests
```sh
~/.local/share/uv/tools/mlx-whisper/bin/python -m pytest tools/stt-server -q   # filter + HTTP (model replaced, ffmpeg tones)
```
