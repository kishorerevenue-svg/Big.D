#!/usr/bin/env python3
"""📄 An HTML page → a PDF, printed by the server's own (headless) browser, so joined Telugu letters come out right.
Nothing is loaded from the internet and no script runs in the page.
Usage: python3 topdf.py in.html out.pdf [page numbers: 1/0]   → prints {"pages": n}
       python3 topdf.py in.html out.png png <width> <height>  → a picture of the page, twice as sharp (charts)
       python3 topdf.py in.html out.png|out.pdf poster <width> <height>  → a poster: its letters are made as big as they can be
         with everything still inside (poster.js); an error when the words can't fit"""
import json
import re
import sys

from playwright.sync_api import sync_playwright


def pages(pdf):
    return len(re.findall(rb"/Type\s*/Page(?![a-zA-Z])", pdf))


# The words of a poster sit in #in. --t is the size of the headline, --b of everything else. First both shrink until all fits,
# then each grows again as far as there is room. (This is our own measuring from outside; scripts in the page never run.)
FIT = """() => {
  const box = document.getElementById('in'), css = document.body.style, h1 = document.querySelector('h1');
  const ok = () => { const b = box.getBoundingClientRect(), k = box.firstElementChild;
    if (k.getBoundingClientRect().height > b.height + 1 || box.scrollWidth > box.clientWidth + 1) return false;
    for (const e of box.querySelectorAll('*')) { if (e.closest('svg') || e.closest('.big')) continue; const r = e.getBoundingClientRect(); if (r.right > b.right + 2 || r.left < b.left - 2 || e.scrollWidth > e.clientWidth + 2 && e.clientWidth) return false; }
    const lines = h1.getBoundingClientRect().height / parseFloat(getComputedStyle(h1).lineHeight); return lines < 3.5 || h1.textContent.length > 45 && lines < 4.5; };
  let t = 1, b = 1; const set = () => { css.setProperty('--t', t); css.setProperty('--b', b); };
  set(); while (!ok() && t > 0.3) { t *= 0.96; b = Math.max(0.6, b * 0.975); set(); }
  if (!ok()) return { ok: false, t, b };
  const grow = (get, put, max) => { for (let i = 0; i < 60 && get() * 1.03 <= max; i++) { const was = get(); put(was * 1.03); set(); if (!ok()) { put(was); set(); return; } } };
  const max = n => parseFloat(getComputedStyle(document.querySelector('.pg')).getPropertyValue(n)) || 1.3;
  grow(() => b, v => { b = v; }, max('--bm')); grow(() => t, v => { t = v; }, max('--tm'));
  return { ok: true, t: +t.toFixed(2), b: +b.toFixed(2) };
}"""


def main(src, out, numbers, size=None, poster=False):
    html = open(src, encoding="utf-8").read()
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"])
        c = b.new_context(java_script_enabled=False, offline=True, **({"viewport": {"width": size[0], "height": size[1]}, "device_scale_factor": 2} if size else {}))
        pg = c.new_page()
        pg.route("**/*", lambda r: r.abort())
        pg.set_content(html, wait_until="load", timeout=20000)
        pg.wait_for_timeout(150)
        if poster:
            fit = pg.evaluate(FIT)
            if not fit["ok"]:
                b.close()
                sys.exit("too many words for this size")
            if out.endswith(".pdf"):
                pdf = pg.pdf(width=f"{size[0]}px", height=f"{size[1]}px", print_background=True, page_ranges="1")
                b.close()
                with open(out, "wb") as f:
                    f.write(pdf)
                print(json.dumps({"pages": 1, "fit": fit}))
                return
        if size:
            pg.screenshot(path=out, full_page=True)
            b.close()
            print(json.dumps({"picture": size}))
            return
        pdf = pg.pdf(prefer_css_page_size=True, print_background=True)
        n = pages(pdf)
        if numbers and n > 1:  # (one page needs no number)
            pdf = pg.pdf(prefer_css_page_size=True, print_background=True, display_header_footer=True, header_template="<span></span>",
                         footer_template='<div style="width:100%;text-align:center;font:9px sans-serif;color:#555"><span class="pageNumber"></span> / <span class="totalPages"></span></div>')
        b.close()
    with open(out, "wb") as f:
        f.write(pdf)
    print(json.dumps({"pages": n}))


if __name__ == "__main__":
    if len(sys.argv) > 5 and sys.argv[3] in ("png", "poster"):
        main(sys.argv[1], sys.argv[2], False, (min(2000, int(sys.argv[4])), min(8000, int(sys.argv[5]))), sys.argv[3] == "poster")
    else:
        main(sys.argv[1], sys.argv[2], len(sys.argv) < 4 or sys.argv[3] == "1")
