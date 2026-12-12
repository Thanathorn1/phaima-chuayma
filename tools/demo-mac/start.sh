#!/bin/sh
# Demo day on Donnie's Mac (option ค): Bedrock classify + voice clean, and the Thai STT server, each behind a tunnel.
# Prints the 3 URLs Film puts in Vercel env once, then redeploys once (the morning of the demo).
#   once:  aws sso login            (Bedrock sign-in; no access keys)
#          security add-generic-password -U -s phaima-intake -a "$USER" -w    (paste the INTAKE_API_KEY Film uses; never in chat)
#          security add-generic-password -U -s phaima-stt    -a "$USER" -w "$(openssl rand -hex 24)"
#   run:   sh tools/demo-mac/start.sh        Ctrl-C stops everything
# Secrets are read from the Keychain into env for the child processes only. Nothing is printed or written to a file.
set -eu
cd "$(dirname "$0")/../.."
PY="${PHAIMA_PYTHON:-$(cd ../phaima-chuayma 2>/dev/null && pwd)/.venv/bin/python}"
STT_PY="${STT_PYTHON:-$HOME/.local/share/uv/tools/mlx-whisper/bin/python}"
CLOUDFLARED="${CLOUDFLARED:-$(command -v cloudflared || echo /opt/homebrew/bin/cloudflared)}"
DEMO_PORT=8789
STT_PORT=8790
LOGS=$(mktemp -d)
PIDS=""
cleanup() { for p in $PIDS; do kill "$p" 2>/dev/null || true; done; rm -rf "$LOGS"; }
trap cleanup EXIT INT TERM

[ -x "$PY" ] || { echo "Python with boto3 not found at $PY (set PHAIMA_PYTHON)"; exit 1; }
[ -x "$CLOUDFLARED" ] || { echo "cloudflared not found: brew install cloudflared"; exit 1; }
if [ -z "${INTAKE_API_KEY:-}" ]; then
  INTAKE_API_KEY=$(security find-generic-password -s phaima-intake -w 2>/dev/null) || { echo "no intake key in the Keychain (service phaima-intake), see the top of this file"; exit 1; }
fi
if [ -z "${STT_SHARED_SECRET:-}" ]; then
  STT_SHARED_SECRET=$(security find-generic-password -s phaima-stt -w 2>/dev/null) || { echo "no STT secret in the Keychain (service phaima-stt)"; exit 1; }
fi
export INTAKE_API_KEY STT_SHARED_SECRET STT_PORT DEMO_PORT PHAIMA_LLM=bedrock

echo "1/4 Bedrock sign-in ..."
"$PY" - <<'PY' || { echo "   Bedrock not ready: run  aws sso login  and try again (classify still works with the keyword rules)"; }
import boto3
from botocore.config import Config
c = boto3.client("bedrock-runtime", region_name="ap-southeast-1", config=Config(connect_timeout=3, read_timeout=15, retries={"max_attempts": 1}))
c.converse(modelId="anthropic.claude-sonnet-5", messages=[{"role": "user", "content": [{"text": "ตอบคำว่า พร้อม"}]}], inferenceConfig={"maxTokens": 10})
print("   READY")
PY

echo "2/4 servers ..."
"$PY" tools/demo-mac/server.py >"$LOGS/demo.log" 2>&1 & PIDS="$PIDS $!"
if [ -x "$STT_PY" ]; then "$STT_PY" tools/stt-server/server.py >"$LOGS/stt.log" 2>&1 & PIDS="$PIDS $!"; else echo "   no mlx-whisper: STT skipped (the mic uses the browser's own speech)"; fi
caffeinate -dims & PIDS="$PIDS $!"   # the Mac must not sleep during the demo

ok() { "$PY" -c "import urllib.request,sys; sys.exit(0 if b'\"ok\": true' in urllib.request.urlopen('$1',timeout=3).read().replace(b'\"ok\":true',b'\"ok\": true') else 1)" 2>/dev/null; }
i=0; until ok "http://127.0.0.1:$DEMO_PORT/health"; do i=$((i+1)); [ $i -gt 30 ] && { echo "   demo server did not start:"; tail -5 "$LOGS/demo.log"; exit 1; }; sleep 1; done
echo "   classify + voice clean: ready"
if [ -x "$STT_PY" ]; then
  i=0; until ok "http://127.0.0.1:$STT_PORT/health"; do i=$((i+1)); [ $i -gt 900 ] && { echo "   STT not ready after 15 min"; break; }; sleep 1; done
  echo "   STT: ready"
fi

echo "3/4 tunnels ..."
tunnel() { "$CLOUDFLARED" tunnel --no-autoupdate --url "http://127.0.0.1:$1" >"$LOGS/t$1.log" 2>&1 & PIDS="$PIDS $!"; }
url_of() { i=0; u=""; while [ -z "$u" ] && [ $i -lt 60 ]; do u=$(grep -Eo 'https://[a-z0-9-]+\.trycloudflare\.com' "$LOGS/t$1.log" | head -n 1 || true); i=$((i+1)); sleep 1; done; echo "$u"; }
tunnel $DEMO_PORT; [ -x "$STT_PY" ] && tunnel $STT_PORT
DEMO_URL=$(url_of $DEMO_PORT); STT_URL=""; [ -x "$STT_PY" ] && STT_URL=$(url_of $STT_PORT)

echo "4/4 check through the tunnels ..."
ok "$DEMO_URL/health" && echo "   classify tunnel: ok" || echo "   classify tunnel: not answering yet (wait 10 s and curl it)"
[ -n "$STT_URL" ] && { ok "$STT_URL/health" && echo "   STT tunnel: ok" || echo "   STT tunnel: not answering yet"; }

echo ""
echo "  Give Film these 3 values (names + URLs only, the secrets stay face to face):"
echo "    phaima-api   CLASSIFY_URL     = $DEMO_URL/api/classify"
echo "    phaima-line  VOICE_CLEAN_URL  = $DEMO_URL/api/voice/clean"
[ -n "$STT_URL" ] && echo "    phaima-line  WHISPER_URL      = $STT_URL"
echo ""
echo "  Quick tunnels get NEW URLs every start: start this once on demo morning and do not restart it."
echo "  The Mac must stay on, awake (caffeinate is running) and online. Ctrl-C stops everything."
wait
