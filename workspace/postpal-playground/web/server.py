"""PostPal web page server (spec: .kiro/specs/web-page/requirements.md).

Standard library only. Listens on 127.0.0.1 so nobody else on the network can use it (Requirement 5).
Publishing stays plain code: only POST /api/confirm calls publish_pending() (Requirement 3).

Run from the project folder:  uv run python -m web.server
"""
import json
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

from agent.agent import build_agent
from agent.tools import MAX_LEN, cancel_pending, pending_draft, publish_pending, published_posts

HOST, PORT = "127.0.0.1", 8000
STATIC = Path(__file__).resolve().parent / "static"
MAX_BODY = 8_000
SIGN_IN_HINTS = ("expired", "sso", "token", "credential", "unauthorized")

_agent = None


def get_agent():
    global _agent
    if _agent is None:
        _agent = build_agent()
    return _agent


def draft_state() -> dict:
    text = pending_draft()
    return {"draft": text, "length": len(text) if text else 0, "max": MAX_LEN}


def posts_newest_first() -> list[dict]:
    return sorted(published_posts(), key=lambda p: (p.get("date", ""), p.get("id", "")), reverse=True)


def ask(question: str) -> tuple[int, dict]:
    question = question.strip()
    if not question:
        return 400, {"error": "Type a question first."}  # Requirement 1.3
    try:
        reply = str(get_agent()(question)).strip()
    except Exception as exc:  # Requirement 6: never show a made-up reply
        text = f"{type(exc).__name__} {exc}".lower()
        if any(h in text for h in SIGN_IN_HINTS):
            msg = "PostPal cannot reach Amazon Bedrock. Run aws sso login and try again."
        else:
            msg = "PostPal could not answer right now. Please try again."
        return 502, {"error": msg, **draft_state()}
    return 200, {"reply": reply, **draft_state()}


class Handler(BaseHTTPRequestHandler):
    def _send(self, status: int, body: bytes, ctype: str) -> None:
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def _json(self, status: int, data: dict) -> None:
        self._send(status, json.dumps(data, ensure_ascii=False).encode("utf-8"), "application/json; charset=utf-8")

    def _read_json(self) -> dict:
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0 or length > MAX_BODY:
            return {}
        try:
            data = json.loads(self.rfile.read(length).decode("utf-8"))
        except (ValueError, UnicodeDecodeError):
            return {}
        return data if isinstance(data, dict) else {}

    def do_GET(self) -> None:
        if self.path in ("/", "/index.html"):
            self._send(200, (STATIC / "index.html").read_bytes(), "text/html; charset=utf-8")
        elif self.path == "/api/state":
            self._json(200, {**draft_state(), "posts": posts_newest_first()})
        else:
            self._json(404, {"error": "Not found."})

    def do_POST(self) -> None:
        if self.path == "/api/ask":
            question = self._read_json().get("question", "")
            status, data = ask(question if isinstance(question, str) else "")
            self._json(status, data)
        elif self.path == "/api/confirm":  # the only route that publishes
            result = publish_pending()
            self._json(200, {"result": result, **draft_state(), "posts": posts_newest_first()})
        elif self.path == "/api/cancel":
            result = cancel_pending()
            self._json(200, {"result": result, **draft_state(), "posts": posts_newest_first()})
        else:
            self._json(404, {"error": "Not found."})

    def log_message(self, fmt: str, *args) -> None:
        pass  # keep the terminal for the agent's output


def main() -> None:
    server = HTTPServer((HOST, PORT), Handler)
    print(f"PostPal is running at http://{HOST}:{PORT}  (Ctrl+C to stop)")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
