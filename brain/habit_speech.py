#!/usr/bin/env python3
"""habit-speech: Habit AI's own ear for WORDS — speech to text in Telugu + English, made free on Kaggle.

The owner, 13 Dec: "voice typing gets addresses, places, names and numbers wrong — can our ear be trained like the big
companies' ears?" Big companies train on huge amounts of speech. Habit starts from an open model that already hears many
languages (OpenAI's Whisper small, MIT licence) and teaches it OUR speech:
  1. Google FLEURS Telugu (CC BY 4.0), OpenSLR 66 Telugu (CC BY-SA 4.0) and AI4Bharat Kathbath Telugu (public, 1,218
     people from 203 districts who gave their voices for this): real Telugu in many voices and accents;
  2. office and everyday talk of Andhra Pradesh said by free voices (Piper: three Telugu voices and English voices):
     Acts and sections, survey and door numbers, mandals and villages, posts (Tahsildar, VRO, RDO), schemes, the app's
     own words — written the way Habit writes them (Telugu script, office terms in English letters, numbers in digits);
  3. an exam on what it never practised: real Telugu (FLEURS test) and office talk in voices it never heard. The new ear
     is kept ONLY if it makes fewer mistakes than plain Whisper small on BOTH.
No one's own voice is used, and nothing from the app or the office.

In a Kaggle notebook (Settings: GPU T4 x2, Internet on; secret HF_TOKEN — or started by the Habit server, which gives a
one-run ticket), one cell:

    !curl -fsSL https://raw.githubusercontent.com/kishorerevenue-svg/Big.D/main/brain/habit_speech.py -o habit_speech.py && python habit_speech.py --full

--test: a quick try (~40 minutes, not kept). --full: the real one (~3-4 hours). The ear goes to your public Hugging Face
repo <you>/habit-speech (public data only), with a small fast copy (CTranslate2 int8) for a computer without a GPU.
"""
import argparse
import io
import json
import math
import os
import random
import re
import shutil
import subprocess
import sys
import tarfile
import time
import zipfile

T0 = time.time()
SR = 16000
BASE = "openai/whisper-small"
VOICE_URL = "https://huggingface.co/rhasspy/piper-voices/resolve/main/"
VOICE_PATH = {"te_IN-maya-medium": "te/te_IN/maya/medium", "te_IN-padmavathi-medium": "te/te_IN/padmavathi/medium",
              "te_IN-venkatesh-medium": "te/te_IN/venkatesh/medium", "en_US-libritts_r-medium": "en/en_US/libritts_r/medium",
              "en_GB-vctk-medium": "en/en_GB/vctk/medium"}
SLR = ["https://www.openslr.org/resources/", "https://us.openslr.org/resources/", "https://openslr.elda.org/resources/"]
FLEURS = "https://huggingface.co/datasets/google/fleurs/resolve/main/data/te_in/"
KATH = "https://huggingface.co/datasets/ai4bharat/kathbath/resolve/main/data/"
MODES = {
    "test": dict(kath=["valid"], kath_max=300, kath_exam=80, fleurs_train=400, slr=["te_in_female"], slr_max=300, synth=800, synth_exam=120, fleurs_exam=120, steps=300,
                 voices=["te_IN-maya-medium", "en_US-libritts_r-medium"]),
    "full": dict(kath=["valid", "test_known"], kath_max=10 ** 9, kath_exam=400, fleurs_train=10 ** 9, slr=["te_in_female", "te_in_male"], slr_max=10 ** 9, synth=14000, synth_exam=400, fleurs_exam=400,
                 steps=4000, voices=list(VOICE_PATH)),
}


def say(msg):
    print(f"[{int((time.time() - T0) // 60):3d} min] {msg}", flush=True)


def stop(msg):
    print("\n❌ " + msg + "\n", flush=True)
    sys.exit(1)


def pip(*pkgs):
    subprocess.run([sys.executable, "-m", "pip", "install", "-q", *pkgs], check=False)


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
    if t and srv and name == "HF_TOKEN":
        import urllib.parse
        import urllib.request
        try:
            v = urllib.request.urlopen(f"{srv}/api/kaggle/secret?" + urllib.parse.urlencode({"t": t, "name": name}), timeout=30).read().decode().strip()
            if v:
                os.environ[name] = v
                return v
        except Exception as e:
            print("(couldn't get", name, "from the Habit server:", str(e)[:100], ")", flush=True)
    return ""


def fetch(urls, dest, tries=3):
    import requests
    if os.path.exists(dest) and os.path.getsize(dest) > 0:
        return dest
    last = None
    for u in ([urls] if isinstance(urls, str) else urls):
        for t in range(tries):
            try:
                with requests.get(u, stream=True, timeout=60) as r:
                    r.raise_for_status()
                    with open(dest + ".part", "wb") as f:
                        for c in r.iter_content(1 << 20):
                            f.write(c)
                os.replace(dest + ".part", dest)
                return dest
            except Exception as e:
                last = e
                time.sleep(3 + 5 * t)
    raise RuntimeError(f"couldn't download {os.path.basename(dest)}: {last}")


def to16k(data):
    import numpy as np
    import soundfile as sf
    from scipy.signal import resample_poly
    a, sr = sf.read(io.BytesIO(data), dtype="float32", always_2d=False)
    if a.ndim > 1:
        a = a.mean(1)
    if sr != SR:
        g = math.gcd(SR, sr)
        a = resample_poly(a, SR // g, sr // g)
    return np.clip(a, -1, 1).astype(np.float32)


# ---------------------------------------------------------------- 1. real Telugu speech
def fleurs(split, limit, work):
    """[(audio float32, text)] from Google FLEURS Telugu (CC BY 4.0)."""
    tsv = fetch(FLEURS + split + ".tsv", os.path.join(work, f"fleurs_{split}.tsv"))
    text = {}
    for line in open(tsv, encoding="utf-8"):
        p = line.rstrip("\n").split("\t")
        if len(p) > 2:
            text[p[1]] = p[2].strip()
    tgz = fetch(FLEURS + f"audio/{split}.tar.gz", os.path.join(work, f"fleurs_{split}.tar.gz"))
    out = []
    with tarfile.open(tgz) as tf:
        for m in tf:
            name = os.path.basename(m.name)
            if not m.isfile() or name not in text:
                continue
            try:
                out.append((to16k(tf.extractfile(m).read()), text[name]))
            except Exception:
                continue
            if len(out) >= limit:
                break
    return out


def openslr(which, limit, work):
    """[(audio, text)] from OpenSLR 66 Telugu (CC BY-SA 4.0)."""
    out = []
    for z in which:
        try:
            zp = fetch([m + f"66/{z}.zip" for m in SLR], os.path.join(work, z + ".zip"))
        except Exception as e:
            say(f"  OpenSLR {z} not available ({str(e)[:60]}); going on without it")
            continue
        with zipfile.ZipFile(zp) as zf:
            idx = [n for n in zf.namelist() if n.endswith("line_index.tsv")]
            if not idx:
                continue
            lines = zf.read(idx[0]).decode("utf-8", "replace").splitlines()
            wavs = {os.path.basename(n)[:-4]: n for n in zf.namelist() if n.endswith(".wav")}
            for line in lines:
                p = line.split("\t")
                if len(p) < 2 or p[0].strip() not in wavs:
                    continue
                try:
                    out.append((to16k(zf.read(wavs[p[0].strip()])), p[-1].strip()))
                except Exception:
                    continue
                if len(out) >= limit * (which.index(z) + 1) // len(which):
                    break
    return out


def _m4a(data):
    import numpy as np
    p = subprocess.run(["ffmpeg", "-v", "quiet", "-i", "pipe:0", "-f", "f32le", "-ac", "1", "-ar", str(SR), "pipe:1"], input=data, capture_output=True, timeout=60)
    return np.frombuffer(p.stdout, dtype=np.float32).copy() if p.returncode == 0 and p.stdout else None


def kathbath(splits, limit, work, hf):
    """[(audio, text)] Telugu from AI4Bharat Kathbath (many speakers and districts; the archives hold all 12 languages, so
    they are read as a stream and only the Telugu files kept)."""
    import requests
    h = {"Authorization": "Bearer " + hf} if hf else {}
    out = []
    for split in splits:
        try:
            meta = requests.get(KATH + f"metata_{split}.tsv", headers=h, timeout=120)
            meta.raise_for_status()
            lines = meta.text.splitlines()
            head = lines[0].split("\t")
            rows = [dict(zip(head, l.split("\t"))) for l in lines[1:]]
            te = {os.path.basename(r.get("path", "")): r.get("sentence", "").strip() for r in rows if r.get("language", "").lower().startswith("tel")}
            if not te:
                continue
            got = 0
            with requests.get(KATH + f"audio_{split}.tar", headers=h, stream=True, timeout=120) as r:
                r.raise_for_status()
                r.raw.decode_content = True
                with tarfile.open(fileobj=r.raw, mode="r|*") as tf:
                    for m in tf:
                        name = os.path.basename(m.name)
                        if not m.isfile() or name not in te or not te[name]:
                            continue
                        a = _m4a(tf.extractfile(m).read())
                        if a is not None and len(a) > SR // 2:
                            out.append((a, te[name]))
                            got += 1
                        if len(out) >= limit:
                            return out
            say(f"  Kathbath {split}: {got} Telugu sentences")
        except Exception as e:
            say(f"  Kathbath {split} not available ({str(e)[:80]}); going on without it")
    return out


# ---------------------------------------------------------------- 2. office talk in free voices
# (spoken by the voice, written as Habit writes it)
TERMS = [("ఇనామ్ యాక్ట్", "Inam Act"), ("రిజిస్ట్రేషన్ యాక్ట్", "Registration Act"), ("ల్యాండ్ రెవెన్యూ యాక్ట్", "Land Revenue Act"),
         ("అసైన్డ్ ల్యాండ్స్ యాక్ట్", "Assigned Lands Act"), ("ఆర్ ఓ ఆర్ యాక్ట్", "ROR Act"), ("తహసీల్దార్", "Tahsildar"),
         ("ఎం ఆర్ ఓ", "MRO"), ("ఆర్ డి ఓ", "RDO"), ("వి ఆర్ ఓ", "VRO"), ("వి ఆర్ ఏ", "VRA"), ("కలెక్టర్", "Collector"),
         ("జాయింట్ కలెక్టర్", "Joint Collector"), ("అడంగల్", "Adangal"), ("వన్ బి", "1-B"), ("ఆర్ ఓ ఆర్", "ROR"),
         ("మీ భూమి", "Meebhoomi"), ("వెబ్ ల్యాండ్", "Webland"), ("పట్టాదార్ పాస్ బుక్", "pattadar passbook"), ("మ్యుటేషన్", "mutation"),
         ("ఎన్‌క్రోచ్‌మెంట్", "encroachment"), ("ప్రొహిబిటెడ్ లిస్ట్", "prohibited list"), ("ఆధార్", "Aadhaar"), ("రేషన్ కార్డ్", "ration card"),
         ("పెన్షన్", "pension"), ("క్యాస్ట్ సర్టిఫికెట్", "caste certificate"), ("ఇన్‌కమ్ సర్టిఫికెట్", "income certificate"),
         ("స్పందన", "Spandana"), ("గ్రీవెన్స్", "grievance"), ("మెమో", "Memo"), ("ప్రొసీడింగ్స్", "proceedings"), ("సెక్షన్", "section"),
         ("లెటర్", "letter"), ("ఫైల్", "file"), ("అప్‌లోడ్", "upload"), ("స్క్రీన్‌షాట్", "screenshot"), ("పెట్", "pet"), ("హ్యాబిట్", "Habit"),
         ("ఆఫీస్", "office"), ("రిపోర్ట్", "report"), ("సర్వే", "survey"), ("విలేజ్ సెక్రటేరియట్", "Village Secretariat")]
PLACES = ["పెందుర్తి", "సబ్బవరం", "ఆనందపురం", "భీమునిపట్నం", "పద్మనాభం", "గాజువాక", "పెదగంట్యాడ", "గోపాలపట్నం", "అనకాపల్లి",
          "విశాఖపట్నం", "సింహాచలం", "చినగదిలి", "ములగాడ", "కొత్తవలస", "మధురవాడ", "అరకు", "నర్సీపట్నం", "చోడవరం", "యలమంచిలి", "పరవాడ"]
EN_PLACES = ["Pendurthi", "Sabbavaram", "Anandapuram", "Bheemunipatnam", "Gajuwaka", "Anakapalli", "Visakhapatnam", "Simhachalam", "Madhurawada"]
ONES = ["", "ఒకటి", "రెండు", "మూడు", "నాలుగు", "ఐదు", "ఆరు", "ఏడు", "ఎనిమిది", "తొమ్మిది"]
TEENS = ["పది", "పదకొండు", "పన్నెండు", "పదమూడు", "పద్నాలుగు", "పదిహేను", "పదహారు", "పదిహేడు", "పద్దెనిమిది", "పందొమ్మిది"]
TENS = ["", "", "ఇరవై", "ముప్పై", "నలభై", "యాభై", "అరవై", "డెబ్బై", "ఎనభై", "తొంభై"]
HUND = ["", "వంద", "రెండు వందల", "మూడు వందల", "నాలుగు వందల", "ఐదు వందల", "ఆరు వందల", "ఏడు వందల", "ఎనిమిది వందల", "తొమ్మిది వందల"]


def te_num(n):
    """1..999 in Telugu words."""
    h, r = divmod(n, 100)
    w = []
    if h:
        w.append(("నూట" if h == 1 else HUND[h]) if r else ("వంద" if h == 1 else HUND[h].replace("వందల", "వందలు")))
    if r >= 20:
        w.append(TENS[r // 10] + ((" " + ONES[r % 10]) if r % 10 else ""))
    elif r >= 10:
        w.append(TEENS[r - 10])
    elif r:
        w.append(ONES[r])
    return " ".join(w)


def te_line(r):
    """(spoken, written) — one sentence of office or everyday talk."""
    t1, t2 = r.sample(TERMS, 2)
    p, q, n, m = r.choice(PLACES), r.choice(PLACES), r.randint(1, 999), r.randint(1, 99)
    forms = [
        (f"సర్వే నంబర్ {te_num(n)} లో {te_num(m)} సెంట్లు", f"సర్వే నంబర్ {n} లో {m} సెంట్లు"),
        (f"{t1[0]} సెక్షన్ {te_num(m)} ప్రకారం", f"{t1[1]} section {m} ప్రకారం"),
        (f"{p} మండలం లో {t1[0]} ఎక్కడ ఉంది", f"{p} మండలం లో {t1[1]} ఎక్కడ ఉంది"),
        (f"{t1[0]} కి {t2[0]} కి తేడా ఏంటి", f"{t1[1]} కి {t2[1]} కి తేడా ఏంటి"),
        (f"{t1[0]} గారికి లెటర్ రాయి", f"{t1[1]} గారికి letter రాయి"),
        (f"జి ఓ నంబర్ {te_num(n)} చూపించు", f"G.O. నంబర్ {n} చూపించు"),
        (f"డోర్ నంబర్ {te_num(n)} {p}", f"డోర్ నంబర్ {n} {p}"),
        (f"{p} లో {t1[0]} స్టేటస్ ఏంటి", f"{p} లో {t1[1]} స్టేటస్ ఏంటి"),
        (f"ఈ {t1[0]} ని {t2[0]} లో పెట్టు", f"ఈ {t1[1]} ని {t2[1]} లో పెట్టు"),
        (f"{p} నుంచి {q} కి బస్సు ఎన్నింటికి", f"{p} నుంచి {q} కి బస్సు ఎన్నింటికి"),
        (f"{te_num(m)} రూపాయలు పంపించు", f"₹{m} పంపించు"),
        (f"హ్యాబిట్ {t1[0]} గురించి చెప్పు", f"Habit {t1[1]} గురించి చెప్పు"),
    ]
    return r.choice(forms)


def en_line(r):
    t1, t2 = r.sample(TERMS, 2)
    n, m, p = r.randint(1, 999), r.randint(1, 99), r.choice(EN_PLACES)
    forms = [f"Section {m} of the {t1[1]}", f"Survey number {n} in {p}", f"Send the {t2[1]} to the {t1[1]}",
             f"What is the difference between {t1[1]} and {t2[1]}?", f"Write a letter to the {t1[1]} of {p}", f"Door number {n}, {p}",
             f"Habit, show me G.O. number {n}", f"The {t1[1]} file is in {p} office"]
    s = r.choice(forms)
    return s, s


# ---------------------------------------------------------------- 2b. how people really ask (shapes only)
PATTERNS = []


def load_patterns():
    """The kinds of things people say to Habit — shapes only (numbers are {n}), each seen 3+ times, never anyone's voice.
    Given by the Habit server to a run it started (its one-run ticket)."""
    t, srv = os.environ.get("HABIT_TICKET", "").strip(), os.environ.get("HABIT_SERVER", "").strip().rstrip("/")
    if not (t and srv):
        return []
    import urllib.parse
    import urllib.request
    try:
        txt = urllib.request.urlopen(f"{srv}/api/kaggle/patterns?" + urllib.parse.urlencode({"t": t}), timeout=30).read().decode("utf-8")
        return [l.strip() for l in txt.splitlines() if l.strip()]
    except Exception as e:
        print("(couldn't get the ways people ask:", str(e)[:100], ")", flush=True)
        return []


SPOKEN_OF = sorted(((w.lower(), sp) for sp, w in TERMS), key=lambda x: -len(x[0]))


def pattern_line(r, pat):
    """(spoken, written, language) from a shape, or None when a Telugu voice couldn't say it."""
    te = bool(re.search(r"[\u0C00-\u0C7F]", pat))
    spoken, written = pat, pat
    while "{n}" in written:
        before = written.split("{n}", 1)[0].lower()
        n = r.randint(1, 60) if re.search(r"(section|sec\.?|సెక్షన్)\s*$", before) else r.randint(1, 999)
        written = written.replace("{n}", str(n), 1)
        spoken = spoken.replace("{n}", te_num(n) if te else str(n), 1)
    if te:
        low = spoken
        for w, sp in SPOKEN_OF:
            low = re.sub(r"(?i)(?<![A-Za-z])" + re.escape(w) + r"(?![A-Za-z])", sp, low)
        if re.search(r"[A-Za-z]", low):
            return None
        spoken = low
    return spoken, written, ("te" if te else "en")


_VOICES = {}


def _load(paths):
    from piper import PiperVoice
    for name, p in paths.items():
        try:
            _VOICES[name] = PiperVoice.load(p)
        except Exception as e:
            print("voice failed", name, e, flush=True)


def _speak(job):
    import numpy as np
    from scipy.signal import resample_poly
    from piper import SynthesisConfig
    name, spoken, seed, held = job
    v = _VOICES.get(name)
    if v is None:
        return None
    r = random.Random(seed)
    n = int(getattr(v.config, "num_speakers", 1) or 1)
    spk = r.randrange(n) if n > 1 else None
    if n > 7:                                    # the exam's speakers (every 7th) never appear in practice
        while (spk % 7 == 0) != held:
            spk = r.randrange(n)
    cfg = SynthesisConfig(speaker_id=spk, length_scale=r.uniform(0.85, 1.25), noise_scale=r.uniform(0.5, 0.85),
                          noise_w_scale=r.uniform(0.6, 1.0), normalize_audio=True)
    try:
        a = np.concatenate([c.audio_int16_array for c in v.synthesize(spoken, syn_config=cfg)]).astype(np.float32) / 32768
    except Exception:
        return None
    sr = int(getattr(v.config, "sample_rate", 22050))
    if sr != SR:
        g = math.gcd(SR, sr)
        a = resample_poly(a, SR // g, sr // g)
    if len(a) < SR // 2 or len(a) > SR * 25:
        return None
    a = a + np.random.default_rng(seed).normal(0, r.uniform(0.0005, 0.006), len(a))   # a little room noise
    return a.astype(np.float32)


def synth(paths, count, seed, held):
    from multiprocessing import Pool
    r = random.Random(seed)
    te = [n for n in paths if n.startswith("te_")]
    en = [n for n in paths if n.startswith("en_")]
    jobs, texts = [], []
    for i in range(count * 12 // 10):
        if PATTERNS and r.random() < 0.3:                 # how people really ask, in free voices
            pl = pattern_line(r, r.choice(PATTERNS))
            if pl and ((pl[2] == "te" and te) or (pl[2] == "en" and en)):
                jobs.append((r.choice(te if pl[2] == "te" else en), pl[0], r.randrange(1 << 30), held))
                texts.append(pl[1])
                continue
        if te and (not en or r.random() < 0.75):
            spoken, written = te_line(r)
            name = r.choice(te)
        else:
            spoken, written = en_line(r)
            name = r.choice(en)
        jobs.append((name, spoken, r.randrange(1 << 30), held))
        texts.append(written)
    out = []
    with Pool(max(1, os.cpu_count() or 2), initializer=_load, initargs=(paths,)) as p:
        for i, a in enumerate(p.imap(_speak, jobs, chunksize=8)):
            if a is not None:
                out.append((a, texts[i]))
            if len(out) >= count:
                break
    return out


# ---------------------------------------------------------------- 3. the exam
def errors(model, proc, data, device, batch=16):
    """Word and letter error rates (%) on [(audio, text)]."""
    import torch
    import jiwer
    model.eval()
    hyp, ref = [], []
    for i in range(0, len(data), batch):
        part = data[i:i + batch]
        x = proc.feature_extractor([a for a, _ in part], sampling_rate=SR, return_tensors="pt").input_features.to(device, model.dtype)
        with torch.no_grad():
            ids = model.generate(x, language="te", task="transcribe", max_new_tokens=400)
        hyp += [proc.tokenizer.decode(t, skip_special_tokens=True).strip() for t in ids]
        ref += [t for _, t in part]
    norm = lambda s: re.sub(r"\s+", " ", re.sub(r"[.,!?;:\"'।]", " ", s.lower())).strip() or "-"
    H, R = [norm(h) for h in hyp], [norm(r) for r in ref]
    return round(100 * jiwer.wer(R, H), 1), round(100 * jiwer.cer(R, H), 1), list(zip(ref[:3], hyp[:3]))


# ---------------------------------------------------------------- main
def main():
    ap = argparse.ArgumentParser()
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument("--test", action="store_true")
    g.add_argument("--full", action="store_true")
    ap.add_argument("--work", default="/kaggle/working/speech" if os.path.isdir("/kaggle") else "speech_work")
    ap.add_argument("--no-upload", action="store_true")
    a = ap.parse_args()
    cfg = MODES["full" if a.full else "test"]
    os.makedirs(a.work, exist_ok=True)
    say(f"habit-speech · {'full' if a.full else 'test'} run · start: {BASE}")
    say("getting the tools (2-3 minutes)…")
    pip("transformers>=4.44", "accelerate", "jiwer", "soundfile", "scipy", "requests", "huggingface_hub", "piper-tts>=1.3", "onnxruntime")
    import numpy as np
    import torch
    if not torch.cuda.is_available():
        stop("there is no GPU. In the notebook: Settings › Accelerator › GPU T4 x2, then run again.")
    device = "cuda"
    hf = secret("HF_TOKEN")
    if not hf and not a.no_upload:
        stop("no Hugging Face token: add the secret HF_TOKEN (Write) in Add-ons › Secrets, or let the Habit server start the run.")

    say("1/5 real Telugu speech (Google FLEURS, OpenSLR 66)…")
    train = fleurs("train", cfg["fleurs_train"], a.work)
    say(f"  FLEURS train: {len(train)}")
    slr = openslr(cfg["slr"], cfg["slr_max"], a.work)
    say(f"  OpenSLR 66: {len(slr)}")
    kath = kathbath(cfg["kath"], cfg["kath_max"], a.work, hf)
    say(f"  Kathbath (many voices and districts): {len(kath)}")
    exam_accent = kathbath(["test_unknown"], cfg["kath_exam"], a.work, hf)
    say(f"  exam (Kathbath, people it never heard): {len(exam_accent)}")
    exam_real = fleurs("test", cfg["fleurs_exam"], a.work)
    say(f"  exam (FLEURS test, never practised): {len(exam_real)}")

    say("2/5 office talk in free voices…")
    paths = {}
    vd = os.path.join(a.work, "voices")
    os.makedirs(vd, exist_ok=True)
    for name in cfg["voices"]:
        base = VOICE_URL + VOICE_PATH[name] + "/" + name
        try:
            fetch(base + ".onnx.json", os.path.join(vd, name + ".onnx.json"))
            paths[name] = fetch(base + ".onnx", os.path.join(vd, name + ".onnx"))
        except Exception as e:
            say(f"  voice {name} not available ({str(e)[:60]})")
    if not any(n.startswith("te_") for n in paths):
        stop("the Telugu voices couldn't be downloaded. Check that Internet is on and run again.")
    PATTERNS[:] = load_patterns()
    say(f"  the ways people ask Habit (shapes only, no one's voice): {len(PATTERNS)}")
    office = synth(paths, cfg["synth"], 1, False)
    exam_office = synth(paths, cfg["synth_exam"], 99, True)
    say(f"  office talk: {len(office)} to practise, {len(exam_office)} for the exam (other speakers)")
    data = train + slr + kath + office
    random.Random(3).shuffle(data)
    if len(data) < 200:
        stop("too little speech came down; check Internet and run again.")

    say(f"3/5 the exam before learning (plain {BASE})…")
    from transformers import WhisperForConditionalGeneration, WhisperProcessor
    proc = WhisperProcessor.from_pretrained(BASE, language="te", task="transcribe")
    model = WhisperForConditionalGeneration.from_pretrained(BASE, torch_dtype=torch.float16).to(device)
    b_real = errors(model, proc, exam_real, device)
    b_off = errors(model, proc, exam_office, device)
    b_acc = errors(model, proc, exam_accent, device) if exam_accent else None
    if b_acc:
        say(f"  plain Whisper small — Telugu from people it never heard: {b_acc[0]}% / {b_acc[1]}%")
    say(f"  plain Whisper small — real Telugu: {b_real[0]}% words / {b_real[1]}% letters wrong · office talk: {b_off[0]}% / {b_off[1]}%")
    del model
    torch.cuda.empty_cache()

    say(f"4/5 learning ({cfg['steps']} steps, about {len(data)} sentences)…")
    model = WhisperForConditionalGeneration.from_pretrained(BASE).to(device)
    model.config.forced_decoder_ids = None
    model.generation_config.language = "te"
    model.generation_config.task = "transcribe"
    model.config.use_cache = False
    model.gradient_checkpointing_enable()
    opt = torch.optim.AdamW(model.parameters(), lr=1e-5, weight_decay=0.01)
    warm, steps, bs = 200 if a.full else 30, cfg["steps"], 16
    sched = torch.optim.lr_scheduler.LambdaLR(opt, lambda s: min(1.0, (s + 1) / warm) * max(0.05, 1 - s / steps))
    scaler = torch.cuda.amp.GradScaler()
    prefix = proc.tokenizer("", add_special_tokens=True).input_ids[:-1]     # <|startoftranscript|><|te|><|transcribe|><|notimestamps|>
    eos = proc.tokenizer.eos_token_id
    model.train()
    r = random.Random(5)
    for s in range(steps):
        part = [data[r.randrange(len(data))] for _ in range(bs)]
        x = proc.feature_extractor([au[:SR * 30] for au, _ in part], sampling_rate=SR, return_tensors="pt").input_features.to(device)
        lab = [prefix + proc.tokenizer(t, add_special_tokens=False).input_ids[:400] + [eos] for _, t in part]
        L = max(len(l) for l in lab)
        y = torch.full((bs, L), -100, dtype=torch.long)
        for i, l in enumerate(lab):
            y[i, :len(l)] = torch.tensor(l)
        dec_in = y[:, :-1].clone()
        dec_in[dec_in == -100] = eos
        target = y[:, 1:].clone()
        with torch.autocast("cuda", dtype=torch.float16):
            out = model(input_features=x, decoder_input_ids=dec_in.to(device))
            loss = torch.nn.functional.cross_entropy(out.logits.float().reshape(-1, out.logits.size(-1)), target.to(device).reshape(-1), ignore_index=-100)
        opt.zero_grad()
        scaler.scale(loss).backward()
        scaler.unscale_(opt)
        torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
        scaler.step(opt)
        scaler.update()
        sched.step()
        if s % 100 == 0 or s == steps - 1:
            say(f"  step {s}/{steps} · loss {loss.item():.3f}")

    say("5/5 the exam after learning…")
    model.config.use_cache = True
    model = model.half()
    n_real = errors(model, proc, exam_real, device)
    n_off = errors(model, proc, exam_office, device)
    n_acc = errors(model, proc, exam_accent, device) if exam_accent else None
    if n_acc:
        say(f"  habit-speech — Telugu from people it never heard: {n_acc[0]}% / {n_acc[1]}%")
    say(f"  habit-speech — real Telugu: {n_real[0]}% words / {n_real[1]}% letters wrong · office talk: {n_off[0]}% / {n_off[1]}%")
    for ref, hyp in n_off[2]:
        say(f"    said: {ref}\n           wrote: {hyp}")
    better = n_real[1] <= b_real[1] and n_off[1] < b_off[1] and (not n_acc or n_acc[1] <= b_acc[1])
    result = {"base": BASE, "plain": {"real": b_real[:2], "office": b_off[:2]}, "habit": {"real": n_real[:2], "office": n_off[:2], "accents": n_acc[:2] if n_acc else None}, "plain_accents": b_acc[:2] if b_acc else None,
              "kept": better, "mode": "full" if a.full else "test", "at": time.strftime("%Y-%m-%d %H:%M")}
    print("EXAM " + json.dumps(result, ensure_ascii=False), flush=True)
    if not better:
        print(f"\n❌ habit-speech is NOT READY: it didn't beat plain Whisper on both parts "
              f"(letters wrong — real: {n_real[1]}% vs {b_real[1]}%, office: {n_off[1]}% vs {b_off[1]}%). Nothing was changed.", flush=True)
        return
    if not a.full or a.no_upload:
        print("\n✅ THE TEST WORKED (a test run is not kept).", flush=True)
        return

    say("keeping it: your Hugging Face repo <you>/habit-speech…")
    out = os.path.join(a.work, "habit-speech")
    model.float().save_pretrained(out)
    proc.save_pretrained(out)
    from transformers import WhisperTokenizerFast
    WhisperTokenizerFast.from_pretrained(BASE).save_pretrained(out)      # tokenizer.json: the fast copy needs it
    try:                                                   # the small fast copy for a computer without a GPU
        pip("ctranslate2", "faster-whisper")
        subprocess.run(["ct2-transformers-converter", "--model", out, "--output_dir", os.path.join(out, "ct2"), "--quantization", "int8",
                        "--copy_files", "tokenizer.json", "preprocessor_config.json"], check=False)
    except Exception as e:
        say(f"  (the fast copy couldn't be made: {str(e)[:80]})")
    json.dump(result, open(os.path.join(out, "exam.json"), "w"), ensure_ascii=False, indent=1)
    from huggingface_hub import HfApi
    api = HfApi(token=hf)
    user = api.whoami()["name"]
    repo = f"{user}/habit-speech"
    api.create_repo(repo, exist_ok=True, private=False)
    api.upload_folder(folder_path=out, repo_id=repo, commit_message=f"habit-speech {result['at']}: letters wrong real {n_real[1]}%, office {n_off[1]}%")
    print(f"\n✅ habit-speech IS READY: https://huggingface.co/{repo} — letters wrong: real Telugu {b_real[1]}% → {n_real[1]}%, "
          f"office talk {b_off[1]}% → {n_off[1]}%", flush=True)


if __name__ == "__main__":
    main()
