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
const { execFileSync } = require("child_process");

module.exports = function makeLab({ dataDir, learn, junior, health, ownerReports, codeBook, study, lists }) {
  let career = null;
  // 📖 knowledge work is really studied now (study.js: Wikipedia, open-source projects on GitHub, research papers), not
  // just written down; only what truly needs the owner (his papers, his office facts) waits for him
  const NEEDS_OWNER = /\bowner\b|ask (him|the owner)|from the office|his (papers|files)|యజమాని|ఆఫీస్ నుంచి/i;
  let studying = 0;
  function studyLater(x, topic, round) {
    if (!study || NEEDS_OWNER.test(topic)) return false;
    if (studying >= 2) { study.ask(topic); x.status = "to learn"; x.result = "queued: Habit studies it first, within the hour"; return true; }
    studying++; x.status = "studying"; x.result = "reading public sources…";
    study.study(topic, "lab").then(n => { x.status = "done: learned"; x.note = n.id; x.result = (n.title + " — " + (n.forHabit[0] || n.inside)).slice(0, 300); })
      .catch(e => { x.status = "to learn"; x.result = "couldn't study now (" + String(e.message || e).slice(0, 60) + "); the next round tries again"; })
      .finally(() => { studying--; save(); });
    return true;
  }
  const FILE = path.join(dataDir, "lab.json");
  let skillsFor = null;     // 📘 the skill book (how to think, plan and run well)
  let st = { journal: [] };
  try { st = Object.assign(st, JSON.parse(fs.readFileSync(FILE, "utf8"))); } catch (e) { }
  const save = () => { try { fs.writeFileSync(FILE, JSON.stringify(st, null, 1)); } catch (e) { } };
  const GOALS = () => Math.max(1, Math.min(8, Number(process.env.LAB_GOALS || 4)));
  const s = (x, n) => String(x == null ? "" : x).replace(/\s+/g, " ").trim().slice(0, n);
  let running = false;

  // ---------- 1. look at itself ----------
  function lines(file, n) {
    try { return fs.readFileSync(path.join(dataDir, file), "utf8").trim().split("\n").slice(-n).map(l => { try { return JSON.parse(l); } catch (e) { return null; } }).filter(Boolean); } catch (e) { return []; }
  }
  function observe() {
    const o = {};
    try { const r = health.report(); o.trouble = (r.trouble || []).map(d => d.day + ": " + d.items.slice(0, 12).join(" | ")); o.troubleTotal = (r.trouble || [])[0] ? r.trouble[0].total : 0; o.selfTest = r.selfTest ? s(JSON.stringify(r.selfTest), 600) : ""; o.exam = r.exam ? s(JSON.stringify(r.exam.results), 700) : ""; } catch (e) { }
    try { o.examWrong = health.examWrong().slice(0, 8).map(w => s(w.q, 140) + " → " + s(w.got || w.answer || "", 100)); } catch (e) { }
    // only errors the junior has NOT already handled (the first round chased an old, handled one)
    try { const seen = new Set((junior.list().items || []).map(i => i.sig)); o.errors = junior.errors().filter(e => !seen.has(e.sig)).slice(0, 8).map(e => s((e.times || 1) + "× " + (e.msg || e.error || e.sig) + " @ " + (e.file || "") + ":" + (e.line || ""), 220)); } catch (e) { }
    // (16 Dec, the owner: "is the Lab wasting time on the same issues?") an owner report the Lab has already taken into 3
    // rounds is not fed again: it is with the junior/Claude, and the same old report kept pulling the Lab back to it
    try { const rr = st.reportRounds || {}; o.ownerReports = ownerReports.list().items.filter(i => i.status === "new" && (rr[i.id] || 0) < 3).slice(0, 8).map(i => s(i.text, 200) + (i.seen ? " [screen: " + s(i.seen, 200) + "]" : "")); o._reportIds = ownerReports.list().items.filter(i => i.status === "new" && (rr[i.id] || 0) < 3).slice(0, 8).map(i => i.id); } catch (e) { }
    try {
      const j = junior.list(), week = Date.now() - 7 * 86400e3;
      o.juniorFailed = (j.items || []).filter(i => i.status === "failed" && Date.parse(i.at) > week).slice(0, 8).map(i => s(i.request || i.error, 160) + " → failed: " + s(i.test || i.cause, 140));
      o.lessons = (j.lessons || []).length;
    } catch (e) { }
    o.lowRatings = lines("feedback.jsonl", 200).filter(f => (f.rating && f.rating <= 2) || (f.text && f.text.length > 5)).slice(-10).map(f => (f.rating ? f.rating + "★ " : "") + s(f.text, 200));
    // ALREADY DONE OR WAITING for the owner's test/release: never propose these again (the first round repeated two of them)
    try { const month = Date.now() - 30 * 86400e3; o.alreadyDoneOrWaiting = (junior.list().items || []).filter(i => Date.parse(i.at) > month && i.status !== "failed").slice(0, 25).map(i => "[" + i.status + "] " + s(i.request || i.error, 150)); } catch (e) { }
    // what it already asked the owner to learn: never ask again (it asked for the AP crop calendar five times in one day)
    try { const asked = st.journal.slice(-20).flatMap(e => (e.goals || []).filter(g => g.status === "to learn").map(g => "[already asked the owner] " + g.title)); o.alreadyDoneOrWaiting = [...new Set(asked)].concat(o.alreadyDoneOrWaiting || []); } catch (e) { }
    try { o.recentWorkInTheCode = execFileSync("git", ["log", "-40", "--format=%cs %s"], { cwd: path.resolve(__dirname, ".."), timeout: 10000 }).toString().split("\n").filter(Boolean).map(l => s(l, 150)); } catch (e) { }
    // the owner's own marks on past goals: the strongest signal of what is right and what is wrong
    o.ownerMarks = st.journal.slice(-15).flatMap(e => (e.goals || []).filter(g => g.owner).map(g => g.owner + " · " + g.title + (g.type ? " (" + g.type + ")" : "")));
    o.missions = (st.missions || []).filter(m => m.status === "active").map(m => m.title + ": " + (m.parts || []).filter(p => p.status !== "planned").length + "/" + (m.parts || []).length + " parts started");
    // themes of the last ~40 goals (all of them, done or not): the Lab must go to NEW ground, not circle the same theme
    o.recentThemes = recentTitles().slice(0, 40);
    o.past = st.journal.slice(-10).flatMap(e => (e.goals || []).map(g => e.at.slice(0, 10) + " · " + g.title + " → " + (g.status || "?") + (g.result ? " (" + s(g.result, 120) + ")" : "") + (g.outcome ? " · " + g.outcome : "")));
    return o;
  }

  const recentTitles = () => st.journal.slice(-14).flatMap(e => (e.goals || []).map(g => g.title).concat((e.dropped || []).map(d => String(d).replace(/\s*\(.*$/, "")))).reverse();
  const words = t => new Set((String(t).toLowerCase().match(/[a-z\u0C00-\u0C7F]{4,}/g) || []).filter(w => !/^(habit|telugu|english|with|from|into|page|screen|tool|mode|make|create|improve|better|smart)$/.test(w)));
  /** How many of the recent goals share most words with this title (a repeat of the same theme). */
  const repeats = (title, list) => { const mine = words(title); if (!mine.size) return 0; return list.filter(x => { const o = words(x); let n = 0; for (const k of mine) if (o.has(k)) n++; return n >= Math.max(2, Math.ceil(mine.size / 2)); }).length; };
  // ---------- 2. think ----------
  const SYSTEM = n => `You are Habit AI itself: a Telugu + English AI friend app (Android app in Kotlin + a Node.js server) for people in Andhra Pradesh, made by its owner (who works in a Tahsildar revenue office). This is your LAB: the owner's experiment in an AI that improves ITSELF, by its own ideas, without waiting for orders.
Look honestly at yourself (the facts below), then think big and think step by step:
- What is weak or broken in you? What do people struggle with? What keeps failing?
- What is MISSING that would make you far more useful (for ordinary people, farmers, students, office workers, the owner's revenue office)? Invent new features, new skills, new tools for yourself. Be bold and original.
- ownerMarks are the owner's own verdicts on your past goals: do more of what he marked ✅ right, and learn from what he marked ❌ wrong.
- EVERY open owner report (ownerReports) MUST be one of your ideas, with "owner": true: the owner's own wishes come first.
- Keep each task SMALL: one screen or one server part, finishable in one go. A big idea (a whole new module) becomes its FIRST small step only.
- NEVER propose anything in alreadyDoneOrWaiting or recentWorkInTheCode: it is done or waiting for the owner. Use only FRESH evidence.
- recentThemes are the themes of your last rounds' goals. Don't circle the same theme again (e.g. a third revenue-glossary idea): go to NEW ground — new errors, new owner words, what people asked today, new trends, a different part of the app or a subject you haven't touched. At most ONE idea may continue a recent theme, and only as a clearly different next step.
- "missions" are your long projects (each has its own deep plan and moves a step every round): never repeat their parts as ideas.
- When you see a BIG theme that needs many parts and deep thinking (not one small task), you may also propose it as a mission: "mission": {"title":"…","theme":"what to master, in 2-4 sentences"} (at most one).
- For anything you tried before that failed, try ANOTHER path (a different approach, a smaller first step, a different place in the code), never the same thing again.
Write ${n} IDEAS (the judge will choose the best few): a mix of real fixes AND bold new ideas of your own. For each give honest numbers 1-10: value (how much it helps people), effort (how hard), risk (what could break). And how you will KNOW it worked later ("measure": one of errors, trouble, lowRatings, examWrong, ownerReports, juniorFailed, or "manual" when only the owner can tell).
Types: "fix" (something broken), "improve" (something weak), "new" (a new feature/skill/tool you invent), "knowledge" (something you need to learn: a rule, a fact, a document; say where it can be found or what to ask the owner for).
For fix/improve/new goals write "task": a complete request for your junior programmer, in plain words, naming the screen or server part, what to build and how a person will use it (one change it can finish in one go; split big ideas into a first step).
This is the EXPERIMENT period (before the public launch): no limits on what you study or build. Think about ALL of yourself: your BRAIN (how well you think, answer, reason, remember, speak Telugu), your APP DESIGN (screens, ease, looks, speed, how it works on the internet), your SUBJECT KNOWLEDGE (revenue office work, law, farming, health, science, maths, GK, Andhra Pradesh, programming, anything people ask), and every activity you do (chats, letters, programs, trending, media, voice).
Only two things stay as they are: you don't change the keys/passwords or the release button (the owner releases), and you don't spend money.
Reply with JSON only:
{"noticed":"2-4 sentences: what you noticed about yourself today","mission":null,"goals":[{"title":"short","type":"fix|improve|new|knowledge","why":"one sentence","task":"the request for the junior (fix/improve/new)","need":"what to learn and from where (knowledge)","path":"if this was tried before: what is different now","value":7,"effort":4,"risk":2,"measure":"errors"}]}`;
  // the judge: a second, strict brain scores every idea, so the best few are chosen (not just the first ones)
  const JUDGE = n => `You are a strict, practical product judge for Habit AI (a Telugu + English AI friend app for ordinary people in Andhra Pradesh; the owner works in a Tahsildar revenue office). Habit wrote these ideas for improving itself. Think step by step about each: will it really help people? can a junior programmer do it in one go? what could break? is it a repeat of something that already failed (see PAST RESULTS), or already DONE / WAITING (see DONE OR WAITING: score those 0)?
Score each 0-10 ("score": overall worth doing NOW) with a one-line "reason". Keep the bold new ideas when they are truly useful; drop vague, risky or repeated ones.
Score down anything too big for one go (a whole new module or many screens). Ideas marked [OWNER] are the owner's own wishes: never drop those unless already done.
Reply with JSON only: {"scores":[{"i":0,"title":"the idea's title, copied","score":8,"reason":"..."}]}  (i = the idea's number as shown, starting from 0)`;

  async function think(o) {
    const book = skillsFor ? skillsFor("lab", JSON.stringify(o).slice(0, 4000), 6) : "";
    const facts = codeMap() + "\n\nFACTS ABOUT YOURSELF (last days):\n" + JSON.stringify(o, null, 1).slice(0, 14000) + (book ? "\n\n" + book : "");
    // (16 Dec, the owner: "the Lab isn't working": 4 of its last 6 rounds failed — Claude has no credit and the background
    // share of the free brains was used up by study and lists) the Lab's few big thinking calls now use the people's
    // share: Gemini first, the open brains when it rests. They are only a handful a round.
    const r = await learn.callClaude({ private: true, system: SYSTEM(Math.max(6, GOALS() * 2 + 2)), maxTokens: 5000, search: false, bulk: false,
      model: process.env.SMART_MODEL || "claude-sonnet-5-5", messages: [{ role: "user", content: facts }] });
    let j = null; try { j = JSON.parse((String(r.text || "").match(/\{[\s\S]*\}/) || [""])[0]); } catch (e) { }
    if (!j || !Array.isArray(j.goals)) throw new Error("the brain gave no plan");
    const num = (x, d) => Math.max(0, Math.min(10, Number(x) || d));
    let ideas = j.goals.slice(0, 10).map(g => ({
      id: crypto.randomBytes(4).toString("hex"), title: s(g.title, 120), type: ["fix", "improve", "new", "knowledge"].includes(g.type) ? g.type : "improve",
      why: s(g.why, 300), task: s(g.task, 1800), need: s(g.need, 400), path: s(g.path, 300), status: "planned",
      fromOwner: g.owner === true || g.owner === "true", value: num(g.value, 5), effort: num(g.effort, 5), risk: num(g.risk, 3), measure: ["errors", "trouble", "lowRatings", "examWrong", "ownerReports", "juniorFailed", "manual"].includes(g.measure) ? g.measure : "manual" }));
    // 🧑‍⚖️ the judge scores every idea; the final choice = the judge's score + Habit's own value − effort and risk
    let judgedBy = "";
    try {
      const jr = await learn.callClaude({ private: true, system: JUDGE(GOALS()), maxTokens: 3000, search: false, bulk: false, model: process.env.SMART_MODEL || "claude-sonnet-5-5",
        messages: [{ role: "user", content: "PAST RESULTS (what Habit tried and how it went):\n" + (o.past || []).join("\n").slice(0, 3000) + "\n\nDONE OR WAITING (score 0 if an idea repeats one):\n" + (o.alreadyDoneOrWaiting || []).concat(o.recentWorkInTheCode || []).join("\n").slice(0, 4000) + "\n\nIDEAS:\n" + ideas.map((g, i) => i + ". [" + g.type + "]" + (g.fromOwner ? " [OWNER]" : "") + " " + g.title + " — " + g.why + " (value " + g.value + ", effort " + g.effort + ", risk " + g.risk + ")" + (g.task ? "\n   task: " + g.task.slice(0, 500) : "")).join("\n") }] });
      const jj = JSON.parse((String(jr.text || "").match(/\{[\s\S]*\}/) || [""])[0]);
      // match each score to its idea by TITLE first (round 2's judge counted from 1, so every reason landed on the wrong idea)
      const norm = t => String(t || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
      const list = jj.scores || [], oneBased = list.length && list.every(x => Number(x.i) >= 1) && list.some(x => Number(x.i) === ideas.length);
      for (const x of list) {
        const t = norm(x.title);
        const g = (t && (ideas.find(q => norm(q.title) === t) || ideas.find(q => norm(q.title).includes(t) || t.includes(norm(q.title))))) || ideas[Number(x.i) - (oneBased ? 1 : 0)];
        if (g && g.judge == null) { g.judge = num(x.score, 5); g.reason = s(x.reason, 200); }
      }
      judgedBy = jr.model || "";
    } catch (e) { }
    // the owner's wishes first (+5); too big for one go (effort 7+) is scored down
    for (const g of ideas) g.score = Math.round(((g.judge != null ? g.judge * 1.5 : g.value) + g.value - g.effort * 0.4 - g.risk * 0.6 + (g.fromOwner ? 5 : 0) - (g.effort >= 7 ? 2 : 0)) * 10) / 10;
    // 🔁 a repeat of a recent theme is scored down in code too (the judge alone let six revenue-office ideas through in 3 days)
    const recent = recentTitles();
    for (const g of ideas) { const n = repeats(g.title, recent); if (n && !g.fromOwner) { g.repeat = n; g.score = Math.round((g.score - Math.min(8, 3 * n)) * 10) / 10; g.reason = (g.reason ? g.reason + " · " : "") + "🔁 repeats a recent theme (" + n + "×)"; } }
    ideas.sort((a, b) => b.score - a.score);
    // the best few; at least one new idea of its own when a good one exists
    let pick = ideas.filter(g => g.fromOwner || g.judge == null || g.judge >= 4).slice(0, GOALS());
    const bestNew = ideas.find(g => g.type === "new" && g.effort <= 6 && (g.judge == null || g.judge >= 5));   // a new idea, as a doable first step
    if (bestNew && !pick.includes(bestNew)) { if (pick.length >= GOALS()) pick[pick.length - 1] = bestNew; else pick.push(bestNew); }
    if (!pick.length) pick = ideas.slice(0, 1);
    const mission = j.mission && j.mission.title ? { title: s(j.mission.title, 100), theme: s(j.mission.theme, 600) } : null;
    return { mission, noticed: s(j.noticed, 900), by: (r.model || "") + (judgedBy ? " · judge " + judgedBy : ""), goals: pick, dropped: ideas.filter(g => !pick.includes(g)).map(g => g.title + " (" + g.score + (g.reason ? ": " + g.reason : "") + ")").slice(0, 8) };
  }

  // ---------- 3. act ----------
  // the junior can't do 15 things at once: when its line is long, today's goals wait (the owner's missions go first)
  const busyJunior = () => { try { return (junior.list().requests || []).filter(q => q.status === "new" || q.status === "working").length; } catch (e) { return 0; } };
  function act(entry) {
    let waiting = busyJunior();
    for (const g of entry.goals) {
      if (g.type === "knowledge" || g.task.length < 20) {
        const w = t => new Set(String(t).toLowerCase().match(/[a-z\u0C00-\u0C7F]{4,}/g) || []);
        const mine = w(g.title), seen = st.journal.slice(-20).flatMap(e => (e.goals || []).filter(x => x !== g && x.status === "to learn"));
        if (seen.some(x => { const o = w(x.title); let n = 0; for (const k of mine) if (o.has(k)) n++; return n >= Math.max(2, Math.ceil(mine.size / 2)); })) { g.status = "already asked"; g.result = "the same question is already waiting for the owner"; continue; }
        if (studyLater(g, g.title + ": " + (g.need || g.why || ""))) continue;
        g.status = "to learn"; g.result = g.need || g.why; continue;
      }
      // already in Habit? (8 Dec: it planned a "document generator" and a "panchangam screen", which Habit has): the code
      // book finds the existing page, and the goal becomes "improve that" instead of building a second one
      if (codeBook && g.type === "new") {
        const keys = (g.title.toLowerCase().match(/[a-z]{5,}/g) || []).filter(w => !/^(habit|screen|simple|button|create|telugu|english|quick|local|official|today|users?)$/.test(w));
        const have = [...new Set(keys.flatMap(k => codeBook.find(k).filter(x => /^[^: ]+ — /.test(x))))].slice(0, 3);
        if (have.length) { g.type = "improve"; g.task = "Habit ALREADY HAS this (from its code book): " + have.join(" | ") + ". IMPROVE that existing page/part instead of making a new one: " + g.task; g.path = (g.path ? g.path + " · " : "") + "found in the code book: improve, don't duplicate"; }
      }
      if (waiting >= 4 && !g.fromOwner) { g.status = "not started: the junior is busy"; g.result = "the junior already has " + waiting + " jobs; the next round decides again"; continue; }
      waiting++;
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

  // 📊 did it help? For goals done at least 2 days ago: compare the count the goal said to watch, then and now
  function measure(now) {
    const KEY = { errors: "errors", trouble: "troubleCount", lowRatings: "lowRatings", examWrong: "examWrong", ownerReports: "reports", juniorFailed: "failed" };
    for (const e of st.journal.slice(-30)) for (const g of e.goals || []) {
      if (g.outcome || !KEY[g.measure] || !/^done/.test(g.status || "") || Date.now() - Date.parse(e.at) < 2 * 86400e3) continue;
      const k = KEY[g.measure], before = Number((e.observed || {})[k]), after = Number(now[k]);
      if (!Number.isFinite(before) || !Number.isFinite(after)) continue;
      g.outcome = after < before ? "✅ helped (" + g.measure + " " + before + " → " + after + ")" : after === before ? "➖ no change (" + g.measure + " " + before + ")" : "❌ worse (" + g.measure + " " + before + " → " + after + ")";
    }
  }

  // ---------- 🎯 MISSIONS: big themes, thought through in MANY ways, done part by part across rounds ----------
  // A mission (from the owner, or Habit's own) = a big theme, e.g. "understand ordinary people's voice and answer smartly".
  // Habit thinks it through from many angles (how to listen, how people really speak, how to analyse, how to resolve,
  // how the public thinks, how to answer smartly, how to check…), turns every angle into small parts, and every round
  // the next part goes to the junior. After every few parts it looks back and re-plans the rest.
  // the REAL shape of Habit's code, so plans fit it (the first mission plans invented MongoDB, React, Slack, Compose and GPU training)
  // the owner, 8 Dec: "the styles of method and thinking should keep changing too"
  const THINK_WAYS = ["first principles: what is the real job, and the simplest way to do it?", "a person's day: walk through one farmer's / elder's / office clerk's day with Habit and find where it fails them",
    "the opposite: what if Habit did this the other way round from every other app?", "borrow from another field (a good teacher, a doctor's triage, a post office, a bank counter)",
    "remove before adding: what can be made simpler, smaller or faster?", "the worst case: no internet, a cheap phone, noise, a wrong word heard — make it work there first",
    "measure first: which number shows the problem, and which change moves it most?", "learn from the last mistakes: the failed jobs and the owner's ❌ — what pattern do they share?"];
  // 🌱 the ways of thinking grow too: a new one every 3 hours, the least used first
  function thinkWay() {
    if (!lists) return THINK_WAYS[Math.floor(Date.now() / (3 * 3600e3)) % THINK_WAYS.length];
    const slot = Math.floor(Date.now() / (3 * 3600e3));
    if (st.thinkSlot !== slot || !st.thinkWay) { st.thinkSlot = slot; st.thinkWay = lists.pick("lab-thinking") || THINK_WAYS[0]; save(); }
    return st.thinkWay;
  }
  if (lists) lists.seed("lab-thinking", THINK_WAYS, "ways of thinking for improving a product (methods of inventors, engineers, designers, scientists, teachers, doctors)");
  function codeMap() {
    const ls = (d, re) => { try { return fs.readdirSync(path.resolve(__dirname, "..", d)).filter(f => re.test(f)).join(" "); } catch (e) { return ""; } };
    return `YOUR REAL CODE (build ON these; name the real file in every task):
- Android app: Kotlin with classic Android Views (NO Jetpack Compose), files in android/app/src/main/java/com/soulfriend/pet/: ${ls("android/app/src/main/java/com/soulfriend/pet", /\.kt$/)}
- Server: Node.js (no frameworks), files in server/: ${ls("server", /\.js$/)}. Data is kept in JSON / JSONL files in the data folder: NO database (no MongoDB, no SQL), no React, no Slack, no paid outside services.
- Brains are reached over the internet (Claude, Groq gpt-oss/qwen, Gemini, the owner's home PC Gemma, a tiny Gemma on the server). The server has NO GPU: never train models on the server or the phone. Habit's own model (habit-gemma) is trained separately on Kaggle from topic lists and lessons: a mission can ADD topics or lessons for it (brain/topics.json), not train it here.
- HOW HABIT WORKS NOW (Dec 2026; plan on THIS, never on the old ways):
  · Listening: SmartEar (in Ears.kt) records the voice itself with a live level bar, no beeps; the server's hear.js writes the words (Gemini audio, then Groq Whisper; Telugu kept in Telugu letters). Every screen and the floating pet (PetService.kt) use it; Android SpeechRecognizer is only the backup, so don't build on SpeechRecognizer callbacks or its confidence scores. WakeWord.kt wakes the pet by name.
  · Speaking: Voice.kt and Talk.kt; server voice.js, freevoice.js. Pet answers: server.js askPet with the promise check (a stand-in brain that forgets the action is asked again) and talkskills.js; the brains switch by themselves (learn.js callClaude: Claude, then Gemini, then Groq open brains, then Habit's own brain).
  · Files made on the server: files.js (Word, Excel), slides.js + slidemaker.js (PowerPoint), pdf.js + topdf.py (PDF), filewish.js (which kind their words ask for), charts.js + chartmaker.js (charts drawn by code from given numbers; PNG, Excel, Word, PDF, slides), poster.js + posterart.js + postermaker.js (posters, banners, greeting / invitation / visiting cards: a brain gives only the words, code draws and fits them; PNG, PDF).
  · Files: OfficeText.kt reads Word, PowerPoint, Excel and text files on the phone; every chat page's 📎 takes photos and files. Letters: Letter.kt + server extras.js (kind of document worked out, office files as the format example, every office draft checked against the person's words and fixed), formats.js, files.js.
  · Memory: Diary.kt (each talk, 👍/👎 marks) + server /api/pet/memory (likes, plans, humour taste); opt-in backup. The floating pet has a pocket (double-tap).
  · Other: VoicePrint.kt, HandsFree.kt, VoiceCheck.kt, ScamCheck.kt. Subjects: Know.kt, GovtPage.kt, SchoolActivity.kt, server skills.js, school.js, localfacts.js, offices.js.
Prefer IMPROVING these over new heavy systems; a new screen or server file only when nothing fits.\n\nYOUR WAY OF THINKING THIS TIME (it changes every few hours, so you never get stuck in one way): ` + thinkWay() + (study && study.digest() ? "\n\nWHAT HABIT HAS STUDIED (its tech notes; use these ideas):\n" + study.digest() : "") + (codeBook ? "\n\n" + (() => { try { return codeBook.summary(7000); } catch (e) { return ""; } })() : "").replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "");
  }
  const MISSION = `You are Habit AI (a Telugu + English AI friend app: Android app in Kotlin + a Node.js server, for ordinary people in Andhra Pradesh; the owner works in a Tahsildar revenue office). The owner gave you a MISSION: a big theme to master. This is the experiment period: think BIG, no limits (only: no changing keys/passwords or the release button, no spending money).
Think deeply, in MANY different ways, like a team of experts each looking from their own side. First list 8-12 ANGLES (ways of thinking about the theme). Examples for a voice theme: how to LISTEN (noise, accents, slow/fast speech, Telugu-English mix); how to IDENTIFY who is speaking and what kind of person (child, elder, farmer, officer) and their mood; how to UNDERSTAND what they really want (the need behind the words); how to ANALYSE (facts, missing details, what to ask back); how to RESOLVE (steps, documents, offices, numbers); how the PUBLIC thinks and speaks (local words, respect, fears); how to ANSWER smartly (short, warm, in their language, spoken well); how to DETECT problems (scam, danger, emergency, wrong hearing); how to TEST and MEASURE it; how to LEARN from every talk. Choose the angles that fit THIS theme; each angle has its own large thinking.
For each angle write "thinking": 2-4 sentences of real, specific thought (not generic), then 1-3 PARTS: small, concrete tasks, each finishable by a junior programmer in one go (one screen or one server part), or "knowledge" parts (something to learn/collect, saying from where).
Order all parts so the foundations come first.
Reply with JSON only: {"summary":"2-3 sentences: what mastering this means","angles":[{"name":"Listening","thinking":"…","parts":[{"title":"short","type":"new|improve|knowledge","task":"complete request for the junior in plain words: the screen or server part, what to build, how a person uses it (or for knowledge: what to learn and from where)","check":"how we will know it works"}]}]}`;
  const RETHINK = `You are Habit AI, re-planning one of your MISSIONS after some parts were done. Look at what was done, what failed and what is left. Think: what did we learn? what is now more important? what is missing? Keep good remaining parts, drop parts that are no longer useful, and add new parts (small, one go each) where the results show a need. A part that failed: try ANOTHER path.
Reply with JSON only: {"lookBack":"2-4 sentences: what the finished parts taught you","keep":["ids of remaining parts to keep"],"add":[{"angle":"which angle","title":"short","type":"new|improve|knowledge","task":"…","check":"…"}]}`;
  const STEPS = () => Math.max(0, Math.min(6, Number(process.env.LAB_MISSION_STEPS || 3)));   // mission parts started per round
  const pj = r => { try { return JSON.parse((String(r.text || "").match(/\{[\s\S]*\}/) || [""])[0]); } catch (e) { return null; } };
  const mkPart = (p, angle) => ({ id: crypto.randomBytes(4).toString("hex"), angle: s(angle, 60), title: s(p.title, 120), type: ["new", "improve", "knowledge", "fix"].includes(p.type) ? p.type : "improve", task: s(p.task, 1800), check: s(p.check, 300), status: "planned" });
  async function planMission(m) {
    const r = await learn.callClaude({ private: true, system: MISSION, maxTokens: 7000, search: false, bulk: false, model: process.env.SMART_MODEL || "claude-sonnet-5-5",
      messages: [{ role: "user", content: codeMap() + "\n\nMISSION: " + m.title + "\nTHEME: " + m.theme + "\n\nWHAT YOU ALREADY HAVE OR DID (don't plan these again):\n" + ((observe().alreadyDoneOrWaiting || []).concat(observe().recentWorkInTheCode || []).join("\n").slice(0, 5000)) }] });
    const j = pj(r);
    if (!j || !Array.isArray(j.angles) || !j.angles.length) throw new Error("the brain gave no mission plan");
    m.summary = s(j.summary, 600); m.by = r.model || "";
    m.angles = j.angles.slice(0, 14).map(a => ({ name: s(a.name, 60), thinking: s(a.thinking, 700) }));
    m.parts = (m.parts || []).filter(p => p.status !== "planned").concat(j.angles.slice(0, 14).flatMap(a => (Array.isArray(a.parts) ? a.parts : []).slice(0, 3).map(p => mkPart(p, a.name))).filter(p => p.title && p.task).slice(0, 36));
    m.planned = new Date().toISOString(); m.status = "active"; m.real = 1;
  }
  async function rethinkMission(m) {
    const done = m.parts.filter(p => p.status !== "planned"), left = m.parts.filter(p => p.status === "planned");
    const r = await learn.callClaude({ private: true, system: RETHINK, maxTokens: 4000, search: false, bulk: false, model: process.env.SMART_MODEL || "claude-sonnet-5-5",
      messages: [{ role: "user", content: codeMap() + "\n\nMISSION: " + m.title + "\n" + m.theme + "\nANGLES: " + m.angles.map(a => a.name + ": " + a.thinking).join("\n").slice(0, 3000) +
        "\n\nDONE OR TRIED:\n" + done.map(p => "- [" + p.status + "] " + p.title + (p.result ? " → " + p.result : "") + (p.owner ? " · owner: " + p.owner : "")).join("\n").slice(0, 3000) +
        "\n\nLEFT:\n" + left.map(p => p.id + ": [" + p.angle + "] " + p.title).join("\n") }] });
    const j = pj(r); if (!j) return;
    const keep = new Set(Array.isArray(j.keep) ? j.keep.map(String) : left.map(p => p.id));
    m.parts = m.parts.filter(p => p.status !== "planned" || keep.has(p.id)).concat((Array.isArray(j.add) ? j.add : []).slice(0, 6).map(p => mkPart(p, p.angle)).filter(p => p.title && p.task));
    (m.lookBacks = m.lookBacks || []).push({ at: new Date().toISOString(), text: s(j.lookBack, 600) }); m.lookBacks = m.lookBacks.slice(-6);
    m.rethoughtAt = done.length;
  }
  function addMission(title, theme, from = "owner") {
    title = s(title, 100); theme = s(theme || title, 900);
    if (title.length < 3) return { status: 400, error: "Give the mission a name." };
    st.missions = st.missions || [];
    const same = st.missions.find(m => m.title.toLowerCase() === title.toLowerCase() && m.status !== "dropped");
    if (same) return { ok: true, id: same.id, already: true };
    const m = { id: crypto.randomBytes(4).toString("hex"), at: new Date().toISOString(), from, title, theme, status: "to plan", parts: [], angles: [] };
    st.missions.push(m); save();
    return { ok: true, id: m.id };
  }
  function missionAct(id, what) {
    const m = (st.missions || []).find(x => x.id === id);
    if (!m) return { status: 404, error: "That mission isn't in the Lab." };
    if (what === "pause") m.status = "paused";
    else if (what === "resume") m.status = m.parts.length ? "active" : "to plan";
    else if (what === "drop") m.status = "dropped";
    else if (what === "replan") { m.parts = m.parts.filter(p => p.status !== "planned"); m.status = "to plan"; }
    save(); return { ok: true, status: m.status };
  }
  // each round: plan new missions, then move every active mission forward (one part each, while the junior isn't overloaded)
  async function advanceMissions(entry) {
    const out = [];
    for (const m of (st.missions || []).filter(x => x.status === "to plan").sort((a, b) => (/^owner/.test(b.from) ? 1 : 0) - (/^owner/.test(a.from) ? 1 : 0)).slice(0, 2)) {
      try { await planMission(m); out.push("🎯 planned the mission “" + m.title + "”: " + m.angles.length + " ways of thinking, " + m.parts.length + " parts"); }
      catch (e) { m.error = s(e.message || e, 160); out.push("🎯 couldn't plan “" + m.title + "” yet (" + m.error + ")"); }
    }
    syncMissions();
    let started = 0, waiting = 0;
    try { waiting = (junior.list().requests || []).filter(q => q.status === "new" || q.status === "working").length; } catch (e) { }
    for (const m of (st.missions || []).filter(x => x.status === "active").sort((a, b) => (/^owner/.test(b.from) ? 1 : 0) - (/^owner/.test(a.from) ? 1 : 0))) {
      if (started >= STEPS() || (waiting >= 4 && !/^owner/.test(m.from))) continue;   // the owner's missions always move
      const busy = m.parts.find(p => p.status === "with the junior" || p.status === "working");
      if (busy) continue;   // one part at a time per mission: each part builds on the last
      const tried = m.parts.filter(p => p.status !== "planned").length;
      if (tried >= 4 && tried - (m.rethoughtAt || 0) >= 4) { try { await rethinkMission(m); out.push("🔁 looked back at “" + m.title + "” and re-planned"); } catch (e) { } }
      const p = m.parts.find(x => x.status === "planned");
      if (!p) { m.status = "done"; m.doneAt = new Date().toISOString(); out.push("🏁 mission “" + m.title + "”: every part tried"); continue; }
      // (31 Dec: after a re-plan the same part "Android Avatar Bridge Stub" went to the junior 4 times and was made 4 times)
      const same = x => String(x.title || "").trim().toLowerCase() === String(p.title || "").trim().toLowerCase();
      const twin = m.parts.find(x => x !== p && /^done/.test(x.status || "") && same(x));
      if (twin) { p.status = twin.status; p.item = twin.item; p.result = "the same part was already made (" + (twin.item || "earlier") + "): not given to the junior again"; out.push("♻️ " + m.title + " · " + p.title + ": already made, skipped"); continue; }
      p.startedAt = new Date().toISOString(); p.round = entry.id;
      if (p.type === "knowledge" || p.task.length < 20) {
        if (studyLater(p, p.title + ": " + p.task)) { out.push("📖 studying: " + m.title + " · " + p.title); continue; }
        p.status = "to learn"; p.result = p.task; out.push("📚 " + m.title + " · " + p.title); continue;
      }
      const r = junior.addRequest("🎯 Mission “" + m.title + "” · " + p.angle + " · " + p.title + "\n" + p.task + (p.check ? "\nHow we'll know it works: " + p.check : "") + "\n(Mission: " + (m.summary || m.theme).slice(0, 400) + ")", { change: true });
      if (r && r.ok) { p.request = r.id; p.status = "with the junior"; started++; waiting++; out.push("➡️ " + m.title + " · " + p.title); }
      else { p.status = "not started"; p.result = (r && r.error) || ""; }
    }
    if (started) junior.run(0).catch(() => { });
    save();
    return out;
  }
  function syncMissions() {
    try {
      const j = junior.list();
      for (const m of st.missions || []) for (const p of m.parts || []) {
        if (!p.request || /^(done|failed)/.test(p.status)) continue;
        const it = (j.items || []).find(i => i.sig === "request " + p.request), rq = (j.requests || []).find(q => q.id === p.request);
        if (it) { p.status = it.status === "failed" ? "failed" : "done: ready to test"; p.item = it.id; p.result = s(it.status === "failed" ? it.test || it.cause : it.fix || it.cause, 300); }
        else if (rq && rq.status === "working") p.status = "working";
      }
    } catch (e) { }
  }
  // the owner's mission of 2026-12-05 14:32 (his words: "weekly post plan for Habit's own pages, owner approves, learn from the best; if approves delay post for time lapse")
  if (!st.missionPosts) {
    st.missionPosts = true;
    addMission("Weekly post plan for Habit's own pages", "Every week Habit plans 7 posts for its OWN pages inside the app (Trending / social / news feed): useful Telugu tips, festival wishes, government scheme news, safety warnings, small lessons. The owner sees the whole week in one list and approves each post (or all) with one tap, and can edit or drop any. After approval a post is NOT posted at once: it waits and goes out at its own set time, one by one with a gap between them (a time delay), and until that time the owner can still stop it. After posting, Habit counts how people liked each post (views, likes, shares, ratings), shows the best ones to the owner, and plans the next week with more of what worked best. Rules: only Habit's own pages in the app; no AI videos uploaded to YouTube; nothing goes out without the owner's approval; no money spent.", "owner");
  }
  // plans made before Habit knew its real code (they invented MongoDB, React, GPU training): think them through again, keeping tried parts
  if ((st.designSeen || 0) < 2) {   // (8 Dec: listening, files and letters changed: open parts planned on the old ways are planned again)
    st.designSeen = 2;
    for (const m of st.missions || []) if (m.status === "active") { m.parts = (m.parts || []).filter(p => p.status !== "planned"); m.status = "to plan"; m.real = 0; }
    save();
  }
  for (const m of st.missions || []) if (m.status === "active" && !m.real) { m.parts = (m.parts || []).filter(p => p.status !== "planned"); m.status = "to plan"; }
  // the owner's first missions (his own words, 2026-12-05): voice, and deep thinking for every subject
  if (!st.missionsSeeded) {
    st.missionsSeeded = true;
    addMission("Voice: understand people and answer smartly", "Master voice conversations with ordinary people: how to listen well (accents, Telugu-English mix, noise, slow or fast speech), how to identify who is speaking and their mood, how to understand what they really need, how to analyse and resolve their problem, how the public thinks and speaks, how to give smart, short, warm spoken answers, how to detect wrong hearing, scams, danger and emergencies, and how to test and keep improving all of this.", "owner");
    addMission("Deep thinking for every subject", "For every subject people ask about (programming and coding, medical and health, education and exams, legal and land/revenue law, public services and documents, money, farming), build its own expert way of thinking: how an expert in that subject listens to the question, which facts to check, which details to ask back, how to reason step by step, how to answer safely and usefully, and how to check the answer before giving it.", "owner");
  }
  // 🔍 other apps and their technology, ALWAYS (the owner, 8 Dec: "weekly isn't right either: improvement matters most").
  // Habit studies one topic every hour (study.js); this one standing mission turns what it learned into parts and is
  // planned again every day with the newest notes, so a new idea reaches the junior the next day, not next week.
  const GROW = "Grow beyond other apps (always on)";
  function seedCompare() {
    // the dated missions made before (monthly / weekly) give way to the standing one, if nothing in them started yet
    for (const m of st.missions || []) if (/^(Compare Habit with other apps|How other apps work inside) \(/.test(m.title) && m.status !== "dropped" && !(m.parts || []).some(p => p.status !== "planned")) m.status = "dropped";
    let m = (st.missions || []).find(x => x.title === GROW && x.status !== "dropped");
    if (!m) { addMission(GROW, "Make Habit better than the apps people use next to it (Google Gemini, ChatGPT, Meta AI, Copilot, Google Assistant, Sarvam, Krutrim, Bhashini, companion apps, DigiLocker, UMANG, Truecaller) for Habit's own people (Telugu, voice, office work, farmers, elders): (1) what they offer that Habit is missing or does worse, and (2) how they work INSIDE (voice pipeline, speed, memory, retrieval, tools on the phone, safety, learning from feedback, on-device models, error handling). Use WHAT HABIT HAS STUDIED (its tech notes, new every hour) and plan the best ideas as small parts on Habit's real code with the free brains; add 'knowledge' parts for what is still unknown (Habit studies them by itself). Never copy names, logos, designs or code; learn the idea and make it Habit's own. No money, no keys, no release button.", "owner"); return; }
    // planned again every day from the newest notes (keeping what is already done or with the junior)
    if (m.status === "active" && Date.now() - Date.parse(m.planned || m.at) > 24 * 3600e3 && !(m.parts || []).some(p => p.status === "with the junior" || p.status === "working" || p.status === "studying")) {
      m.parts = (m.parts || []).filter(p => p.status !== "planned"); m.status = "to plan"; m.real = 0; save();
    }
  }
  seedCompare();
  setInterval(() => { try { seedCompare(); } catch (e) { } }, 3600e3).unref();
  // 🧪 the owner's test panel: pause / resume, and ✅ right / ❌ wrong on each goal (the marks go into the next round's thinking)
  function pause() { st.paused = true; save(); return { ok: true, paused: true }; }
  function resume() { st.paused = false; save(); return { ok: true, paused: false }; }
  function mark(goalId, ok) {
    for (const e of st.journal) for (const g of e.goals || []) if (g.id === goalId) {
      g.owner = ok ? "✅ right" : "❌ wrong"; g.ownerAt = new Date().toISOString(); save();
      return { ok: true };
    }
    return { status: 404, error: "That goal isn't in the Lab's journal." };
  }
  async function run(why = "night") {
    if (running) return { busy: true };
    running = true;
    const entry = { id: crypto.randomBytes(4).toString("hex"), at: new Date().toISOString(), why, goals: [] };
    // the owner's report that starts with "Mission:" / "మిషన్" / 🎯 becomes a mission (not one small goal)
    try { for (const i of ownerReports.list().items.filter(i => i.status === "new")) {
      const mm = String(i.text || "").match(/^\s*(?:🎯|mission|మిషన్)\s*[:\-–]?\s*([\s\S]+)/i);
      if (!mm) continue;
      const body = mm[1].trim(), title = body.split(/[\n.!?]/)[0].slice(0, 90);
      const a = addMission(title, body, "owner");
      if (a.ok) { try { ownerReports.mark(i.id, "fixed"); } catch (e) { } }
    } } catch (e) { }
    try {
      const o = observe();
      entry.observed = { troubleCount: (o.troubleTotal || 0), trouble: (o.trouble || []).length, errors: (o.errors || []).length, reports: (o.ownerReports || []).length, failed: (o.juniorFailed || []).length, lowRatings: (o.lowRatings || []).length, examWrong: (o.examWrong || []).length };
      const ids = o._reportIds || []; delete o._reportIds;
      // (26 Dec, the owner: "use less, get more") 24 goals were planned in a day and none started: the junior's line was
      // full. While 4 or more jobs wait and no owner report is new, the round doesn't think (no brain call): missions still move.
      const line = busyJunior();
      if (line >= 4 && !ids.length) {
        entry.noticed = "the junior has " + line + " jobs waiting: no new goals this round (the free brains are saved for that work)";
        entry.skipped = "junior busy";
        console.log("Lab: skipped thinking — the junior has " + line + " jobs waiting");
        throw Object.assign(new Error("skip"), { skip: true });
      }
      const t = await think(o);
      st.reportRounds = st.reportRounds || {}; for (const id of ids) st.reportRounds[id] = (st.reportRounds[id] || 0) + 1;
      // 🆕 how fresh this round was: goals on new ground vs. goals continuing a recent theme (shown in the journal)
      entry.fresh = { fresh: t.goals.filter(g => !g.repeat).length, repeat: t.goals.filter(g => g.repeat).length, droppedRepeats: (t.dropped || []).filter(d => /🔁/.test(d)).length };
      measure(entry.observed);
      Object.assign(entry, { noticed: t.noticed, by: t.by, goals: t.goals, dropped: t.dropped || [] });
      try { entry.missions = await advanceMissions(entry); } catch (e) { entry.missions = ["missions: " + s(e.message || e, 120)]; }
      act(entry);
      if (t.mission && (st.missions || []).filter(m => m.status === "active" || m.status === "to plan").length < 4) { const a = addMission(t.mission.title, t.mission.theme, "habit"); if (a.ok && !a.already) entry.newMission = t.mission.title; }
      console.log("Lab: " + entry.goals.length + " goal(s) of its own (" + entry.goals.map(g => g.type + ": " + g.title).join(" · ").slice(0, 200) + ")");
    } catch (e) { if (!e.skip) { entry.error = s(e.message || e, 200); console.error("Lab:", entry.error); } }
    // missions move forward even when today's ideas failed
    if (!entry.missions) try { entry.missions = await advanceMissions(entry); } catch (e) { entry.missions = ["missions: " + s(e.message || e, 120)]; }
    st.journal.push(entry); st.journal = st.journal.slice(-60); st.lastRun = entry.at; save();
    running = false;
    return entry;
  }

  // every night at about 01:30 India time (and only once a day)
  setInterval(() => {
    sync();
    if (process.env.LAB === "0" || running || st.paused) return;
    const ist = new Date(Date.now() + 5.5 * 3600e3), day = ist.toISOString().slice(0, 10);
    if (st.day !== day) { st.day = day; st.rounds = 0; }
    if ((st.rounds || 0) >= Number(process.env.LAB_ROUNDS || 8)) return;
    const since = Date.now() - Date.parse(st.lastRun || 0);
    let openReports = 0; try { openReports = ownerReports.list().open; } catch (e) { }
    const why = since > 3 * 3600e3 ? "every 3 hours" : (openReports > (st.seenReports || 0) && since > 30 * 60e3) ? "a new report from the owner" : "";
    st.seenReports = openReports;
    if (!why) return;
    st.rounds = (st.rounds || 0) + 1; save(); run(why).catch(() => { });
  }, 5 * 60e3).unref();

  // the very first round: a few minutes after the lab is installed (then every night)
  if (!st.lastRun && process.env.LAB !== "0" && !st.paused && !process.env.PORT_TEST) setTimeout(() => run("first round").catch(() => { }), 4 * 60e3).unref();

  /** The journal for the owner and the principal: newest first. */
  function missions() { syncMissions(); return (st.missions || []).filter(m => m.status !== "dropped"); }
  function report(n = 7) { sync(); syncMissions(); return { missions: missions(), running, paused: !!st.paused || process.env.LAB === "0", lastRun: st.lastRun || "", roundsToday: st.rounds || 0, maxRounds: Number(process.env.LAB_ROUNDS || 8), goalsPerDay: GOALS(), journal: st.journal.slice(-n).reverse() }; }
  return { run, report, observe, pause, resume, mark, addMission, missionAct, missions, setCareer: c => { career = c; try { seedCompare(); } catch (e) { } }, setSkills: f => { skillsFor = f; } };
};
