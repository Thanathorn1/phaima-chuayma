"""ภัยมา-ช่วยมา API (21 Nov, from the PostPal kit, B2 step 2): the Lambda behind API Gateway.
With POSTPAL_RUNTIME_ARN = the PhaimaClassify runtime, /api/ask classifies one help message (see triage_reply below).
POST /api/ask {"text": "...", "session": "..."} -> {"reply": "...", "draft": "..." or null}
GET  /api/health                                -> {"ok": true, "mode": "runtime" | "model"}
With POSTPAL_RUNTIME_ARN set it asks your PostPal runtime on AgentCore Runtime (one runtime session per browser tab).
Without it, it asks Amazon Bedrock directly, so a team with no agent can publish a page the same way.
Calls that did not come through CloudFront (no matching X-Origin-Verify header) are refused. Nothing is stored here: the
draft, Confirm and Cancel stay in the browser, so the agent still cannot publish anything by itself.
Seed data only. Never put real personal data in a prototype. No AWS keys: the Lambda uses its own role.
"""
import base64
import hmac
import json
import os
import re
import uuid

REGION = os.environ.get("AWS_REGION", "ap-southeast-1")
RUNTIME_ARN = os.environ.get("POSTPAL_RUNTIME_ARN", "").strip()
MODEL_ID = os.environ.get("MODEL_ID", "anthropic.claude-sonnet-5")
ORIGIN_SECRET = os.environ.get("ORIGIN_SECRET", "")
MAX_BODY = 4096  # bytes of request body
MAX_TEXT = 1000  # characters of one question
MAX_TOKENS = 400  # the longest answer the model may write: a guard against a runaway bill
SYSTEM = ("You help a Thai rescue team lead read one help message. Say in short Thai: the hazard, how many people, who is "
          "vulnerable, and what is missing. Never give a score and never pick a team: rules score and a person confirms. "
          "If you are not sure, say so.")  # only used when no runtime is given (--no-runtime)
_clients = {}


def _client(name):
    if name not in _clients:
        import boto3
        from botocore.config import Config
        # API Gateway cuts a request at 30 seconds, so give up a little earlier and say so politely.
        _clients[name] = boto3.client(name, region_name=REGION, config=Config(connect_timeout=3, read_timeout=26, retries={"max_attempts": 1}))
    return _clients[name]


def reply(status, body):
    return {"statusCode": status, "headers": {"Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store"},
            "body": json.dumps(body, ensure_ascii=False)}


HAZARD_TH = {"flood": "น้ำท่วม", "earthquake": "แผ่นดินไหว/อาคารถล่ม", "fire": "ไฟไหม้/ไฟป่า", "landslide": "ดินโคลนถล่ม",
             "other": "ยังไม่ทราบภัย (ศูนย์ใช้ภัยที่ประกาศในพื้นที่)"}
VUL_TH = {"child": "เด็ก", "elderly": "ผู้สูงอายุ", "pregnant": "คนท้อง", "sick": "ผู้ป่วย", "bedridden": "ติดเตียง"}


HAZARD_EN = {"flood": "flood", "earthquake": "earthquake / building collapse", "fire": "fire / forest fire",
             "landslide": "landslide", "other": "not known yet (the centre uses the hazard declared for the area)"}
VUL_EN = {"child": "child", "elderly": "elderly", "pregnant": "pregnant", "sick": "sick", "bedridden": "bedridden"}


def triage_reply(out, lang="th"):
    """ภัยมา-ช่วยมา (21 Nov): the PhaimaClassify runtime answers JSON (hazard, urgency 1-5 from rules, people, vulnerable,
    summary, reason). This turns it into the text the page shows, in Thai or English (the microsite is bilingual).
    The "draft" is the case title the person confirms. English is built from the codes, so it needs no extra AI call."""
    vul = out.get("vulnerable") or []
    people = out.get("people") if isinstance(out.get("people"), int) else None
    by_ai = out.get("method") == "bedrock"
    if lang == "en":
        hz = HAZARD_EN.get(out.get("hazard"), HAZARD_EN["other"])
        lines = [
            "Hazard: " + hz,
            "Urgency: %s / 5 (from the rules, not from the AI)" % out.get("urgency", "?"),
            "People: " + (str(people) if people is not None else "not said"),
            "Vulnerable: " + (", ".join(VUL_EN.get(v, v) for v in vul) or "not said"),
            "Read by: " + ("Claude on Amazon Bedrock (AgentCore Runtime)" if by_ai else "keyword rules (the AI did not answer)"),
            "The AI reads, the rules score, a person confirms: press Confirm to add it to the queue.",
        ]
        title = " · ".join([hz.split(" (")[0]] + ([str(people) + (" person" if people == 1 else " people")] if people else [])
                           + ([", ".join(VUL_EN.get(v, v) for v in vul)] if vul else []))
        return "\n".join(lines), title[:280]
    lines = [
        "ภัย: " + HAZARD_TH.get(out.get("hazard"), HAZARD_TH["other"]),
        "ความด่วน: %s / 5" % out.get("urgency", "?"),
        "จำนวนคน: " + (str(people) + " คน" if people is not None else "ไม่ได้บอก"),
        "กลุ่มเปราะบาง: " + (", ".join(VUL_TH.get(v, v) for v in vul) or "ไม่ได้บอก"),
        "เหตุผล: " + str(out.get("reason", "")),
        "AI อ่านข้อความ กฎคิดคะแนน คนเป็นผู้ยืนยัน: กด ยืนยัน เพื่อส่งเข้าคิว",
    ]
    return "\n".join(lines), (str(out.get("summary") or "")[:280] or None)


def ask_runtime(text, session, lang="th"):
    res = _client("bedrock-agentcore").invoke_agent_runtime(
        agentRuntimeArn=RUNTIME_ARN, runtimeSessionId=session, payload=json.dumps({"text": text}).encode("utf-8"))
    out = json.loads(res["response"].read())
    if "error" in out:
        raise RuntimeError(out.get("code", "error"))
    return triage_reply(out, lang)


def ask_model(text, session):
    res = _client("bedrock-runtime").converse(
        modelId=MODEL_ID, system=[{"text": SYSTEM}], messages=[{"role": "user", "content": [{"text": text}]}],
        inferenceConfig={"maxTokens": MAX_TOKENS})
    return "".join(b.get("text", "") for b in res["output"]["message"]["content"]), None


def handler(event, context=None):
    http = (event.get("requestContext") or {}).get("http") or {}
    method, path = http.get("method", ""), http.get("path", "")
    headers = {str(k).lower(): str(v) for k, v in (event.get("headers") or {}).items()}
    if ORIGIN_SECRET and not hmac.compare_digest(headers.get("x-origin-verify", ""), ORIGIN_SECRET):
        return reply(403, {"error": "forbidden"})
    if method == "GET" and path == "/api/health":
        return reply(200, {"ok": True, "mode": "runtime" if RUNTIME_ARN else "model"})
    if method != "POST" or path != "/api/ask":
        return reply(404, {"error": "not found"})
    raw = event.get("body") or ""
    if event.get("isBase64Encoded"):
        raw = base64.b64decode(raw).decode("utf-8", "replace")
    if len(raw.encode("utf-8")) > MAX_BODY:
        return reply(413, {"error": "Send a short question."})
    try:
        data = json.loads(raw)
        text = str(data.get("text", "")).strip()
        session = str(data.get("session", ""))
        lang = "en" if data.get("lang") == "en" else "th"
    except (ValueError, AttributeError):
        return reply(400, {"error": "bad request"})
    if not text:
        return reply(400, {"error": "Type a question."})
    if len(text) > MAX_TEXT:
        return reply(400, {"error": "Please keep the question under %d characters." % MAX_TEXT})
    if not re.fullmatch(r"[A-Za-z0-9_-]{33,100}", session):
        session = "postpal-web-" + uuid.uuid4().hex  # the runtime needs 33 or more characters
    try:
        answer, draft = ask_runtime(text, session, lang) if RUNTIME_ARN else ask_model(text, session)
    except Exception as exc:  # the type name helps a facilitator; the message and the question are never logged or returned
        print("ask failed:", type(exc).__name__)
        return reply(502, {"error": "PostPal could not answer just now. Try again in a moment.", "detail": type(exc).__name__})
    return reply(200, {"reply": answer, "draft": draft})
