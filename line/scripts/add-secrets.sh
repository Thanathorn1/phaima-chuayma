#!/bin/sh
# Prompts for the 3 LINE secrets and saves them to Vercel project phaima-line (Production, Sensitive).
# Paste each value when asked. Values are never written to a file.
set -e
cd "$(dirname "$0")/.."
for k in LINE_CHANNEL_SECRET LINE_CHANNEL_ACCESS_TOKEN INTAKE_API_KEY; do
  echo ""
  echo "== $k =="
  npx -y vercel@65.17.0 --scope nongfilmw8s-projects env add "$k" production --sensitive
done
echo ""
echo "Done. Tell Claude: added"
