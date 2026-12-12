"""Create or update phaima-ai-proxy: a Lambda with a Function URL in front of the PhaimaClassify runtime (21 Nov).

    uv run --with boto3 python tools/aws/make_classify_proxy.py

Uses your AWS sign-in (aws sso login), team account, ap-southeast-1. Safe to run again: it updates what exists.
It creates: an IAM role phaima-ai-proxy (its own logs + InvokeAgentRuntime on this one runtime, nothing else), the function
phaima-ai-proxy (python3.13, tools/aws/classify_proxy/handler.py), and a public Function URL. The URL is public, so every
POST must carry the header x-classify-key. The key is random, kept in tools/aws/.classify-key (git-ignored) and in the
function's environment; give it to the backend as CLASSIFY_KEY. This script never prints the key.
"""
import io
import json
import secrets
import sys
import time
import zipfile
from pathlib import Path

import boto3
from botocore.exceptions import ClientError

REGION = "ap-southeast-1"
NAME = "phaima-ai-proxy"
HERE = Path(__file__).resolve().parent
KEY_FILE = HERE / ".classify-key"
MAX_CONCURRENCY = int(__import__("os").environ.get("PHAIMA_PROXY_CONCURRENCY", "10"))
STATE = HERE.parent.parent / "PhaimaClassify" / "agentcore" / ".cli" / "deployed-state.json"


def runtime_arn() -> str:
    try:
        st = json.loads(STATE.read_text())
        return st["targets"]["default"]["resources"]["runtimes"]["Classify"]["runtimeArn"]
    except (OSError, ValueError, KeyError):
        pass
    ctl = boto3.client("bedrock-agentcore-control", region_name=REGION)
    for r in ctl.list_agent_runtimes()["agentRuntimes"]:
        if r["agentRuntimeName"].startswith("PhaimaClassify_Classify"):
            return r["agentRuntimeArn"]
    sys.exit("No PhaimaClassify runtime found. Run `agentcore deploy` in PhaimaClassify/ first.")


def classify_key() -> str:
    if KEY_FILE.exists() and len(KEY_FILE.read_text().strip()) >= 32:
        return KEY_FILE.read_text().strip()
    key = secrets.token_urlsafe(32)
    KEY_FILE.write_text(key)
    return key


def ensure_role(iam, account: str, arn: str) -> str:
    trust = {"Version": "2012-10-17", "Statement": [{"Effect": "Allow", "Principal": {"Service": "lambda.amazonaws.com"}, "Action": "sts:AssumeRole"}]}
    logs = f"arn:aws:logs:{REGION}:{account}:log-group:/aws/lambda/{NAME}"
    policy = {"Version": "2012-10-17", "Statement": [
        {"Effect": "Allow", "Action": "logs:CreateLogGroup", "Resource": logs},
        {"Effect": "Allow", "Action": ["logs:CreateLogStream", "logs:PutLogEvents"], "Resource": f"{logs}:*"},
        {"Effect": "Allow", "Action": "bedrock-agentcore:InvokeAgentRuntime", "Resource": [arn, f"{arn}/*"]},
    ]}
    try:
        role = iam.get_role(RoleName=NAME)["Role"]["Arn"]
        fresh = False
    except iam.exceptions.NoSuchEntityException:
        role = iam.create_role(RoleName=NAME, AssumeRolePolicyDocument=json.dumps(trust),
                               Description="phaima-ai-proxy: own logs + invoke the PhaimaClassify runtime only")["Role"]["Arn"]
        fresh = True
    iam.put_role_policy(RoleName=NAME, PolicyName="invoke-classify-runtime-only", PolicyDocument=json.dumps(policy))
    if fresh:
        print("New role: waiting 10 s for it to be usable...")
        time.sleep(10)
    return role


def zip_code() -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        z.write(HERE / "classify_proxy" / "handler.py", "handler.py")
    return buf.getvalue()


def main() -> None:
    account = boto3.client("sts").get_caller_identity()["Account"]
    arn = runtime_arn()
    env = {"Variables": {"RUNTIME_ARN": arn, "CLASSIFY_KEY": classify_key()}}
    role = ensure_role(boto3.client("iam"), account, arn)
    lam = boto3.client("lambda", region_name=REGION)
    code = zip_code()
    try:
        lam.get_function(FunctionName=NAME)
        lam.update_function_code(FunctionName=NAME, ZipFile=code)
        lam.get_waiter("function_updated_v2").wait(FunctionName=NAME)
        lam.update_function_configuration(FunctionName=NAME, Environment=env, Timeout=30, MemorySize=256, Role=role)
        print("Updated", NAME)
    except lam.exceptions.ResourceNotFoundException:
        for attempt in range(5):
            try:
                lam.create_function(FunctionName=NAME, Runtime="python3.13", Handler="handler.handler", Role=role,
                                    Code={"ZipFile": code}, Timeout=30, MemorySize=256, Environment=env,
                                    Description="ภัยมา-ช่วยมา: backend -> PhaimaClassify runtime on AgentCore")
                break
            except ClientError as e:
                if "role" not in str(e).lower() or attempt == 4:
                    raise
                time.sleep(5)  # a new role takes a few seconds before Lambda may assume it
        print("Created", NAME)
    lam.get_waiter("function_active_v2").wait(FunctionName=NAME)
    lam.get_waiter("function_updated_v2").wait(FunctionName=NAME)
    # Spend cap (security review 2 Dec, finding 7): the URL is public behind one shared key, so at most MAX_CONCURRENCY
    # calls run at once (each <= 30 s); more get 429 and the backend falls back to the keyword rules. Override with
    # PHAIMA_PROXY_CONCURRENCY. Pair it with an AWS Budget alarm on Bedrock (see sumMD/SECURITY_REVIEW_2026-12-02.md).
    try:
        lam.put_function_concurrency(FunctionName=NAME, ReservedConcurrentExecutions=MAX_CONCURRENCY)
        print("Reserved concurrency:", MAX_CONCURRENCY)
    except ClientError as e:  # an account with a low unreserved pool refuses: say so, do not stop the deploy
        print(f"note: concurrency cap not set: {e.response['Error']['Code']}")
    try:
        url = lam.get_function_url_config(FunctionName=NAME)["FunctionUrl"]
    except lam.exceptions.ResourceNotFoundException:
        url = lam.create_function_url_config(FunctionName=NAME, AuthType="NONE")["FunctionUrl"]
    for sid, action, extra in (("public-url", "lambda:InvokeFunctionUrl", {"FunctionUrlAuthType": "NONE"}),
                               ("public-url-invoke", "lambda:InvokeFunction", {"InvokedViaFunctionUrl": True})):
        try:
            lam.add_permission(FunctionName=NAME, StatementId=sid, Action=action, Principal="*", **extra)
        except lam.exceptions.ResourceConflictException:
            pass  # already there
        except ClientError as e:
            print(f"note: {sid}: {e.response['Error']['Code']}")
    url = url.rstrip("/")
    print("Runtime:      ", arn)
    print("Function URL: ", url)
    print("CLASSIFY_URL =", url + "/classify")
    print("voice clean  =", url + "/voice/clean")
    print("CLASSIFY_KEY is in", KEY_FILE, "(git-ignored, not printed)")


if __name__ == "__main__":
    main()
