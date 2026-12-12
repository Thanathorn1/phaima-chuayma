"""PostPal: the local agent (what teams build in P7, with a second tool).

Run from the project folder:  uv run --with strands-agents python -m agent.agent
On 21 Nov the same agent moves to AgentCore Runtime (see the workshop page).
"""
from strands import Agent
from strands.models import BedrockModel

from agent.prompts import SYSTEM_PROMPT
from agent.tools import cancel_pending, find_posts, pending_draft, publish_pending, save_draft


def build_agent() -> Agent:
    model = BedrockModel(
        model_id="anthropic.claude-sonnet-5",
        region_name="ap-southeast-1",
    )
    return Agent(model=model, system_prompt=SYSTEM_PROMPT, tools=[find_posts, save_draft])


def confirm_if_drafted() -> None:
    """After each turn: if a draft is waiting, show it and ask. Only a 'y' publishes."""
    draft = pending_draft()
    if draft is None:
        return
    print(f"\nDraft ({len(draft)}/280): {draft}")
    answer = input("Publish this draft? [y/N] > ").strip().lower()
    print(publish_pending() if answer == "y" else cancel_pending())


if __name__ == "__main__":
    agent = build_agent()
    print("PostPal. Type 'exit' to quit.")
    while True:
        text = input("\nYou > ").strip()
        if text.lower() in ("exit", "quit"):
            break
        if text:
            agent(text)
            print()
            confirm_if_drafted()
