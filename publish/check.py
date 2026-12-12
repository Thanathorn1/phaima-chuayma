"""Check that your address works for strangers and is not open where it should be closed (21 Nov, B2 step 2).

    uv run python publish/check.py            # finds your address from the stack
    uv run python publish/check.py --url https://dxxxxxxxx.cloudfront.net

It opens your address like a visitor would, asks one question, and tries the two back doors (the bucket and the API without
CloudFront). Both must be refused. No keys, no sign-in, nothing is changed.
"""
from __future__ import annotations

import argparse
import json
import re
import sys
import urllib.error
import urllib.request

DEFAULT_STACK = "phaima-web"
DEFAULT_REGION = "ap-southeast-1"
KEYLIKE = re.compile(r"AKIA[0-9A-Z]{16}|aws_secret_access_key|-----BEGIN [A-Z ]*PRIVATE KEY-----", re.I)


def fetch(url: str, data: bytes | None = None, timeout: int = 40) -> tuple[int, str, bytes]:
    req = urllib.request.Request(url, data=data, headers={"User-Agent": "postpal-check", "Content-Type": "application/json"} if data else {"User-Agent": "postpal-check"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, r.headers.get("Content-Type", ""), r.read(300000)
    except urllib.error.HTTPError as e:
        return e.code, e.headers.get("Content-Type", ""), e.read(2000)
    except (urllib.error.URLError, TimeoutError, OSError):
        return 0, "", b""


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default="")
    ap.add_argument("--stack", default=DEFAULT_STACK)
    ap.add_argument("--region", default=DEFAULT_REGION)
    ap.add_argument("--no-ask", action="store_true", help="skip the one question (it uses a little model time)")
    args = ap.parse_args(argv)
    url, bucket, api = args.url.rstrip("/"), "", ""
    if not url:
        try:
            import boto3
            outs = boto3.Session(region_name=args.region).client("cloudformation").describe_stacks(StackName=args.stack)["Stacks"][0]["Outputs"]
        except Exception:
            sys.exit("Could not read your stack. Run `aws sso login`, or pass --url <your address>.")
        o = {x["OutputKey"]: x["OutputValue"] for x in outs}
        url, bucket, api = o["SiteUrl"], o["BucketName"], o["ApiId"]
    bad = 0

    def report(ok: bool, what: str, extra: str = "") -> None:
        nonlocal bad
        bad += 0 if ok else 1
        print(("PASS  " if ok else "FAIL  ") + what + (("  " + extra) if extra and not ok else ""))

    st, ct, body = fetch(url + "/")
    report(st == 200 and "html" in ct, "the presentation opens at " + url + "/", f"(status {st})")
    st2, ct2, body2 = fetch(url + "/app.html")
    report(st2 == 200 and "html" in ct2, "the app page opens at /app.html", f"(status {st2})")
    leaks = [n for n, b in (("index.html", body), ("app.html", body2)) if KEYLIKE.search(b.decode("utf-8", "replace"))]
    report(not leaks, "no key or secret in the pages", "in " + ", ".join(leaks))
    st, ct, body = fetch(url + "/api/health")
    report(st == 200 and b'"ok"' in body, "the API answers through CloudFront", f"(status {st}; the stack may still be switching on, wait a minute)")
    if not args.no_ask:
        st, ct, body = fetch(url + "/api/ask", json.dumps({"text": "น้ำท่วมถึงเอว มีเด็ก 2 คน"}).encode())
        ok = st == 200 and bool(json.loads(body or b"{}").get("reply"))
        report(ok, "one question gets an answer", f"(status {st}; read the Lambda log: aws logs tail /aws/lambda/{args.stack}-api --since 5m)")
    if bucket:
        region = args.region
        st, _, _ = fetch(f"https://{bucket}.s3.{region}.amazonaws.com/index.html")
        report(st in (403, 404), "the bucket refuses direct visitors", f"(status {st}: the bucket must be private)")
        st, _, _ = fetch(f"https://{api}.execute-api.{region}.amazonaws.com/api/health")
        report(st == 403, "the API refuses calls that skip CloudFront", f"(status {st})")
    print("\nAll checks passed. This address is ready to submit." if not bad else f"\n{bad} check(s) failed. Read the line above, fix it, run publish.py again.")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
