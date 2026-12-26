#!/usr/bin/env python3
"""🌐 Habit's hands on a website (night 6 of the owner's list, 25 Dec): one headless browser on the server that opens a
page for a person, reads it, writes in its boxes and presses its buttons ONLY when webhands.js says so.

It talks with webhands.js in JSON lines (stdin → stdout), one command at a time:
  {"id": 1, "op": "open",  "sid": "a1", "url": "https://…"}      → the page, looked at (below)
  {"id": 2, "op": "look",  "sid": "a1"}                          → the page again (with a picture of it)
  {"id": 3, "op": "fill",  "sid": "a1", "n": 2, "value": "…"}    → writes in box 2 (never a password box)
  {"id": 4, "op": "pick",  "sid": "a1", "n": 3, "value": "…"}    → chooses in list 3
  {"id": 5, "op": "tick",  "sid": "a1", "n": 4, "on": true}
  {"id": 6, "op": "press", "sid": "a1", "n": 5, "send": false}   → presses button / link 5
  {"id": 7, "op": "back",  "sid": "a1"}   {"op": "close", "sid": "a1"}   {"op": "quit"}
  {"id": 8, "op": "scroll", "sid": "a1", "dir": "down"}           → the next part of a long page (down | up | top), looked at
  {"op": "look", "sid": "a1", "at": 5}                           → the page with item 5 in the middle of the picture
(part 2, 26 Dec: every item also has "box" [x, y, w, h] in the picture's pixels and "seen" (in the picture now), and the
page has "part" {at, of}: which screenful of the page the picture is, so the app can let a person tap on the picture)
A page looked at: {url, title, text, items: [{n, kind: field|choice|tick|button|link, label, …}], shot (PNG, base64),
blocked (how many times the page tried to send something and was stopped), dialog (a message box it showed)}.

Safety that does not depend on anyone being careful:
  • nothing is SENT without "send": true on that one press: every POST / PUT / PATCH / DELETE the page tries is stopped
    at the network (so typing, looking and plain links can never send a form, a login or a payment);
  • only public internet addresses (never this machine or a private network), only http and https: every connection of
    the browser (redirects, pictures, live connections too) goes through a small gate here that checks where it goes;
    no downloads, no service workers; message boxes are closed with "Cancel";
  • a password box is never written in, whatever it is asked.
Usage: python3 webhands.py [test]   ("test": the made-up trial site on 127.0.0.1 may be opened)"""
import base64
import ipaddress
import json
import select
import socket
import socketserver
import sys
import threading
import time
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright

TEST = len(sys.argv) > 1 and sys.argv[1] == "test"
SAFE = {"GET", "HEAD", "OPTIONS"}
_dns = {}


def public_host(host):
    """True when every address of the host is on the public internet."""
    host = (host or "").strip("[]").lower()
    if not host:
        return False
    if TEST and host in ("127.0.0.1", "localhost"):
        return True
    if host == "localhost" or host.endswith((".localhost", ".local", ".internal", ".lan", ".home")):
        return False
    hit = _dns.get(host)
    if hit and hit[1] > time.time():
        return hit[0]
    ok = False
    try:
        addrs = {a[4][0] for a in socket.getaddrinfo(host, None)}
        ok = bool(addrs)
        for a in addrs:
            ip = ipaddress.ip_address(a.split("%")[0])
            if getattr(ip, "ipv4_mapped", None):
                ip = ip.ipv4_mapped
            if (ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast or ip.is_unspecified
                    or (ip.version == 4 and ip in ipaddress.ip_network("100.64.0.0/10"))):
                ok = False
    except Exception:
        ok = False
    _dns[host] = (ok, time.time() + 300)
    return ok


def resolve_public(host):
    """The address to connect to, only when every address of the host is public (checked and connected to the same
    address, so a name can't change to a private one in between); None otherwise."""
    host = (host or "").strip("[]").lower()
    if not public_host(host):
        return None
    try:
        return socket.getaddrinfo(host, None, type=socket.SOCK_STREAM)[0][4][0]
    except Exception:
        return None


class Gate(socketserver.ThreadingMixIn, socketserver.TCPServer):
    """A small door all of the browser's connections go through (pages, redirects, pictures, live connections):
    each one only to a public internet address, on the web's own ports."""
    daemon_threads = True
    allow_reuse_address = True


class GateHandler(socketserver.BaseRequestHandler):
    def handle(self):
        c = self.request
        c.settimeout(30)
        head = b""
        while b"\r\n\r\n" not in head and len(head) < 65536:
            d = c.recv(4096)
            if not d:
                return
            head += d
        line = head.split(b"\r\n", 1)[0].decode("latin-1")
        parts = line.split(" ")
        if len(parts) < 3:
            return
        method, target = parts[0].upper(), parts[1]
        if method == "CONNECT":
            host, _, port = target.rpartition(":")
            rest = b""
        else:
            u = urlparse(target)
            if u.scheme != "http" or not u.hostname:
                return self.no(c)
            host, port = u.hostname, str(u.port or 80)
            path = (u.path or "/") + ("?" + u.query if u.query else "")
            lines = head.split(b"\r\n\r\n", 1)
            hdrs = [h for h in lines[0].split(b"\r\n")[1:] if not h.lower().startswith((b"proxy-", b"connection:", b"keep-alive:"))]
            rest = ("%s %s %s\r\n" % (method, path, parts[2])).encode("latin-1") + b"\r\n".join(hdrs) + b"\r\nConnection: close\r\n\r\n" + (lines[1] if len(lines) > 1 else b"")
        try:
            port_n = int(port)
        except Exception:
            return self.no(c)
        ip = resolve_public(host)
        if not ip or (port_n not in (80, 443, 8080, 8443) and not TEST):
            return self.no(c)
        try:
            u = socket.create_connection((ip, port_n), timeout=20)
        except Exception:
            return self.no(c, b"502 Bad Gateway")
        if method == "CONNECT":
            c.sendall(b"HTTP/1.1 200 Connection established\r\n\r\n")
        else:
            u.sendall(rest)
        socks = [c, u]
        try:
            while True:
                r, _, _ = select.select(socks, [], [], 60)
                if not r:
                    break
                for s in r:
                    d = s.recv(65536)
                    if not d:
                        return
                    (u if s is c else c).sendall(d)
        except Exception:
            pass
        finally:
            u.close()

    def no(self, c, what=b"403 Forbidden"):
        try:
            c.sendall(b"HTTP/1.1 " + what + b"\r\nContent-Length: 0\r\nConnection: close\r\n\r\n")
        except Exception:
            pass


def url_ok(u):
    p = urlparse(u)
    if p.scheme in ("data", "blob", "about"):
        return True
    return p.scheme in ("http", "https") and public_host(p.hostname)


LOOK_JS = r"""
() => {
  const clean = t => String(t || '').replace(/\s+/g, ' ').trim();
  const vis = el => { const r = el.getBoundingClientRect(), s = getComputedStyle(el);
    return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none' && s.opacity !== '0'; };
  const SECRET = /pass(word|code)?|pwd|otp|one.?time|cvv|cvc|\bpin\b|card.?(no|num)|upi|mpin|secret/i;
  const labelOf = el => {
    let t = '';
    if (el.id) { try { const l = document.querySelector('label[for="' + CSS.escape(el.id) + '"]'); if (l) t = l.innerText; } catch (e) {} }
    if (!t && el.closest('label')) t = el.closest('label').innerText;
    if (!t && el.getAttribute('aria-labelledby')) { const l = document.getElementById(el.getAttribute('aria-labelledby')); if (l) t = l.innerText; }
    if (!t) t = el.getAttribute('aria-label') || el.getAttribute('placeholder') || el.getAttribute('title') || '';
    if (!t) { const c = el.closest('td,div,p,li'); const p = c && c.previousElementSibling; if (p && p.innerText && p.innerText.length < 60) t = p.innerText; }
    if (!t) t = el.name || el.id || '';
    return clean(t).slice(0, 80);
  };
  document.querySelectorAll('[data-habit-n]').forEach(e => e.removeAttribute('data-habit-n'));
  const all = [...document.querySelectorAll('input,textarea,select,button,a[href],[role=button]')].filter(vis);
  const items = []; let links = 0, others = 0;
  for (const el of all) {
    const tag = el.tagName.toLowerCase(), type = (el.getAttribute('type') || '').toLowerCase();
    if (tag === 'input' && type === 'hidden') continue;
    let kind, label = '', o = {};
    if (tag === 'select') { kind = 'choice'; o.options = [...el.options].slice(0, 40).map(x => clean(x.text)).filter(Boolean); o.value = clean((el.options[el.selectedIndex] || {}).text); }
    else if (tag === 'textarea' || (tag === 'input' && !['submit', 'button', 'image', 'reset', 'checkbox', 'radio', 'file', 'range', 'color'].includes(type))) {
      kind = 'field'; o.type = type || 'text';
      const hint = [type, el.name, el.id, el.getAttribute('autocomplete'), el.getAttribute('placeholder'), labelOf(el)].join(' ');
      o.secret = type === 'password' || /cc-number|cc-csc|one-time-code|current-password|new-password/.test(el.getAttribute('autocomplete') || '') || SECRET.test(hint);
      o.captcha = /captcha|security code|verification code|enter the (code|characters|text) (shown|above|in the image)/i.test(hint);
      o.value = o.secret ? '' : String(el.value || '').slice(0, 80); o.required = !!el.required;
      if (el.readOnly || el.disabled) o.locked = true;
    }
    else if (tag === 'input' && (type === 'checkbox' || type === 'radio')) { kind = 'tick'; o.type = type; o.on = !!el.checked; }
    else if (tag === 'input' && type === 'file') continue;
    else if (tag === 'a') {
      const h = el.href || ''; if (!/^https?:/i.test(h)) { if (!/^javascript:/i.test(h) && h.indexOf('#') < 0) continue; kind = 'button'; } else { kind = 'link'; o.href = h.slice(0, 300); }
    }
    else kind = 'button';
    if (kind === 'button' || kind === 'link') {
      label = clean(el.innerText || el.value || el.getAttribute('aria-label') || el.getAttribute('title') || (el.querySelector('img') || {}).alt || '').slice(0, 80);
      if (!label) continue;
      const f = el.form || el.closest('form');
      o.submit = (tag === 'input' && (type === 'submit' || type === 'image')) || (tag === 'button' && f && (!type || type === 'submit'));
      if (f) o.form = (f.getAttribute('method') || 'get').toLowerCase();
    } else label = labelOf(el);
    if (kind === 'link') { if (links >= 30) continue; links++; } else { if (others >= 45) continue; others++; }
    const n = items.length + 1; el.setAttribute('data-habit-n', String(n));
    const r = el.getBoundingClientRect();
    o.box = [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)];
    o.seen = r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
    items.push(Object.assign({ n, kind, label }, o));
  }
  const text = clean(document.body ? document.body.innerText : '').slice(0, 3000);
  // the words in the picture now (the part of a long page that is on the screen)
  let seenText = '';
  try {
    const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let nd; const rg = document.createRange(), got = [];
    while ((nd = tw.nextNode()) && got.join(' ').length < 900) {
      const w = clean(nd.nodeValue); if (!w || !nd.parentElement || !vis(nd.parentElement)) continue;
      const tag = nd.parentElement.tagName; if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT') continue;
      rg.selectNodeContents(nd); const r = rg.getBoundingClientRect();
      if (r.height > 0 && r.bottom > 0 && r.top < innerHeight) got.push(w);
    }
    seenText = clean(got.join(' ')).slice(0, 900);
  } catch (e) {}
  const full = Math.max(document.documentElement.scrollHeight, document.body ? document.body.scrollHeight : 0, innerHeight);
  const of = Math.max(1, Math.ceil((full - 4) / innerHeight)), end = scrollY + innerHeight >= full - 4;
  const at = scrollY <= 2 ? 1 : end ? of : Math.max(2, Math.min(of - 1, 1 + Math.ceil(scrollY / innerHeight - 0.05)));
  return { title: clean(document.title).slice(0, 120), items, text, seenText, part: { at, of, end }, size: [innerWidth, innerHeight],
    pay: /razorpay|paytm|billdesk|payu|ccavenue|cashfree|stripe|phonepe|upi:\/\//i.test(location.href) || !!document.querySelector('input[autocomplete^="cc-"]') };
}
"""


# small yellow numbers beside each box and button in the picture, the same numbers Habit says
BADGES_JS = r"""
(on) => {
  document.querySelectorAll('.habit-badge').forEach(b => b.remove());
  if (!on) return;
  for (const el of document.querySelectorAll('[data-habit-n]')) {
    const r = el.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) continue;
    const b = document.createElement('div'); b.className = 'habit-badge'; b.textContent = el.getAttribute('data-habit-n');
    b.style.cssText = 'position:fixed;z-index:2147483647;left:' + Math.max(0, Math.min(innerWidth - 24, r.right - 10)) + 'px;top:' + Math.max(0, r.top - 9) + 'px;background:#ffd400;color:#000;font:bold 12px/16px sans-serif;padding:0 4px;border-radius:8px;border:1px solid #000;pointer-events:none';
    document.body.appendChild(b);
  }
}
"""


class Hands:
    def __init__(self):
        self.gate = Gate(("127.0.0.1", 0), GateHandler)
        threading.Thread(target=self.gate.serve_forever, daemon=True).start()
        self.pw = sync_playwright().start()
        # (every connection through the gate, this machine's own addresses too: "<-loopback>" stops Chromium going around it)
        self.browser = self.pw.chromium.launch(args=["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
                                               proxy={"server": "http://127.0.0.1:%d" % self.gate.server_address[1], "bypass": "<-loopback>"})
        self.s = {}

    def session(self, sid, make=False):
        x = self.s.get(sid)
        if x or not make:
            return x
        ctx = self.browser.new_context(viewport={"width": 412, "height": 860}, device_scale_factor=1, accept_downloads=False,
                                       service_workers="block", locale="en-IN", timezone_id="Asia/Kolkata",
                                       user_agent="Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36 HabitAI-helper")
        x = {"ctx": ctx, "page": None, "send": 0.0, "blocked": 0, "dialog": ""}

        def guard(route, request):
            u = request.url
            if not url_ok(u):
                return route.abort("blockedbyclient")
            if request.method.upper() not in SAFE and time.time() > x["send"]:
                x["blocked"] += 1
                return route.abort("blockedbyclient")
            return route.continue_()

        ctx.route("**/*", guard)
        if hasattr(ctx, "route_web_socket"):           # (live connections are not needed to read or fill a page)
            ctx.route_web_socket("**/*", lambda ws: ws.close())

        def dialog(d):
            x["dialog"] = (d.message or "")[:200]
            try:
                d.dismiss()
            except Exception:
                pass

        def new_page(p):
            p.on("dialog", dialog)
            x["page"] = p          # a link that opens a new tab: the new tab is the page now

        ctx.on("page", new_page)
        ctx.new_page()
        self.s[sid] = x
        return x

    def settle(self, page, ms=15000):
        try:
            page.wait_for_load_state("load", timeout=ms)
        except Exception:
            pass
        try:
            page.wait_for_load_state("networkidle", timeout=2500)
        except Exception:
            pass

    def look(self, x, shot=True):
        page = x["page"]
        if not url_ok(page.url):          # (a redirect that ended on a private address: nothing of it is read or pictured)
            return {"url": page.url, "closed": True, "items": [], "text": "", "title": "", "blocked": x["blocked"], "dialog": ""}
        r = page.evaluate(LOOK_JS)
        r["url"] = page.url
        r["blocked"] = x["blocked"]
        r["dialog"] = x["dialog"]
        x["dialog"] = ""
        if shot:
            try:
                page.evaluate(BADGES_JS, True)
                r["shot"] = base64.b64encode(page.screenshot(type="png", timeout=8000)).decode()
            except Exception:
                r["shot"] = ""
            try:
                page.evaluate(BADGES_JS, False)
            except Exception:
                pass
        return r

    def el(self, x, n):
        loc = x["page"].locator('[data-habit-n="%d"]' % int(n))
        if loc.count() != 1:
            raise RuntimeError("gone")
        return loc

    def do(self, c):
        op, sid = c.get("op"), str(c.get("sid") or "")
        if op == "quit":
            return {"ok": True, "quit": True}
        if op == "close":
            x = self.s.pop(sid, None)
            if x:
                try:
                    x["ctx"].close()
                except Exception:
                    pass
            return {"ok": True}
        if op == "open":
            url = str(c.get("url") or "")
            if not url_ok(url) or urlparse(url).scheme not in ("http", "https"):
                return {"ok": False, "error": "address"}
            x = self.session(sid, True)
            x["blocked"] = 0
            try:
                x["page"].goto(url, wait_until="domcontentloaded", timeout=25000)
            except Exception as e:
                return {"ok": False, "error": "load", "why": str(e).splitlines()[0][:160]}
            self.settle(x["page"])
            return dict(ok=True, **self.look(x))
        x = self.session(sid)
        if not x:
            return {"ok": False, "error": "nosession"}
        if op == "look":
            if c.get("at"):
                try:          # (the button about to be pressed in the middle of the picture, with the boxes near it)
                    self.el(x, c.get("at")).evaluate("e => e.scrollIntoView({block: 'center', inline: 'nearest'})")
                except Exception:
                    pass
            return dict(ok=True, **self.look(x, c.get("shot", True)))
        if op == "scroll":
            d = str(c.get("dir") or "down")
            js = {"down": "window.scrollBy(0, Math.round(innerHeight * 0.85))", "up": "window.scrollBy(0, -Math.round(innerHeight * 0.85))",
                  "top": "window.scrollTo(0, 0)"}.get(d)
            if not js:
                return {"ok": False, "error": "op"}
            x["page"].evaluate("() => { " + js + " }")
            time.sleep(0.3)
            return dict(ok=True, **self.look(x))
        if op == "back":
            try:
                x["page"].go_back(timeout=15000)
            except Exception:
                pass
            self.settle(x["page"])
            return dict(ok=True, **self.look(x))
        loc = self.el(x, c.get("n"))
        if op == "fill":
            if (loc.get_attribute("type") or "").lower() == "password":
                return {"ok": False, "error": "secret"}
            loc.fill(str(c.get("value") or "")[:300], timeout=6000)
            return dict(ok=True, **self.look(x, c.get("shot", False)))
        if op == "pick":
            v = str(c.get("value") or "")
            try:
                loc.select_option(label=v, timeout=6000)
            except Exception:
                loc.select_option(v, timeout=6000)
            return dict(ok=True, **self.look(x, c.get("shot", False)))
        if op == "tick":
            (loc.check if c.get("on", True) else loc.uncheck)(timeout=6000)
            return dict(ok=True, **self.look(x, c.get("shot", False)))
        if op == "press":
            before = x["blocked"]
            if c.get("send"):
                x["send"] = time.time() + 20          # only this press may send, and only for 20 seconds
            try:
                loc.click(timeout=8000)
                time.sleep(0.6)
                self.settle(x["page"])
            finally:
                x["send"] = 0.0
            r = self.look(x)
            r["stopped"] = x["blocked"] - before
            return dict(ok=True, **r)
        return {"ok": False, "error": "op"}


def main():
    h = Hands()
    print(json.dumps({"ready": True}), flush=True)
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            c = json.loads(line)
        except Exception:
            continue
        try:
            r = h.do(c)
        except Exception as e:
            r = {"ok": False, "error": "gone" if "gone" in str(e) else "step", "why": str(e).splitlines()[0][:160] if str(e) else ""}
        r["id"] = c.get("id")
        print(json.dumps(r), flush=True)
        if r.get("quit"):
            break
    try:
        h.browser.close()
        h.pw.stop()
    except Exception:
        pass


if __name__ == "__main__":
    main()
