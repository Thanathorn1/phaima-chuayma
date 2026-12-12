"""Pure helpers for the STT server (no FastAPI, no MLX): limits and the filter for Whisper's made-up text.
Tested in tools/stt-server/test_server.py with plain pytest."""
from __future__ import annotations

import re

MAX_BYTES = 5 * 1024 * 1024  # per piece / per LINE clip
MAX_SECONDS = 60.0
SAMPLE_RATE = 16000
REPEATS = 5  # the same word 5+ times in a row = Whisper inventing text on silence
GARBAGE_SHARE = 0.8  # a segment that is mostly one repeated word is thrown away whole

# a unit of 1–20 characters followed by itself at least REPEATS-1 more times (spaces/commas allowed in between)
_REPEAT_RE = re.compile(r"(\S.{0,19}?)(?:[\s,.]*\1){" + str(REPEATS - 1) + r",}", re.S)
_LETTER = re.compile(r"[^\W\d_]")  # a letter (Thai or Latin), not a digit: "0000" in a phone number is not garbage


def _runs(text: str) -> list[re.Match]:
    return [m for m in _REPEAT_RE.finditer(text) if _LETTER.search(m.group(1))]


def is_repetition(text: str) -> bool:
    """True if the text repeats one word REPEATS or more times in a row (digits alone never count)."""
    return bool(_runs(text))


def clean_segment(text: str) -> str:
    """"" if the segment is mostly a repeated word (Whisper on silence); otherwise each run of repeats becomes one."""
    t = text.strip()
    runs = _runs(t)
    if not runs:
        return t
    if sum(len(m.group(0)) for m in runs) >= GARBAGE_SHARE * len(t):
        return ""
    for m in reversed(runs):
        t = t[: m.start()] + m.group(1) + t[m.end():]
    return t.strip()


def join_segments(segments: list[dict]) -> str:
    """Whisper segments → one text: garbage segments dropped, and the same segment text repeated REPEATS or more
    times in a row (Whisper's loop) dropped too."""
    texts = [clean_segment(str(s.get("text", ""))) for s in segments]
    texts = [t for t in texts if t]
    out: list[str] = []
    i = 0
    while i < len(texts):
        j = i
        while j < len(texts) and texts[j] == texts[i]:
            j += 1
        if j - i < REPEATS:
            out.extend(texts[i:j])
        i = j
    return clean_segment(" ".join(out))


def too_long(n_samples: int) -> bool:
    return n_samples / SAMPLE_RATE > MAX_SECONDS
