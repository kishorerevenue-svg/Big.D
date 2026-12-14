#!/usr/bin/env python3
"""Makes habit-gemma SMALL for a home PC without a graphics card: the trained brain's GGUF (≈9 GB) → Q4_K_M (≈3 GB),
with llama.cpp's own tool, checks that it still loads and answers, and puts it in the same private Hugging Face repo;
report.json then points at the small file, so the Habit server hands THIS one to the home PC.
(14 Dec: run #5 passed the exam at 88% but its file was too big for the PC; this brings it home today, not on Saturday.)
Runs on Kaggle without a GPU (~20-30 minutes); the Habit server starts it and gives the Hugging Face token with a one-run ticket."""
import json
import os
import subprocess
import sys
import time
import urllib.parse
import urllib.request

T0 = time.time()
WORK = "/kaggle/working" if os.path.isdir("/kaggle") else os.path.abspath("q4work")
os.makedirs(WORK, exist_ok=True)
# the tools and the big files live OUTSIDE the saved output (14 Dec: run v1 kept the whole llama.cpp tree in the output,
# thousands of files, so Kaggle refused to list it and nobody could read what happened)
BIG = "/tmp/q4" if os.path.isdir("/kaggle") else os.path.abspath("q4big")
os.makedirs(BIG, exist_ok=True)


def say(m):
    print(f"[{int((time.time() - T0) // 60):3d} min] {m}", flush=True)


def stop(m):
    print("\n❌ " + m, flush=True)
    sys.exit(1)


def secret(name):
    v = os.environ.get(name, "").strip()
    if v:
        return v
    try:
        from kaggle_secrets import UserSecretsClient
        v = (UserSecretsClient().get_secret(name) or "").strip()
        if v:
            return v
    except Exception:
        pass
    t, srv = os.environ.get("HABIT_TICKET", "").strip(), os.environ.get("HABIT_SERVER", "").strip().rstrip("/")
    if t and srv:
        return urllib.request.urlopen(f"{srv}/api/kaggle/secret?" + urllib.parse.urlencode({"t": t, "name": name}), timeout=30).read().decode().strip()
    return ""


subprocess.run([sys.executable, "-m", "pip", "install", "-q", "huggingface_hub"], check=False)
from huggingface_hub import HfApi, hf_hub_download

hf = secret("HF_TOKEN")
if not hf:
    stop("no Hugging Face token")
api = HfApi(token=hf)
repo = os.environ.get("HABIT_MODEL_REPO") or api.whoami()["name"] + "/habit-gemma"
rep = json.load(open(hf_hub_download(repo, "report.json", token=hf, local_dir=WORK)))
g = rep.get("gguf") or {}
# (14 Dec evening) TWO copies from the trained brain: Q4 (≈3.3 GB, today's PC, fast) and Q6 (≈4.4 GB, almost no loss:
# for a measured choice on the 16 GB PC and for a small graphics card); the trained file itself (Q8, ≈9.3 GB for E4B)
# stays as gguf_big for a card that holds it
if str(g.get("quant", "")).lower().startswith("q") and rep.get("gguf_big"):
    g = rep["gguf_big"]
src_name = g.get("file")
if not src_name:
    stop("report.json has no GGUF file")
WANT = [("q4_k_m", "Q4_K_M", "gguf"), ("q6_k", "Q6_K", "gguf_q6")]
WANT = [w for w in WANT if w[0] != str(g.get("quant", "")).lower()]     # never "make" the copy the source already is
todo = [w for w in WANT if not ((rep.get(w[2]) or {}).get("quant") == w[0] and (rep.get(w[2]) or {}).get("from") == src_name)]
if not todo:
    print(f"\n✅ already made: Q4 and Q6 from {src_name} — nothing to do", flush=True)
    sys.exit(0)
say(f"the brain to make small: {src_name} ({(g.get('bytes') or 0) / 2**30:.1f} GB, {g.get('quant')}) → " + ", ".join(w[1] for w in todo))

say("building llama.cpp's tools (5-10 minutes)…")
lc = os.path.join(BIG, "llama.cpp")
if not os.path.isdir(lc):
    subprocess.run(["git", "clone", "--depth", "1", "https://github.com/ggml-org/llama.cpp", lc], check=True)
subprocess.run(["cmake", "-S", lc, "-B", os.path.join(lc, "build"), "-DGGML_NATIVE=OFF", "-DLLAMA_CURL=OFF", "-DCMAKE_BUILD_TYPE=Release"], check=True,
               stdout=subprocess.DEVNULL)
subprocess.run(["cmake", "--build", os.path.join(lc, "build"), "--target", "llama-quantize", "-j", str(os.cpu_count() or 4)], check=True,
               stdout=subprocess.DEVNULL)
# the program that answers changed names over time (llama-cli → llama-completion for one-shot answers): build what exists
for tgt in ("llama-completion", "llama-simple", "llama-cli"):
    subprocess.run(["cmake", "--build", os.path.join(lc, "build"), "--target", tgt, "-j", str(os.cpu_count() or 4)], check=False,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
binq = os.path.join(lc, "build", "bin", "llama-quantize")
B = lambda n: os.path.join(lc, "build", "bin", n)

say("downloading the big brain…")
src = hf_hub_download(repo, src_name, token=hf, local_dir=BIG)
P = "Say hello in Telugu."


def answers(out):
    """Does the made file load and answer? (llama-cli no longer takes -no-cnv: llama-completion first)"""
    said, err = "", ""
    for cmd in ([B("llama-completion"), "-m", out, "-p", P, "-n", "24", "-no-cnv", "--temp", "0"],
                [B("llama-simple"), "-m", out, "-n", "24", P],
                [B("llama-cli"), "-m", out, "-p", P, "-n", "24", "-st", "--temp", "0"]):
        if not os.path.exists(cmd[0]):
            continue
        try:
            c = subprocess.run(cmd, capture_output=True, text=True, timeout=900, stdin=subprocess.DEVNULL)
            said, err = (c.stdout or "")[-300:], (c.stderr or "")[-800:]
            if c.returncode == 0 and said.strip():
                say(os.path.basename(cmd[0]) + " answered: " + said.strip().replace("\n", " ")[-160:])
                return True
            say(os.path.basename(cmd[0]) + f" didn't (code {c.returncode})")
        except Exception as e:
            err = str(e)[:200]
    print(err)
    return False


made = []
for quant, QT, key in todo:
    out_name = f"habit-gemma-{quant}.gguf"
    out = os.path.join(BIG, out_name)
    say(f"making the {QT} copy…")
    r = subprocess.run([binq, "--allow-requantize", src, out, QT, str(os.cpu_count() or 4)], capture_output=True, text=True)
    if r.returncode != 0 or not os.path.exists(out):
        print(r.stdout[-1500:], r.stderr[-1500:])
        say(f"❌ llama-quantize couldn't make {QT}")
        continue
    size = os.path.getsize(out)
    say(f"{QT}: {size / 2**30:.2f} GB — checking that it loads and answers…")
    if not answers(out):
        say(f"❌ the {QT} copy didn't answer; not sent")
        os.remove(out)
        continue
    api.upload_file(path_or_fileobj=out, path_in_repo=out_name, repo_id=repo, commit_message=f"habit-gemma {QT} for the home PC")
    rep[key] = {"file": out_name, "bytes": size, "quant": quant, "from": src_name}
    made.append(f"{QT} {size / 2**30:.2f} GB")
    os.remove(out)          # room for the next copy (the notebook's disk)
if not made:
    stop("no small copy could be made")
rep["gguf_big"] = g
if not str((rep.get("gguf") or {}).get("quant", "")).startswith("q"):
    rep["gguf"] = rep.get("gguf_q6") or g      # (never leave the PC pointed at the big file)
p = os.path.join(WORK, "report.json")
json.dump(rep, open(p, "w"), indent=1)
api.upload_file(path_or_fileobj=p, path_in_repo="report.json", repo_id=repo, commit_message="report: the home PC's copies (Q4 / Q8 / full)")
try:
    os.remove(src)
except Exception:
    pass
print(f"\n✅ habit-gemma SMALL IS READY: {', '.join(made)} — the home PC can take it now", flush=True)
