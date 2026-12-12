"""ภัยมา-ช่วยมา AI service on Amazon Bedrock AgentCore Runtime (21 Nov: AWS only for AI, Gemini removed, no Mac needed).

One runtime, two jobs. The payload says which:
    {"text": "<help message>"}                                         -> classify (backend CLASSIFY_URL contract,
        {"hazard", "urgency", "people", "vulnerable", "summary", "reason", "method"})
    {"op": "voice_clean", "text": "...", "source": "web_mic"|"line_audio", "mode"?: "full"|"topics"}
                                                                       -> voice clean (the mic button, /api/voice/clean)
Bad payload -> {"error": "...", "code": "BAD_REQUEST"}. Always one JSON answer, never a stream.
Claude on Bedrock reads the text with the runtime's own IAM role (no key); urgency and every checked value come from code.
phaima/ and data/ here are copies of the same folders on branch feat/aum-bedrock-only (AgentCore zips this folder only).
Seed data only. Never put real personal data in a prototype.
"""
import os

os.environ.setdefault("PHAIMA_LLM", "bedrock")  # the runtime's IAM role can call Bedrock; LLM_ENABLED=false turns it off

from bedrock_agentcore.runtime import BedrockAgentCoreApp  # noqa: E402

from phaima import service, voice  # noqa: E402

app = BedrockAgentCoreApp()


@app.entrypoint
def invoke(payload, context=None):
    try:
        if isinstance(payload, dict) and payload.get("op") == "voice_clean":
            return voice.handle({k: v for k, v in payload.items() if k != "op"})
        return service.handle(payload)
    except (service.BadRequest, voice.BadRequest) as e:
        return {"error": str(e)[:200], "code": "BAD_REQUEST"}
    except Exception:  # never leak a stack trace or the text; the callers fall back to their keyword rules
        return {"error": "failed", "code": "INTERNAL"}


if __name__ == "__main__":
    app.run()
