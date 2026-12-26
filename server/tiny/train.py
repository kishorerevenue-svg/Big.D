"""
🧩 Habit's tiny classifiers (26 Dec, the owner: "yes all").
Small, fast, free models that run on the server (tinycls.js) and the phone (TinyCls.kt) with no brain and no limit:
intent (words → phone action), scam (message → scam / safe / promo), doc (office paper → kind).

Model: hashed character n-grams (2-4) + words → logistic regression. The SAME hash (FNV-1a 32 on UTF-8) and the SAME
features are built in Python, JavaScript and Kotlin, so a model trained here works everywhere.
The examples are written by Claude for these narrow classifiers (Anthropic's terms allow training models that don't
compete with Claude, such as classifiers) — they are never used for habit-gemma, the talking brain.

python3 server/tiny/train.py intent   → server/tiny/intent.json (+ the score on the held-out set and on test_<name>.jsonl)
"""
import json, sys, math, base64, random, unicodedata, importlib, os
import numpy as np
from scipy.sparse import csr_matrix
from sklearn.linear_model import LogisticRegression

HERE = os.path.dirname(os.path.abspath(__file__))
B = 1 << 15

def norm(t):
    t = unicodedata.normalize("NFC", str(t)).lower()
    t = "".join(ch if (ch.isalnum() or unicodedata.category(ch).startswith("M")) else " " for ch in t)
    return " ".join(t.split())

def fnv(s):
    h = 0x811C9DC5
    for b in s.encode("utf-8"):
        h ^= b; h = (h * 0x01000193) & 0xFFFFFFFF
    return h

def feats(t, b=B):
    t = norm(t); out = {}
    p = " " + t + " "
    for n in (2, 3, 4):
        for i in range(len(p) - n + 1):
            k = fnv("c" + p[i:i + n]) % b; out[k] = out.get(k, 0) + 1
    for w in t.split():
        k = fnv("w" + w) % b; out[k] = out.get(k, 0) + 1
    ws = t.split()
    for i in range(len(ws) - 1):
        k = fnv("b" + ws[i] + " " + ws[i + 1]) % b; out[k] = out.get(k, 0) + 1
    v = {k: 1 + math.log(c) for k, c in out.items()}
    s = math.sqrt(sum(x * x for x in v.values())) or 1
    return {k: x / s for k, x in v.items()}

def matrix(texts, b=B):
    rows, cols, vals = [], [], []
    for r, t in enumerate(texts):
        for k, x in feats(t, b).items(): rows.append(r); cols.append(k); vals.append(x)
    return csr_matrix((vals, (rows, cols)), shape=(len(texts), b), dtype=np.float32)

def load(path):
    out = []
    with open(path, encoding="utf-8") as f:
        for l in f:
            l = l.strip()
            if l: o = json.loads(l); out.append((o["text"], o["label"]))
    return out

def main(name, C=8.0):
    gen = importlib.import_module("gen_" + name)
    data = gen.examples(); random.seed(7); random.shuffle(data)
    labels = sorted(set(l for _, l in data))
    cut = int(len(data) * 0.85); tr, ho = data[:cut], data[cut:]
    X = matrix([t for t, _ in tr]); y = np.array([labels.index(l) for _, l in tr])
    m = LogisticRegression(C=C, max_iter=3000); m.fit(X, y)
    def score(rows, show=False):
        if not rows: return None
        p = m.predict(matrix([t for t, _ in rows])); ok = 0
        for (t, l), k in zip(rows, p):
            if labels[k] == l: ok += 1
            elif show: print("   ✗", l, "→", labels[k], "|", t[:70])
        return round(100 * ok / len(rows), 1)
    test = os.path.join(HERE, "test_" + name + ".jsonl")
    hand = load(test) if os.path.exists(test) else []
    s_ho, s_hand = score(ho), score(hand, show=True)
    # (the shipped model learns from every example)
    Xa = matrix([t for t, _ in data]); ya = np.array([labels.index(l) for _, l in data]); m.fit(Xa, ya)
    W = m.coef_ if len(labels) > 2 else np.vstack([-m.coef_[0], m.coef_[0]])
    bias = m.intercept_ if len(labels) > 2 else np.array([-m.intercept_[0], m.intercept_[0]])
    scale = np.maximum(np.abs(W).max(axis=1), 1e-6) / 127.0
    q = np.clip(np.round(W / scale[:, None]), -127, 127).astype(np.int8)
    out = {"name": name, "v": 1, "B": B, "labels": labels, "scale": [float(x) for x in scale], "bias": [float(x) for x in bias],
           "w": base64.b64encode(q.tobytes()).decode(), "examples": len(data), "score": {"heldOut": s_ho, "handTest": s_hand, "handN": len(hand)}}
    json.dump(out, open(os.path.join(HERE, name + ".json"), "w"))
    # the same numbers the JS/Kotlin code must give, for the self-check
    chk = [(t, [float(x) for x in (W @ matrix([t]).toarray()[0] + bias)]) for t, _ in data[:5]]
    json.dump([{"text": t, "logits": l} for t, l in chk], open(os.path.join(HERE, name + ".check.json"), "w"), ensure_ascii=False)
    print(name, "examples", len(data), "labels", len(labels), "held-out", s_ho, "% · hand test", s_hand, "% of", len(hand),
          "· size", os.path.getsize(os.path.join(HERE, name + ".json")) // 1024, "KB")

if __name__ == "__main__":
    sys.path.insert(0, HERE); main(sys.argv[1], float(sys.argv[2]) if len(sys.argv) > 2 else 8.0)
