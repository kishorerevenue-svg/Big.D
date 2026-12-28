#!/usr/bin/env python3
"""📸 Habit's Instagram pictures (14 Dec, the owner: "a separate Habit page; post the working models by itself").
Makes 1080×1350 JPEG slides from a job file: a working model shown running inside a phone, and a "what's inside" card.
Usage: python3 ig_render.py job.json   (job: {"out": dir, "slides": [{"kind": "design"|"parts"|"cover", ...}]})"""
import html as H
import json
import os
import sys

FIX = ("(function(){function rgb(s){var m=String(s).match(/rgba?\\(([^)]+)\\)/);if(!m)return null;var p=m[1].split(',').map(Number);"
       "return{r:p[0],g:p[1],b:p[2],a:p.length>3?p[3]:1};}function lum(c){function f(v){v/=255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)}"
       "return .2126*f(c.r)+.7152*f(c.g)+.0722*f(c.b);}function bg(el){while(el&&el.nodeType===1){var cs=getComputedStyle(el);"
       "if(cs.backgroundImage&&cs.backgroundImage!=='none')return null;var c=rgb(cs.backgroundColor);if(c&&c.a>.5)return c;el=el.parentElement;}"
       "return{r:255,g:255,b:255,a:1};}function fix(){var all=document.querySelectorAll('body *');for(var i=0;i<all.length;i++){var el=all[i],t=false;"
       "for(var j=0;j<el.childNodes.length;j++){var n=el.childNodes[j];if(n.nodeType===3&&n.textContent.trim()){t=true;break;}}if(!t)continue;"
       "var fg=rgb(getComputedStyle(el).color),b=bg(el);if(!fg||!b)continue;var a=lum(fg),c=lum(b),r=(Math.max(a,c)+.05)/(Math.min(a,c)+.05);"
       "if(r<2.2)el.style.setProperty('color',c>.4?'#1d2033':'#ffffff','important');}}"
       "if(document.readyState!=='loading')fix();else document.addEventListener('DOMContentLoaded',fix);setTimeout(fix,500);})();")

# (29 Dec, the owner's screenshot: Telugu came out broken in the demo videos — the server has no Telugu font with shaping)
# our own Hind Guntur (OFL) is put inside every page, for the frame and for the model shown in the phone
def _font_css():
    import base64
    d = os.path.join(os.path.dirname(os.path.abspath(__file__)), "fonts")
    css = ""
    for fam in ("Noto Sans Telugu", "HabitTe"):
        for f, w in (("HindGuntur-Regular.ttf", 400), ("HindGuntur-Bold.ttf", 700)):
            try:
                b = base64.b64encode(open(os.path.join(d, f), "rb").read()).decode()
                css += '@font-face{font-family:"%s";src:url(data:font/ttf;base64,%s) format("truetype");font-weight:%d;unicode-range:U+0C00-0C7F,U+200C-200D}' % (fam, b, w)
            except Exception:
                pass
    return css
FONT_CSS = _font_css()
MODEL_FONT = "<style>" + FONT_CSS + 'html *{font-family:"HabitTe",system-ui,"Segoe UI",Roboto,sans-serif !important}</style>'


def _with_font(src):
    low = src.lower()
    i = low.find("</head>")
    return src[:i] + MODEL_FONT + src[i:] if i >= 0 else MODEL_FONT + src


BASE = """<!DOCTYPE html><html><head><meta charset="utf-8"><style>%FONT%
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:540px;height:675px;overflow:hidden;font-family:"Noto Sans Telugu","Noto Sans",system-ui,sans-serif}
body{background:radial-gradient(120% 80% at 80% 0%,#1e3a8a 0%,#0b1430 55%,#070b1d 100%);color:#fff;position:relative}
.glow{position:absolute;width:420px;height:420px;border-radius:50%;background:radial-gradient(circle,#f5c84a55,transparent 65%);left:-140px;bottom:-160px}
.top{position:absolute;left:28px;right:28px;top:24px;display:flex;align-items:center;gap:10px}
.logo{width:38px;height:38px;border-radius:12px;background:linear-gradient(135deg,#f5c84a,#d99a1e);color:#0b1430;display:grid;place-items:center;font-weight:900;font-size:22px}
.brand{font-weight:800;font-size:18px;letter-spacing:.3px}.tag{margin-left:auto;font-size:12px;font-weight:700;padding:6px 10px;border-radius:99px;background:#ffffff1f;border:1px solid #ffffff33}
.foot{position:absolute;left:28px;right:28px;bottom:18px;display:flex;justify-content:space-between;font-size:12px;color:#c9d3f5}
</style></head><body><div class="glow"></div>
<div class="top"><div class="logo">H</div><div class="brand">Habit AI</div><div class="tag">%TAG%</div></div>
%BODY%
<div class="foot"><span>%FOOT%</span><span>bigdai.tech</span></div></body></html>"""

DESIGN = """<style>.l{position:absolute;left:28px;top:92px;width:210px}.l h1{font-size:30px;line-height:1.12;font-weight:900;letter-spacing:-.3px}
.l p{margin-top:12px;font-size:14px;line-height:1.45;color:#dbe3ff}.l .te{margin-top:10px;font-size:15px;color:#f5c84a;font-weight:700}
.chips{margin-top:16px;display:flex;flex-wrap:wrap;gap:6px}.chips span{font-size:11.5px;padding:5px 9px;border-radius:99px;background:#ffffff14;border:1px solid #ffffff2b}
.phone{position:absolute;right:26px;top:82px;width:262px;height:540px;border-radius:38px;background:#0d0f16;padding:30px 10px 10px;box-shadow:0 30px 60px #0009,0 0 0 2px #2a3355}
.phone iframe{width:390px;height:800px;border:0;border-radius:30px;background:#fff;transform:scale(.623);transform-origin:0 0}
.notch{position:absolute;left:50%;top:9px;transform:translateX(-50%);width:84px;height:18px;border-radius:12px;background:#0d0f16;z-index:2}</style>
<div class="l"><h1>%TITLE%</h1>%TE%<p>%SUB%</p><div class="chips">%CHIPS%</div></div>
<div class="phone"><div class="notch"></div><iframe srcdoc="%SRC%"></iframe></div>"""

PARTS = """<style>.c{position:absolute;left:28px;right:28px;top:96px}.c h1{font-size:28px;font-weight:900}.c .s{margin-top:6px;color:#dbe3ff;font-size:14px}
.g{margin-top:18px;display:grid;grid-template-columns:1fr 1fr;gap:10px}.g div{background:#ffffff12;border:1px solid #ffffff26;border-radius:16px;padding:12px 14px;font-size:14px;font-weight:600;line-height:1.35}
.g b{display:block;color:#f5c84a;font-size:12px;margin-bottom:4px}</style>
<div class="c"><h1>%TITLE%</h1><div class="s">%SUB%</div><div class="g">%ITEMS%</div></div>"""


def esc(s):
    return H.escape(str(s or ""), quote=True)


def slide_html(sl):
    kind = sl.get("kind", "design")
    if kind == "design":
        src = _with_font(str(sl.get("html", "")))
        tag = "<script>" + FIX + "</script>"
        i = src.lower().rfind("</body>")
        src = src[:i] + tag + src[i:] if i >= 0 else src + tag
        chips = "".join("<span>" + esc(c)[:40] + "</span>" for c in (sl.get("chips") or [])[:6])
        te = ('<div class="te">' + esc(sl.get("te")) + "</div>") if sl.get("te") else ""
        body = (DESIGN.replace("%TITLE%", esc(sl.get("title"))[:70]).replace("%TE%", te)
                .replace("%SUB%", esc(sl.get("sub"))[:220]).replace("%CHIPS%", chips).replace("%SRC%", esc(src)))
    else:
        items = "".join("<div><b>%d</b>%s</div>" % (n + 1, esc(x)[:70]) for n, x in enumerate((sl.get("items") or [])[:10]))
        body = PARTS.replace("%TITLE%", esc(sl.get("title"))[:70]).replace("%SUB%", esc(sl.get("sub"))[:200]).replace("%ITEMS%", items)
    return (BASE.replace("%FONT%", FONT_CSS).replace("%TAG%", esc(sl.get("tag") or "పని చేసే మోడల్ · Working model"))
            .replace("%FOOT%", esc(sl.get("foot") or "Made by Habit AI · హ్యాబిట్ తయారుచేసింది")).replace("%BODY%", body))


REEL = """<!DOCTYPE html><html><head><meta charset="utf-8"><style>%FONT%
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1080px;height:1920px;overflow:hidden;font-family:"Noto Sans Telugu","Noto Sans",system-ui,sans-serif;background:#070b1d}
#w{width:540px;height:960px;transform:scale(2);transform-origin:0 0;position:relative;overflow:hidden;background:radial-gradient(120% 70% at 80% 0%,#1e3a8a 0%,#0b1430 55%,#070b1d 100%);color:#fff}
.glow{position:absolute;width:520px;height:520px;border-radius:50%;background:radial-gradient(circle,#f5c84a40,transparent 65%);left:-180px;bottom:-200px}
.top{position:absolute;left:26px;right:26px;top:26px;display:flex;align-items:center;gap:10px}
.logo{width:40px;height:40px;border-radius:12px;background:linear-gradient(135deg,#f5c84a,#d99a1e);color:#0b1430;display:grid;place-items:center;font-weight:900;font-size:22px}
.brand{font-weight:800;font-size:18px}.tag{margin-left:auto;font-size:12px;font-weight:700;padding:6px 10px;border-radius:99px;background:#ffffff1f;border:1px solid #ffffff33}
.hook{position:absolute;left:26px;right:26px;top:84px;font-size:30px;line-height:1.15;font-weight:900;letter-spacing:-.3px;animation:in .6s ease-out both}
.hook b{color:#f5c84a}
.phone{position:absolute;left:50%;top:196px;transform:translateX(-50%);width:300px;height:620px;border-radius:42px;background:#0d0f16;padding:32px 10px 10px;box-shadow:0 30px 60px #0009,0 0 0 2px #2a3355;animation:up .8s ease-out both}
.phone iframe{width:400px;height:860px;border:0;border-radius:32px;background:#fff;transform:scale(.7);transform-origin:0 0}
.notch{position:absolute;left:50%;top:10px;transform:translateX(-50%);width:90px;height:18px;border-radius:12px;background:#0d0f16}
.cap{position:absolute;left:26px;right:26px;bottom:44px;text-align:center;font-size:17px;font-weight:700;color:#dbe3ff}
.cap span{color:#f5c84a}.dot{position:fixed;width:70px;height:70px;border-radius:50%;background:#f5c84a88;border:3px solid #fff;pointer-events:none;transform:translate(-50%,-50%) scale(0);transition:transform .15s;z-index:9}
@keyframes in{from{opacity:0;transform:translateY(-12px)}to{opacity:1}}@keyframes up{from{opacity:0;transform:translate(-50%,40px)}to{opacity:1;transform:translate(-50%,0)}}
</style></head><body><div id="w"><div class="glow"></div>
<div class="top"><div class="logo">H</div><div class="brand">Habit AI</div><div class="tag">%TAG%</div></div>
<div class="hook">%HOOK%</div>
<div class="phone"><div class="notch"></div><iframe id="f" srcdoc="%SRC%"></iframe></div>
<div class="cap">%CAP%</div></div><div class="dot" id="dot"></div></body></html>"""


def reel(job):
    """🎬 a Reel: the working model shown being USED (tapped like a person would), recorded as video (1080×1920)."""
    from playwright.sync_api import sync_playwright
    out = job["out"]
    os.makedirs(out, exist_ok=True)
    src = _with_font(str(job.get("html", "")))
    tag = "<script>" + FIX + "</script>"
    i = src.lower().rfind("</body>")
    src = src[:i] + tag + src[i:] if i >= 0 else src + tag
    page = (REEL.replace("%FONT%", FONT_CSS).replace("%TAG%", esc(job.get("tag") or "పని చేసే మోడల్ · Working model"))
            .replace("%HOOK%", esc(job.get("hook") or job.get("title"))[:90].replace("[", "<b>").replace("]", "</b>"))
            .replace("%CAP%", esc(job.get("cap") or "Made by Habit AI · <span>హ్యాబిట్ తయారుచేసింది</span>").replace("&lt;span&gt;", "<span>").replace("&lt;/span&gt;", "</span>"))
            .replace("%SRC%", esc(src)))
    secs = float(job.get("seconds") or 14)
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--no-sandbox", "--disable-dev-shm-usage"])
        ctx = b.new_context(viewport={"width": 1080, "height": 1920}, record_video_dir=out, record_video_size={"width": 1080, "height": 1920})
        pg = ctx.new_page()
        pg.set_content(page, wait_until="load")
        start = pg.evaluate("Date.now()")
        pg.wait_for_timeout(2200)
        fr = pg.frames[1] if len(pg.frames) > 1 else None
        taps = 0
        if fr is not None:
            for k in range(6):
                if pg.evaluate("Date.now()") - start > (secs - 3) * 1000 or taps >= 4:
                    break
                try:
                    btns = fr.locator("button:visible, .btn:visible, .chip:visible, [onclick]:visible")
                    n = btns.count()
                    if n == 0:
                        break
                    el = btns.nth(min(k, n - 1))
                    bb = el.bounding_box()
                    if bb:   # a tap mark where the finger goes
                        pg.evaluate("([x,y])=>{const d=document.getElementById('dot');d.style.left=x+'px';d.style.top=y+'px';d.style.transform='translate(-50%,-50%) scale(1)';setTimeout(()=>d.style.transform='translate(-50%,-50%) scale(0)',450)}",
                                    [bb["x"] + bb["width"] / 2, bb["y"] + bb["height"] / 2])
                    el.evaluate("e=>e.click()")
                    taps += 1
                    pg.wait_for_timeout(2300)
                    try:
                        fr.evaluate("window.scrollBy({top:180,behavior:'smooth'})")
                    except Exception:
                        pass
                except Exception:
                    pg.wait_for_timeout(600)
        left = secs * 1000 - (pg.evaluate("Date.now()") - start)
        if left > 0:
            pg.wait_for_timeout(int(left))
        vid = str(pg.video.path())
        ctx.close()
        b.close()
    print(json.dumps({"ok": True, "webm": vid, "taps": taps}))


def main():
    job = json.load(open(sys.argv[1], encoding="utf-8"))
    if job.get("reel"):
        return reel(job)
    out = job["out"]
    os.makedirs(out, exist_ok=True)
    from playwright.sync_api import sync_playwright
    made = []
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--no-sandbox", "--disable-dev-shm-usage"])
        pg = b.new_page(viewport={"width": 540, "height": 675}, device_scale_factor=2)
        for n, sl in enumerate(job["slides"]):
            pg.set_content(slide_html(sl), wait_until="load")
            pg.wait_for_timeout(1600)
            if sl.get("tap"):     # the model WORKING: its first button pressed, as a person would
                try:
                    fr = pg.frames[1]
                    btn = fr.locator("button:visible, .btn:visible, [onclick]:visible").first
                    btn.click(timeout=3000)
                    pg.wait_for_timeout(int(sl.get("wait") or 3500))
                except Exception:
                    pass
            f = os.path.join(out, "%d.jpg" % (n + 1))
            pg.screenshot(path=f, type="jpeg", quality=88)
            made.append(f)
        b.close()
    print(json.dumps({"ok": True, "files": made}))


if __name__ == "__main__":
    main()
