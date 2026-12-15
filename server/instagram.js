// 📸 HABIT'S OWN INSTAGRAM PAGE (14 Dec, the owner: "a separate Habit page, not my personal one; post the working models
// by itself; if I don't like a post I'll delete it"). Every evening one working model from the Model box goes up as a
// carousel: the model running in a phone, the same model after a tap (it works), its other screens, and "what's inside".
// Pictures are made on this server (ig_render.py, a headless browser); Instagram fetches them from bigdai.tech/ig/….
// Needs IG_TOKEN (Instagram API with Instagram Login, from the Meta App Dashboard: 60 days, renewed here by itself).
"use strict";
const fs = require("fs");
const path = require("path");
const { exec, execFile } = require("child_process");

module.exports = function makeInstagram({ DATA_DIR, SERVER_DIR, models, learn, baseUrl }) {
  const PY = process.env.PYTHON || "python3";
  const DIR = path.join(DATA_DIR, "ig"); try { fs.mkdirSync(DIR, { recursive: true }); } catch (e) { }
  const SF = path.join(DATA_DIR, "igstate.json");
  const G = "https://graph.instagram.com/v23.0";
  let st = { posts: [], token: null, user: null, paused: false, lastErr: "", tries: [] };
  try { st = Object.assign(st, JSON.parse(fs.readFileSync(SF, "utf8"))); } catch (e) { }
  const save = () => { try { fs.writeFileSync(SF, JSON.stringify(st, null, 1)); } catch (e) { } };
  const token = () => (st.token && st.token.value) || process.env.IG_TOKEN || "";
  const note = (t) => { st.lastErr = String(t || "").slice(0, 300); st.tries = [{ at: new Date().toISOString(), t: st.lastErr }].concat(st.tries || []).slice(0, 12); save(); console.log("Instagram: " + st.lastErr); };

  // ---- the picture maker installs itself the first time (python playwright + chromium + Telugu fonts) ----
  // (15 Dec: the first install stopped at the system packages, so the browser itself never came: each part now on its
  // own, the browser is checked by really starting it, and what went wrong is kept in ig/install.log)
  let installing = null;
  const LOG = path.join(DIR, "install.log");
  const CHECK = PY + ` -c "from playwright.sync_api import sync_playwright as s; p=s().start(); b=p.chromium.launch(args=['--no-sandbox']); b.close(); p.stop()"`;
  const sh = (cmd, ms) => new Promise(res => exec(cmd, { timeout: ms, maxBuffer: 16e6 }, (e, o, er) => {
    try { fs.appendFileSync(LOG, "\n$ " + cmd.slice(0, 160) + "\n" + String(o || "").slice(-1500) + String(er || "").slice(-2500) + (e ? "\n(failed: " + (e.code || e.message) + ")" : "\n(ok)") + "\n"); } catch (x) { }
    res(!e);
  }));
  function ensureRenderer() {
    if (installing) return installing;
    installing = (async () => {
      if (await sh(CHECK, 120e3)) return true;
      try { fs.writeFileSync(LOG, new Date().toISOString() + " installing the picture maker\n"); } catch (e) { }
      if (!(await sh(PY + ' -c "import playwright"', 60e3))) await sh(PY + " -m pip install -q --break-system-packages --ignore-installed certifi playwright", 15 * 60e3);
      await sh(PY + " -m playwright install chromium", 20 * 60e3);
      await sh("DEBIAN_FRONTEND=noninteractive " + PY + " -m playwright install-deps chromium", 25 * 60e3);
      await sh("DEBIAN_FRONTEND=noninteractive apt-get install -y -q fonts-noto-core fonts-noto-color-emoji", 15 * 60e3);
      const ok = await sh(CHECK, 120e3);
      if (!ok) { installing = null; let tail = ""; try { tail = fs.readFileSync(LOG, "utf8").split("\n").filter(l => /error|fail|missing|E:|denied|not found|No such/i.test(l)).slice(-3).join(" · "); } catch (e) { } note("the picture maker couldn't start: " + (tail || "see ig/install.log").slice(0, 250)); }
      return ok;
    })();
    return installing;
  }
  function render(slides, folder) {
    const out = path.join(DIR, folder); fs.mkdirSync(out, { recursive: true });
    const job = path.join(out, "job.json"); fs.writeFileSync(job, JSON.stringify({ out, slides }));
    return new Promise((res, rej) => execFile(PY, [path.join(SERVER_DIR, "ig_render.py"), job], { timeout: 5 * 60e3, maxBuffer: 4e6 }, (e, o, err) => {
      try { fs.unlinkSync(job); } catch (x) { }
      if (e) { const L = String(err || e.message).split("\n").map(x => x.replace(/[║╔╗╚╝═]/g, "").trim()).filter(x => x && !/Playwright Team/.test(x));
        const key = L.filter(x => /Error|doesn't exist|missing|Looks like|install|Timeout/i.test(x)).slice(0, 3); installing = null;
        return rej(new Error("pictures: " + (key.length ? key : L.slice(-2)).join(" · ").slice(0, 260))); }
      try { res(JSON.parse(String(o).trim().split("\n").pop()).files.map(f => path.basename(f))); } catch (x) { rej(new Error("pictures: no answer")); }
    }));
  }

  // ---- which model next: the owner's ✅ first, then the newest that passed its check; never one he marked ❌ ----
  function pick() {
    const done = new Set((st.posts || []).map(p => p.model));
    const items = models.list(true).filter(i => !done.has(i.id) && i.status !== "no" && i.status !== "gone" && (i.status === "ok" || /^(checked|fixed)/.test(i.checked || "")));
    return items.find(i => i.status === "ok") || items[0] || null;
  }
  function pageOf(id, key) {
    const strip = h => String(h || "").replace(/<button id="hp-plan-btn"[\s\S]*?<\/button>/i, "");
    if (!key) { const it = models.get(id, true); return it ? strip(it.html) : ""; }
    const f = models.kitFile(id, key, true); return f ? strip(f.html) : "";
  }
  function slidesFor(it) {
    const html = pageOf(it.id); if (!html) return [];
    const te = (it.parts || []).map(p => (String(p).split("/")[1] || "").trim()).find(x => x && /[ఀ-౿]/.test(x)) || "";
    const chips = (it.parts || []).slice(0, 6).map(p => String(p).split("/")[0].trim()).filter(Boolean);
    const base = { kind: "design", title: it.title, te, sub: it.idea, chips, html };
    const s = [base, Object.assign({}, base, { tap: true, tag: "నొక్కితే ఇలా · It works" })];
    for (const [k, tag] of [["partner", "పార్ట్‌నర్ యాప్ · Partner app"], ["admin", "అడ్మిన్ · Admin screen"]]) {
      const h = pageOf(it.id, k); if (h) s.push(Object.assign({}, base, { html: h, tag }));
    }
    if ((it.parts || []).length >= 3) s.push({ kind: "parts", title: "లోపల ఏమున్నాయి · What's inside", sub: it.title + " — every part works", items: it.parts });
    return s.slice(0, 10);
  }
  async function caption(it) {
    const plain = "✨ " + it.title + "\n" + (it.idea || "") + "\n\nహ్యాబిట్ AI తనే తయారుచేసిన పని చేసే మోడల్ · A working model made by Habit AI.\n💬 మీకు ఏ యాప్ కావాలో కామెంట్ చేయండి — Habit తయారుచేస్తుంది!\n\n#HabitAI #హ్యాబిట్ #TeluguApps #AppDesign #MadeInIndia #AndhraPradesh #Telangana #UIUX #AIApps";
    try {
      const out = await learn.callClaude({ low: true, bulk: true, search: false, maxTokens: 700,
        system: "You write Instagram captions for Habit AI's own page (a Telugu + English AI pet app from Andhra Pradesh). Each post shows a WORKING MODEL app screen that Habit AI made by itself. Write: a catchy first line in Telugu, then 2-3 short lines (Telugu and English) on what the model does for ordinary people, a line inviting people to comment which app they want Habit to make next, then 8-12 hashtags (#HabitAI first, Telugu/AP/India/app-design tags). Never a real company's or person's name, no promises of a released product, no prices. Plain text only, under 1200 characters.",
        messages: [{ role: "user", content: "Model: " + it.title + "\nWhat it does: " + (it.idea || "") + "\nParts: " + (it.parts || []).join(", ") }] });
      const t = String(out.text || "").replace(/\*\*|__/g, "").replace(/^#+\s*/gm, "").replace(/[ \t]+\n/g, "\n").trim();   // (Instagram shows ** as it is)
      if (t.length > 60 && t.length < 2100 && /#HabitAI/i.test(t)) return t;
    } catch (e) { }
    return plain;
  }

  // ---- Instagram (Content Publishing API, Instagram Login) ----
  async function api(method, p, params) {
    const u = new URL(G + p); const body = new URLSearchParams(Object.assign({}, params || {}, { access_token: token() }));
    const r = method === "GET" ? await fetch(u + "?" + body, { signal: AbortSignal.timeout(60e3) })
      : await fetch(u, { method, body, signal: AbortSignal.timeout(90e3) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error) throw new Error((j.error && (j.error.error_user_msg || j.error.message)) || ("HTTP " + r.status));
    return j;
  }
  async function me() {
    const j = await api("GET", "/me", { fields: "user_id,username,account_type" });
    st.user = { id: String(j.user_id || j.id), username: j.username || "", type: j.account_type || "" }; save(); return st.user;
  }
  async function ready(id) {
    for (let i = 0; i < 40; i++) {
      const j = await api("GET", "/" + id, { fields: "status_code,status" });
      if (j.status_code === "FINISHED") return;
      if (j.status_code === "ERROR" || j.status_code === "EXPIRED") throw new Error("Instagram couldn't take the picture (" + (j.status || j.status_code) + ")");
      await new Promise(r => setTimeout(r, 4000));
    }
    throw new Error("Instagram took too long");
  }
  async function publish(urls, text) {
    const u = st.user || await me();
    let creation;
    if (urls.length === 1) { creation = (await api("POST", "/" + u.id + "/media", { image_url: urls[0], caption: text })).id; }
    else {
      const kids = [];
      for (const url of urls) { const c = await api("POST", "/" + u.id + "/media", { image_url: url, is_carousel_item: "true" }); kids.push(c.id); }
      for (const k of kids) await ready(k);
      creation = (await api("POST", "/" + u.id + "/media", { media_type: "CAROUSEL", children: kids.join(","), caption: text })).id;
    }
    await ready(creation);
    const m = await api("POST", "/" + u.id + "/media_publish", { creation_id: creation });
    let link = ""; try { link = (await api("GET", "/" + m.id, { fields: "permalink" })).permalink || ""; } catch (e) { }
    return { media: m.id, link };
  }
  async function refresh() {
    const t = st.token || { value: process.env.IG_TOKEN || "", at: 0 };
    if (!t.value || Date.now() - (t.at || 0) < 20 * 864e5) return;
    try {
      const r = await fetch("https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=" + encodeURIComponent(t.value), { signal: AbortSignal.timeout(30e3) });
      const j = await r.json();
      if (j.access_token) { st.token = { value: j.access_token, at: Date.now() }; save(); console.log("Instagram: the key was renewed for 60 more days"); }
    } catch (e) { }
  }

  let busy = false;
  /** Makes the pictures (and, when `post`, puts them on Instagram). */
  async function run(post, modelId) {
    if (busy) return { ok: false, error: "already working on one" };
    busy = true;
    try {
      const it = modelId ? models.list(true).find(i => i.id === String(modelId)) : pick();
      if (!it) return { ok: false, error: "no working model left to post (the Model box makes more)" };
      if (!(await ensureRenderer())) { note("couldn't install the picture maker (playwright) — tried again next round"); return { ok: false, error: st.lastErr }; }
      const folder = it.id + "-" + Date.now().toString(36);
      const files = await render(slidesFor(it), folder);
      if (st.lastErr && /pictures|picture maker/.test(st.lastErr)) { st.lastErr = ""; save(); }   // (the pictures work now)
      const urls = files.map(f => (baseUrl || "https://bigdai.tech") + "/ig/" + folder + "/" + f);
      const text = await caption(it);
      if (!post) return { ok: true, preview: true, model: it.title, urls, caption: text };
      if (!token()) return { ok: false, error: "IG_TOKEN is not set yet (the owner's steps are on the Team Board)", urls, caption: text };
      const r = await publish(urls, text);
      st.posts.unshift({ model: it.id, title: it.title, at: new Date().toISOString(), media: r.media, link: r.link, slides: urls.length });
      st.posts = st.posts.slice(0, 500); st.lastErr = ""; save();
      console.log("Instagram: posted “" + it.title + "” " + r.link);
      return { ok: true, posted: it.title, link: r.link, slides: urls.length };
    } catch (e) { note("couldn't post: " + (e.message || e)); return { ok: false, error: st.lastErr }; }
    finally { busy = false; }
  }

  // every evening (India time 6–9 pm) one post, at most one a day
  function tick() {
    if (!token() || st.paused) return;
    refresh().catch(() => {});
    const h = (new Date().getUTCHours() + 5.5 + 24) % 24;
    const last = st.posts[0] ? Date.parse(st.posts[0].at) : 0;
    const lastTry = st.tries && st.tries[0] ? Date.parse(st.tries[0].at) : 0;
    if (h >= 18 && h < 21 && Date.now() - last > 20 * 3600e3 && Date.now() - lastTry > 50 * 60e3) run(true).catch(() => {});
  }
  setInterval(tick, 20 * 60e3).unref(); setTimeout(tick, 90e3).unref();

  /** /ig/<folder>/<n>.jpg — the pictures Instagram fetches (public: they're what goes on the public page anyway). */
  function serve(urlPath, res) {
    const m = String(urlPath).match(/^\/ig\/([a-z0-9-]{4,40})\/(\d{1,2})\.jpg$/); if (!m) return false;
    const f = path.join(DIR, m[1], m[2] + ".jpg");
    if (!fs.existsSync(f)) { res.writeHead(404); res.end(); return true; }
    res.writeHead(200, { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=86400" }); fs.createReadStream(f).pipe(res); return true;
  }
  function status() {
    const out = ["📸 Habit's Instagram — " + (token() ? "key ✓" : "no key yet (IG_TOKEN)") + (st.user ? " · @" + st.user.username + (st.user.type ? " (" + st.user.type + ")" : "") : "") + (st.paused ? " · ⏸ paused" : " · posts every evening 6–9 pm")];
    if (st.lastErr) out.push("⚠️ last problem: " + st.lastErr);
    const next = pick(); out.push("next model: " + (next ? next.title : "none waiting"));
    for (const p of (st.posts || []).slice(0, 8)) out.push("• " + p.at.slice(0, 16).replace("T", " ") + " — " + p.title + " (" + p.slides + " pictures) " + (p.link || ""));
    return out.join("\n");
  }
  function installLog() { try { return fs.readFileSync(LOG, "utf8").slice(-3500); } catch (e) { return "(no install log yet)"; } }
  return { installLog, run, status, serve, pause: v => { st.paused = !!v; save(); return status(); }, me };
};
