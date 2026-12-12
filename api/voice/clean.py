"""HTTP entry for voice intake: POST /api/voice/clean (Donnie). Standard library only, same as api/classify.py.

Server-to-server only: the caller sends the shared secret in `x-intake-key` (the same value the LINE service uses for
Aum's API). Browsers never call this directly: the web mic button goes through our own server, which adds the key.
Contract: .kiro/specs/voice-intake/requirements.md. Logs: method, path, status, engine. Never the text.

Locally:
    INTAKE_API_KEY=local-test uv run --no-project --python 3.12 python api/voice/clean.py     # http://127.0.0.1:8788
    curl -s -X POST localhost:8788/api/voice/clean -H 'x-intake-key: local-test' -H 'content-type: application/json' \
         -d '{"text":"น้ำท่วมถึงเอว มียายติดเตียงหนึ่งคน","source":"line_audio"}'
"""
from __future__ import annotations

import hmac
import json
import os
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent.parent))
from phaima.voice import BadRequest, handle  # noqa: E402

MAX_BODY = 32 * 1024  # 4000 Thai characters is ~12 KB of UTF-8


def key_ok(sent: str | None) -> bool:
    """Constant-time compare. No key configured = refuse everything (fail closed)."""
    want = os.environ.get("INTAKE_API_KEY", "")
    return bool(want) and isinstance(sent, str) and hmac.compare_digest(sent.encode(), want.encode())


class handler(BaseHTTPRequestHandler):  # noqa: N801 (Vercel looks for this exact name)
    def _send(self, status: int, payload: dict) -> None:
        data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("content-type", "application/json; charset=utf-8")
        self.send_header("content-length", str(len(data)))
        self.send_header("cache-control", "no-store")
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self) -> None:  # health check, no key needed, says nothing about any text
        self._send(200, {"ok": True, "service": "phaima-voice-clean"})

    def do_POST(self) -> None:
        if not os.environ.get("INTAKE_API_KEY"):
            return self._send(503, {"error": "INTAKE_API_KEY is not set on this server", "code": "NOT_CONFIGURED"})
        if not key_ok(self.headers.get("x-intake-key")):
            return self._send(401, {"error": "invalid intake key", "code": "UNAUTHORIZED"})
        try:
            size = int(self.headers.get("content-length") or 0)
        except ValueError:
            size = -1
        if size <= 0 or size > MAX_BODY:
            return self._send(413 if size > MAX_BODY else 400, {"error": "body must be JSON up to 32 KB", "code": "BAD_REQUEST"})
        try:
            body = json.loads(self.rfile.read(size).decode("utf-8"))
            return self._send(200, handle(body))
        except (json.JSONDecodeError, UnicodeDecodeError, BadRequest) as e:
            return self._send(400, {"error": str(e)[:200], "code": "BAD_REQUEST"})
        except Exception:  # never a stack trace (it could hold the text)
            return self._send(500, {"error": "voice clean failed", "code": "INTERNAL"})

    def log_message(self, fmt: str, *args) -> None:  # no text in logs (personal data)
        sys.stderr.write(f"{self.command} {self.path} {args[1] if len(args) > 1 else ''}\n")


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8788
    print(f"voice clean on http://127.0.0.1:{port}/api/voice/clean")
    ThreadingHTTPServer(("127.0.0.1", port), handler).serve_forever()
