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
src_name = g.get("file")
if not src_name:
    stop("report.json has no GGUF file")
if str(g.get("quant", "")).lower().startswith("q4"):
    print(f"\n✅ already small: {src_name} ({g.get('quant')}) — nothing to do", flush=True)
    sys.exit(0)
say(f"the brain to make small: {src_name} ({(g.get('bytes') or 0) / 2**30:.1f} GB, {g.get('quant')})")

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
out_name = "habit-gemma-q4_k_m.gguf"
out = os.path.join(BIG, out_name)
say("making it small (Q4_K_M)…")
r = subprocess.run([binq, "--allow-requantize", src, out, "Q4_K_M", str(os.cpu_count() or 4)], capture_output=True, text=True)
if r.returncode != 0 or not os.path.exists(out):
    print(r.stdout[-1500:], r.stderr[-1500:])
    stop("llama-quantize couldn't make the small file")
os.remove(src)
size = os.path.getsize(out)
say(f"small file: {size / 2**30:.2f} GB")

say("checking that it loads and answers…")
ok, said, err = False, "", ""
P = "Say hello in Telugu."
tries = [[B("llama-completion"), "-m", out, "-p", P, "-n", "24", "-no-cnv", "--temp", "0"],
         [B("llama-simple"), "-m", out, "-n", "24", P],
         [B("llama-cli"), "-m", out, "-p", P, "-n", "24", "-no-cnv", "--temp", "0"],
         [B("llama-cli"), "-m", out, "-p", P, "-n", "24", "-st", "--temp", "0"]]
for cmd in tries:
    if not os.path.exists(cmd[0]):
        continue
    try:
        c = subprocess.run(cmd, capture_output=True, text=True, timeout=900, stdin=subprocess.DEVNULL)
        said, err = (c.stdout or "")[-300:], (c.stderr or "")[-800:]
        ok = c.returncode == 0 and bool(said.strip())
        say(os.path.basename(cmd[0]) + (" answered" if ok else f" didn't (code {c.returncode})"))
    except Exception as e:
        err = str(e)[:200]
    if ok:
        break
if not ok:
    print(err)
    stop("the small brain didn't load")
say("it answered: " + said.strip().replace("\n", " ")[-160:])

say("putting it in your Hugging Face…")
api.upload_file(path_or_fileobj=out, path_in_repo=out_name, repo_id=repo, commit_message="habit-gemma small (Q4_K_M) for a home PC without a GPU")
rep["gguf_big"] = g
rep["gguf"] = {"file": out_name, "bytes": size, "quant": "q4_k_m", "from": src_name}
p = os.path.join(WORK, "report.json")
json.dump(rep, open(p, "w"), indent=1)
api.upload_file(path_or_fileobj=p, path_in_repo="report.json", repo_id=repo, commit_message="report: the home PC gets the small brain")
# don't keep 13 GB of brain files in the notebook's saved output
for f in os.listdir(BIG):
    if f.endswith(".gguf"):
        try: os.remove(os.path.join(BIG, f))
        except Exception: pass
print(f"\n✅ habit-gemma SMALL IS READY: {out_name} ({size / 2**30:.2f} GB) — the home PC can take it now", flush=True)
