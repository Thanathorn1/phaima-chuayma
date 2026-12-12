"""Publish PostPal on the internet (21 Nov, B2 step 2).

    uv run python publish/publish.py                 # your deployed PostPal runtime is found by itself
    uv run python publish/publish.py --runtime-arn <address>   # or name it
    uv run python publish/publish.py --no-runtime    # no agent: the Lambda asks Amazon Bedrock directly
    uv run python publish/publish.py --destroy       # take everything down again

It creates, in your own AWS account in Singapore: a private S3 bucket for the website, one Lambda, an API Gateway in front of it,
and a CloudFront address that serves the site and sends /api/* to the API. Then it uploads publish/api/handler.py and the files in
publish/site/. Run it again after any change: an unchanged stack takes seconds, and the first run takes 5 to 10 minutes because
CloudFront takes that long to switch on. It uses your `aws sso login` sign-in. Nothing is sent anywhere else, and no key is created.
"""
from __future__ import annotations

import argparse
import io
import json
import mimetypes
import secrets
import subprocess
import sys
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
KIT = HERE.parent
STATE_FILE = HERE / ".state.json"
DEPLOYED = KIT / "PhaimaClassify" / "agentcore" / ".cli" / "deployed-state.json"  # ภัยมา-ช่วยมา: the Classify runtime
DEFAULT_STACK = "phaima-web"  # not postpal-web: that stack is the workshop's PostPal site in the same account
DEFAULT_REGION = "ap-southeast-1"


def runtime_arn_from_state(path: Path = DEPLOYED) -> str:
    """The address of the deployed PostPal runtime, as `agentcore deploy` saved it. Empty when there is none."""
    try:
        return json.loads(path.read_text())["targets"]["default"]["resources"]["runtimes"]["Classify"]["runtimeArn"]
    except (OSError, ValueError, KeyError):
        return ""


mimetypes.add_type("image/webp", ".webp")  # Windows Python does not know .webp: without this S3 serves it as octet-stream
mimetypes.add_type("image/svg+xml", ".svg")


def content_type(name: str) -> str:
    guess = mimetypes.guess_type(name)[0] or "application/octet-stream"
    return guess + "; charset=utf-8" if guess.startswith("text/") or guess in ("application/javascript", "application/json") else guess


def site_files(site_dir: Path) -> list[tuple[str, Path]]:
    return sorted((p.relative_to(site_dir).as_posix(), p) for p in site_dir.rglob("*") if p.is_file() and not p.name.startswith("."))


def build_zip(handler_source: bytes, bundle_sdk: bool = False) -> bytes:
    """The Lambda package: handler.py saved as index.py (the template's handler is index.handler)."""
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("index.py", handler_source)
        if bundle_sdk:  # only when the Lambda's own boto3 is too old to know AgentCore
            import boto3
            import botocore
            for pkg in (boto3, botocore):
                root = Path(pkg.__file__).resolve().parent
                for p in root.rglob("*"):
                    if p.is_file() and "__pycache__" not in p.parts:
                        z.write(p, Path(root.name) / p.relative_to(root))
    return buf.getvalue()


def load_secret(stack_exists: bool = False) -> str:
    """The value CloudFront sends so that the API refuses calls which skip CloudFront. Kept so a re-run does not change it.
    Empty means "keep the value the stack already has": a teammate without this machine's .state.json can publish too."""
    try:
        s = json.loads(STATE_FILE.read_text()).get("origin_secret", "")
        if len(s) >= 16:
            return s
    except (OSError, ValueError):
        pass
    if stack_exists:
        return ""
    s = secrets.token_urlsafe(24)
    STATE_FILE.write_text(json.dumps({"origin_secret": s}))
    return s


def say(msg: str) -> None:
    print(msg, flush=True)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Publish PostPal on the internet (S3, CloudFront, API Gateway, Lambda).")
    ap.add_argument("--stack", default=DEFAULT_STACK, help="CloudFormation stack name (default phaima-web)")
    ap.add_argument("--region", default=DEFAULT_REGION)
    ap.add_argument("--runtime-arn", default="", help="address of the deployed runtime (default: PhaimaClassify/agentcore/.cli/deployed-state.json)")
    ap.add_argument("--no-runtime", action="store_true", help="no agent: the Lambda asks Amazon Bedrock directly")
    ap.add_argument("--model-id", default="anthropic.claude-sonnet-5", help="used only with --no-runtime")
    ap.add_argument("--bundle-sdk", action="store_true", help="ship a current boto3 inside the Lambda (only if invoke says AgentCore is unknown)")
    ap.add_argument("--destroy", action="store_true", help="delete the stack and its bucket")
    args = ap.parse_args(argv)
    try:
        import boto3
        from botocore.exceptions import ClientError, NoCredentialsError
    except ImportError:
        sys.exit("boto3 is missing. Run this with: uv run python publish/publish.py")

    sess = boto3.Session(region_name=args.region)
    try:
        account = sess.client("sts").get_caller_identity()["Account"]
    except (NoCredentialsError, ClientError):
        sys.exit("Not signed in to AWS. Run `aws sso login`, then run this again.")
    say(f"Account {account}, Region {args.region}, stack {args.stack}")
    cfn = sess.client("cloudformation")

    status = ""
    try:
        status = cfn.describe_stacks(StackName=args.stack)["Stacks"][0]["StackStatus"]
    except ClientError as exc:
        if "does not exist" not in str(exc):  # e.g. an expired sign-in: never guess that the stack is gone
            sys.exit(f"Could not read the stack: {exc}. Run `aws sso login` and try again.")
    except Exception as exc:  # no network
        sys.exit(f"Could not reach AWS ({type(exc).__name__}). Check the internet connection and try again.")

    if args.destroy:
        return destroy(sess, cfn, args.stack, status)

    if status in ("ROLLBACK_COMPLETE", "CREATE_FAILED"):
        say(f"The last attempt failed ({status}). Removing it so this run starts clean...")
        cfn.delete_stack(StackName=args.stack)
        cfn.get_waiter("stack_delete_complete").wait(StackName=args.stack)
        status = ""
    if status.endswith("_IN_PROGRESS"):
        sys.exit(f"Someone is publishing right now ({status}). Wait a few minutes and run this again.")

    arn = "" if args.no_runtime else (args.runtime_arn or runtime_arn_from_state())
    if arn:
        say("The Lambda will ask your PostPal runtime on AgentCore.")
    else:
        say("No PostPal runtime given or found: the Lambda will ask Amazon Bedrock directly (model " + args.model_id + ").")
        if not args.no_runtime:
            say("  (Deploy PostPal first, step 1, if you meant to use the runtime. Then run this again.)")

    say("Creating or updating the stack. The first time this takes 5 to 10 minutes: CloudFront is switching on. Keep the terminal open.")
    secret = load_secret(stack_exists=bool(status))
    overrides = [f"RuntimeArn={arn}", f"ModelId={args.model_id}"] + ([f"OriginSecret={secret}"] if secret else [])
    if not secret:
        say("No publish/.state.json here: keeping the stack's current CloudFront secret.")
    cmd = ["aws", "cloudformation", "deploy", "--template-file", str(HERE / "template.yaml"), "--stack-name", args.stack,
           "--region", args.region, "--capabilities", "CAPABILITY_IAM", "--no-fail-on-empty-changeset",
           "--parameter-overrides", *overrides]
    if subprocess.run(cmd).returncode != 0:
        sys.exit("The stack did not deploy. Read the error above (the first one in the list is the cause), fix it and run this again.")

    out = {o["OutputKey"]: o["OutputValue"] for o in cfn.describe_stacks(StackName=args.stack)["Stacks"][0]["Outputs"]}

    say("Uploading the API code (publish/api/handler.py)...")
    lam = sess.client("lambda")
    lam.update_function_code(FunctionName=out["FunctionName"], ZipFile=build_zip((HERE / "api" / "handler.py").read_bytes(), args.bundle_sdk))
    lam.get_waiter("function_updated_v2").wait(FunctionName=out["FunctionName"])

    say("Uploading the website (publish/site/)...")
    s3 = sess.client("s3")
    files = site_files(HERE / "site")
    for key, path in files:
        s3.put_object(Bucket=out["BucketName"], Key=key, Body=path.read_bytes(), ContentType=content_type(key), CacheControl="no-cache")
    say(f"  {len(files)} files uploaded.")

    say("")
    say("Your address:  " + out["SiteUrl"])
    say("  Presentation: " + out["SiteUrl"] + "/")
    say("  App:          " + out["SiteUrl"] + "/app.html")
    say("Open it in a private browser window. Then check it:  uv run python publish/check.py")
    return 0


def destroy(sess, cfn, stack: str, status: str) -> int:
    if not status:
        say("Nothing to remove: no stack with that name.")
        return 0
    say(f"This deletes the public microsite ({stack}). It must stay up until the results are announced.")
    if input(f"Type the stack name ({stack}) to delete it: ").strip() != stack:
        say("Not deleted.")
        return 1
    try:
        out = {o["OutputKey"]: o["OutputValue"] for o in cfn.describe_stacks(StackName=stack)["Stacks"][0].get("Outputs", [])}
    except Exception:
        out = {}
    if out.get("BucketName"):
        say("Emptying the bucket...")
        s3 = sess.client("s3")
        for page in s3.get_paginator("list_objects_v2").paginate(Bucket=out["BucketName"]):
            objs = [{"Key": o["Key"]} for o in page.get("Contents", [])]
            if objs:
                s3.delete_objects(Bucket=out["BucketName"], Delete={"Objects": objs})
    say("Deleting the stack (CloudFront takes a few minutes)...")
    cfn.delete_stack(StackName=stack)
    cfn.get_waiter("stack_delete_complete").wait(StackName=stack)
    say("Removed.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
