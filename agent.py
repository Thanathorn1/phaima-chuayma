"""ภัยมา-ช่วยมา triage agent, started the way the Ready checklist (R11) asks:  uv run agent.py

The agent itself lives in rescue/agent.py (same as `uv run python -m rescue.agent`); this file only starts it.
Needs the AWS sign-in (aws sso login). LLM_ENABLED=false runs rule-only mode without Bedrock.
(Earlier this file was the PostPal starter from the pre-bootcamp kit.)
"""
from rescue.agent import main

if __name__ == "__main__":
    main()
