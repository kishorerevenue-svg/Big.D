// 🩺 THE WATCHDOG (2 Jan, the owner: "small errors corrupt the whole thing — think a thousand times: what must it watch, how
// far, is it useful, and can it grow to cover EVERY skill, not one line at a time").
//
// Its one question: "did anything stop, get worse, break a rule or waste the free brains — without anyone noticing?"
// Four layers, so it covers every skill, also the ones added later, without a line of code per skill:
//
//  1. 📁 SKILL RECORDS — every skill keeps its work in a file of DATA_DIR (exam.json, pc-learn.json, feeds.json, practice…).
//     The watchdog LEARNS how often each file normally changes (from its own notes every 30 minutes) and warns when one
//     stops changing for 3× its usual gap. A new skill's file is watched from the day it appears. Nobody lists them.
//  2. 📜 THE LOG — problems the server writes ("failed", "couldn't", errors) are counted by kind, day by day (only the new
//     part of the log is read each time, so nothing is counted twice). A kind never seen in the last 7 days = amber; a kind
//     3× above its 7-day average (and 20+ times) = red.
//  3. 🎯 OUTCOMES, QUALITY, RULES, COST — curated checks of the things that matter most: the daily exam ran and our own brain
//     answered it; marks did not fall; the self-test; the home PC; Google's free share not eaten by background work;
//     no lesson for our brain written by Claude or Gemini (the owner's rule); junior fixes verified; the owner's waiting
//     board items; disk and memory.
//  4. ➕ MORE WATCHES WITHOUT CODE — DATA_DIR/watchdog-extra.json: [{ "id", "te", "file", "maxHours", "level" }]. Every real
//     incident found later adds a watch here (Claude's rule: a bug found once is watched for ever).
//
// Levels: 🔴 red = something that MUST happen did not, or a rule was broken — fix now; 🟡 amber = unusual against its own
// history — look; 🟢 green. Each line says what it checks, what it saw, and what to do.
// Who reads it: the owner (bigdai.tech/watchdog, in Telugu), Claude's every check-in and the nightly (first thing), and a
// daily snapshot is kept (watchdog-history.jsonl) so a slow slide shows up too.
"use strict";
const fs = require("fs"), path = require("path"), os = require("os");

module.exports = function makeWatchdog({ DATA_DIR, serverDir, learn, health, homeRelay, selfBuild, junior, graduation }) {
  const STATE = path.join(DATA_DIR, "watchdog-state.json"), HIST = path.join(DATA_DIR, "watchdog-history.jsonl");
  let st = { files: {}, logPos: {}, logDays: {}, exams: [] };
  try { st = Object.assign(st, JSON.parse(fs.readFileSync(STATE, "utf8"))); } catch (e) { }
  const save = () => { try { fs.writeFileSync(STATE, JSON.stringify(st)); } catch (e) { } };
  const istDay = (t = Date.now()) => new Date(t + 5.5 * 3600e3).toISOString().slice(0, 10);
  const istHour = () => { const d = new Date(Date.now() + 5.5 * 3600e3); return d.getUTCHours() + d.getUTCMinutes() / 60; };
  const rd = f => { try { return JSON.parse(fs.readFileSync(path.join(DATA_DIR, f), "utf8")); } catch (e) { return null; } };
  const ageH = iso => iso ? (Date.now() - (typeof iso === "number" ? iso : Date.parse(iso))) / 3600e3 : Infinity;
  const median = a => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };

  // ---------- 1. skill records: how often does each file change? ----------
  // (files the watchdog itself writes, caches and one-off settings are left out: they change when they change)
  const SKIP = /^(watchdog-|geo-cache|ne_50m|.*-salt\.txt$|home-keys|home-pairing|mcp-auth|firebase|pc-brain\.json|homecopy|pc-new-brain|.*\.pid$|.*\.log$)/;
  const CRIT = new Set(["exam.json", "selftest.json", "pc-learn.json", "practice.json", "brainshare.json"]);   // a stop here is red
  function noteFiles() {
    let names = []; try { names = fs.readdirSync(DATA_DIR); } catch (e) { return; }
    const now = Date.now();
    for (const n of names) {
      if (SKIP.test(n)) continue;
      let m = 0; try { const s = fs.statSync(path.join(DATA_DIR, n)); m = s.isDirectory() ? newest(path.join(DATA_DIR, n)) : s.mtimeMs; } catch (e) { continue; }
      if (!m) continue;
      const f = st.files[n] || (st.files[n] = { seen: now, ch: [] });
      if (!f.last || m > f.last + 1000) { if (f.last) f.ch.push(Math.round(m)); f.last = Math.round(m); if (f.ch.length > 24) f.ch.splice(0, f.ch.length - 24); }
    }
    for (const n of Object.keys(st.files)) if (!names.includes(n)) delete st.files[n];
  }
  function newest(dir) { let m = 0; try { for (const x of fs.readdirSync(dir).slice(-300)) { try { m = Math.max(m, fs.statSync(path.join(dir, x)).mtimeMs); } catch (e) { } } } catch (e) { } return m; }
  function fileChecks() {
    const out = [];
    for (const [n, f] of Object.entries(st.files)) {
      if (f.ch.length < 4) continue;                                    // not enough history to know its rhythm yet
      const gaps = f.ch.slice(1).map((t, i) => t - f.ch[i]), g = median(gaps), quiet = Date.now() - f.last;
      if (g <= 0 || g > 3 * 86400e3) continue;                          // a file that changes rarely by nature
      const lim = Math.max(3 * g, 6 * 3600e3);
      if (quiet > lim) out.push({ id: "file:" + n, skill: "records", level: CRIT.has(n) ? "red" : "amber",
        te: n + " మామూలుగా ప్రతి " + human(g) + " మారుతుంది — " + human(quiet) + " నుంచి మారలేదు (ఆ పని ఆగిపోయి ఉండొచ్చు)",
        detail: "usual gap " + human(g) + ", quiet " + human(quiet), todo: "find the job that writes " + n + " and why it stopped" });
    }
    return out;
  }
  const human = ms => ms >= 86400e3 ? (ms / 86400e3).toFixed(1) + " రోజులు" : ms >= 3600e3 ? (ms / 3600e3).toFixed(1) + " గంటలు" : Math.round(ms / 60e3) + " నిమిషాలు";

  // ---------- 2. the log: problems counted by kind, day by day ----------
  const BAD = /(error|failed|couldn't|could not|❌|broke off|timed out|took too long|refused|stopped|gave up|rate limit|429|5\d\d\b)/i;
  const logDir = path.join(process.env.PM2_HOME || path.join(os.homedir(), ".pm2"), "logs");
  const sigOf = l => l.replace(/^\d+\|[\w-]+\s*\|\s*/, "").replace(/\d[\d.,:]*/g, "#").replace(/'[^']*'|"[^"]*"|`[^`]*`/g, "…").replace(/\s+/g, " ").trim().slice(0, 90);
  function noteLog() {
    let files = []; try { files = fs.readdirSync(logDir).filter(f => /^soul-friend-(error|out)\.log$/.test(f)); } catch (e) { return; }
    const day = istDay(), d = st.logDays[day] || (st.logDays[day] = {});
    for (const f of files) {
      const p = path.join(logDir, f); let size = 0; try { size = fs.statSync(p).size; } catch (e) { continue; }
      let from = st.logPos[f] || 0; if (size < from) from = 0;                        // the log was rotated: start again
      if (size - from > 3e6) from = size - 3e6;
      if (size > from) {
        try { const fd = fs.openSync(p, "r"), b = Buffer.alloc(size - from); fs.readSync(fd, b, 0, b.length, from); fs.closeSync(fd);
          for (const l of b.toString("utf8").split("\n")) if (l.length > 8 && BAD.test(l) && !/Connector: Claude used|Watchdog/.test(l)) { const s = sigOf(l); if (s) d[s] = (d[s] || 0) + 1; } } catch (e) { }
      }
      st.logPos[f] = size;
    }
    for (const k of Object.keys(st.logDays).sort().slice(0, -8)) delete st.logDays[k];
    for (const k of Object.keys(d)) if (Object.keys(d).length > 400 && d[k] < 2) delete d[k];
  }
  function logChecks() {
    const days = Object.keys(st.logDays).sort(), today = istDay(), d = st.logDays[today] || {}, past = days.filter(x => x < today).slice(-7);
    const out = [], fresh = [], spikes = [];
    for (const [s, n] of Object.entries(d)) {
      const before = past.map(x => (st.logDays[x] || {})[s] || 0), avg = before.length ? before.reduce((a, b) => a + b, 0) / before.length : 0;
      if (past.length && before.every(x => x === 0) && n >= 3) fresh.push([s, n]);
      else if (past.length && n >= 20 && n > 3 * Math.max(1, avg)) spikes.push([s, n, Math.round(avg)]);
    }
    spikes.sort((a, b) => b[1] - a[1]).slice(0, 5).forEach(([s, n, a]) => out.push({ id: "log-spike:" + s.slice(0, 40), skill: "log", level: "red",
      te: "ఒకే రకం సమస్య ఈ రోజు " + n + " సార్లు (మామూలుగా రోజుకు " + a + ")", detail: s, todo: "find the cause of this log line" }));
    fresh.sort((a, b) => b[1] - a[1]).slice(0, 5).forEach(([s, n]) => out.push({ id: "log-new:" + s.slice(0, 40), skill: "log", level: "amber",
      te: "కొత్త రకం సమస్య (గత 7 రోజుల్లో లేదు), ఈ రోజు " + n + " సార్లు", detail: s, todo: "look at this new log line" }));
    return out;
  }

  // ---------- 3. outcomes, quality, rules, cost ----------
  function curated() {
    const out = [], add = (id, skill, level, te, detail, todo) => out.push({ id, skill, level, te, detail, todo: level === "green" ? undefined : todo });
    // the daily exam, and our own brain in it
    const ex = rd("exam.json");
    add("exam-ran", "exam", ageH(ex && ex.at) < 26 ? "green" : "red", "రోజువారీ పరీక్ష గత 26 గంటల్లో జరిగిందా", ex ? ex.at : "never", "health-check runExam; habit_run_exam");
    if (ex && Array.isArray(ex.results)) {
      if (!st.exams.length || st.exams[st.exams.length - 1].at !== ex.at) { st.exams.push({ at: ex.at, r: ex.results.map(r => [r.brain.replace(/^\W+\s*/, ""), r.right, r.of]) }); if (st.exams.length > 30) st.exams.shift(); }
      const pc = ex.results.find(r => /PC brain/.test(r.brain));
      add("exam-own", "exam", !pc || !pc.of ? "red" : pc.right / pc.of < 0.5 ? "amber" : "green", "పరీక్షలో మన సొంత PC బ్రెయిన్ జవాబులు ఇచ్చిందా",
        pc ? pc.right + "/" + pc.of + (pc.error ? " · " + pc.error : "") : "not in the exam (PC off?)", "habit_pc_brain; the PC brain's model");
      // marks fell? (each brain against its own last 5 exams, by % right)
      for (const r of ex.results) { if (!r.of) continue; const name = r.brain.replace(/^\W+\s*/, ""), now = r.right / r.of;
        const prev = st.exams.slice(0, -1).map(e => e.r.find(x => x[0] === name)).filter(x => x && x[2]).slice(-5).map(x => x[1] / x[2]);
        if (prev.length >= 2) { const avg = prev.reduce((a, b) => a + b, 0) / prev.length; if (avg - now >= 0.2) add("exam-drop:" + name, "exam", "amber", name + " మార్కులు పడిపోయాయి", Math.round(now * 100) + "% (before " + Math.round(avg * 100) + "%)", "look at its wrong answers (habit_health_report)"); } }
    }
    // the paper exams (court cases and other files): our brain does a whole case job, marked by code, every night
    try { const l = fs.readFileSync(path.join(DATA_DIR, "paper-exam.jsonl"), "utf8").trim().split("\n").map(x => { try { return JSON.parse(x); } catch (e) { return null; } }).filter(Boolean), lastP = l[l.length - 1];
      add("paper-exam-ran", "exam", ageH(lastP && lastP.at) < 30 ? "green" : "red", "కోర్ట్ కేసు / ఫైల్ పరీక్షలు గత 30 గంటల్లో జరిగాయా", lastP ? lastP.at + " · " + lastP.id + " " + (lastP.mark || {}).pct + "%" : "never", "paper-exam in the Lab; the PC must be free at 02:30");
      const today = l.filter(r => ageH(r.at) < 30); if (today.length) { const avg = today.reduce((a, r) => a + ((r.mark || {}).pct || 0), 0) / today.length; if (avg < 60) add("paper-exam-low", "exam", "amber", "కోర్ట్ కేసు పరీక్షల్లో మన బ్రెయిన్ మార్కులు తక్కువ", Math.round(avg) + "% average of " + today.length, "read paper-exam.jsonl: what it missed; teach that"); }
    } catch (e) { add("paper-exam-ran", "exam", "red", "కోర్ట్ కేసు / ఫైల్ పరీక్షలు గత 30 గంటల్లో జరిగాయా", "never", "paper-exam in the Lab"); }
    // the self-test
    const s = rd("selftest.json");
    add("selftest", "self-test", ageH(s && s.at) < 26 ? "green" : "red", "సెల్ఫ్-టెస్ట్ గత 26 గంటల్లో జరిగిందా", s ? s.at : "never", "health-check selfTest");
    if (s && Array.isArray(s.parts)) { const bad = s.parts.filter(p => !p.ok).map(p => p.name); if (bad.length) add("selftest-parts", "self-test", "amber", "సెల్ఫ్-టెస్ట్‌లో పనిచేయనివి: " + bad.join(", "), bad.join(" · "), "each failing part"); }
    // the home PC
    try { const h = homeRelay.status() || {};
      add("pc-seen", "home PC", h.alive || ageH(h.lastSeen) < 12 ? "green" : "red", "ఇంటి PC గత 12 గంటల్లో కనెక్ట్ అయిందా", h.alive ? "connected, helper v" + h.helperVersion : "last " + (h.lastSeen || "never"), "owner: start habit-link.bat (board o-pc-restart)"); } catch (e) { }
    // Google's free share: eaten by background work? (people's chats and voice need it in the evening)
    try { const g = (learn.aiStatus() || {}).geminiToday || {}; if (g.limit) { const used = g.used || 0, share = used ? (g.bulk || 0) / used : 0, h = istHour();
      add("gemini-pace", "cost", used >= g.limit && h < 18 ? "red" : used >= 0.8 * g.limit && share >= 0.6 ? "amber" : "green", "Google ఉచిత కోటా: బ్యాక్‌గ్రౌండ్ పని తినేసిందా",
        used + "/" + g.limit + " used, " + Math.round(share * 100) + "% by background, at " + h.toFixed(1) + " h", "cut background Gemini use (feeds, study, lab) before the evening"); } } catch (e) { }
    // the open teachers (Groq): their daily token share gone early = no teaching for our brain for the rest of the day
    try { const ms = ((learn.aiStatus() || {}).open || {}).models || [], h = istHour(), gone = ms.filter(m => m.tokenLimit && m.tokens >= 0.95 * m.tokenLimit);
      if (ms.length) add("teachers-left", "cost", gone.length === ms.length && h < 20 ? "amber" : gone.length && h < 12 ? "amber" : "green", "ఓపెన్ టీచర్ బ్రెయిన్ల (Groq) రోజువారీ కోటా మిగిలి ఉందా",
        ms.map(m => String(m.model).split("/").pop() + " " + Math.round(100 * (m.tokens || 0) / (m.tokenLimit || 1)) + "%" + ((m.by || []).length ? " (by " + m.by.slice(0, 3).map(([w, n]) => w + " " + Math.round(n / 1000) + "k").join(", ") + ")" : "")).join(", ") + " at " + h.toFixed(1) + " h", "who used the teachers' tokens (feeds / study / lab) — teaching our brain comes first"); } catch (e) { }
    // the owner's rule: our brain's lessons only from open-licence brains — never Claude or Gemini
    try { const pl = rd("pc-learn.json"), pairs = (pl && pl.pairs) || [], bad = pairs.filter(p => /claude|anthropic|gemini|google/i.test(String(p.by || "")));
      add("rule-lessons", "rules", bad.length ? "red" : "green", "మన బ్రెయిన్ పాఠాలు Claude / Gemini రాసినవి ఏవైనా ఉన్నాయా (ఉండకూడదు)", bad.length + " of " + pairs.length, "remove them from pc-learn.json and find who wrote them"); } catch (e) { }
    // junior fixes waiting without Claude's verification; junior requests stuck
    try { const w = selfBuild.list().filter(x => ["test-ok", "test-failed"].includes(x.status) && !x.claude);
      add("junior-verify", "junior", w.length ? "red" : "green", "జూనియర్ పనులన్నిటికీ Claude రివ్యూ అయిందా", w.length + " waiting", "habit_fix_verify (no id), verify each"); } catch (e) { }
    try { const j = rd("junior.json"), stuck = ((j && j.requests) || []).filter(r => r.status === "new" && ageH(r.at) > 24);
      if (stuck.length) add("junior-stuck", "junior", "amber", "జూనియర్‌కి ఇచ్చిన పనులు 24 గంటలుగా మొదలవ్వలేదు", stuck.length + " requests", "habit_junior: why the junior isn't taking them"); } catch (e) { }
    // the junior's work today: tokens spent on jobs that changed nothing (it is free, but it is the free share people need)
    try { const j = rd("junior.json"), its = ((j && j.items) || []).filter(x => x && x.v === 3 && ageH(x.at) < 24), bad = its.filter(x => x.status === "failed"), tok = bad.reduce((a, x) => a + (x.tokens || 0), 0);
      if (its.length) add("junior-waste", "junior", bad.length >= 3 && bad.length === its.length ? "amber" : "green", "జూనియర్ ఈ రోజు పనిచేసినవి / ఏమీ చేయకుండా వదిలేసినవి",
        (its.length - bad.length) + " done, " + bad.length + " failed (" + Math.round(tok / 1000) + "k tokens for nothing)", "why the jobs fail (too big? unclear?) — split them or drop the Lab's own ideas"); } catch (e) { }
    // what the owner must do, waiting too long on the board
    try { const b = JSON.parse(fs.readFileSync(path.join(serverDir, "board.json"), "utf8")), todo = (b.todo || []).filter(x => x && x.who === "you");
      if (todo.length > 6) add("board-owner", "owner", "amber", "బోర్డులో మీరు చేయాల్సినవి " + todo.length + " పేరుకుపోయాయి", todo.slice(0, 6).map(x => x.id).join(", "), "Claude: do what Claude can, drop what is old, remind the owner of the top 2"); } catch (e) { }
    // graduation: subjects with too few marks to judge
    try { const t = graduation.table() || [], few = t.filter(r => (r.samples || 0) < 5);
      add("graduation-data", "training", few.length > t.length / 2 ? "amber" : "green", "మన బ్రెయిన్‌ని అంచనా వేయడానికి సరిపడా మార్కులు ఉన్నాయా (ప్రతి సబ్జెక్టుకు 5)", few.length + " of " + t.length + " subjects have < 5 marks", "exams and practice must run daily"); } catch (e) { }
    // stuck jobs
    try { const j = global.__exJob; if (j && j.state === "making" && ageH(j.at) > 0.7) add("explainer-stuck", "videos", "red", "వీడియో తయారీ ఇరుక్కుపోయింది", "making since " + new Date(j.at).toISOString(), "logs: explainer"); } catch (e) { }
    // the machine itself
    try { if (fs.statfsSync) { const f = fs.statfsSync(DATA_DIR), free = f.bavail * f.bsize / 1e9; add("disk", "server", free < 2 ? "red" : free < 5 ? "amber" : "green", "సర్వర్ డిస్క్ ఖాళీ", free.toFixed(1) + " GB free", "clean old videos / clips"); } } catch (e) { }
    { const free = os.freemem() / 1e6; add("memory", "server", free < 150 ? "red" : free < 350 ? "amber" : "green", "సర్వర్ మెమరీ ఖాళీ", Math.round(free) + " MB free", "what is using memory (pm2 monit)"); }
    // 4. more watches without code
    const extra = rd("watchdog-extra.json");
    if (Array.isArray(extra)) for (const w of extra) { if (!w || !w.file || !w.maxHours) continue; let m = 0; try { m = fs.statSync(path.join(DATA_DIR, w.file)).mtimeMs; } catch (e) { }
      const q = m ? (Date.now() - m) / 3600e3 : Infinity; add("extra:" + (w.id || w.file), w.skill || "extra", q > w.maxHours ? (w.level || "amber") : "green", w.te || (w.file + " మారిందా"), m ? q.toFixed(1) + " h ago" : "missing", w.todo || "look at " + w.file); }
    return out;
  }

  // ---------- running it ----------
  let last = null;
  function run() {
    try { noteFiles(); } catch (e) { }
    try { noteLog(); } catch (e) { }
    const lines = [].concat(curated(), fileChecks(), logChecks());
    const order = { red: 0, amber: 1, green: 2 }; lines.sort((a, b) => order[a.level] - order[b.level]);
    last = { at: new Date().toISOString(), red: lines.filter(l => l.level === "red").length, amber: lines.filter(l => l.level === "amber").length, green: lines.filter(l => l.level === "green").length, lines };
    save(); return last;
  }
  setTimeout(() => { try { run(); } catch (e) { } }, 90e3).unref();
  let snapDay = "";
  setInterval(() => {
    try { const r = run(); if (r.red) console.log("Watchdog: " + r.red + " red · " + r.amber + " amber — " + r.lines.filter(l => l.level === "red").map(l => l.id).join(", "));
      // the daily snapshot (after the morning exam), so a slow slide shows up too
      if (istHour() >= 7.5 && snapDay !== istDay()) { snapDay = istDay(); fs.appendFile(HIST, JSON.stringify({ day: snapDay, red: r.red, amber: r.amber, ids: r.lines.filter(l => l.level !== "green").map(l => l.level[0] + ":" + l.id) }) + "\n", () => {}); }
    } catch (e) { }
  }, 30 * 60e3).unref();

  // ---------- the owner's page: bigdai.tech/watchdog (Telugu; only counts for the log, no text of anyone's messages) ----------
  function page() {
    const r = last || run(), dot = { red: "🔴", amber: "🟡", green: "🟢" };
    const esc = s => String(s == null ? "" : s).replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]);
    const rows = r.lines.map(l => `<div class="l ${l.level}"><b>${dot[l.level]} ${esc(l.te)}</b><small>${esc(l.skill)} · ${esc(l.skill === "log" ? "(వివరాలు Claude కి)" : l.detail)}</small></div>`).join("");
    let hist = ""; try { hist = fs.readFileSync(HIST, "utf8").trim().split("\n").slice(-14).map(x => JSON.parse(x)).map(h => `<span>${h.day.slice(5)}: 🔴${h.red} 🟡${h.amber}</span>`).join(" "); } catch (e) { }
    return `<!doctype html><html lang="te"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="300"><title>Habit వాచ్‌డాగ్</title>
<style>body{font-family:system-ui,'Noto Sans Telugu',sans-serif;background:#0f1424;color:#eef;margin:0;padding:14px}h1{font-size:20px;margin:4px 0 2px}.s{color:#aab;font-size:13px;margin-bottom:10px}.l{background:#1a2138;border-radius:12px;padding:10px 12px;margin:8px 0;border-left:5px solid #3a4}.l.red{border-color:#e5484d}.l.amber{border-color:#f5a524}.l b{display:block;font-size:15px;font-weight:600}.l small{color:#99a;font-size:12px}.h span{display:inline-block;background:#1a2138;border-radius:8px;padding:3px 7px;margin:2px;font-size:12px}</style></head>
<body><h1>🩺 Habit వాచ్‌డాగ్</h1><div class="s">రోజూ జరగాల్సినవి జరుగుతున్నాయా, ఏదైనా నిశ్శబ్దంగా ఆగిపోయిందా · 🔴 ${r.red} · 🟡 ${r.amber} · 🟢 ${r.green} · ${esc(new Date(Date.parse(r.at) + 5.5 * 3600e3).toISOString().slice(11, 16))} IST<br>🔴 = తప్పకుండా జరగాల్సింది జరగలేదు / నియమం తప్పింది · 🟡 = మామూలుకంటే వేరుగా ఉంది · Claude ప్రతి చెక్‌లో ముందు ఇదే చూస్తుంది</div>
${rows}<h1 style="font-size:16px;margin-top:18px">గత రోజులు</h1><div class="h">${hist || "ఇంకా లేవు (రోజూ ఉదయం 7:30 కి ఒకటి)"}</div></body></html>`;
  }
  function handle(req, res, url) {
    if (url.pathname !== "/watchdog" || req.method !== "GET") return false;
    res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" }); res.end(page()); return true;
  }
  return { run, last: () => last || run(), handle, page };
};
