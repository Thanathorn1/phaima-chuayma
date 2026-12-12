"""PostPal tools. Plain Python, no model calls, so they can be tested without Bedrock.

Seed data only. Never put real personal data in a prototype.
"""
import json
from datetime import date
from pathlib import Path

from strands import tool

DATA = Path(__file__).resolve().parent.parent / "data" / "posts.json"
# Posts the author confirmed. Created on the first publish; delete the file to start again from the seed posts.
PUBLISHED = DATA.parent / "published.json"
MAX_LEN = 280

# State for the sample: one pending draft, plus what was published or cancelled.
STATE = {"pending": None, "published": [], "cancelled": []}


def published_posts() -> list[dict]:
    """Posts the author has confirmed so far (empty until the first publish)."""
    try:
        return json.loads(PUBLISHED.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return []


def load_posts() -> list[dict]:
    """The seed posts plus anything the author has published."""
    return json.loads(DATA.read_text(encoding="utf-8")) + published_posts()


@tool
def find_posts(topic: str) -> str:
    """Return up to three of the author's posts about a topic, newest first.

    Args:
        topic: A word or short phrase in Thai or English, for example "running" or "วิ่ง".
    """
    try:
        posts = load_posts()
    except (OSError, ValueError):
        return "The posts store is unreachable right now."  # Requirement 3
    t = topic.strip().lower()
    hits = [p for p in posts if t and (t in p["text"].lower() or t in p["tags"])]
    hits.sort(key=lambda p: p["date"], reverse=True)
    if not hits:
        return "No posts found about that topic."  # Requirement 1.3
    return "\n".join(f'{p["id"]} ({p["date"]}): {p["text"]}' for p in hits[:3])


@tool
def save_draft(text: str) -> str:
    """Save a draft post for the author to review. This does NOT publish it.

    Args:
        text: The draft, at most 280 characters.
    """
    if len(text) > MAX_LEN:  # Requirement 2.4: the limit is checked in code, not in the prompt
        return f"Draft too long: {len(text)} characters. Shorten it to {MAX_LEN} or fewer and try again."
    STATE["pending"] = text
    return "Draft saved. Show it to the author and ask them to confirm."


# Not tools. The app calls these after the author answers, so the agent can never publish by itself.
def pending_draft() -> str | None:
    return STATE["pending"]


def publish_pending() -> str:
    """Publish the pending draft: save it to data/published.json, so the next search can find it.
    There is no real micro-blogging site behind PostPal. Called only after the author confirms."""
    text = STATE["pending"]
    if text is None:
        return "Nothing to publish."
    post = {"id": f"p{len(load_posts()) + 1}", "author": "mali", "date": date.today().isoformat(), "text": text, "tags": []}
    PUBLISHED.write_text(json.dumps(published_posts() + [post], ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    STATE["published"].append(text)
    STATE["pending"] = None
    return "published"


def cancel_pending() -> str:
    text = STATE["pending"]
    if text is None:
        return "Nothing to cancel."
    STATE["cancelled"].append(text)  # Requirement 2.3: record the cancelled draft
    STATE["pending"] = None
    return "cancelled"
