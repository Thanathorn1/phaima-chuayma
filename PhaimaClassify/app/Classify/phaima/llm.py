"""Which LLM answers: Claude on Amazon Bedrock (where PHAIMA_LLM=bedrock is set, i.e. a host with an AWS sign-in) → none,
and the caller uses the keyword rules. LLM_ENABLED=false turns the LLM off (kill switch).
21 Nov: Gemini removed. All AI goes through Amazon Bedrock (hackathon rule); without Bedrock the rules answer alone.
"LLM explains, rules decide": whatever answers, the caller checks every value in code before using it.
"""
from __future__ import annotations

import os

from phaima import bedrock_llm, facts


class Unavailable(RuntimeError):
    """No LLM answered. str(e) is a short reason, safe to log; `tried` lists the engines that failed."""

    def __init__(self, reason: str, tried: list[str]):
        super().__init__(reason)
        self.tried = tried


def kill_switch() -> bool:
    return os.environ.get("LLM_ENABLED", "true").strip().lower() in ("0", "false", "no", "off")


def any_enabled() -> bool:
    """An LLM is configured and the kill switch is off (used to say "LLM failed" vs "no LLM here")."""
    return not kill_switch() and bedrock_llm.wanted()


def ask(system: str, schema: dict, text: str, max_chars: int = 2000) -> tuple[object, str]:
    """(answer, "bedrock"). Raises Unavailable when Bedrock is off or did not answer."""
    if kill_switch():
        raise Unavailable("llm-disabled", [])
    if not bedrock_llm.wanted():
        raise Unavailable("no-llm", [])
    try:
        return bedrock_llm.ask(system, schema, text, max_chars), "bedrock"
    except bedrock_llm.LlmUnavailable as e:
        raise Unavailable(str(e), ["bedrock"]) from None


def extract_facts(text: str) -> tuple[dict, str]:
    """Facts of one help message (facts.SYSTEM / SCHEMA, checked by facts.validate) and the engine that read them."""
    raw, engine = ask(facts.SYSTEM, facts.SCHEMA, text)
    try:
        return facts.validate(raw), engine
    except facts.FactsInvalid as e:
        raise Unavailable(f"{engine}: {e}", [engine]) from None
