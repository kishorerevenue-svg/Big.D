"""Habit Studio: explainer videos (whiteboard and motion-graphics styles), made fully on our server, no GPU.

A plan (JSON, from studio.js) has scenes: a title card, points, numbered steps, a warning, a big number (a helpline),
and the end card. Pillow draws the moving pictures (paper or a dark glowing background, cards, icons, highlighter
marks, the Habit puppy presenting in the corner with its mouth moving with the voice); the Telugu and English words
are drawn by the video's subtitles engine (libass, with "complex shaping", so Telugu letters join correctly) and come
in with small animations. The narration (our free Telugu voice, one file per scene) and the music are mixed in.

    python3 explainer.py plan.json   ->  writes plan["out"] (MP4, 720x1280) and plan["poster"] (JPG); prints {"dur": s}
"""
import json, math, os, random, subprocess, sys, wave, struct
from PIL import Image, ImageDraw, ImageFilter

W, H, FPS = 720, 1280, 24
HERE = os.path.dirname(os.path.abspath(__file__))
ART = os.path.join(HERE, "..", "assets", "cartoon")

STYLES = {
    # paper whiteboard: dark ink, marker colours
    "board": {"bg": (250, 248, 242), "ink": (34, 40, 52), "sub": (90, 98, 112), "card": (255, 255, 255), "line": (222, 218, 206),
              "accent": [(37, 99, 235), (234, 88, 12), (22, 163, 74), (190, 24, 93)], "warn": (220, 38, 38), "hl": (253, 224, 71)},
    # motion graphics: deep navy with glowing colours
    "neon": {"bg": (13, 18, 38), "ink": (240, 244, 255), "sub": (170, 182, 210), "card": (26, 34, 66), "line": (48, 60, 104),
             "accent": [(56, 189, 248), (250, 204, 21), (74, 222, 128), (244, 114, 182)], "warn": (248, 113, 113), "hl": (250, 204, 21)},
    # festivals and devotion: warm cream, maroon ink, marigold garland and rangoli dots
    "festival": {"bg": (255, 244, 226), "ink": (92, 22, 30), "sub": (128, 64, 40), "card": (255, 251, 242), "line": (238, 196, 140),
                 "accent": [(234, 88, 12), (190, 24, 93), (202, 138, 4), (21, 128, 61)], "warn": (185, 28, 28), "hl": (251, 191, 36)},
    # health: clean teal and white, soft plus signs
    "health": {"bg": (239, 250, 250), "ink": (12, 52, 68), "sub": (64, 100, 114), "card": (255, 255, 255), "line": (196, 230, 234),
               "accent": [(13, 148, 136), (37, 99, 235), (22, 163, 74), (234, 88, 12)], "warn": (220, 38, 38), "hl": (153, 246, 228)},
    # farming: light green, hills and a sun
    "farm": {"bg": (241, 248, 231), "ink": (28, 58, 28), "sub": (78, 100, 66), "card": (255, 255, 248), "line": (205, 226, 188),
             "accent": [(22, 163, 74), (202, 138, 4), (37, 99, 235), (194, 65, 12)], "warn": (185, 28, 28), "hl": (250, 204, 21)},
    # children: bright pastels and confetti
    "kids": {"bg": (255, 247, 252), "ink": (64, 30, 96), "sub": (112, 80, 140), "card": (255, 255, 255), "line": (240, 210, 236),
             "accent": [(236, 72, 153), (59, 130, 246), (16, 185, 129), (245, 158, 11)], "warn": (239, 68, 68), "hl": (253, 224, 71)},
    # news and government services: a TV news look (red band, ticker strip)
    "news": {"bg": (244, 246, 250), "ink": (17, 24, 39), "sub": (75, 85, 99), "card": (255, 255, 255), "line": (218, 224, 232),
             "accent": [(220, 38, 38), (37, 99, 235), (17, 24, 39), (234, 88, 12)], "warn": (220, 38, 38), "hl": (254, 202, 202)},
}
PAD = 24          # the background is a little bigger than the video and drifts slowly (so the picture is never still)


def ass_color(rgb, alpha=0):
    r, g, b = rgb
    return "&H%02X%02X%02X%02X" % (alpha, b, g, r)


def ass_time(t):
    t = max(0, t)
    h = int(t // 3600); m = int(t % 3600 // 60); s = t % 60
    return "%d:%02d:%05.2f" % (h, m, s)


def esc(s):
    return str(s).replace("\\", "／").replace("{", "(").replace("}", ")").replace("\n", "\\N")


def wrap(text, n):
    """Breaks text into lines of about n letters (Telugu letters count as letters too), at spaces."""
    words, lines, cur = str(text).split(), [], ""
    for w in words:
        if cur and len(cur) + 1 + len(w) > n:
            lines.append(cur); cur = w
        else:
            cur = (cur + " " + w).strip()
    if cur:
        lines.append(cur)
    return "\\N".join(esc(l) for l in lines[:6])


# ---------------- the voice ----------------
def read_wav(path):
    """(samples as a list of ints, rate) of a mono 16-bit WAV."""
    with wave.open(path, "rb") as w:
        n, rate, ch, sw = w.getnframes(), w.getframerate(), w.getnchannels(), w.getsampwidth()
        raw = w.readframes(n)
    if sw != 2:
        return [], rate
    s = struct.unpack("<%dh" % (len(raw) // 2), raw)
    if ch == 2:
        s = s[::2]
    return list(s), rate


def loudness(samples, rate, fps, frames):
    """How loud the voice is at each video frame (0..1), for the puppy's mouth."""
    out, step = [], rate / fps
    for i in range(frames):
        a, b = int(i * step), int((i + 1) * step)
        chunk = samples[a:b]
        if not chunk:
            out.append(0.0); continue
        out.append(min(1.0, (sum(abs(x) for x in chunk[::8]) / max(1, len(chunk[::8]))) / 5000.0))
    return out


# ---------------- sound effects (made right here from simple waves: nobody else's sounds) ----------------
def sfx(kind, rate, seed=0):
    import numpy as np
    r = np.random.default_rng(seed)
    def env(n, a=0.005, d=0.2):
        t = np.arange(n) / rate
        return np.minimum(1, t / max(a, 1e-4)) * np.exp(-t / max(d, 1e-4))
    if kind == "whoosh":                       # air rushing past: noise swept from low to high
        n = int(0.35 * rate); t = np.arange(n) / rate
        x = r.standard_normal(n)
        k = np.exp(-((t - 0.18) / 0.1) ** 2)
        from scipy.signal import butter, sosfilt
        lo = sosfilt(butter(2, 900, "low", fs=rate, output="sos"), x)
        hi = sosfilt(butter(2, 2500, "high", fs=rate, output="sos"), x)
        x = (lo * (1 - t / t[-1]) + hi * (t / t[-1])) * k
        return (x / (np.abs(x).max() + 1e-6) * 0.45)
    if kind == "pop":                          # a bubble pop: a quick falling note
        n = int(0.12 * rate); t = np.arange(n) / rate
        f = 900 * np.exp(-t * 25) + 250
        return np.sin(2 * np.pi * np.cumsum(f) / rate) * env(n, 0.002, 0.04) * 0.6
    if kind == "ding":                         # a bright bell for the right answer
        n = int(0.9 * rate); t = np.arange(n) / rate
        x = sum(g * np.sin(2 * np.pi * f * t) for f, g in ((1318, 1), (2637, 0.4), (3951, 0.2), (1975, 0.3)))
        return x / 1.9 * env(n, 0.003, 0.35) * 0.55
    if kind == "boing":                        # a cartoon spring for the funny moment
        n = int(0.55 * rate); t = np.arange(n) / rate
        f = 180 + 120 * np.sin(2 * np.pi * 9 * t) * np.exp(-t * 4) + 140 * np.exp(-t * 6)
        return np.sin(2 * np.pi * np.cumsum(f) / rate) * env(n, 0.004, 0.25) * 0.6
    if kind == "buzz":                         # "wrong!" / warning
        n = int(0.35 * rate); t = np.arange(n) / rate
        x = np.sign(np.sin(2 * np.pi * 140 * t)) * 0.5 + np.sin(2 * np.pi * 70 * t) * 0.5
        return x * env(n, 0.003, 0.18) * 0.32
    if kind == "drum":                         # a deep hit for the big number
        n = int(0.5 * rate); t = np.arange(n) / rate
        f = 120 * np.exp(-t * 8) + 45
        return (np.sin(2 * np.pi * np.cumsum(f) / rate) * env(n, 0.002, 0.18) + r.standard_normal(n) * env(n, 0.001, 0.02) * 0.3) * 0.7
    if kind == "tick":
        n = int(0.03 * rate)
        return r.standard_normal(n) * env(n, 0.001, 0.006) * 0.3
    return np.zeros(1)


# ---------------- pictures ----------------
def load_puppy():
    faces = {}
    for mouth in ("closed", "half", "open"):
        for eyes in ("open", "blink"):
            f = os.path.join(ART, "puppy_%s_%s.png" % (mouth, eyes))
            if os.path.exists(f):
                im = Image.open(f).convert("RGBA")
                k = 210 / im.height
                faces[(mouth, eyes)] = im.resize((int(im.width * k), 210), Image.LANCZOS)
    return faces


def background(st, style, seed):
    BW, BH = W + 2 * PAD, H + 2 * PAD
    img = Image.new("RGB", (BW, BH), st["bg"])
    d = ImageDraw.Draw(img)
    rnd = random.Random(seed)
    acc = st["accent"]
    soft = lambda c, k=0.18: tuple(int(c[i] * k + st["bg"][i] * (1 - k)) for i in range(3))
    if style == "board":
        for y in range(0, BH, 40):            # faint ruled paper
            d.line([(0, y), (BW, y)], fill=(242, 239, 230), width=1)
        d.rectangle([0, 0, BW, PAD + 14], fill=acc[0])
    elif style == "neon":
        glow = Image.new("RGB", (BW, BH), (0, 0, 0))
        g = ImageDraw.Draw(glow)
        for _ in range(5):
            c = rnd.choice(acc)
            x, y, r = rnd.randint(-100, BW + 100), rnd.randint(-100, BH + 100), rnd.randint(180, 320)
            g.ellipse([x - r, y - r, x + r, y + r], fill=tuple(int(v * 0.35) for v in c))
        glow = glow.filter(ImageFilter.GaussianBlur(90))
        img = Image.blend(img, glow, 0.55)
        d = ImageDraw.Draw(img)
        for x in range(0, BW, 48):            # a soft grid
            d.line([(x, 0), (x, BH)], fill=(22, 30, 58), width=1)
        for y in range(0, BH, 48):
            d.line([(0, y), (BW, y)], fill=(22, 30, 58), width=1)
    elif style == "festival":
        # marigold garlands at the top, rangoli dots in the corners, a soft glow in the middle
        for x in range(-10, BW + 20, 34):
            for k, c in ((0, acc[0]), (1, acc[2])):
                d.ellipse([x - 16, PAD + 4 + k * 26, x + 16, PAD + 36 + k * 26], fill=c)
        for cx, cy in ((PAD + 70, BH - PAD - 120), (BW - PAD - 70, BH - PAD - 120)):
            for ring in range(4):
                n = 8 + ring * 6
                for j in range(n):
                    a = j * 2 * math.pi / n
                    rr = 18 + ring * 22
                    x, y = cx + rr * math.cos(a), cy + rr * math.sin(a)
                    d.ellipse([x - 5, y - 5, x + 5, y + 5], fill=acc[(ring + j) % 4])
        glow = Image.new("RGB", (BW, BH), st["bg"])
        ImageDraw.Draw(glow).ellipse([BW // 2 - 330, 300, BW // 2 + 330, 960], fill=(255, 226, 170))
        img = Image.blend(img, glow.filter(ImageFilter.GaussianBlur(120)), 0.45)
        d = ImageDraw.Draw(img)
        for x in range(-10, BW + 20, 34):     # (the garland again, on top of the glow)
            for k, c in ((0, acc[0]), (1, acc[2])):
                d.ellipse([x - 16, PAD + 4 + k * 26, x + 16, PAD + 36 + k * 26], fill=c)
    elif style == "health":
        for _ in range(26):                   # soft plus signs
            x, y, r = rnd.randint(0, BW), rnd.randint(0, BH), rnd.randint(10, 22)
            c = soft(rnd.choice(acc[:2]), 0.16)
            d.rectangle([x - r, y - r // 3, x + r, y + r // 3], fill=c)
            d.rectangle([x - r // 3, y - r, x + r // 3, y + r], fill=c)
        d.rectangle([0, 0, BW, PAD + 14], fill=acc[0])
    elif style == "farm":
        d.ellipse([BW - PAD - 190, PAD + 30, BW - PAD - 30, PAD + 190], fill=(253, 230, 138))       # the sun
        for k, (c, top) in enumerate(((soft(acc[0], 0.35), BH - 330), (soft(acc[0], 0.55), BH - 230))):
            pts = [(0, BH)] + [(x, top + 40 * math.sin(x / 140.0 + k * 1.7)) for x in range(0, BW + 20, 20)] + [(BW, BH)]
            d.polygon(pts, fill=c)                                                                  # rolling fields
        for x in range(30, BW, 60):          # rows of crops
            d.line([(x, BH - 150), (x + 18, BH - 40)], fill=soft(acc[0], 0.8), width=3)
    elif style == "kids":
        for _ in range(60):                   # confetti
            x, y = rnd.randint(0, BW), rnd.randint(0, BH)
            c = soft(rnd.choice(acc), 0.35)
            if rnd.random() < 0.5:
                d.ellipse([x - 7, y - 7, x + 7, y + 7], fill=c)
            else:
                a = rnd.random() * math.pi
                d.line([(x - 10 * math.cos(a), y - 10 * math.sin(a)), (x + 10 * math.cos(a), y + 10 * math.sin(a))], fill=c, width=5)
    elif style == "news":
        d.rectangle([0, 0, BW, PAD + 118], fill=acc[0])                         # the red band at the top
        d.rectangle([0, PAD + 118, BW, PAD + 126], fill=acc[2])
        d.rectangle([0, BH - PAD - 66, BW, BH], fill=acc[2])                     # the ticker strip at the bottom
        d.rectangle([0, BH - PAD - 66, PAD + 150, BH], fill=acc[0])
        for x in range(0, BW, 6):            # a faint screen texture
            d.line([(x, PAD + 126), (x, BH - PAD - 66)], fill=(239, 242, 247), width=1)
    return img


def ease(t):
    t = max(0.0, min(1.0, t))
    return 1 - (1 - t) ** 3


def pop(t):
    """0 -> overshoot -> 1, for things that pop in."""
    t = max(0.0, min(1.0, t))
    return 1 + 0.12 * math.sin(t * math.pi) if t < 1 else 1.0


def icon(d, kind, cx, cy, r, col, ink, k=1.0):
    r = max(1, int(r * k))
    if kind == "check":
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=col)
        d.line([(cx - r * 0.45, cy), (cx - r * 0.1, cy + r * 0.38), (cx + r * 0.5, cy - r * 0.35)], fill=(255, 255, 255), width=max(3, r // 5))
    elif kind == "warn":
        d.polygon([(cx, cy - r), (cx + r * 1.05, cy + r * 0.85), (cx - r * 1.05, cy + r * 0.85)], fill=col)
        d.rectangle([cx - r * 0.09, cy - r * 0.45, cx + r * 0.09, cy + r * 0.3], fill=(255, 255, 255))
        d.ellipse([cx - r * 0.11, cy + r * 0.45, cx + r * 0.11, cy + r * 0.67], fill=(255, 255, 255))
    elif kind == "phone":
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=col)
        d.rounded_rectangle([cx - r * 0.32, cy - r * 0.55, cx + r * 0.32, cy + r * 0.55], radius=int(r * 0.12), outline=(255, 255, 255), width=max(3, r // 8))
        d.ellipse([cx - r * 0.06, cy + r * 0.36, cx + r * 0.06, cy + r * 0.48], fill=(255, 255, 255))
    elif kind == "bulb":
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=col)
        d.ellipse([cx - r * 0.42, cy - r * 0.6, cx + r * 0.42, cy + r * 0.2], outline=(255, 255, 255), width=max(3, r // 8))
        d.rectangle([cx - r * 0.2, cy + r * 0.22, cx + r * 0.2, cy + r * 0.48], fill=(255, 255, 255))
    elif kind == "rupee":
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=col)
        w = max(3, r // 7)
        d.line([(cx - r * 0.35, cy - r * 0.45), (cx + r * 0.35, cy - r * 0.45)], fill=(255, 255, 255), width=w)
        d.line([(cx - r * 0.35, cy - r * 0.2), (cx + r * 0.35, cy - r * 0.2)], fill=(255, 255, 255), width=w)
        d.arc([cx - r * 0.5, cy - r * 0.45, cx + r * 0.25, cy + r * 0.05], -90, 90, fill=(255, 255, 255), width=w)
        d.line([(cx - r * 0.3, cy + r * 0.05), (cx + r * 0.3, cy + r * 0.55)], fill=(255, 255, 255), width=w)
    elif kind == "heart":
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=col)
        d.ellipse([cx - r * 0.5, cy - r * 0.45, cx, cy + r * 0.05], fill=(255, 255, 255))
        d.ellipse([cx, cy - r * 0.45, cx + r * 0.5, cy + r * 0.05], fill=(255, 255, 255))
        d.polygon([(cx - r * 0.48, cy - r * 0.12), (cx + r * 0.48, cy - r * 0.12), (cx, cy + r * 0.5)], fill=(255, 255, 255))
    elif kind == "leaf":
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=col)
        d.chord([cx - r * 0.5, cy - r * 0.55, cx + r * 0.5, cy + r * 0.55], 300, 120, fill=(255, 255, 255))
        d.line([(cx - r * 0.35, cy + r * 0.4), (cx + r * 0.3, cy - r * 0.35)], fill=col, width=max(2, r // 10))
    elif kind == "doc":
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=col)
        d.rectangle([cx - r * 0.35, cy - r * 0.5, cx + r * 0.35, cy + r * 0.5], fill=(255, 255, 255))
        for i in range(3):
            y = cy - r * 0.25 + i * r * 0.22
            d.line([(cx - r * 0.22, y), (cx + r * 0.22, y)], fill=col, width=max(2, r // 12))
    else:  # star
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=col)
        pts = []
        for i in range(10):
            a = -math.pi / 2 + i * math.pi / 5
            rr = r * (0.55 if i % 2 == 0 else 0.24)
            pts.append((cx + rr * math.cos(a), cy + rr * math.sin(a)))
        d.polygon(pts, fill=(255, 255, 255))


# ---------------- the plan → timeline ----------------
def layout(plan):
    """Each scene's start, length and the things that appear in it (pictures drawn by Pillow, words by libass)."""
    scenes, t = [], 0.0
    for i, s in enumerate(plan["scenes"]):
        kind = s.get("kind", "point")
        voice = s.get("voice")
        vs, rate, vlen = [], 24000, 0.0
        if voice and os.path.exists(voice):
            try:
                vs, rate = read_wav(voice)
                vlen = len(vs) / float(rate)
            except Exception:
                vs, vlen = [], 0.0
        words = len(" ".join([s.get("text", "")] + list(s.get("items") or [])))
        need = max(vlen + 0.5, 1.8) if kind == "react" else max(vlen + 0.7, 2.6 + words * 0.045, 3.0 if kind in ("title", "end") else 3.5)
        scenes.append({"i": i, "kind": kind, "start": t, "dur": need, "s": s, "voice": vs, "rate": rate, "vlen": vlen})
        t += need
    return scenes, t


def build_ass(plan, scenes, st, path, fontname):
    ink, sub = ass_color(st["ink"]), ass_color(st["sub"])
    lines = [
        "[Script Info]", "ScriptType: v4.00+", "PlayResX: %d" % W, "PlayResY: %d" % H, "WrapStyle: 2", "ScaledBorderAndShadow: yes", "",
        "[V4+ Styles]",
        "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
        "Style: Big,%s,80,%s,%s,&H00000000,&H00000000,1,0,0,0,100,100,0,0,1,0,0,5,40,40,40,1" % (fontname, ink, ink),
        "Style: Mid,%s,56,%s,%s,&H00000000,&H00000000,1,0,0,0,100,100,0,0,1,0,0,7,40,40,40,1" % (fontname, ink, ink),
        "Style: Small,%s,34,%s,%s,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,5,40,40,40,1" % (fontname, sub, sub),
        "Style: Num,%s,170,%s,%s,&H00000000,&H00000000,1,0,0,0,100,100,0,0,1,0,0,5,40,40,40,1" % (fontname, ass_color(st["warn"]), ink),
        # the narration captions: white words in a dark rounded box (for people watching without sound)
        "Style: Cap,%s,34,&H00FFFFFF,&H00FFFFFF,&H55101828,&H55101828,1,0,0,0,100,100,0,0,3,10,0,2,60,60,150,1" % (fontname,),
        "Style: Tag,%s,30,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,1,0,0,0,100,100,0,0,1,0,0,5,20,20,20,1" % (fontname,),
        "", "[Events]", "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    ]

    def ev(a, b, style, text, extra=""):
        lines.append("Dialogue: 0,%s,%s,%s,,0,0,0,,{%s}%s" % (ass_time(a), ass_time(b), style, extra, text))

    for sc in scenes:
        s, a, b = sc["s"], sc["start"], sc["start"] + sc["dur"]
        k = sc["kind"]
        fade = "\\fad(250,200)"
        if k == "title":
            ev(a + 0.2, b, "Big", wrap(s.get("text", plan.get("title", "")), 22), "\\an5\\pos(360,680)" + fade + "\\t(0,400,\\fscx100\\fscy100)\\fscx70\\fscy70")
            if s.get("sub"):
                ev(a + 0.7, b, "Small", wrap(s["sub"], 30), "\\an5\\pos(360,900)" + fade)
        elif k == "point":
            ev(a + 0.35, b, "Mid", wrap(s.get("text", ""), 24), "\\an7\\pos(80,560)" + fade + "\\move(120,560,80,560,0,350)")
        elif k == "steps":
            items = list(s.get("items") or [])[:4]
            if s.get("text"):
                ev(a + 0.2, b, "Mid", wrap(s["text"], 18), "\\an7\\pos(60,200)" + fade)
            gap = max(0.6, (sc["dur"] - 1.2) / max(1, len(items)))
            for j, it in enumerate(items):
                ev(a + 0.6 + j * gap, b, "Mid", wrap(it, 24), "\\an4\\pos(190,%d)\\fs40" % (480 + j * 200) + fade + "\\move(230,%d,190,%d,0,300)" % (480 + j * 200, 480 + j * 200))
                ev(a + 0.75 + j * gap, b, "Mid", str(j + 1), "\\an5\\pos(110,%d)\\fs46\\1c&H00FFFFFF&" % (480 + j * 200) + fade)
        elif k == "quiz":
            items = list(s.get("items") or [])[:3]
            ev(a + 0.2, b, "Mid", wrap(s.get("text", ""), 18), "\\an7\\pos(60,240)" + fade)
            rev = a + max(1.6, sc["dur"] * 0.55)
            ok = int(s.get("answer", 1)) - 1
            for j, it in enumerate(items):
                y = 520 + j * 180
                ev(a + 0.5 + j * 0.25, b, "Mid", "%s.  %s" % ("ABC"[j], wrap(it, 22)), "\\an4\\pos(110,%d)\\fs40" % y + fade)
                if j == ok:
                    ev(rev, b, "Mid", "✓", "\\an6\\pos(640,%d)\\fs56\\1c&H00FFFFFF&\\fscx40\\fscy40\\t(0,250,\\fscx110\\fscy110)\\t(250,400,\\fscx100\\fscy100)" % y)
        elif k == "react":            # the funny moment: the puppy's big reaction (our own meme)
            ev(a + 0.05, b, "Big", wrap(s.get("text", "అయ్యో!"), 14), "\\an5\\pos(360,300)\\fs96\\fscx30\\fscy30\\t(0,180,\\fscx118\\fscy118)\\t(180,300,\\fscx100\\fscy100)\\frz-4")
            if s.get("sub"):
                ev(a + 0.4, b, "Mid", wrap(s["sub"], 22), "\\an5\\pos(360,1080)" + fade)
        elif k == "warn":
            ev(a + 0.4, b, "Mid", wrap(s.get("text", ""), 24), "\\an8\\pos(360,700)" + fade)
        elif k == "number":
            ev(a + 0.2, b, "Num", esc(s.get("big", "")), "\\an5\\pos(360,570)\\fscx40\\fscy40\\t(0,350,\\fscx108\\fscy108)\\t(350,500,\\fscx100\\fscy100)" + fade)
            ev(a + 0.8, b, "Mid", wrap(s.get("text", ""), 24), "\\an8\\pos(360,730)" + fade)
        else:  # end
            ev(a + 0.2, b, "Big", wrap(s.get("text", "హ్యాబిట్ AI లో అడగండి"), 22), "\\an5\\pos(360,660)" + fade)
            ev(a + 0.6, b, "Small", esc(s.get("sub", "🤖 AI-made · AI తో తయారైన వీడియో")), "\\an5\\pos(360,840)" + fade)
        # the narration as small captions at the bottom (for people watching without sound)
        say = s.get("say", "")
        if say and k not in ("title", "end"):
            ev(a + 0.2, b - 0.1, "Cap", wrap(say, 36), "\\an2" + fade)
    # the series name in the corner, all through
    total = scenes[-1]["start"] + scenes[-1]["dur"] if scenes else 1
    ev(0, total, "Small", esc(plan.get("brand", "Habit Studio · హ్యాబిట్")), "\\an7\\pos(30,36)\\fs24")
    if plan.get("style") == "news":       # the news look: a label in the red band and in the ticker
        ev(0, total, "Tag", "HABIT NEWS · హ్యాబిట్ న్యూస్", "\\an4\\pos(30,92)\\fs40")
        ev(0, total, "Tag", "AI", "\\an5\\pos(75,1247)\\fs28")
        ev(0, total, "Tag", esc(plan.get("title", ""))[:60], "\\an4\\pos(170,1247)\\fs26")
    with open(path, "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")


def frame(base, st, style, sc, t, faces, mouth_level, blink, pal, gt=0.0, total=1.0):
    """One picture at time t (seconds since the scene started; gt since the video started)."""
    dx = int(PAD + PAD * 0.8 * math.sin(gt * 0.23)); dy = int(PAD + PAD * 0.8 * math.cos(gt * 0.17))
    img = base.crop((dx, dy, dx + W, dy + H))
    d = ImageDraw.Draw(img)
    k, s = sc["kind"], sc["s"]
    acc = pal[sc["i"] % len(pal)]
    p = ease(t / 0.5)
    if k == "title":
        r = 120 * ease(t / 0.45) * pop(t / 0.6)
        icon(d, s.get("icon", "star"), W // 2, 420, r, acc, st["ink"])
        w = int(420 * ease((t - 0.5) / 0.6))
        if w > 0:
            d.rounded_rectangle([W // 2 - w // 2, 810, W // 2 + w // 2, 824], radius=7, fill=st["hl"])
    elif k == "point":
        icon(d, s.get("icon", "bulb"), 130, 420, 72 * pop(t / 0.5), acc, st["ink"], p)
        x1 = int(80 + 540 * ease((t - 0.7) / 0.8))
        if x1 > 82:   # the highlighter mark under the words
            d.rounded_rectangle([80, 880, x1, 904], radius=10, fill=st["hl"])
        d.rounded_rectangle([50, 520, W - 50, 940], radius=26, outline=st["line"], width=3)
    elif k == "steps":
        items = list(s.get("items") or [])[:4]
        gap = max(0.6, (sc["dur"] - 1.2) / max(1, len(items)))
        for j in range(len(items)):
            tj = t - (0.6 + j * gap)
            if tj < 0:
                continue
            cy = 480 + j * 200
            rr = 48 * pop(tj / 0.45) * ease(tj / 0.3)
            c = pal[j % len(pal)]
            d.rounded_rectangle([60, cy - 80, W - 50, cy + 80], radius=22, fill=st["card"], outline=st["line"], width=2)
            d.ellipse([110 - rr, cy - rr, 110 + rr, cy + rr], fill=c)
            if j + 1 < len(items):
                d.line([(110, cy + 52), (110, cy + 138)], fill=st["line"], width=4)
    elif k == "quiz":
        items = list(s.get("items") or [])[:3]
        rev = max(1.6, sc["dur"] * 0.55)
        ok = int(s.get("answer", 1)) - 1
        for j in range(len(items)):
            tj = t - (0.5 + j * 0.25)
            if tj < 0:
                continue
            y = 520 + j * 180
            slide = int(40 * (1 - ease(tj / 0.35)))
            right = t >= rev and j == ok
            wrong = t >= rev and j != ok
            fill = (22, 163, 74) if right else st["card"]
            outline = (22, 163, 74) if right else st["line"]
            d.rounded_rectangle([60 + slide, y - 70, W - 50 + slide, y + 70], radius=24, fill=fill, outline=outline, width=3)
            if wrong:   # the other answers fade back
                d.rounded_rectangle([60, y - 70, W - 50, y + 70], radius=24, outline=st["line"], width=3)
        if t < rev:   # a small timer bar while they think
            w = int((W - 120) * (1 - t / rev))
            d.rounded_rectangle([60, 1100, 60 + max(0, w), 1116], radius=8, fill=st["hl"])
    elif k == "react":
        # rays behind, and the puppy big in the middle, popping in and shaking with surprise
        cx, cy = W // 2, 700
        for j in range(16):
            ang = j * math.pi / 8 + t * 0.6
            col = pal[j % len(pal)]
            d.polygon([(cx, cy), (cx + 900 * math.cos(ang - 0.08), cy + 900 * math.sin(ang - 0.08)),
                       (cx + 900 * math.cos(ang + 0.08), cy + 900 * math.sin(ang + 0.08))], fill=tuple(int(c * 0.35 + b * 0.65) for c, b in zip(col, st["bg"])))
        if faces:
            f = faces.get(("open", "open")) or list(faces.values())[0]
            k2 = 2.1 * pop(t / 0.35) * (0.6 + 0.4 * ease(t / 0.25))
            big = f.resize((max(1, int(f.width * k2)), max(1, int(f.height * k2))), Image.LANCZOS)
            sh = int(math.sin(t * 55) * 10 * max(0.0, 1 - t / 0.7))
            img.paste(big, (cx - big.width // 2 + sh, cy - big.height // 2), big)
        d.rectangle([0, H - 8, int(W * min(1.0, gt / max(0.1, total))), H], fill=st["hl"])
        return img
    elif k == "warn":
        shake = math.sin(t * 40) * 6 * max(0.0, 1 - t / 0.6)
        icon(d, "warn", W // 2 + shake, 480, 110 * pop(t / 0.5), st["warn"], st["ink"], p)
        d.rounded_rectangle([50, 650, W - 50, 1060], radius=28, outline=st["warn"], width=5)
    elif k == "number":
        icon(d, s.get("icon", "phone"), W // 2, 340, 80 * pop(t / 0.5), st["warn"], st["ink"], p)
        d.rounded_rectangle([90, 460, W - 90, 680], radius=30, outline=st["warn"], width=5)
    else:  # end
        icon(d, "heart", W // 2, 430, 100 * pop(t / 0.6), acc, st["ink"], p)
    # the progress bar along the bottom edge (how much of the video is left), like popular short videos
    d.rectangle([0, H - 8, int(W * min(1.0, gt / max(0.1, total))), H], fill=st["hl"] if style != "news" else st["accent"][0])
    # the presenter: the Habit puppy in the corner, mouth with the voice, blinking now and then
    if faces:
        mouth = "open" if mouth_level > 0.45 else "half" if mouth_level > 0.15 else "closed"
        f = faces.get((mouth, "blink" if blink else "open")) or faces.get(("closed", "open"))
        bob = int(math.sin(t * 3.2) * 6)
        img.paste(f, (W - f.width - 14, (150 if style == "news" else 46) + bob), f)       # top right, out of the way of the words
    return img


def main():
    plan = json.load(open(sys.argv[1], encoding="utf-8"))
    style = plan.get("style", "board") if plan.get("style") in STYLES else "board"
    st = STYLES[style]
    pal = st["accent"]
    tmp = plan["tmp"]
    os.makedirs(tmp, exist_ok=True)
    scenes, total = layout(plan)
    faces = load_puppy()
    base = background(st, style, plan.get("seed", 1))

    # the whole narration as one track (each scene's voice at its start)
    rate = 24000
    track = [0] * int(total * rate + rate)
    for sc in scenes:
        if sc["voice"]:
            src = sc["voice"] if sc["rate"] == rate else [sc["voice"][int(i * sc["rate"] / rate)] for i in range(int(len(sc["voice"]) * rate / sc["rate"]))]
            at = int((sc["start"] + 0.25) * rate)
            for i, v in enumerate(src):
                if at + i < len(track):
                    track[at + i] = v
    nframes = int(total * FPS)
    level = loudness(track, rate, FPS, nframes)      # (the mouth follows the voice only, not the sound effects)
    # sound effects at the right moments (made here; quiet under the voice)
    import numpy as np
    tr = np.asarray(track, np.float32) / 32768.0
    def put(kind, at, gain=1.0):
        x = sfx(kind, rate, int(at * 1000)) * gain
        i = int(at * rate)
        if i < len(tr):
            n = min(len(x), len(tr) - i)
            tr[i:i + n] += x[:n]
    for sc in scenes:
        k, a = sc["kind"], sc["start"]
        if sc["i"] > 0:
            put("whoosh", max(0, a - 0.12), 0.8)
        if k == "title":
            put("pop", a + 0.25)
        elif k == "steps":
            gap = max(0.6, (sc["dur"] - 1.2) / max(1, len(sc["s"].get("items") or [])))
            for j in range(len((sc["s"].get("items") or [])[:4])):
                put("pop", a + 0.6 + j * gap, 0.7)
        elif k == "quiz":
            rev = a + max(1.6, sc["dur"] * 0.55)
            for j in range(int((rev - a - 0.6) / 0.5)):
                put("tick", a + 0.6 + j * 0.5, 0.8)
            put("ding", rev)
        elif k == "warn":
            put("buzz", a + 0.3)
        elif k == "number":
            put("drum", a + 0.2)
        elif k == "react":
            put("boing", a + 0.05, 1.1)
    tr = np.clip(tr, -1, 1)
    track = (tr * 32767).astype(np.int16).tolist()
    voice_wav = os.path.join(tmp, "voice.wav")
    with wave.open(voice_wav, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(rate)
        w.writeframes(struct.pack("<%dh" % len(track), *track))

    ass = os.path.join(tmp, "words.ass")
    build_ass(plan, scenes, st, ass, plan.get("font", "Hind Guntur"))

    music = plan.get("music")
    fonts = plan.get("fonts", "")
    ff = plan.get("ffmpeg", "ffmpeg")
    vf = "ass=%s:fontsdir=%s" % (ass.replace(":", "\\:"), fonts.replace(":", "\\:"))
    cmd = [ff, "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", "%dx%d" % (W, H), "-r", str(FPS), "-i", "-",
           "-i", voice_wav]
    if music and os.path.exists(music):
        cmd += ["-stream_loop", "-1", "-i", music,
                "-filter_complex", "[1:a]volume=1.0[v];[2:a]volume=0.16[m];[v][m]amix=inputs=2:duration=first:dropout_transition=0[a]",
                "-map", "0:v", "-map", "[a]"]
    else:
        cmd += ["-map", "0:v", "-map", "1:a"]
    cmd += ["-vf", vf, "-c:v", "libx264", "-preset", "veryfast", "-crf", "24", "-pix_fmt", "yuv420p",
            "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", "-shortest", plan["out"]]
    p = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    rnd = random.Random(plan.get("seed", 1))
    blink_until = -1
    poster_frame = None
    try:
        for fi in range(nframes):
            t = fi / FPS
            sc = scenes[-1]
            for x in scenes:
                if x["start"] <= t < x["start"] + x["dur"]:
                    sc = x; break
            if fi > blink_until + 60 and rnd.random() < 0.02:
                blink_until = fi + 3
            img = frame(base, st, style, sc, t - sc["start"], faces, level[fi] if fi < len(level) else 0, fi <= blink_until, pal, t, total)
            if sc["kind"] == "title" and t - sc["start"] > 1.2 and poster_frame is None:
                poster_frame = fi
            p.stdin.write(img.tobytes())
    finally:
        p.stdin.close()
        p.wait()
    if p.returncode != 0 or not os.path.exists(plan["out"]):
        raise SystemExit("ffmpeg failed")
    # the poster: a frame of the title card, with its words
    at = (poster_frame or int(FPS * 1.5)) / FPS
    subprocess.run([ff, "-y", "-v", "error", "-ss", "%.2f" % at, "-i", plan["out"], "-frames:v", "1", "-q:v", "4", plan["poster"]], check=False)
    print(json.dumps({"dur": round(total, 1)}))


if __name__ == "__main__":
    main()
