"""Make your team's own project folder, next to the playground. Uses only the Python standard library.

Run it from inside the playground folder:

    uv run python scripts/new_team_folder.py my-team

It creates ../my-team with:
  docs/                      empty: put your Quick submission here as submission.md
  .kiro/settings/mcp.json    the same MCP connection as the playground
  .kiro/steering/aws.md      the same AWS rule as the playground
  agent.py, check_bedrock.py the P7 starter files (PostPal is an example; P7 swaps in your idea)
  pyproject.toml             lists strands-agents so `uv run agent.py` works
It never overwrites anything: if the folder already exists it stops.
"""
import pathlib
import re
import shutil
import sys

PLAYGROUND = pathlib.Path(__file__).resolve().parent.parent

PYPROJECT = """[project]
name = "{name}"
version = "0.1.0"
description = "Our team's project for the AI for All bootcamp."
requires-python = ">=3.12"
dependencies = ["strands-agents"]
"""

GITIGNORE = ".venv/\n__pycache__/\n.pytest_cache/\n.DS_Store\n.env\n"


def main() -> int:
    if len(sys.argv) != 2 or sys.argv[1] in ("-h", "--help"):
        print(__doc__)
        return 2
    name = sys.argv[1]
    if not re.fullmatch(r"[A-Za-z][A-Za-z0-9._-]{0,39}", name):
        print("Folder name: start with a letter, then letters, digits, dot, dash or underscore (40 characters at most).")
        return 2
    if name.lower().replace("-", "").replace("_", "") in ("postpal", "postpalplayground"):
        print("Pick a name for your own product. 'postpal' is the practice project.")
        return 2
    target = PLAYGROUND.parent / name
    if target.exists():
        print(f"{target} already exists. Nothing was changed. Pick another name, or use the folder you have.")
        return 1

    copies = [
        (PLAYGROUND / ".kiro" / "settings" / "mcp.json", target / ".kiro" / "settings" / "mcp.json"),
        (PLAYGROUND / ".kiro" / "steering" / "aws.md", target / ".kiro" / "steering" / "aws.md"),
        (PLAYGROUND / "starter" / "agent.py", target / "agent.py"),
        (PLAYGROUND / "starter" / "check_bedrock.py", target / "check_bedrock.py"),
    ]
    missing = [str(src) for src, _ in copies if not src.is_file()]
    if missing:
        print("These playground files are missing, so nothing was created:\n  " + "\n  ".join(missing))
        return 1
    (target / "docs").mkdir(parents=True)
    for src, dst in copies:
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(src, dst)
    (target / "pyproject.toml").write_text(PYPROJECT.format(name=name.lower()), encoding="utf-8")
    (target / ".gitignore").write_text(GITIGNORE, encoding="utf-8")

    print(f"Created {target}\n")
    for p in sorted(target.rglob("*")):
        if p.is_file():
            print("  " + p.relative_to(target).as_posix())
    print("\nNext: copy your Quick submission (.md) into docs/ as submission.md, then open the folder in Kiro (File > Open Folder).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
