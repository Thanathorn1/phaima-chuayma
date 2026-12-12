"""A team of agents for the AI for All pre-bootcamp (P7, stretch).

Adapted from strands-agents/samples, python/01-learn/10-agents-as-tools (Apache-2.0).
Changes: PostPal seed data (a made-up micro-blogging site) instead of a research assistant with no search tool, a global
model ID that works from ap-southeast-1, no file_write tool and no BYPASS_TOOL_CONSENT, and a
helper that prints what the team did and what it cost.

Run:  uv run agent_team.py
"""
from strands import Agent, tool
from strands.models import BedrockModel

# Seed data only. Never put real personal data in a prototype.
POSTS = [
    {"id": "p1", "date": "2026-10-28", "text": "Finished my first 5k run this morning. Legs are jelly.", "tags": ["running", "fitness"]},
    {"id": "p2", "date": "2026-10-30", "text": "Rainy Sunday. Perfect for reading and a very large cup of tea.", "tags": ["books", "tea"]},
    {"id": "p3", "date": "2026-11-01", "text": "Tried a new pasta recipe tonight. Too much garlic, zero regrets.", "tags": ["cooking", "food"]},
    {"id": "p4", "date": "2026-11-04", "text": "Week two of the 5k plan. Slow is fine, showing up is the point.", "tags": ["running", "fitness"]},
]
model = BedrockModel(
    model_id="anthropic.claude-sonnet-5",
    region_name="ap-southeast-1",
    max_tokens=400,
)

# Each specialist reports its own token use here, so we can show what the whole team cost.
SPECIALIST_USAGE = []


def ask(specialist: Agent, question: str) -> str:
    result = specialist(question)
    SPECIALIST_USAGE.append(result.metrics.accumulated_usage)
    return str(result)


@tool
def find_posts(topic: str) -> str:
    """Return up to three of the author's posts about a topic, newest first.

    Args:
        topic: A word or short phrase, for example "running".
    """
    t = topic.strip().lower()
    hits = [p for p in POSTS if t and (t in p["text"].lower() or t in p["tags"])]
    hits.sort(key=lambda p: p["date"], reverse=True)
    if not hits:
        return "No posts found about that topic."
    return "\n".join(f'{p["id"]} ({p["date"]}): {p["text"]}' for p in hits[:3])


@tool
def post_finder(question: str) -> str:
    """Find the author's past posts on a topic. Use when the author asks what they wrote before.

    Args:
        question: The author's question, including the topic.
    """
    specialist = Agent(
        model=model,
        system_prompt="You find posts with your tool. Reply with only the matching posts, one per line.",
        tools=[find_posts],
        callback_handler=None,  # a specialist stays quiet; only the orchestrator talks to the user
    )
    return ask(specialist, question)


@tool
def draft_writer(question: str) -> str:
    """Write a short draft post in a friendly tone. Use when the author asks for a draft.

    Args:
        question: What the post should be about.
    """
    specialist = Agent(
        model=model,
        system_prompt=(
            "You write one short, friendly draft post of at most 280 characters. "
            "Reply with only the draft. Never claim it is published."
        ),
        callback_handler=None,
    )
    return ask(specialist, question)


orchestrator = Agent(
    model=model,
    system_prompt=(
        "You are PostPal, a helper for authors on a micro-blogging site. "
        "If the author asks what they wrote before, ask post_finder. "
        "If the author asks for a draft, ask draft_writer. "
        "If they want both, use both, then answer in three short sentences. "
        "For any other question, answer directly in two short sentences. "
        "Only quote posts that post_finder returned."
    ),
    tools=[post_finder, draft_writer],
    callback_handler=None,
)


def orchestrator_tokens() -> tuple:
    """Tokens the orchestrator has used so far. The counter only grows, so we subtract per question."""
    usage = orchestrator.event_loop_metrics.accumulated_usage
    return usage["inputTokens"], usage["outputTokens"]


def show_what_happened(before: tuple) -> None:
    """Print which specialists the orchestrator called, and what the whole team cost for this question."""
    calls = [
        block["toolUse"]["name"]
        for message in orchestrator.messages
        for block in message["content"]
        if "toolUse" in block
    ]
    now = orchestrator_tokens()
    mine_in, mine_out = now[0] - before[0], now[1] - before[1]
    team_in = mine_in + sum(u["inputTokens"] for u in SPECIALIST_USAGE)
    team_out = mine_out + sum(u["outputTokens"] for u in SPECIALIST_USAGE)
    print(f"  specialists called: {', '.join(calls) if calls else 'none'}")
    print(f"  orchestrator tokens: {mine_in} in, {mine_out} out")
    print(f"  whole team tokens:   {team_in} in, {team_out} out")


if __name__ == "__main__":
    print("PostPal team. Type 'exit' to quit.")
    while True:
        text = input("\nYou > ").strip()
        if text.lower() in ("exit", "quit"):
            break
        if not text:
            continue
        SPECIALIST_USAGE.clear()
        orchestrator.messages = []  # one question at a time, so the numbers are easy to read
        before = orchestrator_tokens()
        result = orchestrator(text)
        print(f"\n{str(result).strip()}\n")
        show_what_happened(before)
