#!/usr/bin/env python3
"""🧪 A model page opened in a real (headless) browser before anyone sees it (17 Dec, the owner's video: the partner screen
showed "Uncaught ReferenceError: calc is not defined (line 186)" the whole time). Loads the page on a phone-size screen,
fills the inputs, picks the choices, taps every button, and reports every script error with what was tapped.
Usage: python3 pagecheck.py page.html   → prints {"errors": ["…"], "tapped": n}"""
import json
import sys

from playwright.sync_api import sync_playwright


def main(path):
    html = open(path, encoding="utf-8").read()
    errors, tapped = [], 0
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--no-sandbox"])
        pg = b.new_page(viewport={"width": 390, "height": 844})
        where = {"now": "on opening"}
        pg.on("pageerror", lambda e: errors.append(f"{str(e).splitlines()[0][:200]} ({where['now']})"))
        pg.on("dialog", lambda d: d.dismiss())
        pg.set_content(html, wait_until="load", timeout=20000)
        pg.wait_for_timeout(700)
        try:
            for i, el in enumerate(pg.query_selector_all("input[type=number],input:not([type]),input[type=text],input[type=tel]")[:12]):
                where["now"] = f"typing in input {i + 1}"
                el.fill("2" if (el.get_attribute("type") or "") in ("number", "tel") else "test")
            for i, el in enumerate(pg.query_selector_all("select")[:8]):
                where["now"] = f"choosing in list {i + 1}"
                vals = [o.get_attribute("value") for o in el.query_selector_all("option") if o.get_attribute("value") and not o.get_attribute("disabled")]
                if vals:
                    el.select_option(vals[0])
        except Exception:
            pass
        for i, el in enumerate(pg.query_selector_all("button,[onclick],.btn,[role=button]")[:30]):
            try:
                if not el.is_visible():
                    continue
                label = (el.inner_text() or "").strip().replace("\n", " ")[:40]
                where["now"] = f"tapping '{label}'"
                el.click(timeout=1500, no_wait_after=True)
                tapped += 1
                pg.wait_for_timeout(150)
            except Exception:
                pass
        pg.wait_for_timeout(400)
        b.close()
    seen, out = set(), []
    for e in errors:
        k = e.split(" (")[0]
        if k not in seen:
            seen.add(k); out.append(e)
    print(json.dumps({"errors": out[:8], "tapped": tapped}, ensure_ascii=False))


if __name__ == "__main__":
    main(sys.argv[1])
