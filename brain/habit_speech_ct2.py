#!/usr/bin/env python3
"""Makes the small fast copy of habit-speech (CTranslate2 int8, for faster-whisper on a computer without a GPU) and puts it
in the same Hugging Face repo, folder ct2/. Runs on Kaggle without a GPU in a few minutes; the Habit server starts it.
(14 Dec: the copy wasn't made in the training run — the converter needs tokenizer.json next to the model.)"""
import os
import subprocess
import sys
import urllib.parse
import urllib.request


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


subprocess.run([sys.executable, "-m", "pip", "install", "-q", "transformers>=4.44", "ctranslate2", "huggingface_hub", "sentencepiece"], check=False)
from huggingface_hub import HfApi, snapshot_download
from transformers import WhisperTokenizerFast

hf = secret("HF_TOKEN")
if not hf:
    print("❌ no Hugging Face token"); sys.exit(1)
api = HfApi(token=hf)
repo = api.whoami()["name"] + "/habit-speech"
src = snapshot_download(repo, token=hf, ignore_patterns=["ct2/*"])
print("downloaded", src, flush=True)
tok_dir = "/kaggle/working/tok" if os.path.isdir("/kaggle") else "tok"
WhisperTokenizerFast.from_pretrained(src).save_pretrained(tok_dir)          # makes tokenizer.json
work = "/kaggle/working/hs" if os.path.isdir("/kaggle") else "hs"
subprocess.run(["cp", "-r", src + "/.", work], check=True) if not os.path.exists(work) else None
subprocess.run(["cp", os.path.join(tok_dir, "tokenizer.json"), work], check=True)
out = os.path.join(work, "ct2")
copy = [f for f in ["tokenizer.json", "preprocessor_config.json"] if os.path.exists(os.path.join(work, f))]
r = subprocess.run(["ct2-transformers-converter", "--model", work, "--output_dir", out, "--quantization", "int8", "--force", "--copy_files", *copy])
if r.returncode != 0 or not os.path.exists(os.path.join(out, "model.bin")):
    print("❌ the fast copy couldn't be made"); sys.exit(1)
api.upload_folder(folder_path=out, path_in_repo="ct2", repo_id=repo, commit_message="habit-speech: fast int8 copy (CTranslate2) for computers without a GPU")
print(f"\n✅ habit-speech fast copy READY: https://huggingface.co/{repo}/tree/main/ct2", flush=True)
