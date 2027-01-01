// 🗂 OFFICE DESK (31 Dec, the owner: "I can't read every office group every day — Habit should find the instructions in
// the office / legal / higher officers' / VROs' WhatsApp groups, keep what is pending, and give me a daily notebook").
// The phone sends ONLY the messages of the groups the person marked as office groups (from WhatsApp's notifications).
// Here: plain rules (no AI, instant, free) find instructions, who sent them and the deadline; the home PC's own brain
// (private, never leaves the house) may add a short summary later; Claude checks the list once a day only when the
// person turned "Claude check" on. Office messages carry people's names and land details: they NEVER go to the free
// cloud brains (Gemini's free tier may learn from what it gets) — this file calls no cloud brain at all.
"use strict";
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const xlsx = require("./xlsxedit.js");

const IST = 5.5 * 3600e3;
const istNow = (t = Date.now()) => new Date(t + IST);                       // read its UTC fields as India time
const dayKey = (t = Date.now()) => istNow(t).toISOString().slice(0, 10);
const istTime = (y, mo, d, h = 23, mi = 59) => Date.UTC(y, mo, d, h, mi) - IST;   // India wall time → epoch ms

// ---------- the rules ----------
const DIRECT = /రావాలి|రాగలరు|రండి|ఉండాలి|ఉండగలరు|పంపండి|పంపించండి|పంపాలి|పంపవలెను|పంపగలరు|సమర్పించ|సబ్మిట్|అప్\s?లోడ్|అప్‌లోడ్|ఇవ్వండి|ఇవ్వాలి|ఇవ్వగలరు|ఇవ్వవలెను|అందజేయ|చేయండి|చేయాలి|చేయవలెను|చేయగలరు|పూర్తి\s?చేయ|క్లియర్|డిస్పోజ్|పరిష్కరించ|తనిఖీ|విచారణ|వెరిఫై|హాజరు\s?కా|హాజరవ్వ|హాజరు\s?అవ్వ|రిపోర్ట్\s?చేయ|నివేదిక|రిపోర్ట్|ప్రొఫార్మా|ఫార్మాట్|వివరాలు|జాబితా|లిస్ట్|ఎంట్రీ|నమోదు|అప్డేట్|అప్‌డేట్|పెండింగ్|పెండెన్సీ|\b(submit|send|furnish|forward|upload|update|report|attend|ensure|comply|compliance|clear|dispose|verify|enquir\w*|inspect\w*|prepare|proforma|format|details|list|pending|pendency|entry|enter)\b/i;
const MEETING = /సమావేశం|సమావేశానికి|మీటింగ్|వీడియో\s?కాన్ఫరెన్స్|గూగుల్\s?మీట్|జూమ్|హాజరు|\b(meeting|vc|video conference|google meet|zoom|webex|attend)\b/i;
const REPORT = /రిపోర్ట్|నివేదిక|వివరాలు|ప్రొఫార్మా|ఫార్మాట్|జాబితా|లిస్ట్|స్టేట్‌మెంట్|స్టేట్మెంట్|\b(report|details|proforma|format|statement|list|data|information|info)\b/i;
const URGENT = /అర్జెంట్|అత్యవసర|తక్షణ|వెంటనే|ఇప్పుడే|\b(urgent|immediately|immediate|top priority|most urgent|asap|without fail)\b/i;
const ADDRESSED = /అందరూ|అందరు|అన్ని\s?మండల|తహసీల్దార్లు|తహశీల్దార్లు|ఎమ్మార్వోలు|వీఆర్వోలు|వి\.?ఆర్\.?ఓ|ఆర్‌ఐ|ఆర్ఐలు|డిప్యూటీ\s?తహసీల్దార్|\b(all (the )?(tahsildars?|mros?|vros?|ris?|dts?|officers|concerned)|concerned|tahsildars?|mros?|vros?)\b/i;
const FILE_HINT = /📎|📄|\.xlsx?\b|\.pdf\b|\.docx?\b|జతపరచ|జత\s?చేసిన|అటాచ్|\b(attached|enclosed|annexure|pfa|herewith)\b/i;
const GREETING = /^(\W|\s)*(good\s?(morning|night|evening|afternoon)|gm|gn|శుభోదయం|శుభ\s?రాత్రి|శుభ\s?సాయంత్రం|happy|హ్యాపీ|శుభాకాంక్షలు|congrat\w*|అభినందనలు|birthday|పుట్టినరోజు|ok\s?sir|ok|okay|noted|yes\s?sir|sir|సార్|ధన్యవాదాలు|thank\s?you|thanks|tq|done|సరే|అలాగే)(\W|\s)*$/i;
const WISHES = /happy new year|నూతన\s?సంవత్సర|శుభాకాంక్షలు|birthday|పుట్టినరోజు|condolence|సంతాపం|rip\b|ఓం శాంతి|jai|జై\s/i;
const DONE_WORDS = /పంపాను|పంపించాను|పంపడమైనది|సమర్పించాను|అప్‌?లోడ్\s?చేశాను|పూర్తి\s?చేశాను|పూర్తైంది|పూర్తయింది|చేశాను|చేసాను|\b(sent|submitted|uploaded|done|completed|furnished|forwarded)\b/i;

/** How sure the rules are that this message is an instruction (0 = no), its kind, urgency and deadline. */
function judge(text, at = Date.now()) {
  const t = String(text || "").replace(/\s+/g, " ").trim();
  if (t.length < 12 || GREETING.test(t)) return { score: 0 };
  let s = 0;
  if (DIRECT.test(t)) s += 2;
  const due = dueOf(t, at);
  if (due) s += DIRECT.test(t) || ADDRESSED.test(t) ? 2 : 1;
  if (ADDRESSED.test(t)) s += 1;
  const urgent = URGENT.test(t); if (urgent) s += 1;
  if (FILE_HINT.test(t)) s += 1;
  if (WISHES.test(t) && !DIRECT.test(t)) s -= 3;
  if (/^(fwd|forwarded)\b/i.test(t) && !DIRECT.test(t)) s -= 1;
  const kind = MEETING.test(t) ? "meeting" : REPORT.test(t) ? "report" : "work";
  return { score: Math.max(0, s), kind, urgent, due };
}

const TIME = /(?:(ఉదయం|ఉ\.|మధ్యాహ్నం|మ\.|సాయంత్రం|సా\.|రాత్రి|రా\.)\s*)?(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.?|p\.m\.?|గంటల(?:కు|లోపు|లోగా)?|గం\.?)?/i;
/** A deadline in the message, as { at (epoch ms), day ("YYYY-MM-DD"), time ("17:00" or "") }, or null. */
function dueOf(text, at = Date.now()) {
  const t = String(text || "");
  const now = istNow(at);
  let y = now.getUTCFullYear(), mo = now.getUTCMonth(), d = now.getUTCDate(), found = false;
  const m = t.match(/\b(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})\b/);
  if (m) {
    const dd = +m[1], mm = +m[2] - 1, yy = +m[3] < 100 ? 2000 + +m[3] : +m[3];
    if (dd >= 1 && dd <= 31 && mm >= 0 && mm <= 11 && yy >= 2020 && yy <= 2100) { y = yy; mo = mm; d = dd; found = true; }
  } else if (/ఎల్లుండి|day after tomorrow/i.test(t)) { d += 2; found = true; }
  else if (/రేపు|రేపటి|\btomorrow\b|\btmrw\b/i.test(t)) { d += 1; found = true; }
  else if (/ఈ\s?రోజు|ఈరోజే|ఇవాళ|నేడు|\btoday\b|\btoday'?s\b|\btonight\b/i.test(t)) { found = true; }
  // "within 2 hours" / "గంటలోగా"
  const hrs = t.match(/(\d{1,2})\s*(?:hours?|hrs?|గంటల(?:లోపు|లోగా|్లో)|గంటల్లో)/i) || (/గంటలోగా|గంటలోపు|గంట\s?లో|within an hour|in an hour/i.test(t) ? [0, "1"] : null);
  // (not "రేపు సాయంత్రం 5 గంటలలోపు": a day or a part of the day before the number makes it a clock time)
  const clock = found || (hrs && hrs.index != null && /(ఉదయం|ఉ\.|మధ్యాహ్నం|మ\.|సాయంత్రం|సా\.|రాత్రి|రా\.)\s*$/.test(t.slice(0, hrs.index)));
  if (hrs && !clock && /within|లోపు|లోగా|లో|in\s/i.test(t)) { const e = at + Math.min(12, +hrs[1] || 1) * 3600e3; return { at: e, day: dayKey(e), time: istNow(e).toISOString().slice(11, 16), soft: false }; }
  // a time of day: only when it reads like a deadline (a word for time, am/pm, or "by/before/లోపు")
  let hh = 23, mi = 59, timed = false;
  const tm = [...t.matchAll(new RegExp(TIME.source, "gi"))].find(x => x[1] || x[4]);
  if (tm) {
    let h = +tm[2]; const mins = +(tm[3] || 0); const part = String(tm[1] || "").toLowerCase(); const ap = String(tm[4] || "").toLowerCase();
    if (h <= 23 && mins <= 59) {
      if (/^p/.test(ap) || /మధ్యాహ్నం|మ\.|సాయంత్రం|సా\.|రాత్రి|రా\./.test(part)) { if (h < 12) h += 12; }
      else if (/^a/.test(ap) && h === 12) h = 0;
      else if (!ap && !part && h >= 1 && h <= 7) h += 12;               // "5 గంటలకు" in an office means 5 pm
      hh = h; mi = mins; timed = true;
    }
  }
  if (!found && !timed) return null;
  const e = istTime(y, mo, d, hh, mi);
  return { at: e, day: dayKey(e), time: timed ? String(hh).padStart(2, "0") + ":" + String(mi).padStart(2, "0") : "", soft: !found };
}

/** A short line for the list: the first sentence, cut to ~140 letters. */
function shortOf(text) {
  const t = String(text || "").replace(/\s+/g, " ").trim();
  const first = t.split(/(?<=[.!?।])\s|\n/)[0] || t;
  return (first.length > 20 ? first : t).slice(0, 140) + ((first.length > 20 ? first : t).length > 140 ? "…" : "");
}

// ---------- 🔗 linking messages to each other (1 Jan, the owner: "the messages must all be interlinked") ----------
// A reminder ("still not received", "గుర్తు చేస్తున్నాం"), the same order in other words, a forward with a line added,
// a clarification in the same group — each is joined to the instruction it belongs to (its THREAD) instead of becoming
// a new task; a reminder makes the task urgent and its new deadline wins when it is sooner. All by code, no AI.
const REMIND = /రిమైండర్|గుర్తు\s?చేస్తున్న|మళ్ళీ\s?(కోరుతున్న|గుర్తు)|ఇంకా\s?(పంపలేదు|పంపించలేదు|రాలేదు|అందలేదు|సమర్పించలేదు)|ఇప్పటికీ|రెండోసారి|చివరి\s?అవకాశం|\b(reminder|remind(ed|ing)?|once again|still (not|awaited|pending)|yet to (be )?(send|sent|submit|received)|not (yet )?(been )?received|awaited|follow.?up|pending from|at the earliest|last chance|final reminder)\b/i;
const STOPW = new Set("the and for with from this that are was were has have will shall may all any not you your our sir pls please kindly request requested immediately today tomorrow also which who what when their them they been being into upon only very must should would could about above after before".split(" "));
const TE_STOP = /^(మరియు|లేదా|కూడా|అందరు|అందరూ|దయచేసి|వెంటనే|ఈరోజు|రేపు|గారు|గారికి|సార్|లోపు|లోగా|గురించి|వివరాలు|పంపండి|పంపగలరు|చేయండి|ఉంది|ఉన్నాయి|కోసం|ద్వారా)$/;
function toksOf(text) {
  const out = new Set();
  for (let w of String(text || "").toLowerCase().replace(/[^\p{L}\p{M}\p{N}\/\-]+/gu, " ").split(/\s+/)) {
    w = w.replace(/^[-\/]+|[-\/]+$/g, ""); if (!w) continue;
    if (/^\d+$/.test(w) && w.length < 3) continue;
    if (/[\u0C00-\u0C7F]/.test(w)) { w = w.replace(/(లో|కి|కు|ను|ని|తో|పై|గా|లోని|ల)$/, ""); if (w.length < 3 || TE_STOP.test(w)) continue; }
    else if (w.length < 3 || STOPW.has(w)) continue;
    out.add(w);
  }
  return out;
}
// the numbers that name a matter: Rc/Lr/G.O./W.P. numbers, survey numbers
const REFS = /\b(?:rc|roc|lr|ref|file|g\.?\s?o\.?\s?(?:ms|rt)?|w\.?\s?p|sy\.?|s\.?|survey)\.?\s*(?:no\.?)?\s*[:.]?\s*(\d[\w\/\-().]{1,24})/gi;
const refsOf = text => new Set([...String(text || "").matchAll(REFS)].map(m => m[1].toLowerCase().replace(/[().]+$/, "")));
function simOf(a, b) {
  const A = toksOf(a), B = toksOf(b); if (!A.size || !B.size) return 0;
  let inter = 0; for (const w of A) if (B.has(w)) inter++;
  let s = inter / Math.min(A.size, B.size) * 0.7 + inter / (A.size + B.size - inter) * 0.3;
  const ra = refsOf(a), rb = refsOf(b); for (const r of ra) if (rb.has(r)) { s += 0.35; break; }
  return Math.min(1, s);
}

module.exports = function makeDesk({ DATA_DIR, h, homeRelay = null, ownBrain = null }) {
  const DIR = path.join(DATA_DIR, "desk");
  fs.mkdirSync(DIR, { recursive: true });
  const who = req => { const d = String((req && req.headers && req.headers["x-device"]) || ""); return d.length >= 8 ? crypto.createHash("sha256").update("desk|" + d).digest("hex").slice(0, 24) : ""; };
  const file = id => path.join(DIR, id + ".json");
  const cache = {};
  function load(id) {
    if (cache[id]) return cache[id];
    let d = null; try { d = JSON.parse(fs.readFileSync(file(id), "utf8")); } catch (e) { }
    d = d || {}; d.msgs = d.msgs || []; d.tasks = d.tasks || []; d.pend = d.pend || {}; d.groups = d.groups || {}; d.check = !!d.check;
    return (cache[id] = d);
  }
  function save(id) {
    const d = cache[id]; if (!d) return;
    const old = Date.now() - 30 * 86400e3;                     // the messages themselves are kept 30 days only
    d.msgs = d.msgs.filter(m => m.at > old).slice(-800);
    d.tasks = d.tasks.filter(t => t.status === "open" || t.at > Date.now() - 60 * 86400e3).slice(-600);
    fs.writeFileSync(file(id) + ".part", JSON.stringify(d)); fs.renameSync(file(id) + ".part", file(id));
  }
  const str = (v, n) => String(v == null ? "" : v).trim().slice(0, n);
  // 📊 the desk's own watch (1 Jan, the owner: "the monitoring must be complete too"): per day — messages seen, tasks
  // found, joined to a thread, reminders, the person's "not an instruction" (a wrong find), added by hand (a miss), done
  function stat(d, k, n = 1) { d.stats = d.stats || {}; const day = dayKey(); const x = d.stats[day] = d.stats[day] || {}; x[k] = (x[k] || 0) + n;
    const keep = Object.keys(d.stats).sort().slice(-45); if (keep.length < Object.keys(d.stats).length) d.stats = Object.fromEntries(keep.map(k2 => [k2, d.stats[k2]])); }
  const newId = () => crypto.randomBytes(5).toString("hex");

  /** One message from a marked office group. Returns the task it made (or null). */
  function take(id, m) {
    const d = load(id);
    const text = str(m.text, 4000), chat = str(m.chat, 120), sender = str(m.sender, 80), at = Math.min(Date.now(), Number(m.at) || Date.now());
    if (!text || !chat) return null;
    const sig = crypto.createHash("sha1").update(chat + "|" + sender + "|" + text).digest("hex").slice(0, 16);
    if (d.msgs.some(x => x.sig === sig)) return null;          // the same notification seen again
    const kind = (d.groups[chat] && d.groups[chat].kind) || "office";
    const msg = { sig, chat, sender, text, at, kind };
    d.msgs.push(msg); stat(d, "msgs");
    // a VRO answering "sent / done" to an open request from us: noted on that task (part 3 builds on this)
    if (kind === "vro" && (DONE_WORDS.test(text) || /^(📄|📎|📷)|\.(xlsx?|pdf|docx?)\b/i.test(text)) && text.length < 300) {
      const t = [...d.tasks].reverse().find(x => x.status === "open" && x.ask && x.ask.chat === chat);
      if (t) { t.replies = t.replies || {}; t.replies[sender] = { at, text: text.slice(0, 200) }; }
    }
    const j = judge(text, at);
    let task = null;
    // the same instruction forwarded into a second group: one task, both groups named
    const same = d.tasks.find(x => x.full === text && at - x.at < 7 * 86400e3);
    if (same) { if (!same.chats.includes(chat)) same.chats.push(chat); save(id); return same; }
    const need = kind === "higher" || kind === "legal" ? 2 : 3;   // the higher officers' and legal groups: almost every message matters
    // 🔗 joined to the instruction it belongs to
    const remind = REMIND.test(text);
    if (text.length >= 12 && !GREETING.test(text)) {
      let best = null, bs = 0;
      for (const x of d.tasks) { if (x.status !== "open" && !remind) continue; if (at - x.at > 21 * 86400e3 || x.notTask) continue;
        const s2 = simOf(text, x.full + " " + (x.thread || []).map(m => m.text).join(" ")); if (s2 > bs) { bs = s2; best = x; } }
      const sameChatSoon = best && best.chats.includes(chat) && at - best.at < 3 * 86400e3;
      if (best && ((remind && bs >= 0.2) || bs >= 0.55 || (bs >= 0.35 && sameChatSoon && (j.score >= 1 || /\?/.test(text))))) {
        best.thread = best.thread || [];
        best.thread.push({ at, chat, from: sender, text: text.slice(0, 600), kind: remind ? "reminder" : j.score >= need ? "again" : "talk" });
        best.thread = best.thread.slice(-20);
        if (!best.chats.includes(chat)) best.chats.push(chat);
        if (remind) { best.reminded = (best.reminded || 0) + 1; best.urgent = true; if (best.status !== "open") { best.status = "open"; best.reopened = at; } stat(d, "reminders"); }
        if ((remind || j.score >= need) && j.due && (!best.due || best.due.soft || j.due.at < best.due.at)) best.due = j.due;
        stat(d, "linked"); save(id);
        return remind || j.score >= need ? best : null;
      }
    }
    if (j.score >= need) {
      task = { id: newId(), at, chat, chats: [chat], from: sender, what: shortOf(text), full: text, kind: j.kind, urgent: !!j.urgent,
        due: j.due || null, status: "open", note: "", by: "rules", score: j.score };
      d.tasks.push(task); stat(d, "tasks");
    }
    save(id);
    return task;
  }

  // 💬 the answer this instruction needs, and WHERE it goes (1 Jan, the owner: "say which reply goes to which chat box"):
  // back to the group it came from, to the officer who gave it; by status — we'll send by …, in progress, sent, delayed
  function replyFor(d, t) {
    if (!t || t.by === "me" || !t.chat) return null;
    const gk = (d.groups[t.chat] && d.groups[t.chat].kind) || "office";
    if (gk === "vro" && !/tahsil|తహసీల్|rdo|collector|కలెక్టర్|jc|జేసీ|dro|ఆర్డీవో/i.test(t.from)) return null;   // our own VRO group: we ask there (askDraft)
    const what = (t.pcWhat || t.what).replace(/[.।]+$/, "").slice(0, 120);
    const sorry = t.reminded ? "క్షమించండి సార్, " : "సార్, ";
    let text;
    if (t.status === "done") text = `సార్, ${what} — పంపడమైనది. 🙏`;
    else if (t.status === "cant") text = `${sorry}${what} — ${t.note ? t.note.replace(/[.।]+$/, "") + " వల్ల" : "కొన్ని కారణాల వల్ల"} ఆలస్యం అవుతోంది. త్వరలో పంపుతాము.`;
    else if (t.kind === "meeting") text = `సార్, ${dueWords(t.due)} సమావేశానికి హాజరవుతాము. 🙏`;
    else if (t.wip) text = `${sorry}${what} పని జరుగుతోంది; ${dueWords(t.due)}లోపు పంపుతాము.`;
    else text = `${sorry}${what} — ${dueWords(t.due)}లోపు పంపుతాము.`;
    const must = gk === "higher" || gk === "legal" || t.urgent || t.reminded > 0;
    return { chat: t.chat, to: t.from, text, must, why: t.reminded ? "they reminded " + t.reminded + " time(s)" : gk === "higher" || gk === "legal" ? "a higher officer / legal group" : "" };
  }
  function replyDraft(id, b) { const d = load(id); const t = d.tasks.find(x => x.id === str(b.id, 20)); if (!t) throw Object.assign(new Error("That task is not here any more."), { user: true });
    const r = replyFor(d, t); if (!r) throw Object.assign(new Error("This one needs no reply in a group."), { user: true }); return r; }
  function replied(id, b) { const d = load(id); const t = d.tasks.find(x => x.id === str(b.id, 20)); if (!t) throw Object.assign(new Error("That task is not here any more."), { user: true });
    t.replied = { at: Date.now(), chat: str(b.chat, 120), text: str(b.text, 800) }; stat(d, "replied"); save(id); return t; }

  /** The daily notebook: what is late, due today, coming, without a date; the pendency counts; a short spoken line. */
  function notebook(id) {
    const d = load(id), now = Date.now(), today = dayKey(now);
    const open = d.tasks.filter(t => t.status === "open" && !t.notTask).map(t => Object.assign({}, t, t.ask ? { waiting: waitingFor(d, t) } : {}, { reply: replyFor(d, t) }));
    const late = open.filter(t => t.due && t.due.at < now).sort((a, b) => a.due.at - b.due.at);
    const todayL = open.filter(t => t.due && t.due.at >= now && t.due.day === today).sort((a, b) => a.due.at - b.due.at);
    const soon = open.filter(t => t.due && t.due.day > today).sort((a, b) => a.due.at - b.due.at);
    const nodate = open.filter(t => !t.due).sort((a, b) => (b.urgent - a.urgent) || (b.at - a.at));
    const doneToday = d.tasks.filter(t => t.status !== "open" && t.doneAt && dayKey(t.doneAt) === today);
    const pend = Object.entries(d.pend).map(([name, p]) => {
      const days = Object.keys(p.byDay || {}).sort(); const last = days[days.length - 1], prev = days[days.length - 2];
      return { name, count: last ? p.byDay[last] : null, day: last || "", change: last && prev ? p.byDay[last] - p.byDay[prev] : null, note: p.note || "" };
    });
    const parts = [];
    if (late.length) parts.push(`గడువు దాటినవి ${late.length}`);
    if (todayL.length) parts.push(`ఈరోజు గడువు ${todayL.length}`);
    if (soon.length) parts.push(`రాబోయేవి ${soon.length}`);
    if (nodate.length) parts.push(`తేదీ లేనివి ${nodate.length}`);
    const pendTxt = pend.filter(p => p.count != null).map(p => `${p.name} ${p.count}`).join(", ");
    const say = (parts.length ? "ఆఫీస్ పనులు: " + parts.join(", ") + "." : "ఆఫీస్ ఆదేశాలు ఏవీ పెండింగ్ లేవు.") + (pendTxt ? " పెండెన్సీ: " + pendTxt + "." : "");
    // 🤔 maybe instructions: office messages the rules weren't sure of (one tap makes them a task) — so nothing slips by
    const since = now - 2 * 86400e3;
    const maybe = d.msgs.filter(m => m.at > since && !m.promoted && !m.dropped && !d.tasks.some(t => t.full === m.text || (t.thread || []).some(x => x.text === m.text.slice(0, 600))))
      .map(m => ({ sig: m.sig, chat: m.chat, from: m.sender, text: m.text.slice(0, 240), at: m.at, score: judge(m.text, m.at).score })).filter(m => m.score >= 1).sort((a, b) => b.score - a.score || b.at - a.at).slice(0, 6);
    const mustReply = open.filter(t => t.reply && t.reply.must && !t.replied).length;
    if (mustReply) parts.push(`జవాబు ఇవ్వాల్సినవి ${mustReply}`);
    const say2 = (parts.length ? "ఆఫీస్ పనులు: " + parts.join(", ") + "." : say.split(".")[0] + ".") + (pendTxt ? " పెండెన్సీ: " + pendTxt + "." : "");
    return { today, late, today_: todayL, soon, nodate, doneToday, pend, groups: d.groups, check: d.check, say: say2, open: open.length, maybe, mustReply, health: health(d) };
  }
  /** The desk's own watch, last 7 days: found, wrong (marked "not an instruction"), missed (added by hand / promoted), joined, reminders, done, late now. */
  function health(d) {
    const days = Object.keys(d.stats || {}).sort().slice(-7), sum = k => days.reduce((n, x) => n + ((d.stats[x] || {})[k] || 0), 0);
    const found = sum("tasks"), wrong = sum("notTask"), missed = sum("added") + sum("promoted");
    return { days: days.length, msgs: sum("msgs"), found, wrong, missed, linked: sum("linked"), reminders: sum("reminders"), done: sum("done"), replied: sum("replied"),
      right: found ? Math.round(100 * (found - wrong) / found) : null, caught: found + missed ? Math.round(100 * (found - wrong) / Math.max(1, found - wrong + missed)) : null,
      late: d.tasks.filter(t => t.status === "open" && !t.notTask && t.due && t.due.at < Date.now()).length };
  }
  function promote(id, b) { const d = load(id); const m = d.msgs.find(x => x.sig === str(b.sig, 20)); if (!m) throw Object.assign(new Error("That message is not here any more."), { user: true });
    if (b.drop) { m.dropped = true; save(id); return null; }
    m.promoted = true; const j = judge(m.text, m.at);
    const t = { id: newId(), at: m.at, chat: m.chat, chats: [m.chat], from: m.sender, what: shortOf(m.text), full: m.text, kind: j.kind || "work", urgent: !!j.urgent, due: j.due || null, status: "open", note: "", by: "person", score: j.score };
    d.tasks.push(t); stat(d, "promoted"); save(id); return t; }

  function setTask(id, b) {
    const d = load(id); const t = d.tasks.find(x => x.id === str(b.id, 20));
    if (!t) throw Object.assign(new Error("That task is not here any more."), { user: true });
    if (["open", "done", "cant", "wip"].includes(b.status)) { if (b.status === "done" && t.status !== "done") stat(d, "done"); t.status = b.status === "wip" ? "open" : b.status; t.wip = b.status === "wip"; t.doneAt = t.status === "open" ? 0 : Date.now(); }
    if (b.note != null) t.note = str(b.note, 500);
    if (b.notTask != null) { if (!!b.notTask && !t.notTask) stat(d, "notTask"); t.notTask = !!b.notTask; }
    if (b.due === "") t.due = null; else if (b.due) { const x = dueOf(String(b.due)); if (x) t.due = x; }
    save(id); return t;
  }
  /** The person adds a task by hand (or by voice): "రేపు 11 గంటలకు RDO మీటింగ్". */
  function addTask(id, b) {
    const d = load(id), text = str(b.text, 1000);
    if (text.length < 3) throw Object.assign(new Error("Write the work."), { user: true });
    const j = judge(text);
    const t = { id: newId(), at: Date.now(), chat: "", chats: [], from: "నేను", what: shortOf(text), full: text, kind: j.kind || "work", urgent: !!j.urgent, due: dueOf(text), status: "open", note: "", by: "me", score: 9 };
    d.tasks.push(t); stat(d, "added"); save(id); return t;
  }
  /** A pendency count for today: { name: "మీసేవ", count: 14 }. */
  function setPend(id, b) {
    const d = load(id), name = str(b.name, 40), n = Number(b.count);
    if (!name) throw Object.assign(new Error("Write the name."), { user: true });
    if (b.remove) { delete d.pend[name]; save(id); return null; }
    if (!Number.isFinite(n) || n < 0 || n > 1e6) throw Object.assign(new Error("Write the number."), { user: true });
    const p = d.pend[name] = d.pend[name] || { byDay: {} };
    p.byDay[dayKey()] = Math.round(n); if (b.note != null) p.note = str(b.note, 200);
    const keep = Object.keys(p.byDay).sort().slice(-60); p.byDay = Object.fromEntries(keep.map(k => [k, p.byDay[k]]));
    save(id); return p;
  }
  /** Which chats are office groups, and what kind: office / higher / legal / vro / other. Sent by the phone. */
  function setGroups(id, b) {
    const d = load(id); const g = {};
    for (const x of (Array.isArray(b.groups) ? b.groups : []).slice(0, 40)) {
      const name = str(x && x.name, 120); if (!name) continue;
      g[name] = { kind: ["office", "higher", "legal", "vro", "other"].includes(x.kind) ? x.kind : "office" };
    }
    d.groups = g; if (b.check != null) d.check = !!b.check; save(id); return { groups: d.groups, check: d.check };
  }
  function wipe(id) { delete cache[id]; try { fs.unlinkSync(file(id)); } catch (e) { } try { for (const f of fs.readdirSync(XDIR)) if (f.startsWith(id + "-")) fs.unlinkSync(path.join(XDIR, f)); } catch (e) { } }

  // ---------- 📣 asking the VROs for a report, and who has sent it (part 3) ----------
  /** The people who wrote in that group in the last 30 days (its members, as far as Habit can see). */
  function membersOf(d, chat) { return [...new Set(d.msgs.filter(m => m.chat === chat && m.at > Date.now() - 30 * 86400e3).map(m => m.sender))].filter(x => x && !/^(you|మీరు)$/i.test(x)); }
  // (the officers who GIVE instructions in that group — whose messages became tasks — are not asked)
  function waitingFor(d, t) { const got = Object.keys(t.replies || {}); const givers = new Set(d.tasks.filter(x => x.chats.includes(t.ask.chat)).map(x => x.from));
    return membersOf(d, t.ask.chat).filter(x => !got.includes(x) && x !== t.from && !givers.has(x)); }
  const dueWords = due => { if (!due) return "వెంటనే"; const today = dayKey(), tom = dayKey(Date.now() + 86400e3);
    const day = due.day === today ? "ఈరోజు" : due.day === tom ? "రేపు" : due.day.slice(8) + "-" + due.day.slice(5, 7) + " తేదీ";
    if (!due.time) return day; const [hh, mm] = due.time.split(":").map(Number);
    const part = hh < 12 ? "ఉదయం" : hh < 16 ? "మధ్యాహ్నం" : hh < 20 ? "సాయంత్రం" : "రాత్రి";
    return `${day} ${part} ${((hh + 11) % 12) + 1}${mm ? ":" + String(mm).padStart(2, "0") : ""} గంటల`; };
  /** A message for the VRO group, written by code (no AI): the request, or a reminder naming who hasn't sent it. */
  function askDraft(id, b) {
    const d = load(id); const t = d.tasks.find(x => x.id === str(b.id, 20));
    if (!t) throw Object.assign(new Error("That task is not here any more."), { user: true });
    const chat = str(b.chat, 120) || (t.ask && t.ask.chat) || Object.keys(d.groups).find(g => d.groups[g].kind === "vro") || "";
    const what = (t.pcWhat || t.what).replace(/[.।]+$/, "");
    if (b.remind && t.ask) {
      const w = waitingFor(d, t);
      return { chat, text: (w.length ? `ఇంకా పంపనివారు: ${w.join(", ")}. ` : "") + `${what} — దయచేసి ${dueWords(t.due)}లోపు తప్పకుండా పంపండి.`, waiting: w };
    }
    return { chat, text: `VRO లు అందరికీ: ${what}. దయచేసి ${dueWords(t.due)}లోపు పంపండి. పంపిన వెంటనే ఈ గ్రూపులో "పంపాను" అని రాయండి.`, members: membersOf(d, chat) };
  }
  function asked(id, b) {
    const d = load(id); const t = d.tasks.find(x => x.id === str(b.id, 20));
    if (!t) throw Object.assign(new Error("That task is not here any more."), { user: true });
    const chat = str(b.chat, 120); if (!chat) throw Object.assign(new Error("Choose the group."), { user: true });
    if (!t.ask || t.ask.chat !== chat) t.replies = {};
    t.ask = { chat, at: Date.now(), text: str(b.text, 1500), times: ((t.ask && t.ask.chat === chat && t.ask.times) || 0) + 1 };
    save(id); return Object.assign({}, t, { waiting: waitingFor(d, t) });
  }

  // ---------- 📊 their Excel file, with our remarks in it (part 2) ----------
  const XDIR = path.join(DIR, "x"); fs.mkdirSync(XDIR, { recursive: true });
  const xfile = (id, fid) => path.join(XDIR, id + "-" + String(fid).replace(/[^a-f0-9]/g, "") + ".xlsx");
  function xclean() { for (const f of fs.readdirSync(XDIR)) { try { const p = path.join(XDIR, f); if (Date.now() - fs.statSync(p).mtimeMs > 7 * 86400e3) fs.unlinkSync(p); } catch (e) { } } }
  async function xlsxOpen(id, b) {
    const d = load(id); d.xlsx = d.xlsx || {};
    let fid = str(b.fid, 20);
    if (b.data) {
      const buf = Buffer.from(String(b.data), "base64");
      if (buf.length < 100) throw Object.assign(new Error("The file is empty."), { user: true });
      if (buf.length > 10e6) throw Object.assign(new Error("The file is bigger than 10 MB."), { user: true });
      xclean(); fid = newId(); fs.writeFileSync(xfile(id, fid), buf);
      d.xlsx[fid] = { name: str(b.name, 120).replace(/[\\/:*?"<>|]/g, "_") || "file.xlsx", at: Date.now(), task: str(b.task, 20) };
      for (const k of Object.keys(d.xlsx)) if (Date.now() - d.xlsx[k].at > 7 * 86400e3) delete d.xlsx[k];
      save(id);
    }
    if (!fid || !d.xlsx[fid] || !fs.existsSync(xfile(id, fid))) throw Object.assign(new Error("Open the file again."), { user: true });
    const info = await xlsx.read(fs.readFileSync(xfile(id, fid)), Number.isInteger(b.sheet) ? b.sheet : -1);
    return Object.assign({ fid, name: d.xlsx[fid].name }, info);
  }
  async function xlsxSay(id, b) {
    const info = await xlsxOpen(id, { fid: b.fid, sheet: b.sheet });
    return { remarks: xlsx.said(str(b.text, 3000), info.rows) };
  }
  async function xlsxSave(id, b) {
    const d = load(id), fid = str(b.fid, 20), meta = (d.xlsx || {})[fid];
    if (!meta || !fs.existsSync(xfile(id, fid))) throw Object.assign(new Error("Open the file again."), { user: true });
    const remarks = {}; for (const [k, v] of Object.entries(b.remarks || {}).slice(0, 5000)) remarks[k] = str(v, 1000);
    const out = await xlsx.apply(fs.readFileSync(xfile(id, fid)), { sheet: Number(b.sheet), col: Number(b.col), header: str(b.header, 120), headerRow: Number(b.headerRow) || 0, remarks });
    fs.writeFileSync(xfile(id, fid), out.buf);          // the next change goes on top of this one
    const t = meta.task && d.tasks.find(x => x.id === meta.task);
    if (t) { t.note = ("📊 " + meta.name + " లో remarks రాశాను. " + (t.note || "")).slice(0, 500); save(id); }
    const name = meta.name.replace(/\.xlsx$/i, "") + " - remarks.xlsx";
    return { name, data: out.buf.toString("base64"), written: out.written };
  }

  // ---------- 🏠 the home PC's brain: a short Telugu summary and a second opinion, in the background ----------
  // (private: the PC is in the owner's house. Slow on today's card, so one task at a time and nobody waits for it.)
  let busy = false;
  async function refineOne() {
    if (busy || !homeRelay || !ownBrain || !homeRelay.alive || !homeRelay.alive()) return;
    let ready = false; try { ready = await ownBrain.homeReady(); } catch (e) { }
    if (!ready) return;
    for (const f of fs.readdirSync(DIR).filter(x => x.endsWith(".json"))) {
      const id = f.slice(0, -5), d = load(id);
      const t = d.tasks.find(x => x.status === "open" && x.by === "rules" && !x.pc && Date.now() - x.at < 3 * 86400e3);
      if (!t) continue;
      busy = true;
      try {
        const r = await fetch(homeRelay.url + "/api/chat", { method: "POST", signal: AbortSignal.timeout(280000), body: JSON.stringify({
          model: ownBrain.homeModel(), stream: false, keep_alive: "30m",
          format: { type: "object", properties: { instruction: { type: "boolean" }, what: { type: "string" } }, required: ["instruction", "what"] },
          messages: [{ role: "system", content: "You read one message from a government revenue office WhatsApp group. instruction = true if it asks officers to DO something (send a report, attend a meeting, finish work, give details). what = that work in ONE short Telugu sentence (max 15 words), with the deadline if given. Answer JSON only." },
            { role: "user", content: t.full.slice(0, 1500) }] }) });
        const j = await r.json(); const o = JSON.parse(String((j.message || {}).content || "{}"));
        t.pc = { at: Date.now(), instruction: !!o.instruction };
        const w = str(o.what, 160); if (w && /[ఀ-౿]/.test(w)) t.pcWhat = w;
        if (o.instruction === false) t.doubt = true;            // shown with a "?" — the person decides, nothing is removed
        save(id);
      } catch (e) { t.pc = { at: Date.now(), failed: String(e.message || e).slice(0, 60) }; save(id); }
      finally { busy = false; }
      return;
    }
  }
  setInterval(() => refineOne().catch(() => { busy = false; }), 4 * 60e3).unref();

  // ---------- ✔ Claude's daily check (only desks whose person turned it on) ----------
  // 🔔 (1 Jan) which Habit person owns this desk (the same phone), so the desk can leave them a morning note
  function bind(id, uid) { if (!id || !uid || !fs.existsSync(file(id))) return; const d = load(id); if (d.uid !== uid) { d.uid = uid; save(id); } }
  /** The morning line of every desk that has work: [{ uid, title, text }] (today's deadlines, late work, replies to give). */
  async function mornings() {
    const out = [];
    for (const f of fs.readdirSync(DIR).filter(x => x.endsWith(".json"))) {
      const id = f.slice(0, -5), d = load(id); if (!d.uid) continue;
      // (1 Jan) the latest office sheet's pending line too (MeeSeva / online pendency), worked out by code
      let sheet = "";
      try { const k = Object.keys(d.xlsx || {}).sort((a, b) => d.xlsx[b].at - d.xlsx[a].at)[0];
        if (k && Date.now() - d.xlsx[k].at < 2 * 86400e3 && fs.existsSync(xfile(id, k))) { const r = await xlsx.read(fs.readFileSync(xfile(id, k)));
          const p = (r.dash || []).filter(x => x.startsWith("⏳")).slice(0, 2); if (p.length) sheet = "\n📊 " + d.xlsx[k].name + ": " + p.join(" · "); } } catch (e) { }
      const nb = notebook(id), late = nb.late.length, today = nb.today_.length, must = nb.mustReply || 0;
      if (!late && !today && !must && !sheet) continue;
      const bits = [today ? `ఈరోజు గడువు ${today}` : "", late ? `గడువు దాటినవి ${late}` : "", must ? `జవాబు ఇవ్వాల్సినవి ${must}` : ""].filter(Boolean);
      const first = [...nb.late, ...nb.today_][0];
      out.push({ uid: d.uid, title: "🗂 ఆఫీస్ డెస్క్: " + bits.join(" · "), text: (first ? "ముందు: " + String(first.short || first.text || first.full || "").slice(0, 160) + (first.chat ? " (" + first.chat + ")" : "") : "") + sheet });
    }
    return out;
  }
  function forCheck(days = 2) {
    const out = [];
    for (const f of fs.readdirSync(DIR).filter(x => x.endsWith(".json"))) {
      const id = f.slice(0, -5), d = load(id); if (!d.check) continue;
      const since = Date.now() - days * 86400e3;
      out.push({ desk: id, groups: d.groups, health: health(d),
        tasks: d.tasks.filter(t => t.at > since).map(t => ({ id: t.id, chat: t.chat, from: t.from, text: t.full.slice(0, 600), kind: t.kind, due: t.due && (t.due.day + " " + t.due.time).trim(), status: t.status, doubt: !!t.doubt, notTask: !!t.notTask, pcWhat: t.pcWhat || "" })),
        missed: d.msgs.filter(m => m.at > since && !d.tasks.some(t => t.full === m.text)).slice(-60).map(m => ({ chat: m.chat, from: m.sender, text: m.text.slice(0, 300), score: judge(m.text, m.at).score })) });
    }
    return out;
  }
  /** Claude's correction: { desk, id, notTask } or { desk, add: text, chat } (a missed instruction). */
  function checkFix(b) {
    const id = str(b.desk, 30); if (!fs.existsSync(file(id))) return "no such desk";
    if (b.add) { const t = addTask(id, { text: b.add }); t.by = "claude"; t.chat = str(b.chat, 120); t.chats = t.chat ? [t.chat] : []; t.from = str(b.from, 80) || t.from; save(id); return "added " + t.id; }
    const t = load(id).tasks.find(x => x.id === str(b.id, 20)); if (!t) return "no such task";
    if (b.notTask != null) t.notTask = !!b.notTask;
    if (b.due) { const x = dueOf(String(b.due)); if (x) t.due = x; }
    t.checked = Date.now(); save(id); return "ok";
  }

  // 🐾 the pet answers office questions from the desk BY CODE (office messages never go to a cloud brain):
  // "ఈరోజు ఆఫీస్ పనులు ఏమిటి", "కలెక్టర్ ఏమి అడిగారు", "మీసేవ రిపోర్ట్ ఏమైంది", "ఎవరికి జవాబు ఇవ్వాలి"
  const OFFICE_Q = /ఆఫీస్\s?(పని|పనులు|ఆదేశ)|ఆదేశాలు|పెండింగ్|పెండెన్సీ|గడువు|డెడ్‌?లైన్|కలెక్టర్|జేసీ|ఆర్డీవో|RDO|JC\b|DRO|VRO|వీఆర్వో|ఏ\s?రిపోర్ట్|రిపోర్ట్\s?ఏమైంది|మీటింగ్|సమావేశం|జవాబు\s?ఇవ్వాల|office (work|tasks|orders)|pending|deadline|collector|meeting|what did .{0,20} ask/i;
  function answer(id, q) {
    if (!id || !fs.existsSync(file(id))) return "";
    const d = load(id); if (!d.tasks.length) return "";
    const asks = OFFICE_Q.test(String(q || "")) || /ఏమైంది|ఎప్పటిలోగా|ఎవరు అడిగారు|పంపామా|what about|status of/i.test(String(q || ""));
    const nb = notebook(id), qt = toksOf(q);
    const all = [...nb.late, ...nb.today_, ...nb.soon, ...nb.nodate];
    // not an office question, unless it names an open office matter by two or more of its words
    if (!asks && !all.some(t => { const tt = toksOf(t.full); let n = 0; for (const w of qt) if (tt.has(w)) n++; return n >= 2; })) return "";
    const line = t => `• ${t.pcWhat || t.what} — ${t.from}${t.chat ? " (" + t.chat + ")" : ""}${t.due ? ", గడువు " + dueWords(t.due) : ""}${t.reminded ? ", " + t.reminded + " సార్లు గుర్తు చేశారు" : ""}${t.waiting && t.waiting.length ? ", ఇంకా పంపనివారు: " + t.waiting.join(", ") : ""}${t.reply && t.reply.must && !t.replied ? " — జవాబు \"" + t.reply.chat + "\" గ్రూపులో ఇవ్వాలి" : ""}`;
    // a question about one matter: the tasks whose words match it
    const hit = all.map(t => { const tt = toksOf(t.full + " " + t.from + " " + t.chat); let n = 0; for (const w of qt) if (tt.has(w)) n++; return [t, n]; }).filter(x => x[1] >= 2 || (x[1] >= 1 && qt.size <= 3)).sort((a, b) => b[1] - a[1]).map(x => x[0]);
    const done = d.tasks.filter(t => t.status !== "open" && Date.now() - (t.doneAt || 0) < 7 * 86400e3).map(t => [t, [...toksOf(t.full)].filter(w => qt.has(w)).length]).filter(x => x[1] >= 2).map(x => x[0]);
    if (hit.length || done.length) return "ఆఫీస్ డెస్క్ నుంచి:\n" + hit.slice(0, 6).map(line).join("\n") + (done.length ? "\n" + done.slice(0, 3).map(t => `• ${t.what} — ${t.status === "done" ? "పూర్తైంది ✓" : "చేయలేం అని గుర్తు పెట్టారు"}`).join("\n") : "");
    return nb.say + (all.length ? "\n" + all.slice(0, 8).map(line).join("\n") : "") + (nb.maybe.length ? `\n(ఇంకా ${nb.maybe.length} మెసేజ్‌లు ఆదేశాలేమో — ఆఫీస్ డెస్క్‌లో చూడండి.)` : "");
  }

  const deskHits = new Map();   // (its own count: a busy office day is many group messages)
  async function handle(req, res, url, origin) {
    const p = url.pathname;
    if (!p.startsWith("/api/desk")) return false;
    const send = (c, b) => h.send(res, c, b, origin);
    const id = who(req);
    if (!id) { send(400, { error: "Open Habit on your phone first." }); return true; }
    if (!h.allowed(id, deskHits, 400)) { send(429, { error: "Too many requests. Please wait a few minutes." }); return true; }
    try {
      if (req.method === "GET" && p === "/api/desk") return send(200, notebook(id)), true;
      if (req.method !== "POST") return send(404, { error: "Not found" }), true;
      const b = await h.readBody(req, p === "/api/desk/xlsx/open" ? 15 * 1024 * 1024 : 128 * 1024);
      if (p === "/api/desk/msg") {                       // one or many messages: { msgs: [...] } or a single one
        const list = Array.isArray(b.msgs) ? b.msgs.slice(0, 50) : [b];
        const made = list.map(m => take(id, m)).filter(Boolean);
        return send(200, { ok: true, tasks: made.map(t => ({ id: t.id, what: t.what, due: t.due, urgent: t.urgent })) }), true;
      }
      if (p === "/api/desk/task") return send(200, { task: setTask(id, b) }), true;
      if (p === "/api/desk/add") return send(200, { task: addTask(id, b) }), true;
      if (p === "/api/desk/pend") return send(200, { pend: setPend(id, b) }), true;
      if (p === "/api/desk/groups") return send(200, setGroups(id, b)), true;
      if (p === "/api/desk/askdraft") return send(200, askDraft(id, b)), true;
      if (p === "/api/desk/replydraft") return send(200, replyDraft(id, b)), true;
      if (p === "/api/desk/replied") return send(200, { task: replied(id, b) }), true;
      if (p === "/api/desk/promote") return send(200, { task: promote(id, b) }), true;
      if (p === "/api/desk/asked") return send(200, { task: asked(id, b) }), true;
      if (p === "/api/desk/xlsx/open") return send(200, await xlsxOpen(id, b)), true;
      if (p === "/api/desk/xlsx/say") return send(200, await xlsxSay(id, b)), true;
      if (p === "/api/desk/xlsx/save") return send(200, await xlsxSave(id, b)), true;
      if (p === "/api/desk/wipe") { wipe(id); return send(200, { ok: true }), true; }
      return send(404, { error: "Not found" }), true;
    } catch (e) { send(e.user ? 400 : 500, { error: e.user ? e.message : "Couldn't do that now." }); if (!e.user) console.error("Desk:", e.message); return true; }
  }

  return { handle, take, notebook, setTask, addTask, setPend, setGroups, forCheck, checkFix, askDraft, asked, replyDraft, replied, promote, answer, health: id => health(load(id)), bind, mornings, xlsxOpen, xlsxSay, xlsxSave, judge, dueOf, simOf, _who: who };
};
module.exports.judge = judge;
module.exports.dueOf = dueOf;
