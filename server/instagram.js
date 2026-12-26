// 📸 HABIT'S OWN INSTAGRAM PAGE (14 Dec, the owner: "a separate Habit page, not my personal one; post the working models
// by itself; if I don't like a post I'll delete it"). Every evening one working model from the Model box goes up as a
// carousel: the model running in a phone, the same model after a tap (it works), its other screens, and "what's inside".
// Pictures are made on this server (ig_render.py, a headless browser); Instagram fetches them from bigdai.tech/ig/….
// Needs IG_TOKEN (Instagram API with Instagram Login, from the Meta App Dashboard: 60 days, renewed here by itself).
"use strict";
const fs = require("fs");
const path = require("path");
const { exec, execFile } = require("child_process");

module.exports = function makeInstagram({ DATA_DIR, SERVER_DIR, models, learn, baseUrl, freeVoice, FFMPEG = "ffmpeg", yt = null }) {
  const PY = process.env.PYTHON || "python3";
  const DIR = path.join(DATA_DIR, "ig"); try { fs.mkdirSync(DIR, { recursive: true }); } catch (e) { }
  const SF = path.join(DATA_DIR, "igstate.json");
  const G = "https://graph.instagram.com/v23.0";
  // 🪝 HOOK FORMULAS (15 Dec, from the owner's "Claude runs my YouTube" reel): the first line decides whether people stop.
  // An open list — the brain adds new ones it finds, and every post's numbers show which formulas really work here.
  const SEED_HOOKS = ["A number + a result (\"1 మాటతో బిల్లు కట్టేయండి\")", "A question they ask every day (\"రోజూ … కోసం క్యూలో నిలబడుతున్నారా?\")",
    "Before → after (\"ముందు 3 గంటలు, ఇప్పుడు 3 సెకన్లు\")", "A surprise / 'nobody tells you' line", "Speak to one person (\"రైతులూ, ఇది మీ కోసం\")",
    "A challenge (\"ఇది 10 సెకన్లలో చేయగలరా?\")", "A local pain + its fix (power cut, water tanker, ration, certificate)", "\"I asked AI to make … and it did\""];
  let st = { posts: [], token: null, user: null, paused: false, lastErr: "", tries: [], hooks: SEED_HOOKS.map(h => ({ h, n: 0, reach: 0 })) };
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
  /** What worked best so far on our page (from each post's numbers), for the next caption. */
  function learned() {
    const hs = (st.hooks || []).filter(h => h.n > 0).sort((a, b) => b.reach / b.n - a.reach / a.n);
    const best = (st.posts || []).filter(p => p.stats).sort((a, b) => (b.stats.reach || 0) - (a.stats.reach || 0)).slice(0, 3);
    return (hs.length ? "Hook formulas that worked best on our page (average reach): " + hs.slice(0, 4).map(h => h.h + " ≈ " + Math.round(h.reach / h.n)).join("; ") + ". " : "") +
      (best.length ? "Our best posts: " + best.map(p => "“" + p.title + "” (" + (p.stats.reach || 0) + " reached, " + (p.stats.likes || 0) + " likes)").join("; ") + "." : "");
  }
  /** Caption + the spoken line for a Reel + which hook formula, scored by the brain itself (rewritten once when weak). */
  async function caption(it) {
    const plain = { caption: "✨ " + it.title + "\n" + (it.idea || "") + "\n\nహ్యాబిట్ AI తనే తయారుచేసిన పని చేసే మోడల్ · A working model made by Habit AI.\n💬 మీకు ఏ యాప్ కావాలో కామెంట్ చేయండి — Habit తయారుచేస్తుంది!\n\n#HabitAI #హ్యాబిట్ #TeluguApps #AppDesign #MadeInIndia #AndhraPradesh #Telangana #UIUX #AIApps",
      hook: it.title, voice: it.title + ". హ్యాబిట్ AI తనే తయారుచేసింది.", formula: "" };
    const clean = t => String(t || "").replace(/\*\*|__/g, "").replace(/^#+\s*/gm, "").replace(/[ \t]+\n/g, "\n").trim();
    let best = null;
    for (let round = 0; round < 2; round++) {
      try {
        const out = await learn.callClaude({ low: true, bulk: true, search: false, maxTokens: 900,
          system: "You write posts for Habit AI's own Instagram page (a Telugu + English AI pet app from Andhra Pradesh). Each post shows a WORKING MODEL app that Habit AI made by itself, recorded while being used.\n" +
            "HOOK FORMULAS (pick the one that fits best, or a better new one): " + (st.hooks || []).map(h => h.h).join(" | ") + "\n" + learned() + "\n" +
            "Write JSON only: {\"formula\":\"the hook formula you used (exact text, or your new one)\",\"hook\":\"the on-screen first line: Telugu, at most 7 words, put the 1–3 strongest words in [square brackets]\",\"voice\":\"what Habit says over the video: 2 short Telugu sentences, about 10 seconds, simple spoken Telugu, no English words except app words\",\"caption\":\"a catchy first line in Telugu, then 2–3 short lines (Telugu and English) on what it does for ordinary people, a line asking which app Habit should make next, then 8–12 hashtags (#HabitAI first). Plain text, no ** or markdown, under 1200 characters\",\"score\":<1–10: would a busy person scrolling stop for this hook? be strict>}\n" +
            "Never a real company's or person's name, no promises of a released product, no prices." + (round ? "\nYour last try scored low — write a much stronger hook." : ""),
          messages: [{ role: "user", content: "Model: " + it.title + "\nWhat it does: " + (it.idea || "") + "\nParts: " + (it.parts || []).join(", ") }] });
        const tx = String(out.text || ""); const a = tx.indexOf("{"), b = tx.lastIndexOf("}");
        const j = JSON.parse(tx.slice(a, b + 1));
        const c = { caption: clean(j.caption), hook: clean(j.hook).slice(0, 90), voice: clean(j.voice).slice(0, 300), formula: clean(j.formula).slice(0, 160), score: Number(j.score) || 0 };
        if (c.caption.length < 60 || c.caption.length > 2100 || !/#HabitAI/i.test(c.caption)) continue;
        if (!best || c.score > best.score) best = c;
        if (c.score >= 7) break;
      } catch (e) { }
    }
    if (!best) return plain;
    if (best.formula && !(st.hooks || []).some(h => h.h === best.formula)) { st.hooks.push({ h: best.formula, n: 0, reach: 0, newAt: new Date().toISOString() }); save(); }   // (the list grows by itself)
    return best;
  }

  // ---- 🎬 a Reel: the model recorded while being used + Habit's own Telugu voice ----
  const run2 = (bin, args, ms) => new Promise((res, rej) => execFile(bin, args, { timeout: ms, maxBuffer: 8e6 }, (e, o, er) => e ? rej(new Error(String(er || e.message).split("\n").filter(Boolean).slice(-2).join(" ").slice(0, 200))) : res(String(o))));
  async function makeReel(it, cap, folder) {
    const html = pageOf(it.id); if (!html) throw new Error("no page");
    const out = path.join(DIR, folder); fs.mkdirSync(out, { recursive: true });
    const job = path.join(out, "reel.json");
    fs.writeFileSync(job, JSON.stringify({ reel: true, out, html, hook: cap.hook || it.title, title: it.title, seconds: 14,
      tag: "పని చేసే మోడల్ · Working model", cap: "Made by Habit AI · <span>హ్యాబిట్ తయారుచేసింది</span>" }));
    const r = JSON.parse((await run2(PY, [path.join(SERVER_DIR, "ig_render.py"), job], 4 * 60e3)).trim().split("\n").pop());
    try { fs.unlinkSync(job); } catch (e) { }
    const mp4 = path.join(out, "reel.mp4");
    let wav = "";
    try { if (freeVoice && cap.voice && (freeVoice.ok() || await freeVoice.ready())) { wav = path.join(out, "voice.wav"); await freeVoice.speak(cap.voice, "teacher", wav); } } catch (e) { wav = ""; }
    // H.264 + AAC, 1080×1920, 30 fps — what Instagram Reels takes; Habit's voice starts after 0.8 s; silence if there is no voice
    // (-t, not -shortest: with an endless silent / padded sound -shortest never stopped)
    const args = ["-y", "-i", r.webm].concat(wav ? ["-i", wav] : ["-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo"])
      .concat(["-filter_complex", "[0:v]fps=30,scale=1080:1920,format=yuv420p[v];" + (wav ? "[1:a]adelay=800|800,apad,aresample=44100[a]" : "[1:a]aresample=44100[a]"),
        "-map", "[v]", "-map", "[a]", "-t", "14", "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-profile:v", "high", "-c:a", "aac", "-b:a", "128k", "-ac", "2", "-movflags", "+faststart", mp4]);
    await run2(FFMPEG, args, 5 * 60e3);
    try { fs.unlinkSync(r.webm); } catch (e) { }
    if (wav) try { fs.unlinkSync(wav); } catch (e) { }
    return "reel.mp4";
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
  async function publishReel(url, text) {
    const u = st.user || await me();
    const c = await api("POST", "/" + u.id + "/media", { media_type: "REELS", video_url: url, caption: text, share_to_feed: "true" });
    for (let i = 0; i < 90; i++) {    // a video takes Instagram a few minutes
      const j = await api("GET", "/" + c.id, { fields: "status_code,status" });
      if (j.status_code === "FINISHED") break;
      if (j.status_code === "ERROR" || j.status_code === "EXPIRED") throw new Error("Instagram couldn't take the video (" + (j.status || j.status_code) + ")");
      await new Promise(r => setTimeout(r, 6000));
    }
    const m = await api("POST", "/" + u.id + "/media_publish", { creation_id: c.id });
    let link = ""; try { link = (await api("GET", "/" + m.id, { fields: "permalink" })).permalink || ""; } catch (e) { }
    return { media: m.id, link };
  }
  // 📈 each post's numbers, read back daily for 30 days: they show which models and hook formulas work (shown in the status)
  async function insights() {
    if (!token()) return;
    for (const p of (st.posts || []).filter(p => p.media && Date.now() - Date.parse(p.at) < 30 * 864e5).slice(0, 25)) {
      if (p.statsAt && Date.now() - p.statsAt < 20 * 3600e3) continue;
      let j = null;
      for (const metric of ["reach,likes,comments,saved,shares,views", "reach,likes,comments,saved,shares"]) {
        try { j = await api("GET", "/" + p.media + "/insights", { metric }); break; } catch (e) { }
      }
      if (!j || !Array.isArray(j.data)) continue;
      const o = {}; for (const d of j.data) o[d.name] = (d.values && d.values[0] && d.values[0].value) || d.total_value && d.total_value.value || 0;
      const before = p.stats ? p.stats.reach || 0 : 0;
      p.stats = o; p.statsAt = Date.now();
      const h = (st.hooks || []).find(h => h.h === p.formula);
      if (h) { if (!p.counted) { h.n++; p.counted = true; } h.reach += (o.reach || 0) - before; }
    }
    save();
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
      const cap = await caption(it);
      const base = (baseUrl || "https://bigdai.tech") + "/ig/" + folder + "/";
      // 🎬 first choice: a Reel (people stop for a moving, working app with a voice); pictures if the Reel can't be made
      if (!st.noReels) {
        try {
          const f = await makeReel(it, cap, folder);
          if (!post) return { ok: true, preview: true, model: it.title, reel: base + f, caption: cap.caption, hook: cap.hook, voice: cap.voice, formula: cap.formula, score: cap.score };
          // (26 Dec, the owner: "Habit's promotion on YouTube only after Habit is complete") the app demos stay on Instagram;
          // YouTube gets them again only with YT_DEMOS=1 (then on the "demos" channel)
          const ytOn = !!(yt && process.env.YT_DEMOS === "1" && yt.ready("demos"));
          if (!token() && !ytOn) return { ok: false, error: "No Instagram key (IG_TOKEN) and YouTube isn't connected yet (the owner's steps are on the Team Board)", reel: base + f };
          let r = { media: "", link: "" }, y = null, igErr = "", ytErr = "";
          if (token()) { try { r = await publishReel(base + f, cap.caption); } catch (e) { igErr = String(e.message || e); } }
          // ▶️ the same Reel as a YouTube Short (public), title from the hook
          if (ytOn) {
            try {
              const tags = (cap.caption.match(/#[\p{L}\p{N}_]+/gu) || []).map(x => x.slice(1)).slice(0, 15);
              const title = (cap.hook || it.title).replace(/[\[\]]/g, "").trim() + " | " + it.title + " #Shorts";
              y = await yt.upload(path.join(DIR, folder, f), { title, description: cap.caption + "\n\nHabit AI — తెలుగు AI సహాయకుడు · bigdai.tech", tags: tags.concat(["HabitAI", "Shorts", "Telugu"]) }, "demos");
            } catch (e) { ytErr = String(e.message || e); yt.note(ytErr); }
          }
          if (!r.media && !y) throw new Error([igErr && "Instagram: " + igErr, ytErr && "YouTube: " + ytErr].filter(Boolean).join(" · ") || "nothing posted");
          st.posts.unshift({ model: it.id, title: it.title, at: new Date().toISOString(), media: r.media, link: r.link, kind: "reel", formula: cap.formula, hook: cap.hook, yt: y ? y.link : "" });
          st.posts = st.posts.slice(0, 500); st.lastErr = igErr ? "Instagram: " + igErr : ""; save();
          console.log("Social: posted a Reel “" + it.title + "” " + [r.link, y && y.link].filter(Boolean).join(" "));
          return { ok: true, posted: it.title, kind: "reel", instagram: r.link || igErr, youtube: y ? y.link : ytErr };
        } catch (e) { note("the Reel couldn't be made/posted (" + (e.message || e) + ") — pictures instead"); }
      }
      const files = await render(slidesFor(it), folder);
      if (st.lastErr && /^couldn.t post: pictures:|picture maker/.test(st.lastErr)) { st.lastErr = ""; save(); }   // (the pictures work now)
      const urls = files.map(f => (baseUrl || "https://bigdai.tech") + "/ig/" + folder + "/" + f);
      const text = cap.caption;
      if (!post) return { ok: true, preview: true, model: it.title, urls, caption: text };
      if (!token()) return { ok: false, error: "IG_TOKEN is not set yet (the owner's steps are on the Team Board)", urls, caption: text };
      const r = await publish(urls, text);
      st.posts.unshift({ model: it.id, title: it.title, at: new Date().toISOString(), media: r.media, link: r.link, slides: urls.length, kind: "pictures", formula: cap.formula, hook: cap.hook });
      st.posts = st.posts.slice(0, 500); st.lastErr = ""; save();
      console.log("Instagram: posted “" + it.title + "” " + r.link);
      return { ok: true, posted: it.title, link: r.link, slides: urls.length };
    } catch (e) { note("couldn't post: " + (e.message || e)); return { ok: false, error: st.lastErr }; }
    finally { busy = false; }
  }

  // every evening (India time 6–9 pm) one post, at most one a day
  function tick() {
    if ((!token() && !(yt && process.env.YT_DEMOS === "1" && yt.ready("demos"))) || st.paused) return;
    refresh().catch(() => {});
    insights().catch(() => {});
    const h = (new Date().getUTCHours() + 5.5 + 24) % 24;
    const last = st.posts[0] ? Date.parse(st.posts[0].at) : 0;
    const lastTry = st.tries && st.tries[0] ? Date.parse(st.tries[0].at) : 0;
    if (h >= 18 && h < 21 && Date.now() - last > 20 * 3600e3 && Date.now() - lastTry > 50 * 60e3) run(true).catch(() => {});
  }
  setInterval(tick, 20 * 60e3).unref(); setTimeout(tick, 90e3).unref();

  /** /ig/<folder>/<n>.jpg — the pictures Instagram fetches (public: they're what goes on the public page anyway). */
  function serve(urlPath, res) {
    const m = String(urlPath).match(/^\/ig\/([a-z0-9-]{4,40})\/(\d{1,2}\.jpg|reel\.mp4)$/); if (!m) return false;
    const f = path.join(DIR, m[1], m[2]);
    if (!fs.existsSync(f)) { res.writeHead(404); res.end(); return true; }
    const size = fs.statSync(f).size, type = m[2].endsWith(".mp4") ? "video/mp4" : "image/jpeg";
    res.writeHead(200, { "Content-Type": type, "Content-Length": size, "Accept-Ranges": "none", "Cache-Control": "public, max-age=86400" }); fs.createReadStream(f).pipe(res); return true;
  }
  function status() {
    const out = ["📸 Habit's Instagram — " + (token() ? "key ✓" : "no key yet (IG_TOKEN)") + (st.user ? " · @" + st.user.username + (st.user.type ? " (" + st.user.type + ")" : "") : "") + (st.paused ? " · ⏸ paused" : " · posts every evening 6–9 pm")];
    if (st.lastErr) out.push("⚠️ last problem: " + st.lastErr);
    const next = pick(); out.push("next model: " + (next ? next.title : "none waiting"));
    for (const p of (st.posts || []).slice(0, 8)) out.push("• " + p.at.slice(0, 16).replace("T", " ") + " — " + p.title + " (" + (p.kind === "reel" ? "Reel" : (p.slides || "") + " pictures") + ")" +
      (p.stats ? " · 👁 " + (p.stats.reach || 0) + " · ❤️ " + (p.stats.likes || 0) + " · 💬 " + (p.stats.comments || 0) + " · 🔖 " + (p.stats.saved || 0) + (p.stats.views ? " · ▶ " + p.stats.views : "") : "") + " " + (p.link || ""));
    const hs = (st.hooks || []).filter(h => h.n > 0).sort((a, b) => b.reach / b.n - a.reach / a.n);
    out.push("🪝 hook formulas: " + (st.hooks || []).length + (hs.length ? " · best so far: " + hs.slice(0, 3).map(h => h.h.slice(0, 50) + " (≈" + Math.round(h.reach / h.n) + " reach)").join(" | ") : " · numbers come after the first posts"));
    const done = new Set((st.posts || []).map(p => p.model));
    const week = models.list(true).filter(i => !done.has(i.id) && i.status !== "no" && i.status !== "gone" && (i.status === "ok" || /^(checked|fixed)/.test(i.checked || ""))).slice(0, 7);
    if (yt) out.push(yt.status());
    out.push("📅 the next 7 evenings: " + (week.length ? week.map(i => i.title).join(" · ") : "the Model box will make more"));
    return out.join("\n");
  }
  function installLog() { try { return fs.readFileSync(LOG, "utf8").slice(-3500); } catch (e) { return "(no install log yet)"; } }
  return { insights, installLog, run, status, serve, pause: v => { st.paused = !!v; save(); return status(); }, me };
};
