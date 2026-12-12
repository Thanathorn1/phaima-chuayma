#!/bin/sh
# Start the Thai STT server on this Mac AND a Cloudflare tunnel to it, then print the URL for the backend's WHISPER_URL.
#   once:  security add-generic-password -U -s phaima-stt -a "$USER" -w "$(openssl rand -hex 24)"
#          (makes the shared secret and keeps it in the Keychain; give the same value to Film for Vercel, face to face)
#   run:   sh tools/stt-server/start.sh            Ctrl-C stops both
#   named tunnel (stable URL, see README):  STT_TUNNEL_NAME=phaima-stt STT_PUBLIC_URL=https://stt.example.org sh tools/stt-server/start.sh
# The secret is never printed and never written to a file by this script.
set -eu
cd "$(dirname "$0")"
PY="${STT_PYTHON:-$HOME/.local/share/uv/tools/mlx-whisper/bin/python}"
PORT="${STT_PORT:-8790}"
CLOUDFLARED="${CLOUDFLARED:-$(command -v cloudflared || echo /opt/homebrew/bin/cloudflared)}"

if [ -z "${STT_SHARED_SECRET:-}" ]; then
  STT_SHARED_SECRET=$(security find-generic-password -s phaima-stt -w 2>/dev/null) || {
    echo "no secret: run once  security add-generic-password -U -s phaima-stt -a \"\$USER\" -w \"\$(openssl rand -hex 24)\""; exit 1; }
fi
export STT_SHARED_SECRET STT_PORT="$PORT"
[ -x "$PY" ] || { echo "mlx-whisper Python not found at $PY (uv tool install mlx-whisper)"; exit 1; }

LOG_DIR=$(mktemp -d)
cleanup() {
  [ -n "${TUNNEL_PID:-}" ] && kill "$TUNNEL_PID" 2>/dev/null || true
  [ -n "${SERVER_PID:-}" ] && kill "$SERVER_PID" 2>/dev/null || true
  rm -rf "$LOG_DIR"
}
trap cleanup EXIT INT TERM

echo "starting STT server on 127.0.0.1:$PORT (first start downloads the model, ~1.6 GB) ..."
"$PY" server.py &
SERVER_PID=$!
i=0
until curl -fs "http://127.0.0.1:$PORT/health" 2>/dev/null | grep -q '"ready":true'; do
  i=$((i + 1))
  kill -0 "$SERVER_PID" 2>/dev/null || { echo "server stopped (see the lines above)"; exit 1; }
  [ "$i" -gt 900 ] && { echo "server not ready after 15 min"; exit 1; }
  sleep 1
done
echo "server ready"

if [ ! -x "$CLOUDFLARED" ]; then
  echo "cloudflared not found: brew install cloudflared   (server keeps running locally only: http://127.0.0.1:$PORT)"
  wait "$SERVER_PID"
  exit 0
fi

if [ -n "${STT_TUNNEL_NAME:-}" ]; then
  "$CLOUDFLARED" tunnel --no-autoupdate run "$STT_TUNNEL_NAME" >"$LOG_DIR/tunnel.log" 2>&1 &
  TUNNEL_PID=$!
  URL="${STT_PUBLIC_URL:-(the hostname you routed to tunnel $STT_TUNNEL_NAME)}"
else
  "$CLOUDFLARED" tunnel --no-autoupdate --url "http://127.0.0.1:$PORT" >"$LOG_DIR/tunnel.log" 2>&1 &
  TUNNEL_PID=$!
  URL=""
  i=0
  while [ -z "$URL" ]; do
    i=$((i + 1))
    kill -0 "$TUNNEL_PID" 2>/dev/null || { echo "tunnel stopped:"; tail -n 5 "$LOG_DIR/tunnel.log"; exit 1; }
    [ "$i" -gt 60 ] && { echo "no tunnel URL after 60 s:"; tail -n 5 "$LOG_DIR/tunnel.log"; exit 1; }
    URL=$(grep -Eo 'https://[a-z0-9-]+\.trycloudflare\.com' "$LOG_DIR/tunnel.log" | head -n 1 || true)
    sleep 1
  done
fi

echo ""
echo "  WHISPER_URL=$URL"
echo ""
echo "  Put that in the backend env (Vercel phaima-line: WHISPER_URL, then redeploy)."
echo "  A quick tunnel gets a NEW URL every start. This Mac must stay on and awake during the demo."
echo "  Check:  curl -s $URL/health"
echo "  Ctrl-C stops the server and the tunnel."
wait "$SERVER_PID"
