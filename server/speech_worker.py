#!/usr/bin/env python3
"""Habit's own ear (habit-speech: Whisper small taught Telugu + office talk) — a small helper the server keeps running.
One JSON line in: {"id": n, "wav": "<base64 WAV>", "lang": "te"} → one JSON line out: {"id": n, "text": "..."}.
The model (public, CTranslate2 int8) comes once from Hugging Face: <HABIT_SPEECH_REPO>/ct2."""
import base64
import io
import json
import os
import sys

REPO = os.environ.get("HABIT_SPEECH_REPO", "kishore7479/habit-speech")


def out(x):
    sys.stdout.write(json.dumps(x, ensure_ascii=False) + "\n")
    sys.stdout.flush()


try:
    from faster_whisper import WhisperModel
    from huggingface_hub import snapshot_download
    path = snapshot_download(REPO, allow_patterns=["ct2/*"])
    model = WhisperModel(os.path.join(path, "ct2"), device="cpu", compute_type="int8", cpu_threads=max(1, os.cpu_count() or 1))
    out({"ready": True})
except Exception as e:
    out({"ready": False, "error": str(e)[:300]})
    sys.exit(1)

for line in sys.stdin:
    try:
        j = json.loads(line)
        segs, _ = model.transcribe(io.BytesIO(base64.b64decode(j["wav"])), language=(j.get("lang") or "te")[:2], beam_size=1, vad_filter=True)
        out({"id": j.get("id"), "text": " ".join(s.text.strip() for s in segs).strip()})
    except Exception as e:
        out({"id": j.get("id") if isinstance(j, dict) else None, "error": str(e)[:200]})
