"""One test per acceptance criterion in .kiro/specs/post-helper/requirements.md. No model calls."""
import json

import pytest

from agent import tools
from agent.tools import (cancel_pending, find_posts, load_posts, pending_draft, publish_pending, save_draft)


@pytest.fixture(autouse=True)
def reset(monkeypatch, tmp_path):
    monkeypatch.setattr(tools, "PUBLISHED", tmp_path / "published.json")  # never write into the real data folder
    tools.STATE.update({"pending": None, "published": [], "cancelled": []})


def test_r1_1_returns_matching_posts():
    out = find_posts("running")
    assert "p4" in out and "p1" in out and "p6" in out


def test_r1_2_at_most_three_newest_first():
    out = find_posts("e").splitlines()  # matches many posts
    assert len(out) == 3
    dates = [line.split("(")[1].split(")")[0] for line in out]
    assert dates == sorted(dates, reverse=True)


def test_r1_4_thai_topic_finds_thai_tagged_posts():
    out = find_posts("หนังสือ")
    assert "p5" in out and "p2" in out


def test_r1_3_no_match_says_so_and_invents_nothing():
    assert find_posts("skydiving") == "No posts found about that topic."


def test_r1_3_every_returned_post_exists_in_the_seed_data():
    known = {p["id"] for p in load_posts()}
    for topic in ("running", "books", "tea", "cooking", "birds"):
        for line in find_posts(topic).splitlines():
            assert line.split(" ")[0] in known


def test_r2_1_a_draft_is_not_published():
    save_draft("Back on the track today.")
    assert pending_draft() == "Back on the track today."
    assert tools.STATE["published"] == []


def test_r2_2_confirm_publishes():
    save_draft("Back on the track today.")
    assert publish_pending() == "published"
    assert tools.STATE["published"] == ["Back on the track today."]
    assert [p["text"] for p in tools.published_posts()] == ["Back on the track today."]  # saved to the file
    assert "Back on the track today." in find_posts("track")  # and the next search finds it


def test_r2_3_cancel_does_not_publish_and_is_recorded():
    save_draft("Back on the track today.")
    assert cancel_pending() == "cancelled"
    assert tools.STATE["published"] == [] and tools.STATE["cancelled"] == ["Back on the track today."]


def test_r2_4_too_long_is_refused_in_code():
    out = save_draft("x" * 281)
    assert out.startswith("Draft too long") and pending_draft() is None


def test_r2_4_exactly_280_is_accepted():
    save_draft("x" * 280)
    assert pending_draft() == "x" * 280


def test_r3_unreachable_store_does_not_guess(monkeypatch):
    def boom():
        raise OSError("gone")
    monkeypatch.setattr(tools, "load_posts", boom)
    assert find_posts("running") == "The posts store is unreachable right now."


def test_no_confirmation_means_nothing_published():
    save_draft("A draft nobody confirmed.")
    assert tools.STATE["published"] == []
