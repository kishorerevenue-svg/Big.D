#!/usr/bin/env python3
"""The Habit puppy as the reel's presenter (2 Jan, the owner: "reels are made with animation now — make ours like the
examples"): the puppy stands in the corner of any video, its mouth moving with the voice, blinking, bobbing, and hopping
when a new step starts. Writes a PNG sequence (transparent) that ffmpeg lays over the video.

    python3 presenter.py voice.wav SECONDS OUTDIR HEIGHT_PX [hop_times_comma_separated]
"""
import math, os, random, subprocess, sys, wave, array
from PIL import Image

FPS = 15
HERE = os.path.dirname(os.path.abspath(__file__))
ART = os.path.join(HERE, "..", "assets", "cartoon")


def levels(wav, secs, frames):
    tmp = wav + ".16k.wav"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", wav, "-ac", "1", "-ar", "16000", "-sample_fmt", "s16", tmp], check=True)
    w = wave.open(tmp, "rb"); n = w.getnframes(); a = array.array("h", w.readframes(n)); w.close(); os.remove(tmp)
    step = 16000 / FPS; out = []
    peak = max(1, max((abs(x) for x in a[::40]), default=1))
    for i in range(frames):
        c = a[int(i * step):int((i + 1) * step)]
        out.append(min(1.0, (sum(abs(x) for x in c[::6]) / max(1, len(c[::6]))) / (peak * 0.28)) if c else 0.0)
    return out


def main():
    wav, secs, outdir, hpx = sys.argv[1], float(sys.argv[2]), sys.argv[3], int(sys.argv[4])
    hops = [float(x) for x in (sys.argv[5].split(",") if len(sys.argv) > 5 and sys.argv[5] else [])]
    os.makedirs(outdir, exist_ok=True)
    faces = {}
    for m in ("closed", "half", "open"):
        for e in ("open", "blink"):
            im = Image.open(os.path.join(ART, "puppy_%s_%s.png" % (m, e))).convert("RGBA")
            k = hpx / im.height
            faces[(m, e)] = im.resize((max(1, int(im.width * k)), hpx), Image.LANCZOS)
    fw, fh = faces[("closed", "open")].size
    cw, ch = int(fw * 1.25), int(fh * 1.3)                     # room to bob, hop and tilt
    frames = int(secs * FPS) + 1
    lv = levels(wav, secs, frames)
    rnd = random.Random(7); blink_at = set()
    t = 1.5
    while t < secs:
        f0 = int(t * FPS); blink_at.update((f0, f0 + 1)); t += rnd.uniform(2.2, 4.5)
    sm = 0.0
    for i in range(frames):
        tt = i / FPS
        sm = sm * 0.35 + lv[i] * 0.65                          # the mouth follows the voice, a little smoothed
        mouth = "open" if sm > 0.5 else "half" if sm > 0.18 else "closed"
        f = faces[(mouth, "blink" if i in blink_at else "open")]
        hop = 0.0
        for h in hops:                                          # a happy hop when a new step starts
            d = tt - h
            if 0 <= d < 0.45: hop = max(hop, math.sin(d / 0.45 * math.pi))
        y = int((ch - fh) * 0.55 + math.sin(tt * 3.0) * fh * 0.02 - hop * fh * 0.16)
        ang = math.sin(tt * 1.7) * 3 + (sm - 0.3) * 4          # a small sway while it talks
        im = f.rotate(ang, resample=Image.BICUBIC, expand=False)
        canvas = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
        canvas.paste(im, ((cw - fw) // 2, max(0, y)), im)
        canvas.save(os.path.join(outdir, "%05d.png" % i))
    print(FPS)


if __name__ == "__main__":
    main()
