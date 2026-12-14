#!/usr/bin/env python3
"""Talks to Kaggle for server/kaggle.js (the owner, 12 Dec: "it should start by itself, the Kaggle page is too confusing").
Uses the official `kaggle` package and the KAGGLE_API_TOKEN (or KAGGLE_USERNAME + KAGGLE_KEY) the server keeps in .env.
Every command prints one JSON line. Commands:
  who                      -> {"user": ...}
  find <word>              -> {"kernels": [{"ref", "title", "last"}]}   (only the owner's own notebooks)
  push <folder>            -> {"ref", "url", "version", "error"}          (GPU T4 x2, internet on)
  status <owner/slug>      -> {"status", "failure"}
  log <owner/slug> <dir>   -> {"files": [...], "tail": [...]}            (the last run's output and the lines that matter)
  quota                    -> {"used", "limit"}                          (GPU hours this week, when Kaggle tells)
"""
import json
import os
import re
import sys


def out(x):
    print(json.dumps(x, ensure_ascii=False, default=str), flush=True)


def api():
    from kaggle.api.kaggle_api_extended import KaggleApi
    a = KaggleApi()
    a.authenticate()
    return a


def g(o, *names):
    for n in names:
        v = getattr(o, n, None)
        if v is None and isinstance(o, dict):
            v = o.get(n)
        if v not in (None, ""):
            return v
    return None


def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    try:
        a = api()
    except BaseException as e:
        return out({"error": "auth: " + str(e)[:300]})
    try:
        if cmd == "who":
            return out({"user": a.config_values.get("username") or a.get_config_value("username")})
        if cmd == "find":
            word = sys.argv[2] if len(sys.argv) > 2 else ""
            ks = a.kernels_list(mine=True, search=(word or None), page_size=100) or []
            return out({"kernels": [{"ref": g(k, "ref"), "title": g(k, "title"), "last": g(k, "last_run_time", "lastRunTime")} for k in ks]})
        if cmd == "push":
            gpu = (sys.argv[3] if len(sys.argv) > 3 else "gpu") == "gpu"
            r = a.kernels_push(sys.argv[2], acc="NvidiaTeslaT4" if gpu else None)
            return out({"ref": g(r, "ref"), "url": g(r, "url"), "version": g(r, "version_number", "versionNumber"), "error": g(r, "error")})
        if cmd == "status":
            r = a.kernels_status(sys.argv[2])
            st = str(g(r, "status") or "")
            st = st.split(".")[-1].lower()       # KernelWorkerStatus.RUNNING -> running
            return out({"status": st, "failure": g(r, "failure_message", "failureMessage")})
        if cmd == "log":
            ref, d = sys.argv[2], sys.argv[3]
            # (14 Dec) start clean: files left from an older run mixed into the new run's lines
            import shutil
            shutil.rmtree(d, ignore_errors=True)
            os.makedirs(d, exist_ok=True)
            try:
                a.kernels_output(ref, d, force=True, quiet=True, file_pattern=r".*\.(log|txt|json)$")
            except TypeError:
                a.kernels_output(ref, d, force=True, quiet=True)
            files, keep, last = [], [], []
            for root, _, names in os.walk(d):
                for n in names:
                    files.append(n)
                    if not n.endswith(".log") or os.path.abspath(root) != os.path.abspath(d):
                        continue   # only the run's own log (not logs inside tools it cloned)
                    raw = open(os.path.join(root, n), encoding="utf-8", errors="replace").read()
                    # a Kaggle log is a JSON list of {"data": "..."}; plain text otherwise
                    try:
                        text = "".join(x.get("data", "") for x in json.loads(raw))
                    except Exception:
                        text = raw
                    last = [l.strip()[:300] for l in text.splitlines() if l.strip()][-40:]
                    for line in text.splitlines():
                        if re.search(r"exam|✅|❌|⚠️|READY|NOT READY|stop|error|Error|%|score|habit-gemma", line):
                            keep.append(line.strip()[:300])
            return out({"files": files[:60], "tail": keep[-80:], "last": last})
        if cmd == "quota":
            try:
                q = a.quota_view() if hasattr(a, "quota_view") else None
            except Exception as e:
                return out({"error": str(e)[:200]})
            return out({"raw": str(q)[:600]})
        return out({"error": "unknown command " + cmd})
    except BaseException as e:
        return out({"error": str(e)[:400]})


if __name__ == "__main__":
    main()
