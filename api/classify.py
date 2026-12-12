"""HTTP entry for the classify service (Aum's CLASSIFY_URL). Standard library only.

Vercel's Python runtime serves this file at /api/classify (class `handler`). Locally:
    uv run --python 3.12 python api/classify.py          # http://127.0.0.1:8787/api/classify
    curl -s -X POST localhost:8787/api/classify -H 'content-type: application/json' -d '{"text":"น้ำท่วม ติดหลังคา"}'
Not yet deployed anywhere: where it runs is the team's call (see ai-context/00_PROJECT.md, Blockers board).
"""
from __future__ import annotations

import json
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from phaima.service import BadRequest, handle  # noqa: E402

MAX_BODY = 16 * 1024  # a help message is short; refuse anything bigger


class handler(BaseHTTPRequestHandler):  # noqa: N801 (Vercel looks for this exact name)
    def _send(self, status: int, payload: dict) -> None:
        data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("content-type", "application/json; charset=utf-8")
        self.send_header("content-length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self) -> None:  # health check
        self._send(200, {"ok": True, "service": "phaima-classify"})

    def do_POST(self) -> None:
        try:
            size = int(self.headers.get("content-length") or 0)
        except ValueError:
            size = -1
        if size <= 0 or size > MAX_BODY:
            return self._send(413 if size > MAX_BODY else 400, {"error": "body must be JSON up to 16 KB", "code": "BAD_REQUEST"})
        try:
            body = json.loads(self.rfile.read(size).decode("utf-8"))
            return self._send(200, handle(body))
        except (json.JSONDecodeError, UnicodeDecodeError, BadRequest) as e:
            return self._send(400, {"error": str(e)[:200], "code": "BAD_REQUEST"})
        except Exception:  # never leak a stack trace; the backend falls back to its keywords
            return self._send(500, {"error": "classify failed", "code": "INTERNAL"})

    def log_message(self, fmt: str, *args) -> None:  # no message text in logs (it can hold personal data)
        sys.stderr.write(f"{self.command} {self.path} {args[1] if len(args) > 1 else ''}\n")


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8787
    print(f"classify service on http://127.0.0.1:{port}/api/classify")
    ThreadingHTTPServer(("127.0.0.1", port), handler).serve_forever()
