"""STT server tests. The filter tests need only pytest. The HTTP tests need FastAPI + ffmpeg and replace the model, so
they never load Whisper:
    ~/.local/share/uv/tools/mlx-whisper/bin/python -m pytest tools/stt-server -q     (all)
    uv run pytest tools/stt-server -q                                               (filters only; HTTP ones skip)
Audio is generated with ffmpeg (tones and silence), never a real voice."""
import importlib
import os
import subprocess
import sys
from pathlib import Path

import pytest

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from filters import clean_segment, is_repetition, join_segments, too_long  # noqa: E402

FFMPEG = os.environ.get("FFMPEG", "/opt/homebrew/bin/ffmpeg")


# ---------- the garbage filter ----------
def test_same_word_five_times_is_garbage():
    assert is_repetition("ค่ะ ค่ะ ค่ะ ค่ะ ค่ะ")
    assert is_repetition("ขอบคุณครับขอบคุณครับขอบคุณครับขอบคุณครับขอบคุณครับ")
    assert not is_repetition("ค่ะ ค่ะ ค่ะ ค่ะ")  # four is still speech


def test_digits_are_never_garbage():
    assert not is_repetition("โทร 080 000 0001")
    assert not is_repetition("0000000000")
    assert clean_segment("เบอร์ 0800000001") == "เบอร์ 0800000001"


def test_segment_mostly_repeats_is_dropped_otherwise_collapsed():
    assert clean_segment("ค่ะ ค่ะ ค่ะ ค่ะ ค่ะ ค่ะ") == ""
    t = clean_segment("น้ำท่วมถึงเอว มียายติดเตียงหนึ่งคน อยู่ใกล้วัดเกต ช่วยด้วย ช่วยด้วย ช่วยด้วย ช่วยด้วย ช่วยด้วย")
    assert t.startswith("น้ำท่วมถึงเอว") and t.count("ช่วยด้วย") == 1


def test_join_drops_looping_segments():
    segs = [{"text": "น้ำท่วมถึงเอว"}, *[{"text": "ขอบคุณที่รับชม"}] * 6, {"text": "มียายติดเตียงหนึ่งคน"}]
    assert join_segments(segs) == "น้ำท่วมถึงเอว มียายติดเตียงหนึ่งคน"
    assert join_segments([]) == ""
    assert join_segments([{"text": "  "}]) == ""


def test_sixty_seconds_limit():
    assert not too_long(60 * 16000)
    assert too_long(60 * 16000 + 1600)


# ---------- HTTP (FastAPI) ----------
SECRET = "test-secret-not-real-1234"


@pytest.fixture()
def client(monkeypatch):
    pytest.importorskip("fastapi")  # HTTP tests need the mlx-whisper tool's Python (see top of file)
    pytest.importorskip("httpx")
    if not Path(FFMPEG).exists():
        pytest.skip("ffmpeg not installed")
    monkeypatch.setenv("STT_SHARED_SECRET", SECRET)
    import server

    server = importlib.reload(server)
    calls = []

    def fake_transcribe(audio):
        calls.append(len(audio))
        return "น้ำท่วมถึงเอว" if len(audio) > 16000 else ""

    monkeypatch.setattr(server, "_transcribe", fake_transcribe)
    from fastapi.testclient import TestClient

    with TestClient(server.app) as c:
        c.calls = calls
        yield c


def make(tmp_path, name, args):
    p = tmp_path / name
    subprocess.run([FFMPEG, "-v", "error", "-y", *args, str(p)], check=True)
    return p


def post(client, path, secret=SECRET, mime="audio/mp4"):
    with open(path, "rb") as f:
        return client.post("/transcribe", files={"audio": (path.name, f, mime)}, headers={"X-STT-Secret": secret} if secret else {})


def test_m4a_from_line_is_transcribed(client, tmp_path):
    p = make(tmp_path, "clip.m4a", ["-f", "lavfi", "-i", "sine=frequency=440:duration=3", "-c:a", "aac"])
    r = post(client, p)
    assert r.status_code == 200
    assert r.json() == {"text": "น้ำท่วมถึงเอว", "seconds": 3.0}


def test_webm_opus_from_android(client, tmp_path):
    p = make(tmp_path, "piece.webm", ["-f", "lavfi", "-i", "sine=frequency=300:duration=2", "-c:a", "libopus"])
    r = post(client, p, mime="audio/webm")
    assert r.status_code == 200 and r.json()["seconds"] == pytest.approx(2.0, abs=0.1)


def test_wrong_secret_is_401(client, tmp_path):
    p = make(tmp_path, "a.wav", ["-f", "lavfi", "-i", "anullsrc=r=16000:cl=mono", "-t", "1"])
    assert post(client, p, secret="nope").status_code == 401
    assert post(client, p, secret=None).status_code in (401, 422)
    assert client.calls == [16000]  # only the warm-up ran


def test_over_sixty_seconds_is_413(client, tmp_path):
    p = make(tmp_path, "long.m4a", ["-f", "lavfi", "-i", "anullsrc=r=16000:cl=mono", "-t", "65", "-c:a", "aac"])
    r = post(client, p)
    assert r.status_code == 413 and r.json()["code"] == "TOO_LONG"


def test_over_five_mb_is_413(client, tmp_path):
    p = tmp_path / "big.wav"
    p.write_bytes(b"\0" * (5 * 1024 * 1024 + 10))
    assert post(client, p, mime="audio/wav").status_code == 413


def test_not_audio_is_415(client, tmp_path):
    p = tmp_path / "note.m4a"
    p.write_text("this is not audio")
    assert post(client, p).status_code == 415


def test_temp_files_are_deleted(client, tmp_path):
    import tempfile

    before = set(Path(tempfile.gettempdir()).glob("stt-*"))
    p = make(tmp_path, "clip.m4a", ["-f", "lavfi", "-i", "sine=frequency=440:duration=1", "-c:a", "aac"])
    post(client, p)
    (tmp_path / "x.m4a").write_text("bad")
    post(client, tmp_path / "x.m4a")
    assert set(Path(tempfile.gettempdir()).glob("stt-*")) == before


def test_silence_skips_the_model(client, tmp_path):
    p = make(tmp_path, "quiet.m4a", ["-f", "lavfi", "-i", "anullsrc=r=16000:cl=mono", "-t", "5", "-c:a", "aac"])
    r = post(client, p)
    assert r.json()["text"] == "" and r.json()["seconds"] == pytest.approx(5.0, abs=0.2)  # aac pads a few ms
    assert client.calls == [16000]  # only the warm-up: the model never ran


def test_health_needs_no_secret(client):
    assert client.get("/health").json()["ready"] is True
