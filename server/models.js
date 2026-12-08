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

module.exports = function makeModels({ dataDir, learn, study }) {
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

  const PROMPT = (look, think, lessons) => `You are Habit AI's designer. Make ONE small, WORKING model app as a single self-contained HTML page for a phone screen:
- inline CSS and JavaScript only: no outside files, no fonts or images from the internet, no network calls, no external libraries; keep data in the page (localStorage only if useful);
- it must really work when opened (buttons do things, lists add and remove, numbers calculate), with realistic sample data;
- labels in Telugu and English together (short), large enough to tap; mobile first (width 360px);
- under 25 KB; NEVER a real company or product name (no Gemini, ChatGPT, Google, Meta, WhatsApp, Copilot, Alexa, Truecaller, DigiLocker, UMANG…) anywhere: it is Habit's own design;
- it runs inside the Habit app's page runner (an Android WebView): there is NO browser speech recognition, NO microphone or camera, and the clipboard may fail. For voice, camera or sharing, SIMULATE them with a clear demo (sample words appearing word by word, a drawn sample picture, a "copied" message);
- everything fits a 360px-wide screen with no sideways scrolling: * { box-sizing: border-box }, inputs width:100% and min-width:0, rows with flex-wrap, buttons that wrap;
- do EVERY part the request asks for (each feature named in it).
Design look this time: ${look}. Way of thinking this time: ${think}.
${lessons ? "What the owner taught about earlier models (follow it):\n" + lessons + "\n" : ""}Reply with JSON only: {"title":"<2-6 words>","idea":"<one sentence: what it shows and what to learn from it>","html":"<!DOCTYPE html>..."}`;

  const BRANDS = /\b(Google Gemini|Gemini|ChatGPT|OpenAI|Meta AI|WhatsApp|Microsoft Copilot|Copilot|Google Assistant|Google Lens|Alexa|Truecaller|DigiLocker|UMANG|Replika|Character\.AI|Sarvam|Krutrim)\b/g;
  const CHECK = `You check a small model app page made for Habit AI, like a strict teacher, against the request. Problems to look for:
1) a part the REQUEST asks for is missing or doesn't work; 2) anything wider than a 360px screen (a button or input pushed off the side, no flex-wrap, inputs without width:100%/min-width:0); 3) browser speech recognition, microphone, camera or anything the Android WebView page runner doesn't have (it must be simulated instead); 4) a real company or product name; 5) a JavaScript mistake that would stop a button working; 6) labels not in Telugu and English.
If there are problems, return the WHOLE fixed page. Reply with JSON only: {"problems":["…"],"html":"<!DOCTYPE html>… (only when you fixed something)"}`;
  const pj = t => { try { return JSON.parse((String(t || "").match(/\{[\s\S]*\}/) || [""])[0]); } catch (e) { return null; } };
  function safe(html) {
    html = String(html || "").trim();
    if (!/^<!doctype html|^<html/i.test(html) || html.length < 300 || html.length > 60000) return null;
    // nothing from outside: no external scripts, styles, images, frames or network calls
    if (/<script[^>]+src=|<link[^>]+href=["']?https?:|<iframe|\b(fetch|XMLHttpRequest|WebSocket|navigator\.sendBeacon)\s*\(|src=["']https?:|url\(["']?https?:|import\s*\(/i.test(html)) return null;
    return html;
  }

  /** Makes one model: from the newest tech note that has none yet, else a design people want. */
  async function make(what) {
    const done = new Set(st.items.map(i => i.from));
    const note = study ? study.list().find(n => !done.has("note:" + n.id) && (n.forHabit || []).length) : null;
    const k = st.k++;
    const look = LOOKS[k % LOOKS.length], think = THINK[(k * 3) % THINK.length];
    let want, from;
    if (what) { want = String(what).slice(0, 300); from = "asked:" + want; }
    else if (note && k % 2 === 0) { want = "a small working demo of this idea Habit learned: " + note.forHabit[0] + " (from its study: " + note.title + ")"; from = "note:" + note.id; }
    else { const left = WANTED.filter(w => !done.has("want:" + w)); want = left.length ? left[0] : WANTED[k % WANTED.length]; from = "want:" + want; }   // (in order: other apps' features first)
    const lessons = st.notes.slice(0, 8).map(n => "• " + n).join("\n");
    const out = await learn.callClaude({ system: PROMPT(look, think, lessons), maxTokens: 9000, bulk: true, search: false, messages: [{ role: "user", content: "Make a model app: " + want }] });
    const j = pj(out.text);
    let html = j && safe(j.html);
    if (!html) throw new Error("the model page didn't come out right");
    // ✅ checked like a teacher before anyone sees it (Claude's live test, 8 Dec: a button off the screen, a part of the
    // request missing, browser voice that the app doesn't have, a real company's name): what is wrong is fixed once
    let checked = "";
    try {
      const c = await learn.callClaude({ system: CHECK, maxTokens: 9000, bulk: true, search: false,
        messages: [{ role: "user", content: "THE REQUEST: " + want + "\n\nTHE PAGE:\n" + html }] });
      const k2 = pj(c.text);
      const problems = (k2 && Array.isArray(k2.problems) ? k2.problems : []).map(x => String(x).slice(0, 200)).filter(Boolean);
      const fixed = k2 && k2.html ? safe(k2.html) : null;
      if (problems.length && fixed) { html = fixed; checked = "fixed: " + problems.slice(0, 4).join("; "); }
      else if (!problems.length) checked = "checked: all parts there";
    } catch (e) { }
    if (BRANDS.test(html.replace(/<[^>]+>/g, " "))) html = html.replace(BRANDS, "Habit");   // (never a real company's name)
    const id = crypto.randomBytes(4).toString("hex");
    fs.writeFileSync(path.join(DIR, id + ".html"), html);
    const it = { id, at: new Date().toISOString(), checked, title: String(j.title || want).replace(BRANDS, "Habit").slice(0, 80), idea: String(j.idea || "").slice(0, 300), look, think, from, by: out.model || out.via || "", status: "new", bytes: html.length };
    st.items.unshift(it); st.items = st.items.slice(0, 300); save();
    console.log("Model box: made “" + it.title + "” (" + look.split(",")[0] + ")");
    return it;
  }
  /** The owner's ✅ / ❌ with a word: the word teaches the next models. */
  function mark(id, ok, note) {
    const it = st.items.find(i => i.id === String(id)); if (!it) return { status: 404, error: "Not found." };
    it.status = ok ? "ok" : "no"; it.ownerNote = String(note || "").slice(0, 300); it.markedAt = new Date().toISOString();
    if (it.ownerNote) st.notes = [(ok ? "liked “" : "didn't like “") + it.title + "”: " + it.ownerNote].concat(st.notes).slice(0, 30);
    save(); return { ok: true };
  }
  function list(owner) { return st.items.filter(i => owner ? i.status !== "gone" : i.status === "ok").slice(0, 120); }
  function get(id, owner) {
    const it = st.items.find(i => i.id === String(id)); if (!it || (!owner && it.status !== "ok")) return null;
    try { return Object.assign({}, it, { html: fs.readFileSync(path.join(DIR, it.id + ".html"), "utf8") }); } catch (e) { return null; }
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
  setTimeout(() => tick().catch(() => { }), 10 * 60000);
  setInterval(() => tick().catch(() => { }), 2 * 3600e3).unref();
  return { make, mark, list, get, tick };
};
