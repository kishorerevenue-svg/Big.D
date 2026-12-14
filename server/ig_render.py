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

BASE = """<!DOCTYPE html><html><head><meta charset="utf-8"><style>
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
        src = str(sl.get("html", ""))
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
    return (BASE.replace("%TAG%", esc(sl.get("tag") or "పని చేసే మోడల్ · Working model"))
            .replace("%FOOT%", esc(sl.get("foot") or "Made by Habit AI · హ్యాబిట్ తయారుచేసింది")).replace("%BODY%", body))


def main():
    job = json.load(open(sys.argv[1], encoding="utf-8"))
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
