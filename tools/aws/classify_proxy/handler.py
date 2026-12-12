"""phaima-ai-proxy: the one door from the backend (Vercel) to the PhaimaClassify runtime on AgentCore (21 Nov).

    POST /classify      {"text": "..."}                                    -> classify JSON (CLASSIFY_URL contract)
    POST /voice/clean   {"text": "...", "source": "web_mic"|"line_audio", "mode"?: ...} -> voice clean JSON
    GET  /health        -> {"ok": true}
Every POST needs the header x-classify-key = CLASSIFY_KEY (a random secret kept in this function's environment and in
Vercel). Without it: 403. The function calls the runtime with its own IAM role, so no AWS key lives outside AWS.
One fixed runtime session keeps one microVM warm (cold start ~7 s, warm ~2 s; the backend waits 8 s).
Nothing is stored. The message text is never logged.
"""
import hmac
import json
import os

RUNTIME_ARN = os.environ["RUNTIME_ARN"]
CLASSIFY_KEY = os.environ.get("CLASSIFY_KEY", "")
SESSION = os.environ.get("RUNTIME_SESSION", "phaima-ai-proxy-shared-session-000001")  # >= 33 characters
MAX_BODY = 16 * 1024
_client = None


def _runtime():
    global _client
    if _client is None:
        import boto3
        from botocore.config import Config

        _client = boto3.client("bedrock-agentcore", config=Config(connect_timeout=3, read_timeout=25, retries={"max_attempts": 1}))
    return _client


def reply(status, body):
    return {"statusCode": status, "headers": {"content-type": "application/json; charset=utf-8", "cache-control": "no-store"},
            "body": json.dumps(body, ensure_ascii=False)}


def handler(event, context=None):
    http = (event.get("requestContext") or {}).get("http") or {}
    method, path = http.get("method", ""), (event.get("rawPath") or http.get("path") or "").rstrip("/")
    if method == "GET" and path == "/health":
        return reply(200, {"ok": True, "service": "phaima-ai-proxy"})
    headers = {str(k).lower(): str(v) for k, v in (event.get("headers") or {}).items()}
    if not CLASSIFY_KEY or not hmac.compare_digest(headers.get("x-classify-key", ""), CLASSIFY_KEY):
        return reply(403, {"error": "forbidden", "code": "FORBIDDEN"})
    if method != "POST" or path not in ("/classify", "/voice/clean"):
        return reply(404, {"error": "not found", "code": "NOT_FOUND"})
    raw = event.get("body") or ""
    if event.get("isBase64Encoded"):
        import base64
        raw = base64.b64decode(raw).decode("utf-8", "replace")
    if not raw or len(raw.encode("utf-8")) > MAX_BODY:
        return reply(413 if raw else 400, {"error": "body must be JSON up to 16 KB", "code": "BAD_REQUEST"})
    try:
        body = json.loads(raw)
    except ValueError:
        return reply(400, {"error": "body is not JSON", "code": "BAD_REQUEST"})
    if not isinstance(body, dict):
        return reply(400, {"error": "body must be a JSON object", "code": "BAD_REQUEST"})
    payload = {**body, "op": "voice_clean"} if path == "/voice/clean" else {k: v for k, v in body.items() if k != "op"}
    try:
        res = _runtime().invoke_agent_runtime(agentRuntimeArn=RUNTIME_ARN, runtimeSessionId=SESSION,
                                              payload=json.dumps(payload).encode("utf-8"))
        out = json.loads(res["response"].read())
    except Exception as e:  # the type only: never the text. The backend falls back to its keyword rules
        print("runtime call failed:", type(e).__name__)
        return reply(502, {"error": "AI service unavailable", "code": "UPSTREAM", "detail": type(e).__name__})
    status = 400 if isinstance(out, dict) and out.get("code") == "BAD_REQUEST" else 500 if isinstance(out, dict) and out.get("code") == "INTERNAL" else 200
    return reply(status, out)
