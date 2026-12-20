#!/usr/bin/env python3
"""📄 An HTML page → a PDF, printed by the server's own (headless) browser, so joined Telugu letters come out right.
Nothing is loaded from the internet and no script runs in the page.
Usage: python3 topdf.py in.html out.pdf [page numbers: 1/0]   → prints {"pages": n}
       python3 topdf.py in.html out.png png <width> <height>  → a picture of the page, twice as sharp (charts)"""
import json
import re
import sys

from playwright.sync_api import sync_playwright


def pages(pdf):
    return len(re.findall(rb"/Type\s*/Page(?![a-zA-Z])", pdf))


def main(src, out, numbers, size=None):
    html = open(src, encoding="utf-8").read()
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"])
        c = b.new_context(java_script_enabled=False, offline=True, **({"viewport": {"width": size[0], "height": size[1]}, "device_scale_factor": 2} if size else {}))
        pg = c.new_page()
        pg.route("**/*", lambda r: r.abort())
        pg.set_content(html, wait_until="load", timeout=20000)
        pg.wait_for_timeout(150)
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
    if len(sys.argv) > 5 and sys.argv[3] == "png":
        main(sys.argv[1], sys.argv[2], False, (min(2000, int(sys.argv[4])), min(8000, int(sys.argv[5]))))
    else:
        main(sys.argv[1], sys.argv[2], len(sys.argv) < 4 or sys.argv[3] == "1")
