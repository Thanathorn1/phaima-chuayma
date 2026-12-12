"""ภัยมา-ช่วยมา triage agent: local CLI (later: the AgentCore entrypoint).

Run from the project folder:  uv run python -m rescue.agent
Needs the AWS sign-in (aws sso login). With LLM_ENABLED=false it runs without Bedrock in rule-only mode.

Commands in the CLI:
  :wait 40   simulate that the next case has waited 40 minutes (simulated, for the demo)
  exit       quit
"""
import os

from rescue import tools
from rescue.prompts import SYSTEM_PROMPT

MODEL_ID = "anthropic.claude-sonnet-5"  # runs in ap-southeast-1; global./apac. profiles are refused by the team account
REGION = "ap-southeast-1"


def llm_enabled() -> bool:
    return os.environ.get("LLM_ENABLED", "true").strip().lower() not in ("0", "false", "no", "off")


def build_agent():
    from strands import Agent
    from strands.models import BedrockModel

    model = BedrockModel(model_id=MODEL_ID, region_name=REGION)
    return Agent(model=model, system_prompt=SYSTEM_PROMPT, tools=tools.TOOLS)


def confirm_if_suggested() -> None:
    """After each case: if a team is suggested, ask the leader. Only 'y' assigns."""
    s = tools.pending_suggestion()
    if s is None:
        return
    answer = input(f"\nมอบหมาย {s['team_name']} ให้เคสนี้? [y/N] > ").strip().lower()
    print(tools.confirm_assignment() if answer == "y" else tools.cancel_suggestion())


def ask(prompt: str, default: str = "") -> str:
    value = input(f"{prompt}{f' [{default}]' if default else ''}: ").strip()
    return value or default


def manual_case() -> None:
    """Rule-only mode: the leader types the facts, the same rules score and suggest."""
    hazard = ask("ภัย (flood / earthquake)", "flood")
    print(tools.hazard_questions(hazard))
    vulnerable = int(ask("จำนวนคนกลุ่มเปราะบาง", "0"))
    immobile = int(ask("ในนั้นเดินไม่ได้/ติดเตียงกี่คน", "0"))
    severity = ask("severity key")
    threats = [t for t in ask("threat keys คั่นด้วยจุลภาค").replace(" ", "").split(",") if t]
    place = ask("ตำแหน่งผู้ประสบภัย (ชื่อพื้นที่)")
    phone = ask("มีเบอร์ติดต่อไหม (y/n)", "n") == "y"
    found = tools.rules.find_place(place)
    print(tools.score_case(hazard, vulnerable, immobile, severity, threats, found is not None, phone))
    if found:
        print(tools.suggest_team(hazard, found["lat"], found["lng"]))
    else:
        print("ไม่พบตำแหน่ง: ต้องถามตำแหน่งผู้ประสบภัยก่อนเสนอทีม")


def main() -> None:
    use_llm = llm_enabled()
    agent = build_agent() if use_llm else None
    mode = "LLM + rules" if use_llm else "rule-only (LLM_ENABLED=false)"
    print(f"ภัยมา-ช่วยมา · {mode} · ข้อมูลทีมและพื้นที่เป็นข้อมูลจำลอง · พิมพ์ 'exit' เพื่อออก")
    while True:
        text = input("\nข้อความขอความช่วยเหลือ > " if use_llm else "\nกด Enter เพื่อกรอกเคสใหม่ > ").strip()
        if text.lower() in ("exit", "quit"):
            break
        if text.startswith(":wait"):
            tools.STATE["waited_minutes"] = int(text.split()[1])
            print(f"(จำลอง) เคสถัดไปรอมาแล้ว {tools.STATE['waited_minutes']} นาที")
            continue
        tools.STATE.update({"case": None, "suggestion": None})
        if use_llm:
            if not text:
                continue
            agent(text)
            print()
        else:
            try:
                manual_case()
            except ValueError:
                print("กรอกจำนวนเป็นตัวเลข แล้วลองใหม่")
                continue
        confirm_if_suggested()
        tools.STATE["waited_minutes"] = 0


if __name__ == "__main__":
    main()
