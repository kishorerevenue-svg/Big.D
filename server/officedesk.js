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
    d.msgs.push(msg);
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
    if (j.score >= need) {
      task = { id: newId(), at, chat, chats: [chat], from: sender, what: shortOf(text), full: text, kind: j.kind, urgent: !!j.urgent,
        due: j.due || null, status: "open", note: "", by: "rules", score: j.score };
      d.tasks.push(task);
    }
    save(id);
    return task;
  }

  /** The daily notebook: what is late, due today, coming, without a date; the pendency counts; a short spoken line. */
  function notebook(id) {
    const d = load(id), now = Date.now(), today = dayKey(now);
    const open = d.tasks.filter(t => t.status === "open" && !t.notTask).map(t => t.ask ? Object.assign({}, t, { waiting: waitingFor(d, t) }) : t);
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
    return { today, late, today_: todayL, soon, nodate, doneToday, pend, groups: d.groups, check: d.check, say, open: open.length };
  }

  function setTask(id, b) {
    const d = load(id); const t = d.tasks.find(x => x.id === str(b.id, 20));
    if (!t) throw Object.assign(new Error("That task is not here any more."), { user: true });
    if (["open", "done", "cant", "wip"].includes(b.status)) { t.status = b.status === "wip" ? "open" : b.status; t.wip = b.status === "wip"; t.doneAt = t.status === "open" ? 0 : Date.now(); }
    if (b.note != null) t.note = str(b.note, 500);
    if (b.notTask != null) t.notTask = !!b.notTask;
    if (b.due === "") t.due = null; else if (b.due) { const x = dueOf(String(b.due)); if (x) t.due = x; }
    save(id); return t;
  }
  /** The person adds a task by hand (or by voice): "రేపు 11 గంటలకు RDO మీటింగ్". */
  function addTask(id, b) {
    const d = load(id), text = str(b.text, 1000);
    if (text.length < 3) throw Object.assign(new Error("Write the work."), { user: true });
    const j = judge(text);
    const t = { id: newId(), at: Date.now(), chat: "", chats: [], from: "నేను", what: shortOf(text), full: text, kind: j.kind || "work", urgent: !!j.urgent, due: dueOf(text), status: "open", note: "", by: "me", score: 9 };
    d.tasks.push(t); save(id); return t;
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
  function forCheck(days = 2) {
    const out = [];
    for (const f of fs.readdirSync(DIR).filter(x => x.endsWith(".json"))) {
      const id = f.slice(0, -5), d = load(id); if (!d.check) continue;
      const since = Date.now() - days * 86400e3;
      out.push({ desk: id, groups: d.groups,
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
      if (p === "/api/desk/asked") return send(200, { task: asked(id, b) }), true;
      if (p === "/api/desk/xlsx/open") return send(200, await xlsxOpen(id, b)), true;
      if (p === "/api/desk/xlsx/say") return send(200, await xlsxSay(id, b)), true;
      if (p === "/api/desk/xlsx/save") return send(200, await xlsxSave(id, b)), true;
      if (p === "/api/desk/wipe") { wipe(id); return send(200, { ok: true }), true; }
      return send(404, { error: "Not found" }), true;
    } catch (e) { send(e.user ? 400 : 500, { error: e.user ? e.message : "Couldn't do that now." }); if (!e.user) console.error("Desk:", e.message); return true; }
  }

  return { handle, take, notebook, setTask, addTask, setPend, setGroups, forCheck, checkFix, askDraft, asked, xlsxOpen, xlsxSay, xlsxSave, judge, dueOf, _who: who };
};
module.exports.judge = judge;
module.exports.dueOf = dueOf;
