"""Demo server on Donnie's Mac (team decision 20 Nov, option ค): classify and voice clean read by Claude on Bedrock
through the Mac's AWS SSO sign-in. No access key anywhere. Not deployed: start.sh opens a tunnel for our backends.

    POST /api/classify        {"text"}                       → same answer as phaima-classify (backend CLASSIFY_URL)
    POST /api/voice/clean     {"text","source","mode"?} + x-intake-key → same answer as phaima-classify
    GET  /health              → {"ok": true, "llm": "bedrock"}

Same handlers as the Vercel functions (api/classify.py, api/voice/clean.py); only PHAIMA_LLM=bedrock differs.
Bedrock fails (SSO expired, offline) → keyword rules (21 Nov: Gemini removed, all AI goes through Bedrock). Never logs message text.
Binds 127.0.0.1 only: the tunnel is the only way in.
"""
from __future__ import annotations

import importlib.util
import json
import os
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
os.environ.setdefault("PHAIMA_LLM", "bedrock")


def _load(name: str, path: Path):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


classify_api = _load("classify_api", ROOT / "api" / "classify.py")
voice_api = _load("voice_api", ROOT / "api" / "voice" / "clean.py")
ROUTES = {"/api/classify": classify_api.handler, "/api/voice/clean": voice_api.handler}


class handler(BaseHTTPRequestHandler):  # noqa: N801
    def _route(self, method: str) -> None:
        path = self.path.split("?", 1)[0].rstrip("/")
        if path == "/health":
            data = json.dumps({"ok": True, "llm": os.environ.get("PHAIMA_LLM", "")}).encode()
            self.send_response(200)
            self.send_header("content-type", "application/json")
            self.send_header("content-length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return
        target = ROUTES.get(path)
        if not target:
            self.send_response(404)
            self.send_header("content-length", "0")
            self.end_headers()
            return
        getattr(target, f"do_{method}")(self)  # the Vercel handler's own method, on this connection

    def do_GET(self) -> None:
        self._route("GET")

    def do_POST(self) -> None:
        self._route("POST")

    def log_message(self, fmt: str, *args) -> None:  # method, path, status only
        sys.stderr.write(f"{self.command} {self.path.split('?', 1)[0]} {args[1] if len(args) > 1 else ''}\n")


# the borrowed handlers call self._send(...); give this class the same helper
handler._send = classify_api.handler._send

if __name__ == "__main__":
    port = int(os.environ.get("DEMO_PORT", "8789"))
    print(f"demo server (LLM: {os.environ['PHAIMA_LLM']}) on http://127.0.0.1:{port}  · /api/classify · /api/voice/clean · /health")
    ThreadingHTTPServer(("127.0.0.1", port), handler).serve_forever()
