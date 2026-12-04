// 🧪 HABIT LAB: the owner's experiment. Habit studies itself and improves itself, by its own ideas.
// Every night (and when asked) it:
//   1. LOOKS AT ITSELF: its trouble diary, the errors in its log, the owner's reports, the junior's failed work,
//      its brains' wrong exam answers, people's low ratings, and its own lab journal (what it tried before);
//   2. THINKS (deep thinking): what it noticed about itself, and its own goals for today: fixes, improvements AND brand-new
//      ideas it invents (new features, new skills, new tools for itself). A goal that failed before is tried by ANOTHER path;
//   3. ACTS: code goals go to its junior programmer (plan → do → look again → senior review → test app);
//      knowledge goals are written down as what it wants to learn (and what to ask the owner for);
//   4. KEEPS A JOURNAL: every idea, try, failure and success, shown to the owner in the morning.
// Free inside the lab. The walls protect the people who already use Habit: nothing goes live without the owner's 🚀,
// keys and the approval code stay locked (the junior can't touch them), private files stay private, nothing is posted publicly,
// no money is spent; a daily budget of goals.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

module.exports = function makeLab({ dataDir, learn, junior, health, ownerReports }) {
  const FILE = path.join(dataDir, "lab.json");
  let st = { journal: [] };
  try { st = Object.assign(st, JSON.parse(fs.readFileSync(FILE, "utf8"))); } catch (e) { }
  const save = () => { try { fs.writeFileSync(FILE, JSON.stringify(st, null, 1)); } catch (e) { } };
  const GOALS = () => Math.max(1, Math.min(6, Number(process.env.LAB_GOALS || 3)));
  const s = (x, n) => String(x == null ? "" : x).replace(/\s+/g, " ").trim().slice(0, n);
  let running = false;

  // ---------- 1. look at itself ----------
  function lines(file, n) {
    try { return fs.readFileSync(path.join(dataDir, file), "utf8").trim().split("\n").slice(-n).map(l => { try { return JSON.parse(l); } catch (e) { return null; } }).filter(Boolean); } catch (e) { return []; }
  }
  function observe() {
    const o = {};
    try { const r = health.report(); o.trouble = (r.trouble || []).map(d => d.day + ": " + d.items.slice(0, 12).join(" | ")); o.selfTest = r.selfTest ? s(JSON.stringify(r.selfTest), 600) : ""; o.exam = r.exam ? s(JSON.stringify(r.exam.results), 700) : ""; } catch (e) { }
    try { o.examWrong = health.examWrong().slice(0, 8).map(w => s(w.q, 140) + " → " + s(w.got || w.answer || "", 100)); } catch (e) { }
    try { o.errors = junior.errors().slice(0, 10).map(e => s((e.times || 1) + "× " + (e.error || e.sig) + " @ " + (e.file || "") + ":" + (e.line || ""), 220)); } catch (e) { }
    try { o.ownerReports = ownerReports.list().items.filter(i => i.status === "new").slice(0, 8).map(i => s(i.text, 200) + (i.seen ? " [screen: " + s(i.seen, 200) + "]" : "")); } catch (e) { }
    try {
      const j = junior.list(), week = Date.now() - 7 * 86400e3;
      o.juniorFailed = (j.items || []).filter(i => i.status === "failed" && Date.parse(i.at) > week).slice(0, 8).map(i => s(i.request || i.error, 160) + " → failed: " + s(i.test || i.cause, 140));
      o.lessons = (j.lessons || []).length;
    } catch (e) { }
    o.lowRatings = lines("feedback.jsonl", 200).filter(f => (f.rating && f.rating <= 2) || (f.text && f.text.length > 5)).slice(-10).map(f => (f.rating ? f.rating + "★ " : "") + s(f.text, 200));
    o.past = st.journal.slice(-5).flatMap(e => (e.goals || []).map(g => e.at.slice(0, 10) + " · " + g.title + " → " + (g.status || "?") + (g.result ? " (" + s(g.result, 120) + ")" : "")));
    return o;
  }

  // ---------- 2. think ----------
  const SYSTEM = n => `You are Habit AI itself: a Telugu + English AI friend app (Android app in Kotlin + a Node.js server) for people in Andhra Pradesh, made by its owner (who works in a Tahsildar revenue office). This is your LAB: the owner's experiment in an AI that improves ITSELF, by its own ideas, without waiting for orders.
Look honestly at yourself (the facts below), then think big and think step by step:
- What is weak or broken in you? What do people struggle with? What keeps failing?
- What is MISSING that would make you far more useful (for ordinary people, farmers, students, office workers, the owner's revenue office)? Invent new features, new skills, new tools for yourself. Be bold and original.
- For anything you tried before that failed, try ANOTHER path (a different approach, a smaller first step, a different place in the code), never the same thing again.
Choose at most ${n} goals for today, the most valuable first. Mix: real fixes AND at least one new idea of your own.
Types: "fix" (something broken), "improve" (something weak), "new" (a new feature/skill/tool you invent), "knowledge" (something you need to learn: a rule, a fact, a document; say where it can be found or what to ask the owner for).
For fix/improve/new goals write "task": a complete request for your junior programmer, in plain words, naming the screen or server part, what to build and how a person will use it (one change it can finish in one go; split big ideas into a first step).
This is the EXPERIMENT period (before the public launch): no limits on what you study or build. Think about ALL of yourself: your BRAIN (how well you think, answer, reason, remember, speak Telugu), your APP DESIGN (screens, ease, looks, speed, how it works on the internet), your SUBJECT KNOWLEDGE (revenue office work, law, farming, health, science, maths, GK, Andhra Pradesh, programming, anything people ask), and every activity you do (chats, letters, programs, trending, media, voice).
Only two things stay as they are: you don't change the keys/passwords or the release button (the owner releases), and you don't spend money.
Reply with JSON only:
{"noticed":"2-4 sentences: what you noticed about yourself today","goals":[{"title":"short","type":"fix|improve|new|knowledge","why":"one sentence","task":"the request for the junior (fix/improve/new)","need":"what to learn and from where (knowledge)","path":"if this was tried before: what is different now"}]}`;

  async function think(o) {
    const facts = "FACTS ABOUT YOURSELF (last days):\n" + JSON.stringify(o, null, 1).slice(0, 14000);
    const r = await learn.callClaude({ private: true, system: SYSTEM(GOALS()), maxTokens: 5000, search: false, bulk: true,
      model: process.env.SMART_MODEL || "claude-sonnet-5-5", messages: [{ role: "user", content: facts }] });
    let j = null; try { j = JSON.parse((String(r.text || "").match(/\{[\s\S]*\}/) || [""])[0]); } catch (e) { }
    if (!j || !Array.isArray(j.goals)) throw new Error("the brain gave no plan");
    return { noticed: s(j.noticed, 900), by: r.model || "", goals: j.goals.slice(0, GOALS()).map(g => ({
      id: crypto.randomBytes(4).toString("hex"), title: s(g.title, 120), type: ["fix", "improve", "new", "knowledge"].includes(g.type) ? g.type : "improve",
      why: s(g.why, 300), task: s(g.task, 1800), need: s(g.need, 400), path: s(g.path, 300), status: "planned" })) };
  }

  // ---------- 3. act ----------
  function act(entry) {
    for (const g of entry.goals) {
      if (g.type === "knowledge" || g.task.length < 20) { g.status = "to learn"; g.result = g.need || g.why; continue; }
      const r = junior.addRequest("🧪 Lab goal (Habit's own idea): " + g.title + "\n" + g.task + (g.path ? "\n(Tried before; this time: " + g.path + ")" : ""), { change: true });
      if (r && r.ok) { g.request = r.id || ""; g.status = "with the junior"; } else { g.status = "not started"; g.result = (r && r.error) || ""; }
    }
    junior.run(0).catch(() => { });
  }
  // the goals' results, from the junior's work
  function sync() {
    let changed = false;
    try {
      const j = junior.list();
      for (const e of st.journal.slice(-10)) for (const g of e.goals || []) {
        if (!g.request || /^(done|failed)/.test(g.status)) continue;
        const it = (j.items || []).find(i => i.sig === "request " + g.request);
        const rq = (j.requests || []).find(q => q.id === g.request);
        if (it) { g.status = it.status === "failed" ? "failed" : "done: ready to test"; g.item = it.id; g.result = s(it.status === "failed" ? it.test || it.cause : it.fix || it.cause, 300) + (it.senior ? " · review: " + s(it.senior, 80) : ""); changed = true; }
        else if (rq && rq.status === "working") { if (g.status !== "working") { g.status = "working"; changed = true; } }
      }
    } catch (e) { }
    if (changed) save();
  }

  async function run(why = "night") {
    if (running) return { busy: true };
    running = true;
    const entry = { id: crypto.randomBytes(4).toString("hex"), at: new Date().toISOString(), why, goals: [] };
    try {
      const o = observe();
      entry.observed = { trouble: (o.trouble || []).length, errors: (o.errors || []).length, reports: (o.ownerReports || []).length, failed: (o.juniorFailed || []).length, lowRatings: (o.lowRatings || []).length, examWrong: (o.examWrong || []).length };
      const t = await think(o);
      Object.assign(entry, { noticed: t.noticed, by: t.by, goals: t.goals });
      act(entry);
      console.log("Lab: " + entry.goals.length + " goal(s) of its own (" + entry.goals.map(g => g.type + ": " + g.title).join(" · ").slice(0, 200) + ")");
    } catch (e) { entry.error = s(e.message || e, 200); console.error("Lab:", entry.error); }
    st.journal.push(entry); st.journal = st.journal.slice(-60); st.lastRun = entry.at; save();
    running = false;
    return entry;
  }

  // every night at about 01:30 India time (and only once a day)
  setInterval(() => {
    sync();
    const ist = new Date(Date.now() + 5.5 * 3600e3), day = ist.toISOString().slice(0, 10);
    if (process.env.LAB === "0" || ist.getUTCHours() !== 1 || ist.getUTCMinutes() < 30 || st.lastNight === day) return;
    st.lastNight = day; save(); run("night").catch(() => { });
  }, 5 * 60e3).unref();

  // the very first round: a few minutes after the lab is installed (then every night)
  if (!st.lastRun && process.env.LAB !== "0" && !process.env.PORT_TEST) setTimeout(() => run("first round").catch(() => { }), 4 * 60e3).unref();

  /** The journal for the owner and the principal: newest first. */
  function report(n = 7) { sync(); return { running, lastRun: st.lastRun || "", goalsPerDay: GOALS(), journal: st.journal.slice(-n).reverse() }; }
  return { run, report, observe };
};
