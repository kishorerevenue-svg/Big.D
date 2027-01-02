#!/usr/bin/env python3
"""Habit's animation engine, world "ground" (2 Jan, the owner: "the videos are the worst — your skill and your video have
nothing in common; at least reach the examples I gave" — the examples are continuous, animated cut-away stories).

One continuous drawn world — sky, rain, a house, a road, the soil cut open below (layers, a pit, a borewell, the water
table) — whose every part moves by STATE values that glide from scene to scene, with a camera that moves and zooms.
The words (karaoke captions, badges) are laid on by ffmpeg/libass afterwards (Telugu needs real shaping).

    python3 ground.py spec.json

spec: {"W":720,"H":1280,"fps":30,"out":"x.mp4","ass":"captions.ass","fontsdir":"…",
       "scenes":[{"dur":4.2,"to":{"rain":1,"runoff":1,…},"cam":{"x":360,"y":640,"z":1.0}}, …]}
State (0..1 unless said): rain, runoff, dig, boulder, gravel, sand, pipe, flow, seep, aquifer, bore, pump, lid, worker,
dry, filter (dirt stopped at the sand), glow (highlight the pit). Anything not given keeps its last value.
"""
import json, math, random, subprocess, sys
from PIL import Image, ImageDraw

KEYS = ["rain", "runoff", "dig", "boulder", "gravel", "sand", "pipe", "flow", "seep", "aquifer", "bore", "pump", "lid",
        "worker", "dry", "filter", "glow"]
SS = 2                       # drawn at twice the size, then made smaller: smooth edges
GROUND = 560                 # the ground surface (world units; the world is 720 wide)
PIT_X0, PIT_X1, PIT_D = 385, 505, 250
BORE_X = 622


def ease(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return a + (b - a) * t


def col(c1, c2, t):
    return tuple(int(mix(a, b, t)) for a, b in zip(c1, c2))


class Cam:
    def __init__(s, W, H, x, y, z):
        s.W, s.H, s.x, s.y, s.z = W, H, x, y, z

    def p(s, x, y):
        return ((x - s.x) * s.z + s.W / 2) * SS, ((y - s.y) * s.z + s.H / 2) * SS

    def r(s, v):
        return v * s.z * SS


def poly(d, cam, pts, fill, outline=None, width=0):
    d.polygon([cam.p(x, y) for x, y in pts], fill=fill, outline=outline, width=int(cam.r(width)) if width else 0)


def rect(d, cam, x0, y0, x1, y1, fill, outline=None, width=0, radius=0):
    a, b = cam.p(x0, y0), cam.p(x1, y1)
    if radius:
        d.rounded_rectangle([a, b], radius=cam.r(radius), fill=fill, outline=outline, width=int(cam.r(width)) if width else 0)
    else:
        d.rectangle([a, b], fill=fill, outline=outline, width=int(cam.r(width)) if width else 0)


def circ(d, cam, x, y, r, fill, outline=None, width=0):
    a, b = cam.p(x - r, y - r), cam.p(x + r, y + r)
    d.ellipse([a, b], fill=fill, outline=outline, width=int(cam.r(width)) if width else 0)


def line(d, cam, pts, fill, width):
    d.line([cam.p(x, y) for x, y in pts], fill=fill, width=max(1, int(cam.r(width))), joint="curve")


def pipe_path():
    # from the roof's gutter down the wall, under the ground and into the pit
    return [(318, 392), (318, GROUND + 18), (PIT_X0 + 30, GROUND + 18), (PIT_X0 + 30, GROUND + 40)]


def along(path, f):
    """the point at fraction f of the path's length, and the part of the path up to it"""
    segs = [(path[i], path[i + 1]) for i in range(len(path) - 1)]
    lens = [math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in segs]
    L = sum(lens) * max(0.0, min(1.0, f)); out = [path[0]]
    for (a, b), l in zip(segs, lens):
        if L <= l:
            k = L / l if l else 0
            out.append((mix(a[0], b[0], k), mix(a[1], b[1], k))); return out[-1], out
        L -= l; out.append(b)
    return out[-1], out


FONT = None
def font(px):
    global FONT
    from PIL import ImageFont, features
    key = int(px)
    if FONT is None: FONT = {}
    if key not in FONT:
        try:
            FONT[key] = ImageFont.truetype(FONT_PATH, key, layout_engine=ImageFont.Layout.RAQM) if features.check("raqm") else None
        except Exception:
            FONT[key] = None
    return FONT[key]
FONT_PATH = ""


def tag(img, cam, x, y, text, a, tx=None, ty=None):
    """a pill with a Telugu word, pointing at (x, y); a = 0..1 shows it in"""
    f = font(30 * SS)
    if not f or a <= 0.02: return
    d = ImageDraw.Draw(img)
    px, py = cam.p(x, y); lx, ly = cam.p(tx if tx is not None else x + 90, ty if ty is not None else y - 60)
    w = d.textlength(text, font=f); hh = 46 * SS; k = 0.6 + 0.4 * a
    d.line([(px, py), (lx, ly)], fill=(255, 255, 255), width=3 * SS)
    d.ellipse([px - 6 * SS, py - 6 * SS, px + 6 * SS, py + 6 * SS], fill=(255, 214, 0))
    box = [lx - (w / 2 + 18 * SS) * k, ly - hh / 2 * k, lx + (w / 2 + 18 * SS) * k, ly + hh / 2 * k]
    d.rounded_rectangle(box, radius=14 * SS, fill=(18, 22, 30), outline=(255, 214, 0), width=3 * SS)
    if a > 0.5: d.text((lx, ly), text, font=f, fill=(255, 255, 255), anchor="mm")


def draw(W, H, st, cam, t, rnd, tags=()):
    img = Image.new("RGB", (W * SS, H * SS), (20, 24, 32))
    d = ImageDraw.Draw(img)
    # --- sky: blue, greyer with rain
    top, bot = col((92, 170, 235), (70, 84, 104), st["rain"]), col((190, 225, 250), (130, 140, 152), st["rain"])
    rect(d, cam, -400, -900, 1120, 0, top)                                     # the sky goes on above the frame
    for i in range(0, GROUND + 1, 8):
        rect(d, cam, -400, i - 1, 1120, i + 9, col(top, bot, i / GROUND))
    # sun (fades in the rain), clouds
    circ(d, cam, 600, 120, 46, col((255, 214, 90), (120, 130, 140), st["rain"]))
    for cx, cy, k in ((150, 110, 1.0), (430, 80, 1.3), (690, 190, 0.9)):
        c = col((250, 252, 255), (96, 106, 120), st["rain"]); dx = math.sin(t * 0.15 + cx) * 12
        for ox, oy, rr in ((-38, 8, 30), (0, 0, 42), (40, 8, 32), (10, 18, 30)):
            circ(d, cam, cx + dx + ox * k, cy + oy * k, rr * k, c)
    # --- far trees
    for x in range(-60, 800, 70):
        h = 60 + (x * 37 % 40)
        circ(d, cam, x, GROUND - h, 40, (62, 140, 80)); rect(d, cam, x - 6, GROUND - h + 20, x + 6, GROUND, (100, 70, 44))
    # --- the house
    rect(d, cam, 70, 400, 310, GROUND, (244, 226, 196), outline=(150, 120, 90), width=2)
    poly(d, cam, [(50, 404), (190, 312), (330, 404)], (196, 74, 58), outline=(120, 40, 30), width=2)
    rect(d, cam, 160, 470, 220, GROUND, (120, 80, 50))                         # door
    rect(d, cam, 96, 430, 140, 470, (140, 200, 235), outline=(90, 70, 50), width=3)
    rect(d, cam, 240, 430, 284, 470, (140, 200, 235), outline=(90, 70, 50), width=3)
    line(d, cam, [(50, 404), (330, 404)], (90, 90, 96), 6)                     # gutter
    # --- the road on the right
    rect(d, cam, 470, GROUND - 14, 900, GROUND + 4, (70, 72, 78))
    for x in range(480, 900, 60):
        rect(d, cam, x, GROUND - 7, x + 28, GROUND - 4, (235, 235, 235))
    # --- soil cut open
    layers = [(GROUND, 700, (134, 92, 58)), (700, 900, (160, 112, 70)), (900, 1110, (188, 150, 98)), (1110, 2200, (120, 110, 100))]
    for y0, y1, c in layers:                                                    # each layer a little darker at its foot
        for y in range(y0, min(y1, 1700), 12):
            rect(d, cam, -400, y, 1120, y + 13, col(c, (int(c[0] * 0.78), int(c[1] * 0.78), int(c[2] * 0.78)), (y - y0) / max(1, min(y1, 1700) - y0)))
        line(d, cam, [(-400, y0), (1120, y0)], (int(c[0] * 0.7), int(c[1] * 0.7), int(c[2] * 0.7)), 2)
    rng = random.Random(7)                                                      # pebbles in the soil (same every frame)
    for _ in range(140):
        x, y = rng.uniform(-100, 820), rng.uniform(GROUND + 20, 1480)
        circ(d, cam, x, y, rng.uniform(2, 6), col((110, 80, 50), (90, 86, 80), (y - GROUND) / 900))
    # grass along the surface (not on the road)
    for x in range(-100, 470, 9):
        h = 8 + (x * 13 % 7)
        line(d, cam, [(x, GROUND + 2), (x + 3, GROUND - h)], col((70, 150, 70), (90, 120, 70), st["dry"]), 3)
    # the water table: low (dry) to high; water in the rock's gaps is blue
    wt = mix(1380, 1120, st["aquifer"])
    for y in range(int(wt), 2200, 10):
        rect(d, cam, -400, y, 1120, y + 10, col((70, 130, 190), (40, 90, 160), (y - wt) / 300))
    for i in range(14):                                                         # shimmer on the water table
        x = (i * 61 + t * 30) % 820 - 50
        line(d, cam, [(x, wt + 4), (x + 26, wt + 4)], (150, 200, 240), 3)
    # dry cracks on the surface
    if st["dry"] > 0.02:
        for x0 in (520, 560, 700):
            line(d, cam, [(x0, GROUND + 2), (x0 + 8, GROUND + 24), (x0 - 4, GROUND + 46), (x0 + 6, GROUND + 70)], col((134, 92, 58), (60, 38, 22), st["dry"]), 3)
    # --- the borewell and its hand pump
    rect(d, cam, BORE_X - 9, GROUND - 4, BORE_X + 9, 1560, (170, 176, 184), outline=(110, 116, 124), width=2)
    bw = mix(1540, wt + 10, st["bore"])
    rect(d, cam, BORE_X - 6, bw, BORE_X + 6, 1556, (60, 130, 210))
    rect(d, cam, BORE_X - 14, GROUND - 90, BORE_X + 14, GROUND - 4, (40, 110, 70), radius=6)
    ang = math.sin(t * 6) * 0.5 * st["pump"]
    hx, hy = BORE_X + 10, GROUND - 80
    line(d, cam, [(hx, hy), (hx + 60 * math.cos(ang - 0.3), hy + 60 * math.sin(ang - 0.3))], (40, 110, 70), 8)
    line(d, cam, [(BORE_X - 14, GROUND - 60), (BORE_X - 44, GROUND - 60)], (40, 110, 70), 9)
    if st["pump"] > 0.05:                                                       # water gushing out of the spout
        for i in range(12):
            k = ((t * 2.2 + i / 12) % 1)
            circ(d, cam, BORE_X - 44 - k * 10, GROUND - 56 + k * 56, 5 * st["pump"], (80, 170, 240))
        rect(d, cam, BORE_X - 70, GROUND - 6, BORE_X - 20, GROUND, (80, 170, 240))
    # --- the pit
    dep = PIT_D * st["dig"]
    if dep > 1:
        rect(d, cam, PIT_X0, GROUND, PIT_X1, GROUND + dep, (58, 40, 28))
        line(d, cam, [(PIT_X0, GROUND), (PIT_X0, GROUND + dep), (PIT_X1, GROUND + dep), (PIT_X1, GROUND)], (40, 26, 18), 3)
        third = PIT_D / 3.0; bottom = GROUND + PIT_D
        fills = [("boulder", bottom - third, bottom, (120, 120, 126)), ("gravel", bottom - 2 * third, bottom - third, (150, 146, 140)), ("sand", GROUND + 14, bottom - 2 * third, (226, 196, 132))]
        for k, y0, y1, c in fills:
            f = st[k]
            if f > 0.01:
                yt = mix(y1, y0, f)
                rect(d, cam, PIT_X0 + 2, yt, PIT_X1 - 2, y1, c)
                rr = random.Random(k)
                n = {"boulder": 14, "gravel": 60, "sand": 0}[k]
                for _ in range(n):
                    x, y = rr.uniform(PIT_X0 + 8, PIT_X1 - 8), rr.uniform(y0 + 4, y1 - 4)
                    if y > yt:
                        circ(d, cam, x, y, rr.uniform(9, 15) if k == "boulder" else rr.uniform(2.5, 4.5), col(c, (80, 80, 84), 0.35), outline=(70, 70, 74), width=1)
                if k == "sand":
                    for _ in range(80):
                        x, y = rr.uniform(PIT_X0 + 6, PIT_X1 - 6), rr.uniform(y0, y1)
                        if y > yt: circ(d, cam, x, y, 1.2, (196, 164, 100))
        if st["glow"] > 0.02:
            g = int(140 + 100 * math.sin(t * 5))
            line(d, cam, [(PIT_X0 - 6, GROUND - 4), (PIT_X0 - 6, GROUND + PIT_D + 6), (PIT_X1 + 6, GROUND + PIT_D + 6), (PIT_X1 + 6, GROUND - 4)], (255, 220, g), 5 * st["glow"])
    # --- the pipe from the roof
    if st["pipe"] > 0.01:
        (px, py), part = along(pipe_path(), st["pipe"])
        line(d, cam, part, (236, 236, 236), 16); line(d, cam, part, (190, 190, 196), 10)
    if st["flow"] > 0.02:                                                       # water running through the pipe
        for i in range(10):
            (x, y), _ = along(pipe_path(), (t * 0.6 + i / 10) % 1)
            circ(d, cam, x, y, 4.5 * st["flow"], (70, 160, 240))
    # water seeping down through the layers and the soil to the water table
    if st["seep"] > 0.02:
        for i in range(36):
            ph = (t * 0.22 + i * 0.137) % 1
            x = PIT_X0 + 14 + (i * 37 % 92) + math.sin(t * 2 + i) * 4
            y = mix(GROUND + 30, wt + 6, ph)
            if y > GROUND + PIT_D + 4 or (x > PIT_X0 and x < PIT_X1):
                circ(d, cam, x + (y - GROUND - PIT_D) * 0.06 * ((i % 3) - 1), y, 4 * st["seep"], (90, 175, 245))
    # the sand holds back the mud: brown specks stop on top of the sand
    if st["filter"] > 0.02:
        for i in range(18):
            ph = min(1.0, ((t * 0.5 + i * 0.21) % 1.4))
            x = PIT_X0 + 12 + (i * 29 % 96)
            ytop = GROUND + 16
            circ(d, cam, x, mix(GROUND + 2, ytop + 2, min(1, ph * 1.6)), 3.4 * st["filter"], (110, 70, 36))
    # --- the lid
    if st["lid"] > 0.01:
        x0 = mix(760, PIT_X0 - 10, ease(st["lid"]))
        rect(d, cam, x0, GROUND - 12, x0 + (PIT_X1 - PIT_X0) + 20, GROUND, (150, 152, 158), outline=(100, 100, 104), width=2, radius=3)
        for k in range(5):
            circ(d, cam, x0 + 18 + k * 24, GROUND - 6, 3, (90, 90, 96))
    # --- the runoff: rain water running off the roof, across the ground, into the road and away
    if st["runoff"] > 0.02:
        a = st["runoff"]
        rect(d, cam, 318, GROUND - 6, 900, GROUND + 1, (76, 150, 220))
        for i in range(18):
            x = 318 + ((t * 120 + i * 40) % 600)
            line(d, cam, [(x, GROUND - 3), (x + 18, GROUND - 3)], (190, 225, 250), 3 * a)
        for i in range(6):                                                      # from the roof's edge
            k = (t * 1.5 + i / 6) % 1
            circ(d, cam, 322, mix(404, GROUND - 6, k), 4 * a, (76, 150, 220))
    # --- the worker with a spade, digging
    if st["worker"] > 0.05:
        wx, wy = PIT_X0 - 36, GROUND
        sw = math.sin(t * 7) * (1 if st["dig"] < 0.999 else 0.15)
        rect(d, cam, wx - 12, wy - 60, wx + 12, wy - 18, (250, 196, 40), radius=8)          # vest
        line(d, cam, [(wx - 6, wy - 18), (wx - 10, wy)], (50, 60, 90), 9); line(d, cam, [(wx + 6, wy - 18), (wx + 10, wy)], (50, 60, 90), 9)
        circ(d, cam, wx, wy - 74, 13, (170, 110, 70))                                        # head
        poly(d, cam, [(wx - 15, wy - 80), (wx + 15, wy - 80), (wx + 11, wy - 92), (wx - 11, wy - 92)], (250, 210, 40))  # helmet
        hx, hy = wx + 12, wy - 50
        ex, ey = hx + 34 * math.cos(0.5 + 0.5 * sw), hy + 34 * math.sin(0.5 + 0.5 * sw)
        line(d, cam, [(hx, hy), (ex, ey)], (170, 110, 70), 7)                                # arm
        line(d, cam, [(ex - 20, ey - 20), (ex + 18, ey + 30)], (120, 84, 50), 5)              # spade handle
        poly(d, cam, [(ex + 12, ey + 24), (ex + 28, ey + 30), (ex + 22, ey + 48), (ex + 8, ey + 42)], (170, 176, 184))
        if st["dig"] < 0.999 and math.sin(t * 7) > 0.6:                                     # soil flying out
            for i in range(5):
                circ(d, cam, wx + 40 + i * 9, wy - 30 - i * 7 * math.sin(t * 3 + i), 4, (120, 84, 50))
    # --- rain in front of everything
    if st["rain"] > 0.02:
        n = int(150 * st["rain"])
        for i in range(n):
            x = (i * 53.7 + t * 40) % 820 - 50
            y = (i * 97.3 + t * 900) % (GROUND + 40) - 20
            line(d, cam, [(x, y), (x - 4, y + 18)], (200, 220, 240), 2)
    for tg in tags:
        tag(img, cam, tg["x"], tg["y"], tg["text"], tg.get("a", 1), tg.get("tx"), tg.get("ty"))
    return img.resize((W, H), Image.LANCZOS)


def main():
    spec = json.load(open(sys.argv[1]))
    W, H, fps = spec.get("W", 720), spec.get("H", 1280), spec.get("fps", 30)
    global FONT_PATH
    FONT_PATH = spec.get("font", "")
    st = {k: 0.0 for k in KEYS}; st.update(spec.get("start", {}))
    cam0 = {"x": 360, "y": 640, "z": 1.0}; cam0.update(spec.get("cam", {}))
    total = sum(s["dur"] for s in spec["scenes"])
    vf = []
    if spec.get("ass"):
        a = spec["ass"].replace("\\", "\\\\").replace(":", "\\:").replace("'", "\\'")
        fd = spec.get("fontsdir", "").replace("\\", "\\\\").replace(":", "\\:").replace("'", "\\'")
        vf = ["-vf", "ass=%s%s:shaping=complex" % (a, (":fontsdir=" + fd) if fd else "")]
    ff = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", "%dx%d" % (W, H), "-r", str(fps), "-i", "-"] + vf +
                          ["-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", spec["out"]], stdin=subprocess.PIPE)
    rnd = random.Random(1)
    t0, prev, pcam = 0.0, dict(st), dict(cam0)
    for sc in spec["scenes"]:
        to = dict(prev); to.update(sc.get("to", {}))
        cto = dict(pcam); cto.update(sc.get("cam", {}))
        glide = max(0.6, min(sc["dur"] * float(sc.get("glide", 0.7)), sc["dur"]))
        n = int(round(sc["dur"] * fps))
        for i in range(n):
            lt = i / fps; k = ease(lt / glide)
            cur = {key: mix(prev[key], to[key], k) for key in KEYS}
            kc = ease(lt / max(0.8, sc["dur"] * 0.9))
            cam = Cam(W, H, mix(pcam["x"], cto["x"], kc), mix(pcam["y"], cto["y"], kc), mix(pcam["z"], cto["z"], kc))
            tg = [dict(x, a=ease((lt - float(x.get("at", 0.4))) / 0.35)) for x in sc.get("tags", [])]
            ff.stdin.write(draw(W, H, cur, cam, t0 + lt, rnd, tg).tobytes())
        t0 += n / fps; prev, pcam = to, cto
    ff.stdin.close(); ff.wait()
    sys.exit(ff.returncode)


if __name__ == "__main__":
    main()
