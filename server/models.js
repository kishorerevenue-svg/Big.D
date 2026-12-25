// 🧩 The Model box (the owner, 8 Dec): what Habit learns is not kept only as notes inside: it is turned into SMALL
// WORKING DESIGNS anyone can open and try — app designs people want, and each new idea from Habit's tech notes. Seeing a
// thing run shows what was learned (and what was learned wrong) far better than reading about it: like a teacher, the
// owner (and Claude) see the mistakes at once, mark ✅ / ❌ with a word, and those words steer the next designs. People
// can also say "make me an app like this one", which is much easier than describing a whole program.
// The way of designing and the way of thinking change from one model to the next, so it never gets stuck in one style.
// Each model is one small, self-contained web page (no internet, no outside code), shown in the app's program runner.
// Public: everyone sees the models the owner approved; the owner sees all, new ones first.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

module.exports = function makeModels({ dataDir, learn, study, lists, skillsFor }) {
  const DIR = path.join(dataDir, "models"), INDEX = path.join(DIR, "index.json");
  try { fs.mkdirSync(DIR, { recursive: true }); } catch (e) { }
  let st = { items: [], k: 0, notes: [] };
  try { st = Object.assign(st, JSON.parse(fs.readFileSync(INDEX, "utf8"))); } catch (e) { }
  const save = () => { try { fs.writeFileSync(INDEX, JSON.stringify(st)); } catch (e) { } };

  // what people often want to see as an app (a design to start from)
  // the features people love in other apps (the owner, 8 Dec: "put those features in our programming too, so we see live
  // how they work"): made first, as Habit's own designs (never their names, logos or looks)
  const FEATURES = ["a live voice conversation screen: a big animated listening orb, the words appear while you talk, and you can interrupt the answer",
    "an assistant memory manager: 'what I remember about you' cards you can edit, switch off or delete",
    "an AI chat with quick-reply chips and a typing indicator inside a messenger-style chat",
    "a document wallet: ID cards and certificates as cards with expiry dates and a share button",
    "an incoming-caller information card with a spam warning and 'block' / 'report' buttons",
    "a 'point the camera and read' screen: a photo area with the found text below and a translate button (demo with a sample picture drawn in the page)",
    "a daily briefing card stack: weather, tasks, news headlines, a thought for the day, swipe to the next",
    "a companion mood check-in: pick how you feel, a short kind reply, and a 7-day mood chart",
    "a government services finder: search box, category tiles, each service with the documents needed and steps",
    "a smart reply suggestions panel for messages: three suggested replies in Telugu and English",
    "a home-screen widgets board: small cards for reminders, weather, a quick note and a mic button",
    "an AI image description screen for blind users: large text, read-aloud button, simple controls"];
  const WANTED = FEATURES.concat(["attendance register for a small office", "daily to-do list with reminders", "monthly family expense tracker", "Telugu quiz for students",
    "crop price board for farmers", "land record search form (Sy.No., village)", "grievance / petition tracker", "appointment booking for a clinic",
    "shop bill / receipt maker", "school timetable", "Telugu–English flashcards", "water and electricity bill reminder", "medicine time reminder for elders",
    "simple chat screen with an AI pet", "voice notes recorder screen", "village notice board", "loan EMI calculator", "health record card",
    "weather card for farmers", "photo gallery album", "tea shop menu with orders", "bus timetable finder", "self-help group savings register", "exam marks report card"]);
  // the way of designing and the way of thinking change each time (the owner: "styles and thinking styles keep changing")
  const LOOKS = ["clean minimal cards with lots of white space", "big bold buttons and large text for elders", "dark dashboard with numbers and small charts",
    "step-by-step wizard, one question per screen", "chat-style conversation", "voice-first: one big microphone button", "newspaper / magazine layout",
    "playful and colourful, rounded shapes", "a real-world object on screen (a register book, a notice board, a ticket)", "list-and-detail, like a mail app"];
  const THINK = ["first principles: what is the one job of this screen?", "the user's story: a farmer / an elder / an office clerk uses it today",
    "remove everything not needed: the fewest taps", "the opposite of the usual app: what if it worked the other way?", "learn from a real-world object people already trust",
    "make it work offline and on a slow phone first", "make mistakes impossible: guide, check and undo"];
  // 🌱 none of these lists is closed: they are only the seeds, and they grow by themselves (growlists.js)
  const MORE_FEATURES = ["UPI-style payment request screen with a QR code drawn in the page (demo)", "a 'scan a bill and split it' screen (demo with sample items)", "a live cricket score card with ball-by-ball updates (sample data)",
    "a ride booking screen: pickup, drop, fare estimate, driver card (demo)", "a short-video feed with swipe up, like and comment counters (drawn cards)", "a stories bar with rings and a viewer",
    "a translation screen: two languages side by side with swap and a conversation mode", "a voice note with a waveform and play speed 1x/1.5x/2x (simulated)", "an offline maps style 'nearby places' list with distance and directions steps",
    "a fitness step counter ring with daily goal and history", "a medicine scanner result card: name, uses, warnings (sample)", "a crop disease 'photo diagnosis' result card with steps (sample)",
    "a news reader with read-aloud, font size and Telugu/English switch", "a homework helper: type a sum, see the steps one by one", "an exam countdown with a study planner",
    "a family location 'safe arrival' check-in board (demo)", "an SOS screen: hold to send, contacts list, countdown to cancel", "a job alerts board with filters and 'apply' steps",
    "a mandi price comparison across nearby markets", "a weather alert banner with crop advice", "a temple/festival calendar with reminders", "a digital ration card with monthly entitlement",
    "a land record (adangal) view card with survey number, extent and owner (sample)", "a grievance status tracker with a timeline", "a pension status checker with steps",
    "a bus ticket with QR and a live 'where is my bus' line", "a smart reminder that understands '9 next Monday' typed in Telugu or English", "a notes app with tags, pin and search",
    "a habit tracker with streaks", "a shared shopping list for the family with ticks"];

  /** 📘 the skill book's ways of making a good page (the reply format above stays as it is) */
  const craft = t => { let b = ""; try { b = skillsFor ? skillsFor("maker", "mini app design: " + String(t || "").slice(0, 600), 2) : ""; } catch (e) { } return b ? "\n\n" + b + "\nKeep the reply format given above exactly." : ""; };
  const PROMPT = (look, think, lessons) => `You are Habit AI's designer. Make ONE small, WORKING model app as a single self-contained HTML page for a phone screen:
- inline CSS and JavaScript only: no outside files, no fonts or images from the internet, no network calls, no external libraries; keep data in the page (localStorage only if useful);
- it must really work when opened (buttons do things, lists add and remove, numbers calculate), with realistic sample data;
- labels in Telugu and English together (short), large enough to tap; mobile first (width 360px);
- under 25 KB; NEVER a real company or product name (no Gemini, ChatGPT, Google, Meta, WhatsApp, Copilot, Alexa, Truecaller, DigiLocker, UMANG…) anywhere: it is Habit's own design;
- it runs inside the Habit app's page runner (an Android WebView): there is NO browser speech recognition, NO microphone or camera, and the clipboard may fail. For voice, camera or sharing, SIMULATE them with a clear demo (sample words appearing word by word, a drawn sample picture, a "copied" message);
- everything fits a 360px-wide screen with no sideways scrolling: * { box-sizing: border-box }, inputs width:100% and min-width:0, rows with flex-wrap, buttons that wrap;
- do EVERY part the request asks for (each feature named in it);
- (13 Dec, the owner compared our models with top design-showcase apps: "theirs are neat, cute and detailed; ours look like an
  emergency weather-station notice") IT MUST LOOK LIKE A POLISHED, MODERN APP SCREEN a designer would be proud to show:
  a phone frame feel (a slim top bar with the app name and an icon, a bottom tab bar or one clear main button); a HERO area
  first (a big friendly card or illustration made with CSS shapes / inline SVG, a short headline, one key number or status);
  then neat cards on an 8px spacing grid with generous padding (16–24px), rounded corners (16–28px), soft layered shadows,
  ONE main brand colour with a lighter tint and calm neutrals (a gentle gradient is fine), a clear type scale (one big
  title ~24–28px bold, section titles ~16px semibold, body 14–15px, small grey captions), consistent inline-SVG or emoji
  icons in soft round chips, pill-shaped buttons and chips, cute small touches (a mascot face, a progress ring, a tiny chart)
  — and realistic, friendly content. NEVER plain default-HTML look, never walls of text, never harsh red/yellow warning
  banners unless the content itself is an alert;
- A DESIGN KIT is already in the page (don't copy it, don't fight it — only add small extras). Use its classes:
  .topbar (.logo .name .icon) · .app (the main column) · .hero (h1, p, .big) · .card (h2) · .list .item (.ico, .grow) · .grid2 · .stat (.v .l) ·
  .chips .chip(.on) · .btn (.ghost .block) · .badge (.good .warn .bad) · .bar>i (style="width:60%") · .bars>div (style="height:70%", <span>label</span>) ·
  .ring (style="--p:72") > b · .bubble (.me) · .tabbar (a/button, .on) · .toast · .mascot · .sub/.muted. Layout: <div class="topbar">…</div><div class="app">hero, cards…</div><nav class="tabbar">…</nav>;
- Telugu words must be real, correct Telugu (e.g. cotton = పత్తి, chilli = మిరప); if you are not sure of a Telugu word, write it in English;
- sample data must be believable for Andhra Pradesh today (real local crops, places, prices in ₹, recent dates);
Design look this time: ${look} (take it ONLY as the mood — a mascot, an emoji theme, a small decoration; the screen must still be a clean, modern app). Way of thinking this time: ${think}.
${lessons ? "What the owner taught about earlier models (follow it):\n" + lessons + "\n" : ""}Reply with JSON only: {"title":"<2-6 words>","idea":"<one sentence: what it shows and what to learn from it>","html":"<!DOCTYPE html>..."}`;

  // 🎨 the design kit: every page starts from Habit's own polished styles (cards, hero, chips, tab bar, charts…)
  let KIT = ""; try { KIT = fs.readFileSync(path.join(__dirname, "designkit.css"), "utf8"); } catch (e) { }
  const PALETTES = [["#5b5bf6", "#8b7bff"], ["#0ea5a4", "#34d399"], ["#f97316", "#fb7185"], ["#2563eb", "#38bdf8"], ["#7c3aed", "#ec4899"],
    ["#16a34a", "#a3e635"], ["#db2777", "#f472b6"], ["#0f766e", "#14b8a6"], ["#ea580c", "#facc15"], ["#4f46e5", "#06b6d4"]];
  const palette = look => PALETTES[[...String(look)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % PALETTES.length];
  function withKit(html, look) {
    if (!KIT || /Habit design kit/.test(html)) return html;
    const [b1, b2] = palette(look);
    const tag = "<style>" + KIT + "\n:root{--brand:" + b1 + ";--brand2:" + b2 + ";--tint:" + b1 + "1a}</style>";
    return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, m => m + "\n<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">" + tag) : html.replace(/<html[^>]*>/i, m => m + tag);
  }
  // (14 Dec, the owner's video: a tall green bar over the page) The kit's rule for a part the page styles itself mixes
  // with the page's own: e.g. the kit's toast (bottom:96px) + the page's toast (top:20px) = a bar from top to bottom.
  // So a kit rule is kept only for parts the page does NOT style itself.
  const KIT_RE = /<style>\/\* Habit design kit[\s\S]*?<\/style>/i;
  function tidyKit(html) {
    html = String(html || "");
    const m = html.match(KIT_RE); if (!m) return html;
    const own = html.replace(KIT_RE, "").match(/<style[^>]*>[\s\S]*?<\/style>/gi) || [];
    const sels = own.join("\n").replace(/<\/?style[^>]*>/gi, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\{[^{}]*\}/g, "{}");
    const mine = new Set((sels.match(/\.[a-zA-Z][\w-]*/g) || []).concat((sels.match(/(^|[\s,}>+~])(html|body|input|select|textarea|button)\b/g) || []).map(x => x.replace(/^[\s,}>+~]/, ""))));
    const block = m[0].replace(/^<style>|<\/style>$/g, "");
    const kept = [];
    for (const r of block.replace(/\/\*[\s\S]*?\*\//g, "").split("}")) {
      const i = r.indexOf("{"); if (i < 0) continue;
      const sel = r.slice(0, i).trim(); if (!sel) continue;
      const toks = (sel.match(/\.[a-zA-Z][\w-]*/g) || []).concat((sel.match(/(^|[\s,>+~])(html|body|input|select|textarea|button)\b/g) || []).map(x => x.replace(/^[\s,>+~]/, "")));
      if (sel !== ":root" && sel !== "*" && toks.some(t => mine.has(t))) continue;
      kept.push(r.trim() + "}");
    }
    return html.replace(KIT_RE, "<style>/* Habit design kit (only for parts this page doesn't style) */\n" + kept.join("\n") + "</style>");
  }
  const CHANGE = `You change an existing small phone app page (one HTML file, Telugu + English) exactly as the person asks, like a careful developer.
Keep everything else the same: its look, parts, texts and working buttons. Make the change complete and working (no "coming soon", no dead buttons).
Rules: one self-contained HTML file; nothing from the internet (no external scripts, styles, fonts, images, fetch); fits a 360px phone screen;
readable text (dark on light, light on dark); never a real company's name. If the ask is an error message, find its cause and fix it.
Reply with JSON only: {"html":"<!DOCTYPE html>…the whole changed page…","done":"one short line: what you changed, in the person's language"}`;
  /** 💬 (14 Dec, the owner: "a chat box under the model to keep changing it") one change asked in words → a new version.
   *  The owner changes the design itself (the old version is kept); anyone else gets their own copy to change. */
  /** 💬 A kit document (the plan, the agreement, the launch posts, the pitch) changed by chat, like the screens. */
  /** 📄 (20 Dec) "PDF చెయ్యి" / "PPT చెయ్యి" in the chat box of a document (or on the plan): the same words as a file, by code. */
  function docBlocks(title, md) {
    const b = [{ head: title }]; let list = null;
    for (const l of mendScript(String(md || "")).split("\n")) {
      const t = l.trim(); if (!t) { list = null; continue; }
      if (/^#{1,6}\s+/.test(t)) { b.push({ h: t.replace(/^#{1,6}\s+/, "").replace(/\*\*/g, ""), align: "left" }); list = null; }
      else if (/^[-*•]\s+/.test(t)) { if (!list) b.push({ list: list = [] }); list.push(t.replace(/^[-*•]\s+/, "")); }
      else if (/^\|.*\|$/.test(t)) { const r = t.slice(1, -1).split("|").map(x => x.trim()); if (r.every(x => /^:?-+:?$/.test(x))) continue; const p = b[b.length - 1]; if (p.table) p.table.push(r); else b.push({ table: [r] }); list = null; }
      else { b.push({ p: t, justify: false }); list = null; }
    }
    b.push({ p: "Habit రాసిన డ్రాఫ్ట్ · a draft by Habit — check money and legal points with officials / a CA / a lawyer.", justify: false });
    return { blocks: b };
  }
  async function asFile(id, ask, owner, files) {
    const PM = require("./postermaker.js"), post = PM.wish(ask), w = require("./filewish.js").wish(ask); if ((!w.only && !post) || !files) return null;
    const [d, key] = String(id).split(":"), it = st.items.find(i => i.id === d); if (!it || !owner) return null;
    const f = key === "plan" ? planFile(d) : DOCS[key] ? docFile(d, key) : null; if (!f) return null;
    let j; try { j = JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) { return null; }
    if (post) {                                            // 🖼 "పోస్టర్ చెయ్యి" on a document: a brain picks the few words, poster.js designs it
      const te = /[\u0c00-\u0c7f]/.test(ask + String(j.md).slice(0, 400)), r = await PM.write({ call: x => learn.callClaude(x), ask, papers: it.title + "\n" + j.md, w: post, lang: te ? "te" : "auto" }); if (post.shape) r.poster.shape = post.shape; if (post.colour) r.poster.colour = post.colour;
      const f = await files.create({ format: post.format || "png", title: it.title + " poster", content: { poster: r.poster } }, { ms: 80000, strict: true });
      return { ok: true, id, html: docPage(it.title + " — " + ((STEPS.find(k => k[0] === key) || [])[1] || key), j.md), done: "🖼 పోస్టర్ సిద్ధం, Downloads › Habit AI లో ఉంటుంది: " + f.name, file: { path: f.path, name: f.name, format: f.format } };
    }
    const name = it.title + " — " + String((STEPS.find(k => k[0] === key) || [])[1] || key).split(" · ").pop(), made = await files.create({ format: w.format === "xlsx" ? "docx" : w.format, title: name, content: docBlocks(name, j.md) }, { ms: 80000 });
    return { ok: true, id, html: docPage(it.title + " — " + ((STEPS.find(k => k[0] === key) || [])[1] || key), j.md), done: (made.failed ? "⚠️ PDF ఇప్పుడు కాలేదు, Word ఫైల్ ఇచ్చాను: " : "📄 ఫైల్ సిద్ధం, Downloads › Habit AI లో ఉంటుంది: ") + made.name, file: { path: made.path, name: made.name, format: made.format } };
  }
  async function changeDoc(id, key, ask, owner) {
    const it = st.items.find(i => i.id === String(id)); if (!it || !owner) return { status: 404, error: "Not found." };
    ask = String(ask || "").trim().slice(0, 1500); if (!ask) return { status: 400, error: "Say what to change." };
    const f = key === "plan" ? planFile(it.id) : DOCS[key] ? docFile(it.id, key) : null; if (!f) return { status: 404, error: "Not found." };
    let j; try { j = JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) { return { status: 404, error: "Not found." }; }
    const out = await learn.callClaude({ system: "You edit a document for an app idea (a plan, a partner agreement draft, launch posts or a pitch) exactly as the owner asks, keeping everything else. Same '## ' headings and '- ' points. Money and legal points stay marked as drafts to check with officials / a CA / a lawyer. Reply with the whole changed document only.",
      maxTokens: 6000, search: false, messages: [{ role: "user", content: "THE CHANGE ASKED: " + ask + "\n\nTHE DOCUMENT:\n" + j.md }] });
    const md = String(out.text || "").trim(); if (md.length < 200) return { status: 502, error: "Habit couldn't make that change just now. Say it another way, or try again in a minute." };
    const v = (j.changes || []).length + 1; try { fs.copyFileSync(f, f.replace(/\.json$/, ".v" + v + ".json")); } catch (e) { }
    j.md = md.slice(0, 30000); j.changes = (j.changes || []).concat([{ at: new Date().toISOString(), ask, by: out.model || out.via || "" }]).slice(-40);
    fs.writeFileSync(f, JSON.stringify(j));
    const t = (STEPS.find(k => k[0] === key) || [])[1] || key;
    console.log("Model box: changed the " + key + " of “" + it.title + "”");
    return { ok: true, id: it.id + ":" + key, html: docPage(it.title + " — " + t, j.md), done: "changed", changes: j.changes };
  }
  async function change(id, ask, owner, who) {
    if (/^[0-9a-f]{8}:[a-z]+$/.test(String(id))) { const [d, k] = String(id).split(":"); return changeDoc(d, k, ask, owner); }
    const it = st.items.find(i => i.id === String(id)); if (!it || (!owner && it.status !== "ok" && it.by !== "copy:" + who)) return { status: 404, error: "Not found." };
    ask = String(ask || "").trim().slice(0, 1500); if (!ask) return { status: 400, error: "Say what to change." };
    let html; try { html = fs.readFileSync(path.join(DIR, it.id + ".html"), "utf8"); } catch (e) { return { status: 404, error: "Not found." }; }
    const out = await learn.callClaude({ system: CHANGE + craft(ask), maxTokens: 9000, search: false,
      messages: [{ role: "user", content: "THE CHANGE ASKED: " + ask + "\n\nTHE PAGE:\n" + html.replace(KIT_RE, "") }] });
    const j = pj(out.text); let nh = j && safe(j.html);
    if (!nh) return { status: 502, error: "Habit couldn't make that change just now. Say it another way, or try again in a minute." };
    if (BRANDS.test(nh.replace(/<[^>]+>/g, " "))) nh = nh.replace(BRANDS, "Habit");
    nh = withKit(nh, it.look);
    try { const bc = await browserCheck(nh, false); nh = bc.html; } catch (e) { }
    const done = String(j.done || "").slice(0, 300) || "changed";
    let t = it;
    if (owner || it.by === "copy:" + who) {
      const v = (it.changes || []).length + 1;
      try { fs.copyFileSync(path.join(DIR, it.id + ".html"), path.join(DIR, it.id + ".v" + v + ".html")); } catch (e) { }
    } else {   // someone else's change: their own copy (the shared design stays as it is)
      t = Object.assign({}, it, { id: crypto.randomBytes(4).toString("hex"), parent: it.id, at: new Date().toISOString(), by: "copy:" + who, changes: [], kit: {} });
      st.items.unshift(t);
    }
    fs.writeFileSync(path.join(DIR, t.id + ".html"), nh);
    t.changes = (t.changes || []).concat([{ at: new Date().toISOString(), ask, done, by: out.model || out.via || "" }]).slice(-40);
    t.bytes = nh.length; save();
    console.log("Model box: changed “" + t.title + "” — " + done);
    return { ok: true, id: t.id, html: tidyKit(nh), done, changes: t.changes };
  }
  const BRANDS = /\b(Google Gemini|Gemini|ChatGPT|OpenAI|Meta AI|WhatsApp|Microsoft Copilot|Copilot|Google Assistant|Google Lens|Alexa|Truecaller|DigiLocker|UMANG|Replika|Character\.AI|Sarvam|Krutrim)\b/g;
  const CHECK = `You check a small model app page made for Habit AI, like a strict teacher, against the request. Problems to look for:
0) text that can't be read: light or white text on a light card or background (the design kit's .hero has white text on a colour — a page that gives .hero or a card a light background must also give it a dark text colour), or dark text on a dark one;
1) a part the REQUEST asks for is missing or doesn't work; 2) anything wider than a 360px screen (a button or input pushed off the side, no flex-wrap, inputs without width:100%/min-width:0); 3) browser speech recognition, microphone, camera or anything the Android WebView page runner doesn't have (it must be simulated instead); 4) a real company or product name; 5) a JavaScript mistake that would stop a button working; 6) labels not in Telugu and English; 7) it looks plain, crowded, like default HTML or like an alarm/warning notice instead of a polished modern app screen (missing hero area, cards, spacing, rounded corners, soft shadows, one calm brand colour, clear type sizes, tab bar or main button) — then restyle it properly, keeping every feature working.
Also: a section that doesn't belong to this app (a "demo", "test" or "simulation" panel about something else), fixed past dates written in as "today", and numbers that contradict each other on the page.
If there are problems, return the WHOLE fixed page. Reply with JSON only: {"problems":["…"],"html":"<!DOCTYPE html>… (only when you fixed something)"}`;
  if (lists) {
    lists.seed("model-features", FEATURES.concat(MORE_FEATURES), "features people love in popular apps (AI assistants, messengers, payments, maps, government, farming, health, education, shopping, entertainment, safety) that a small Telugu + English phone app could show as a working demo, described as the feature (never the company's name)");
    lists.seed("model-wanted", WANTED.filter(w => !FEATURES.includes(w)), "small apps ordinary people in Andhra Pradesh would want (farmers, elders, students, shopkeepers, office staff, women's self-help groups, auto drivers, teachers, health workers)");
    // 🔥 (13 Dec, the owner: "put the trending ones first — a food-delivery app like the famous ones, a news-updates app…")
    lists.seed("model-trending", [
      "a food delivery home screen: search bar, cuisine chips, offer banner carousel, restaurant cards with rating, time and price for two, a floating cart bar",
      "a news shorts reader: one story per card in 60 words with a picture area, swipe to the next, language toggle Telugu/English, categories and a 'saved' tab",
      "a 10-minute grocery quick-commerce screen: delivery-time banner, category grid with emoji pictures, product cards with +/- quantity, a bottom cart summary",
      "a UPI payments home: scan & pay button, pay contacts row with avatars, bank balance check card, recent transactions with status badges",
      "a ride booking screen: pickup/drop fields, a simple drawn map, auto / bike / cab options with price and time, a 'book now' bar",
      "a movie and event tickets screen: now-showing posters drawn with CSS, date chips, show-time chips per theatre, seat picker preview",
      "a short-video creator profile: stats (followers, likes), a 3-column grid of video tiles, follow and message buttons",
      "a cricket live score screen: big score card, ball-by-ball chips for the over, batter and bowler stats, win-probability bar",
      "a stock and gold price tracker: watchlist rows with mini sparkline bars, today's change badges, a big portfolio value card",
      "a fitness and steps tracker: a big progress ring for steps, water and sleep cards, a weekly bar chart, streak badge",
      "a job search app: search with location chips, job cards with salary range and 'easy apply', saved jobs tab",
      "a panchangam and festival calendar: today's tithi, nakshatra, rahukalam card, upcoming festivals list, month view",
      "a weather app: big temperature hero with sky colours, hourly chips, 7-day list, rain alert badge",
      "a learning app: course cards with progress bars, today's lesson card, a quiz question with options, streak and points",
      "a shopping sale page: flash-sale countdown banner, product grid with discount badges and ratings, wishlist hearts",
      "a doctor appointment app: specialty chips, doctor cards with experience, fee and next slot, booking time-slot picker"],
      "app types that are TRENDING and popular in India right now (in the top charts, talked about on social media, used daily by millions) described as a screen with its key features — never a company's name; each item one specific app screen with what is on it");
    lists.seed("design-looks", LOOKS, "distinct visual design looks for a small phone app screen (layouts, colours, shapes, metaphors)");
    lists.seed("design-thinking", THINK, "different ways of thinking when designing an app screen (methods designers and inventors use)");
  }
  const pj = t => { try { return JSON.parse((String(t || "").match(/\{[\s\S]*\}/) || [""])[0]); } catch (e) { return null; } };
  function safe(html) {
    html = String(html || "").trim();
    if (!/^<!doctype html|^<html/i.test(html) || html.length < 300 || html.length > 60000) return null;
    // nothing from outside: no external scripts, styles, images, frames or network calls
    if (/<script[^>]+src=|<link[^>]+href=["']?https?:|<iframe|\b(fetch|XMLHttpRequest|WebSocket|navigator\.sendBeacon)\s*\(|src=["']https?:|url\(["']?https?:|import\s*\(/i.test(html)) return null;
    return html;
  }

  // 🧪 (17 Dec, the owner's video: the partner screen showed "Uncaught ReferenceError: calc is not defined" all the time)
  // every page is opened in a real headless browser before anyone sees it: inputs filled, choices picked, every button
  // tapped (server/pagecheck.py). A script error is fixed by a brain once, and checked again.
  const PY = process.env.PYTHON || "python3";
  function pageErrors(html) {
    return new Promise(res => {
      const f = path.join(require("os").tmpdir(), "pagecheck-" + crypto.randomBytes(4).toString("hex") + ".html");
      try { fs.writeFileSync(f, html); } catch (e) { return res(null); }
      require("child_process").execFile(PY, [path.join(__dirname, "pagecheck.py"), f], { timeout: 90000, maxBuffer: 2e6 }, (e, o) => {
        try { fs.unlinkSync(f); } catch (x) { }
        if (e) return res(null);   // (the checker itself couldn't run: no verdict)
        try { res((JSON.parse(String(o).trim().split("\n").pop()).errors || []).map(String)); } catch (x) { res(null); }
      });
    });
  }
  const FIXJS = `A small phone app page has JavaScript errors when it is used (found by opening it in a browser and tapping every button). Fix the cause of each error (a function or variable that is used but never defined, a wrong element id, a missing handler…) so every button works, and change nothing else. Reply with JSON only: {"done":"what you fixed, one line","html":"<!DOCTYPE html>… the whole fixed page"}`;
  /** Opens the page in a browser; script errors are fixed once (kept only when the fix has fewer errors). */
  async function browserCheck(html, bg) {
    const errs = await pageErrors(html);
    if (!errs || !errs.length) return { html, errors: errs ? [] : null };
    try {
      const out = await learn.callClaude({ system: FIXJS, maxTokens: 9000, bulk: bg, low: bg, search: false,
        messages: [{ role: "user", content: "THE ERRORS:\n- " + errs.join("\n- ") + "\n\nTHE PAGE:\n" + html.replace(KIT_RE, "") }] });
      const j = pj(out.text); let fixed = j && safe(j.html);
      if (fixed) { fixed = withKit(fixed, ""); const again = await pageErrors(fixed); if (again && again.length < errs.length) { console.log("Model box: fixed " + (errs.length - again.length) + " script error(s): " + String(j.done || "").slice(0, 100)); return { html: fixed, errors: again, fixedJs: errs }; } }
    } catch (e) { }
    return { html, errors: errs };
  }
  /** Makes one model: from the newest tech note that has none yet, else a design people want. */
  async function make(what, opts) {
    opts = opts || {};
    const done = new Set(st.items.map(i => i.from));
    const note = study ? study.list().find(n => !done.has("note:" + n.id) && (n.forHabit || []).length) : null;
    const k = st.k++;
    const look = lists ? lists.pick("design-looks") : LOOKS[k % LOOKS.length], think = lists ? lists.pick("design-thinking") : THINK[(k * 3) % THINK.length];
    let want, from;
    if (what) { want = String(what).slice(0, 300); from = "asked:" + want; }
    else if (lists && k % 2 === 0 && lists.all("model-trending").length) { want = lists.pick("model-trending"); from = "trend:" + want; }   // trending first: every other design
    else if (lists && !(note && k % 3 === 0)) { const f = k % 3 === 1; want = lists.pick(f ? "model-features" : "model-wanted"); from = (f ? "feature:" : "want:") + want; }
    else if (note && k % 2 === 0) { want = "a small working demo of this idea Habit learned: " + note.forHabit[0] + " (from its study: " + note.title + ")"; from = "note:" + note.id; }
    else { const left = WANTED.filter(w => !done.has("want:" + w)); want = left.length ? left[0] : WANTED[k % WANTED.length]; from = "want:" + want; }   // (in order: other apps' features first)
    const lessons = st.notes.slice(0, 8).map(n => "• " + n).join("\n");
    const bg = !what;   // (a design someone asked for is a person's request, not background work)
    const out = await learn.callClaude({ system: PROMPT(look, think, lessons) + craft(want), maxTokens: 9000, bulk: bg, low: bg, search: false, messages: [{ role: "user", content: "Make a model app: " + want }] });
    const j = pj(out.text);
    let html = j && safe(j.html);
    if (!html) throw new Error("the model page didn't come out right");
    html = withKit(html, look);
    // ✅ checked like a teacher before anyone sees it (Claude's live test, 8 Dec: a button off the screen, a part of the
    // request missing, browser voice that the app doesn't have, a real company's name): what is wrong is fixed once
    let checked = "";
    try {
      const c = await learn.callClaude({ system: CHECK, maxTokens: 9000, bulk: bg, low: bg, search: false,
        messages: [{ role: "user", content: "THE REQUEST: " + want + "\n\nTHE PAGE:\n" + html }] });
      const k2 = pj(c.text);
      const problems = (k2 && Array.isArray(k2.problems) ? k2.problems : []).map(x => String(x).slice(0, 200)).filter(Boolean);
      const fixed = k2 && k2.html ? safe(k2.html) : null;
      if (problems.length && fixed) { html = fixed; checked = "fixed: " + problems.slice(0, 4).join("; "); }
      else if (!problems.length) checked = "checked: all parts there";
    } catch (e) { }
    if (BRANDS.test(html.replace(/<[^>]+>/g, " "))) html = html.replace(BRANDS, "Habit");   // (never a real company's name)
    html = withKit(html, look);
    const bc = await browserCheck(html, bg); html = bc.html;
    const id = crypto.randomBytes(4).toString("hex");
    fs.writeFileSync(path.join(DIR, id + ".html"), html);
    const it = { id, parent: opts.parent || undefined, at: new Date().toISOString(), checked, title: String(j.title || want).replace(BRANDS, "Habit").slice(0, 80), idea: String(j.idea || "").slice(0, 300), look, think, from, by: out.model || out.via || "", status: "new", bytes: html.length, jsChecked: bc.errors ? new Date().toISOString() : undefined, jsErrors: (bc.errors || []).length ? bc.errors : undefined };
    st.items.unshift(it); st.items = st.items.slice(0, 300); save();
    console.log("Model box: made “" + it.title + "” (" + look.split(",")[0] + ")");
    return it;
  }
  /** The owner's ✅ / ❌ with a word: the word teaches the next models. */
  function mark(id, ok, note) {
    const it = st.items.find(i => i.id === String(id)); if (!it) return { status: 404, error: "Not found." };
    it.status = ok ? "ok" : "no"; it.ownerNote = String(note || "").slice(0, 300); it.markedAt = new Date().toISOString();
    if (it.ownerNote) st.notes = [(ok ? "liked “" : "didn't like “") + it.title + "”: " + it.ownerNote].concat(st.notes).slice(0, 30);
    save();
    if (ok) plan(it.id, false).catch(e => console.error("Model box: plan later (" + String(e.message || e).slice(0, 80) + ")"));   // a liked design gets its real-app plan
    return { ok: true };
  }
  /** "What's inside": the page's own headings and buttons (kept once worked out). */
  function partsOf(it) {
    if (Array.isArray(it.parts)) return it.parts;
    try {
      const h = fs.readFileSync(path.join(DIR, it.id + ".html"), "utf8").replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/gi, " ");
      const got = []; const re = /<(h1|h2|h3|button)[^>]*>([\s\S]*?)<\/\1>/gi; let m;
      while ((m = re.exec(h)) && got.length < 10) { const t = m[2].replace(/<[^>]+>/g, " ").replace(/&[a-z]+;/g, " ").replace(/\s+/g, " ").trim(); if (t.length >= 2 && t.length <= 60 && !got.includes(t)) got.push(t); }
      it.parts = got; save(); return got;
    } catch (e) { return []; }
  }
  function list(owner) { return st.items.filter(i => !i.parent && (owner ? i.status !== "gone" : i.status === "ok")).slice(0, 120).map(i => Object.assign({}, i, { parts: partsOf(i), kit: kitState(i).filter(k => k.status === "done").length })); }
  // ---------- 📋 THE REAL-APP PLAN (13 Dec, the owner: "a food-delivery model is only the screen — a real one needs a server,
  // a back end, ads or hotel contracts… will Habit also tell people point by point how to build and run it, the way Claude
  // tells me?"). For a design the owner likes (✅), or when someone asks, Habit writes the whole plan: what to build, the
  // back end, what it costs, how it earns, what to agree with partners, the licences and rules, a launch in one area first,
  // risks, and what Habit can do next. It is shown inside the model page (📋 button). Drafts only: money and legal points
  // say where to check.
  const PLAN = `You are Habit AI's product and business planner for ordinary people and small businesses in Andhra Pradesh, India.
For the app design described, write a COMPLETE, practical plan to turn it into a real working service, point by point, in simple Telugu with English technical words (like a senior engineer and a business mentor explaining to a beginner). Sections (use "## " headings and "- " points):
## 1. ఇది ఏంటి, ఎవరికి — the problem, the users, and the first place to start (one town or mandal)
## 2. యాప్‌లో ఉండాల్సిన స్క్రీన్లు — the user app, the partner app (shops/restaurants/drivers…) and the admin panel, each a short list
## 3. Back end — server, database, logins (OTP), payments (UPI gateway), maps, notifications, image storage, admin; for each a free or cheap way to start and what changes when it grows; rough monthly cost ranges in ₹ marked "approx — check current prices"
## 4. ఎలా సంపాదిస్తుంది — the ways it earns (commission, delivery fee, ads, subscriptions, featured listings…) with typical ranges marked "typical"; a simple example month for 100 orders a day
## 5. Partners & contracts — what to agree with partners point by point (commission, payout days, cancellations, quality, data) — say clearly: "this is a draft; get a lawyer/CA to check before signing"
## 6. Licences & rules in India — which registrations and laws apply (e.g. GST, shop registration, food safety licence for food, the Digital Personal Data Protection Act 2023, payment-gateway rules, consumer protection e-commerce rules) and the OFFICIAL website to check each; NEVER invent fees, section numbers or deadlines
## 7. Launch step by step — week by week for the first 3 months: build the smallest version, sign the first partners, test with real users in one area, then grow; what to measure each week
## 8. Risks — the main ways it can fail and how to avoid each
## 9. Habit తర్వాత చేయగలవి — what Habit can make next for them (more screens, the partner app and admin panel models, a contract draft, launch posts and ads, a pitch for investors or a bank loan)
Be specific to the app and to Andhra Pradesh. Never name or copy a real company's brand. Reply with the plan text only.`;
  const planFile = id => path.join(DIR, String(id) + ".plan.json");
  const planBusy = new Set();
  async function plan(id, person) {
    const it = st.items.find(i => i.id === String(id)); if (!it) return { status: 404, error: "Not found." };
    try { return Object.assign({ ok: true, cached: true }, JSON.parse(fs.readFileSync(planFile(it.id), "utf8"))); } catch (e) { }
    if (planBusy.has(it.id)) return { ok: false, busy: true };
    planBusy.add(it.id);
    try {
      const out = await learn.callClaude({ system: PLAN, maxTokens: 5000, bulk: !person, low: !person, search: false,
        messages: [{ role: "user", content: "The app design: " + it.title + " — " + it.idea + "\nWhat it was made from: " + String(it.from || "").replace(/^\w+:/, "") }] });
      const md = String(out.text || "").trim();
      if (md.length < 400) throw new Error("the plan came out too short");
      const p = { md: md.slice(0, 30000), at: new Date().toISOString(), by: out.model || out.via || "" };
      fs.writeFileSync(planFile(it.id), JSON.stringify(p)); it.plan = true; save();
      console.log("Model box: wrote the real-app plan for “" + it.title + "”");
      return Object.assign({ ok: true }, p);
    } finally { planBusy.delete(it.id); }
  }
  const esc = t => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const KIT_CSS = () => KIT;
  function mdHtml(md) {
    return esc(md).split("\n").map(l => /^#{2,}\s+/.test(l) ? "<h3>" + l.replace(/^#{2,}\s+/, "") + "</h3>" : /^#\s+/.test(l) ? "<h2>" + l.replace(/^#\s+/, "") + "</h2>"
      : /^\s*[-*]\s+/.test(l) ? "<li>" + l.replace(/^\s*[-*]\s+/, "") + "</li>" : l.trim() ? "<p>" + l + "</p>" : "").join("\n").replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
  }
  const { mendScript } = require("./script.js");   // (plans written before 17 Dec still had Kannada/Tamil letters)
  function planHtml(md) {
    md = mendScript(String(md || ""));
    const body = esc(md).split("\n").map(l => /^##\s+/.test(l) ? "<h3>" + l.replace(/^##\s+/, "") + "</h3>" : /^#\s+/.test(l) ? "<h2>" + l.replace(/^#\s+/, "") + "</h2>"
      : /^\s*[-*]\s+/.test(l) ? "<li>" + l.replace(/^\s*[-*]\s+/, "") + "</li>" : l.trim() ? "<p>" + l + "</p>" : "").join("\n").replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
    return `<style>#hp-plan-btn{position:fixed;right:14px;top:14px;z-index:99999;padding:9px 14px;border:0;border-radius:999px;background:#1d2033;color:#fff;font:600 13px system-ui,sans-serif;box-shadow:0 6px 16px rgba(0,0,0,.25)}
#hp-plan{position:fixed;inset:0;z-index:99998;background:#f6f7fb;overflow:auto;padding:56px 18px 40px;display:none;font:15px/1.55 system-ui,"Noto Sans Telugu",sans-serif;color:#1d2033}
#hp-plan h3{margin:18px 0 8px;font-size:16px}#hp-plan li{margin:4px 0 4px 18px}#hp-plan p{margin:6px 0}</style>
<button id="hp-plan-btn" onclick="var p=document.getElementById('hp-plan');var o=p.style.display==='block';p.style.display=o?'none':'block';this.textContent=o?'📋 నిజమైన యాప్ ప్లాన్':'✕ డిజైన్‌కి'">📋 నిజమైన యాప్ ప్లాన్</button>
<div id="hp-plan"><h2>📋 దీన్ని నిజమైన యాప్‌గా చేయడానికి ప్లాన్</h2><p style="color:#6b7089;font-size:13px">Habit రాసిన డ్రాఫ్ట్: డబ్బు, చట్టం విషయాలు అధికారిక సైట్లలో / CA, లాయర్‌తో సరిచూసుకోండి.</p>${body}</div>`;
  }
  // ---------- 📦 THE FULL KIT, one by one (13 Dec, the owner: "first show only the picture and what's inside; then a box
  // opens inside, like a chat, and everything comes down one by one"). Each step is made once and kept for everyone who
  // opens the same design. No limits now (the owner: a paid version may come later — only a plan for now).
  const DOCS = {
    contract: ["📄 పార్ట్‌నర్ ఒప్పందం డ్రాఫ్ట్ · Partner agreement draft", "Write a clear partner agreement DRAFT (in simple English with a short Telugu summary of each clause at the end) between the app's owner and its partners (shops / restaurants / drivers — whoever serves the users) for the app below: parties, services, commission and fees, payout cycle, orders and cancellations, quality and complaints, customer data and privacy (Digital Personal Data Protection Act 2023), branding, term and ending, disputes (courts in Andhra Pradesh). Leave blanks like [__] for names, amounts and dates. Start with: 'DRAFT — have a lawyer check it before anyone signs.'"],
    launch: ["📣 లాంచ్ పోస్టులు & యాడ్స్ · Launch posts and ads", "Write the launch kit for the app below for one town in Andhra Pradesh: 5 social media posts (Telugu + English), 3 short video ad scripts (15 seconds, scene by scene), a WhatsApp message for partners, a pamphlet text, and a 4-week posting calendar. Honest claims only; no other company's name."],
    pitch: ["💼 బ్యాంక్ లోన్ / ఇన్వెస్టర్ పిచ్ · Pitch for a loan or investors", "Write a one-page business pitch for the app below (for a bank loan under a government scheme for small businesses, or for small investors): the problem, the solution, who pays, how big the local market is (say how to check, don't invent figures), costs for the first year (ranges, marked approx), how it earns, the team needed, what money is asked for and what it will be used for, and the first-year milestones. In simple English with a Telugu summary."]
  };
  const STEPS = [["design", "🎨 డిజైన్ · The screen"], ["plan", "📋 నిజమైన యాప్ ప్లాన్ · The real-app plan"],
    ["partner", "🤝 పార్ట్‌నర్ యాప్ డిజైన్ · Partner app screen"], ["admin", "🛠 అడ్మిన్ ప్యానెల్ డిజైన్ · Admin panel screen"],
    ...Object.entries(DOCS).map(([k, v]) => [k, v[0]])];
  const docFile = (id, k) => path.join(DIR, String(id) + "." + k + ".json");
  const kitWorking = new Map();   // "id:key" -> error text or ""
  const kitStarted = new Map();   // "id:key" -> when it started
  function kitState(it) {
    it.kit = it.kit || {};
    return STEPS.map(([key, title]) => {
      let done = key === "design" || (key === "plan" ? fs.existsSync(planFile(it.id)) : (key === "partner" || key === "admin") ? !!(it.kit[key] && st.items.some(x => x.id === it.kit[key])) : fs.existsSync(docFile(it.id, key)));
      let w = kitWorking.get(it.id + ":" + key);
      // (17 Dec, the owner's video: "Admin panel — Habit is making it now (1-3 minutes)" for days) a step that hasn't
      // finished in 15 minutes is shown as failed, so the next tap starts it again
      if (w === "" && Date.now() - (kitStarted.get(it.id + ":" + key) || 0) > 15 * 60e3) { w = "it took too long; tap to try again"; kitWorking.set(it.id + ":" + key, w); }
      return { key, title, status: done ? "done" : w === "" ? "working" : w ? "failed" : "waiting", error: w || undefined };
    });
  }
  async function kitStep(it, key) {
    const k = it.id + ":" + key; if (kitWorking.get(k) === "") return; kitWorking.set(k, ""); kitStarted.set(k, Date.now());
    try {
      if (key === "plan") { const r = await plan(it.id, true); if (!r.ok && !r.cached) throw new Error(r.error || "busy"); }
      else if (key === "partner" || key === "admin") {
        const what = key === "partner" ? `the PARTNER side of the app "${it.title}" (${it.idea}): the screen for the shops / restaurants / drivers / helpers who serve its users — new orders or jobs, accept/reject, today's earnings, payouts, ratings`
          : `the ADMIN PANEL of the app "${it.title}" (${it.idea}): the owner's screen — today's orders and money, partners to approve, complaints, users, offers and settings`;
        // (17 Dec, the owner's video: the farmer screen said cotton ₹2,000/bag at 8%, the partner screen ₹2,500/bag at 9.5%,
        // "Disbursed today (13 Dec)", receipts from 2023 and a "Haptic Demo" panel) the same facts as the main screen
        let facts = ""; try { facts = fs.readFileSync(path.join(DIR, it.id + ".html"), "utf8").replace(/<style[\s\S]*?<\/style>|<div id="hp-plan"[\s\S]*$/gi, " ").replace(/<script[\s\S]*?<\/script>/gi, m => " " + (m.match(/['"`][^'"`]{3,80}['"`]|data-[a-z]+=["'][^"']+["']|\b\d+(\.\d+)?\b/g) || []).join(" ") + " ").replace(/<option[^>]*?(data-[^>]*)>/gi, " $1 ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 1600); } catch (e) { }
        const child = await make(what + ". IT IS PART OF THE SAME APP: use exactly the same names, items, prices, rates and units as the main screen (its text and numbers: " + facts + "). Dates are worked out from today's date in the page's script, never written in as fixed dates; no demo, test or simulation sections.", { parent: it.id }); it.kit = it.kit || {}; it.kit[key] = child.id; save();
      } else if (DOCS[key]) {
        const out = await learn.callClaude({ system: "You help an ordinary person or a small business in Andhra Pradesh turn an app idea into a real business. " + DOCS[key][1] + " Use '## ' headings and '- ' points. Reply with the text only.",
          maxTokens: 4000, search: false, messages: [{ role: "user", content: "The app: " + it.title + " — " + it.idea }] });
        const md = String(out.text || "").trim(); if (md.length < 300) throw new Error("it came out too short");
        fs.writeFileSync(docFile(it.id, key), JSON.stringify({ md: md.slice(0, 30000), at: new Date().toISOString(), by: out.model || out.via || "" }));
      }
      kitWorking.delete(k);
    } catch (e) { kitWorking.set(k, String(e.message || e).slice(0, 160) || "failed"); }
  }
  /** The kit's steps; next=true starts the first step not yet made (one at a time). */
  function kit(id, owner, next) {
    const it = st.items.find(i => i.id === String(id)); if (!it || (!owner && it.status !== "ok")) return null;
    let steps = kitState(it);
    if (next && !steps.some(s => s.status === "working")) { const n = steps.find(s => s.status === "waiting" || s.status === "failed"); if (n) { kitStep(it, n.key).catch(() => {}); steps = kitState(it); } }
    return { id: it.id, title: it.title, steps };
  }
  function docPage(title, md) {
    md = mendScript(String(md || ""));
    return "<!DOCTYPE html><html><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><style>" + KIT_CSS() +
      "body{padding:18px 18px 40px}h1{font-size:22px;margin-bottom:6px}h3{margin:18px 0 8px;font-size:16px}li{margin:4px 0 4px 18px}p{margin:6px 0}</style></head><body><h1>" + esc(title) + "</h1>" +
      "<p class=\"sub\">Habit రాసిన డ్రాఫ్ట్ · a draft by Habit — check money and legal points with officials / a CA / a lawyer.</p>" + mdHtml(md) + "</body></html>";
  }
  /** One finished step as a page to open or save. */
  function kitFile(id, key, owner) {
    const it = st.items.find(i => i.id === String(id)); if (!it || (!owner && it.status !== "ok")) return null;
    const t = (STEPS.find(k => k[0] === key) || [])[1] || key;
    try {
      if (key === "design") return { title: it.title, html: tidyKit(fs.readFileSync(path.join(DIR, it.id + ".html"), "utf8")) };
      // (17 Dec, the owner: "the partner screen has no chat box") every kit file carries the id its 💬 chat box changes:
      // a screen its own design id, a document "<design id>:<step>"
      if (key === "partner" || key === "admin") { const c = st.items.find(x => x.id === (it.kit || {})[key]); return c ? { id: c.id, title: it.title + " — " + c.title, html: tidyKit(fs.readFileSync(path.join(DIR, c.id + ".html"), "utf8")) } : null; }
      const j = JSON.parse(fs.readFileSync(key === "plan" ? planFile(it.id) : docFile(it.id, key), "utf8"));
      return { id: it.id + ":" + key, title: it.title + " — " + t, html: docPage(it.title + " — " + t, j.md) };
    } catch (e) { return null; }
  }
  function get(id, owner) {
    const it = st.items.find(i => i.id === String(id)); if (!it || (!owner && it.status !== "ok")) return null;
    try {
      let html = tidyKit(fs.readFileSync(path.join(DIR, it.id + ".html"), "utf8"));
      try { const p = JSON.parse(fs.readFileSync(planFile(it.id), "utf8")); html = /<\/body>/i.test(html) ? html.replace(/<\/body>/i, planHtml(p.md) + "</body>") : html + planHtml(p.md); } catch (e) { }
      return Object.assign({}, it, { html });
    } catch (e) { return null; }
  }

  // a new model every 2 hours while the free brains have room (people's answers always come first)
  function room() {
    try { const g = (learn.aiStatus().geminiToday) || {}, people = (g.used || 0) - (g.bulk || 0), keep = Math.max((g.limit || 0) * 0.1, people * 2 + 20);
      return (g.limit && g.used + keep < g.limit && !g.restingUntil) || (learn.open && learn.open.on && learn.open.on()); } catch (e) { return false; }
  }
  let busy = false, fails = 0, restUntil = 0;
  async function tick() {
    if (busy || Date.now() < restUntil || process.env.MODELS === "0" || !room()) return;
    busy = true;
    try { await make(); fails = 0; } catch (e) { if (++fails >= 3) { restUntil = Date.now() + 4 * 3600e3; fails = 0; } console.error("Model box: couldn't make one now (" + String(e.message || e).slice(0, 80) + ")"); }
    busy = false;
  }
  // 🧪 the pages made before the browser check: one opened every 20 minutes (kit screens and liked ones first); a page
  // with script errors is fixed when a free brain has room (the owner's own version history keeps the old one)
  let repairing = false;
  async function repairOne() {
    if (repairing) return; repairing = true;
    try {
      const todo = st.items.filter(i => !i.jsChecked && i.status !== "no" && i.status !== "gone")
        .sort((a, b) => (b.parent ? 2 : 0) + (b.status === "ok" ? 1 : 0) - ((a.parent ? 2 : 0) + (a.status === "ok" ? 1 : 0)));
      const it = todo[0]; if (!it) return;
      const f = path.join(DIR, it.id + ".html"); let html; try { html = fs.readFileSync(f, "utf8"); } catch (e) { it.jsChecked = "missing"; save(); return; }
      const errs = await pageErrors(html); if (errs === null) return;
      if (!errs.length) { it.jsChecked = new Date().toISOString(); delete it.jsErrors; save(); return; }
      if (!room()) { it.jsErrors = errs; save(); return; }   // (fixed on a later turn, when a brain has room)
      const bc = await browserCheck(html, true);
      if (bc.html !== html) { const v = (it.changes || []).length + 1; try { fs.copyFileSync(f, path.join(DIR, it.id + ".v" + v + ".html")); } catch (e) { }
        fs.writeFileSync(f, bc.html); it.changes = (it.changes || []).concat([{ at: new Date().toISOString(), ask: "(Habit's browser check) " + errs.join("; ").slice(0, 300), done: "fixed the script errors", by: "check" }]).slice(-40); it.bytes = bc.html.length; }
      it.jsChecked = new Date().toISOString(); if ((bc.errors || []).length) it.jsErrors = bc.errors; else delete it.jsErrors; save();
    } catch (e) { } finally { repairing = false; }
  }
  setInterval(() => repairOne().catch(() => { }), 20 * 60000).unref();
  setTimeout(() => repairOne().catch(() => { }), 3 * 60000);
  setTimeout(() => tick().catch(() => { }), 10 * 60000);
  setInterval(() => tick().catch(() => { }), 2 * 3600e3).unref();
  function compileSketchToHtml(layoutJson) {
    let j = layoutJson;
    if (typeof j === "string") {
      try { j = JSON.parse(j); } catch (e) { j = { title: "Sketch Model", description: String(layoutJson), forms: [], buttons: [], tables: [] }; }
    }
    if (!j || typeof j !== "object") j = { title: "App Model", description: "", forms: [], buttons: [], tables: [] };
    const title = esc(j.title || j.name || "Model App");
    const desc = esc(j.description || j.summary || "");
    const forms = Array.isArray(j.forms) ? j.forms : (j.form ? [j.form] : []);
    const buttons = Array.isArray(j.buttons) ? j.buttons : (j.button ? [j.button] : [{ label: "Tap / నొక్కు", action: "alert('Tapped successfully!')" }]);
    const tables = Array.isArray(j.tables) ? j.tables : (j.table ? [j.table] : []);
    let formsHtml = "";
    forms.forEach((f, idx) => {
      const fName = esc(f.title || f.name || ("Form " + (idx + 1)));
      const fields = Array.isArray(f.fields) ? f.fields : [{ label: "Input / ఇన్‌పుట్", name: "val" + idx, type: "text" }];
      let fieldsHtml = "";
      fields.forEach(fd => {
        const lbl = esc(fd.label || fd.name || "Field");
        const name = esc(fd.name || "field_" + Math.random().toString(36).slice(2, 6));
        const type = esc(fd.type || "text");
        const val = esc(fd.value || "");
        fieldsHtml += `<div style="margin-bottom:14px"><label style="display:block;font-size:14px;font-weight:600;margin-bottom:6px;color:#1e293b">${lbl}</label><input type="${type}" name="${name}" id="input_${name}" value="${val}" style="width:100%;padding:12px;border:1px solid #cbd5e1;border-radius:10px;font-size:15px;background:#fff;color:#0f172a;box-sizing:border-box" oninput="localStorage.setItem('sketch_${name}', this.value)"></div>`;
      });
      formsHtml += `<div class="card" style="margin-bottom:20px;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:20px;box-shadow:0 4px 6px -1px rgba(0,0,0,0.05)"><h2 style="font-size:18px;font-weight:700;margin-bottom:14px;color:#0f172a">${fName}</h2><form onsubmit="event.preventDefault(); alert('Saved successfully! / సేవ్ చేయబడింది!');">${fieldsHtml}<button type="submit" class="btn" style="width:100%;margin-top:12px;padding:12px;background:#2563eb;color:#fff;border:none;border-radius:10px;font-weight:600;font-size:15px;cursor:pointer">Save / సేవ్ చేయి</button></form></div>`;
    });
    let buttonsHtml = "";
    if (buttons.length) {
      let bHtml = "";
      buttons.forEach((b, idx) => {
        const bLbl = esc(b.label || b.text || ("Button " + (idx + 1)));
        const action = esc(b.action || b.onclick || "alert('Tapped!');");
        bHtml += `<button class="btn" onclick="${action}" style="flex:1;min-width:120px;padding:12px 18px;background:#0ea5e9;color:#fff;border:none;border-radius:10px;font-weight:600;font-size:14px;cursor:pointer">${bLbl}</button>`;
      });
      buttonsHtml += `<div class="card" style="margin-bottom:20px;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:16px;box-shadow:0 4px 6px -1px rgba(0,0,0,0.05)"><div style="display:flex;flex-wrap:wrap;gap:10px">${bHtml}</div></div>`;
    }
    let tablesHtml = "";
    tables.forEach((t, idx) => {
      const tName = esc(t.title || t.name || ("Table " + (idx + 1)));
      const cols = Array.isArray(t.columns) ? t.columns : ["Item / అంశం", "Value / విలువ"];
      const rows = Array.isArray(t.rows) ? t.rows : [["Sample 1", "100"], ["Sample 2", "200"]];
      let ths = "";
      cols.forEach(c => ths += `<th style="padding:10px;border-bottom:2px solid #e2e8f0;text-align:left;color:#475569;font-weight:600">${esc(c)}</th>`);
      let trs = "";
      rows.forEach(r => {
        let tds = "";
        (Array.isArray(r) ? r : [r]).forEach(val => tds += `<td style="padding:10px;border-bottom:1px solid #f1f5f9;color:#334155">${esc(val)}</td>`);
        trs += `<tr>${tds}</tr>`;
      });
      tablesHtml += `<div class="card" style="margin-bottom:20px;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:20px;box-shadow:0 4px 6px -1px rgba(0,0,0,0.05)"><h2 style="font-size:18px;font-weight:700;margin-bottom:14px;color:#0f172a">${tName}</h2><div style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;font-size:14px"><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table></div></div>`;
    });
    const bodyContent = `
      <div class="topbar" style="display:flex;align-items:center;padding:16px;background:#1e293b;color:#fff;border-bottom:1px solid #334155">
        <div class="logo" style="font-size:20px;margin-right:10px">⚡</div>
        <div class="name" style="font-size:18px;font-weight:700">${title}</div>
      </div>
      <div class="app" style="max-width:360px;margin:0 auto;padding:16px;box-sizing:border-box">
        <div class="hero" style="background:linear-gradient(135deg, #2563eb, #1d4ed8);color:#fff;padding:24px;border-radius:20px;margin-bottom:20px;box-shadow:0 10px 15px -3px rgba(37,99,235,0.2)">
          <h1 style="font-size:22px;font-weight:800;margin:0 0 8px 0">${title}</h1>
          <p style="font-size:14px;margin:0;opacity:0.9">${desc || "Interactive model generated from sketch / స్కెచ్ నుండి తయారైన మోడల్"}</p>
        </div>
        ${formsHtml}
        ${buttonsHtml}
        ${tablesHtml}
      </div>
      <script>
        document.addEventListener('DOMContentLoaded', () => {
          document.querySelectorAll('input').forEach(inp => {
            const saved = localStorage.getItem('sketch_' + inp.name);
            if (saved !== null) inp.value = saved;
          });
        });
      </script>
    `;
    return withKit(`<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f8fafc;color:#0f172a">${bodyContent}</body></html>`, j.look || "clean minimal cards with lots of white space");
  }
  const res = { make, mark, list, get, tick, plan, kit, kitFile, change, tidyKit, asFile, docBlocks, compileSketchToHtml };
  return res;
};
module.exports.compileSketchToHtml = function(layoutJson) {
  const m = makeModels({ dataDir: ".", learn: {}, study: {}, lists: null, skillsFor: null });
  return m.compileSketchToHtml(layoutJson);
};
