// 👨‍💻 The Programmer room's feed (owner only): everything the team did, newest first, like watching a programmer work:
// code written (GitHub commits, with Claude's description), server updates (✅ / rolled back), the junior programmer's fixes,
// the workshop's lessons, the owner's problem reports, the daily self-test and exam, and app problems from the diary.
const fs = require("fs");
const path = require("path");
const { execFile } = require("child_process");

module.exports = function makeDevFeed({ serverDir, health, junior, workshop, ownerReports, selfBuild, lab, training, career, codeBook, study, lists, drill, skillBook, stories, shelf, practice }) {
  const REPO = path.resolve(serverDir, "..");
  const git = args => new Promise(r => execFile("git", args, { cwd: REPO, timeout: 15000, maxBuffer: 4 * 1024 * 1024 }, (e, out) => r(e ? "" : String(out))));
  const kindOf = msg => /^App[: ]|Code School|app /i.test(msg) ? "app" : /fix|Fix/.test(msg) ? "fix" : /Board|board/.test(msg) ? "board" : "server";
  const ICON = { app: "📱", fix: "🩹", board: "📋", server: "🖥", update: "🔄", rollback: "⏪", junior: "👨‍💻", workshop: "🛠", report: "📝", test: "🧪", exam: "📝", diary: "🩺" };

  /** A junior fix with where it is in the self-build loop, and the owner's buttons for the next step. */
  function juniorItem(i) {
    const s = selfBuild ? selfBuild.get(i.id) : null, st = s ? s.status : "";
    const app = selfBuild ? selfBuild.kindOf(i.file) === "app" : /\.kt$/.test(i.file);
    const name = String(i.file || "").split("/").pop();
    const acts = [], drop = { label: "🗑 Drop", act: "sb:drop:" + i.id };
    let state;
    if (i.status === "dropped" || st === "dropped") state = "🗑 Dropped";
    else if (st === "released" || (!st && i.status === "applied")) state = "✅ Released" + (app ? " — everyone gets it with the next one-tap update" : " — the server has it");
    else if (st === "queued-build" || st === "building") state = "⏳ " + (app ? "Building the test app" : "Testing the server fix") + (selfBuild && selfBuild.canKick() ? " (about 15 minutes)" : " (waits for GitHub's timer: up to a few hours, until the build token is set)");
    else if (st === "queued-release" || st === "releasing") state = "⏳ Releasing…";
    else if (st === "test-ok") {
      state = app ? "🧪 Test app ready: install it, try it, then release" : "🧪 Passed the code check and the real page check";
      if (app && s.apk) acts.push({ label: "📲 Install test app", act: "open:" + s.apk });
      // (20 Dec: the owner tapped 🚀 by mistake on fixes Claude had marked Drop) no 🚀 where Claude's advice is drop or fix
      if (s.claude && s.claude.advice !== "release") { state += " · 🔍 Claude: drop"; acts.push(drop); }
      else acts.push({ label: app ? "🚀 Release to everyone" : "🚀 Put on the server", act: "sb:release:" + i.id }, drop);
    } else if (st === "test-failed") {
      state = "❌ Test failed: " + String(s.log || "").split("\n").filter(Boolean).slice(-2).join(" · ").slice(0, 240);
      acts.push({ label: "↻ Try again", act: "sb:build:" + i.id }, drop);
    } else if (i.tested && i.diff) {
      state = "👀 Waiting for you";
      acts.push({ label: app ? "▶ Build test app" : "▶ Test it", act: "sb:build:" + i.id }, drop);
    } else state = "✖ The junior's fix didn't pass its first check (" + String(i.test || "").slice(0, 120) + ")";
    return { at: (s && (s.released || s.built || s.asked)) || i.at, kind: "junior", icon: ICON.junior, id: i.id,
      title: "Junior fix" + (i.request ? " (your request)" : "") + ": " + String(i.fix || i.cause || "").replace(/\s+/g, " ").slice(0, 120) + " · " + name,
      detail: (i.request ? "You asked: " + String(i.request).slice(0, 200) + " · " : "") + "Cause: " + i.cause + " · Check: " + i.test +
        (i.senior ? "\n\n🧐 Senior review: " + i.senior : "") +
        (Array.isArray(i.steps) && i.steps.length ? "\n\nHow it worked (" + i.steps.length + " steps" + (i.tokens ? ", " + i.tokens + " tokens" : "") + "):\n" + i.steps.slice(0, 40).join("\n") : ""),
      state, acts, diff: String(i.diff || "").slice(0, 3000) };
  }

  async function feed(limit = 80) {
    const ev = [];
    // 1. code written (Claude's commits: the first line says what changed)
    const log = await git(["log", "-60", "--format=%H%x1f%cI%x1f%s%x1f%b%x1e"]);
    for (const rec of log.split("\x1e").map(x => x.trim()).filter(Boolean)) {
      const [h, at, subj, body] = rec.split("\x1f");
      const k = kindOf(subj || "");
      const detail = String(body || "").split("\n").filter(l => l && !/^(Co-Authored-By|Claude-Session):/.test(l)).join(" ").slice(0, 400);
      ev.push({ at, kind: k, icon: ICON[k], title: String(subj || "").slice(0, 220), detail, ref: String(h || "").slice(0, 7) });
    }
    // 2. server updates (auto-update log: new code taken, checked, rolled back)
    for (const f of ["/root/quick-update.log"]) {
      let txt = ""; try { const st = fs.statSync(f); const fd = fs.openSync(f, "r"), n = Math.min(st.size, 60000), b = Buffer.alloc(n); fs.readSync(fd, b, 0, n, st.size - n); fs.closeSync(fd); txt = b.toString("utf8"); } catch (e) { }
      let cur = null;
      for (const line of txt.split("\n")) {
        const m = line.match(/^== (\d{4}-\d\d-\d\d \d\d:\d\d:\d\d) (.*)$/);
        if (m) { cur = { at: new Date(m[1].replace(" ", "T") + "Z").toISOString(), kind: /❌|going back/.test(m[2]) ? "rollback" : "update", title: m[2].slice(0, 200), detail: "" }; cur.icon = ICON[cur.kind]; ev.push(cur); continue; }
        if (cur && /✅|❌|⚠️/.test(line)) { cur.detail = line.trim().slice(0, 200); if (/❌/.test(line)) { cur.kind = "rollback"; cur.icon = ICON.rollback; } }
      }
    }
    // 3. the junior programmer, the workshop, the owner's reports
    try { for (const i of junior.list().items) ev.push(juniorItem(i)); } catch (e) { }
    // your requests to the junior, and what it made of them (so a request never just disappears)
    try { for (const r of junior.list().requests || []) {
      const st = { working: "⏳ Working now: " + ((r.steps || []).slice(-1)[0] || "starting"), "new": "⏳ The junior is working on it", proposed: "✓ The junior wrote a fix: see the junior fix just above it", "not-found": "✖ The junior couldn't find where in the code: waiting for Claude",
        "use-lessons": "✖ The junior took it as a question, not a change: nothing was changed (waiting for Claude)", idea: "💡 The junior took it as an idea for later (waiting for Claude)" }[r.status] || r.status;
      ev.push({ at: r.at, kind: "report", icon: "📝", title: "Your request: " + String(r.text).split("\n")[0].slice(0, 140), detail: r.summary ? "Understood as: " + r.summary : "", state: st });
    } } catch (e) { }
    try { for (const l of junior.list().lessons || []) ev.push({ at: l.at, kind: "junior", icon: "🎓", title: "Lesson from Claude for the junior: " + l.problem.slice(0, 110), detail: "Real cause: " + l.cause + " · Real fix: " + l.fix + (l.files ? " · Files: " + l.files : "") }); } catch (e) { }
    try { const w = workshop.list(); for (const i of w.items) ev.push({ at: i.at, kind: "workshop", icon: ICON.workshop, title: "Workshop: a corrected lesson waits for your ✅", detail: i.q.slice(0, 200) }); } catch (e) { }
    try { for (const r of ownerReports.list().items) ev.push({ at: r.at, kind: "report", icon: ICON.report, title: "Your report (" + r.status + ")", detail: r.text.slice(0, 300) }); } catch (e) { }
    // 🧪 the Lab test panel (always on top) and each goal as a card: the junior's live steps and the owner's ✅ / ❌
    let labTop = null;
    try { if (lab) {
      const R = lab.report(10), j = junior.list();
      const next = R.paused ? "paused" : R.running ? "thinking now…" : R.lastRun ? "next round about " + new Date(Date.parse(R.lastRun) + 8 * 3600e3 + 5.5 * 3600e3).toISOString().slice(11, 16) + " (India time), or at once on your new report" : "soon";
      labTop = { at: new Date().toISOString(), kind: "test", icon: "🧪", title: "Habit Lab · " + (R.paused ? "⏸ Paused" : R.running ? "🧠 Thinking now" : "▶ On") + " · rounds today " + R.roundsToday + "/" + R.maxRounds,
        detail: (() => {
          const ist = t => t ? new Date(Date.parse(t) + 5.5 * 3600e3).toISOString().slice(0, 16).replace("T", " ") : "";
          const e = (R.journal || [])[0], ico = { fix: "🩹", improve: "📈", "new": "💡", knowledge: "📚" };
          const news = e ? "🆕 Latest round (" + ist(e.at) + " India time):\n" + (e.noticed ? "Noticed: " + e.noticed + "\n" : "") +
            (e.goals || []).map(g => (ico[g.type] || "•") + " " + g.title + " → " + g.status).join("\n") +
            ((e.missions || []).length ? "\n🎯 " + e.missions.join("\n🎯 ") : "") + "\n\n" : "";
          const ms = (R.missions || []).filter(m => m.status === "active").map(m => { const ps = m.parts || []; return "🎯 " + m.title + ": " + ps.filter(p => /^done/.test(p.status)).length + " done, " + ps.filter(p => p.status !== "planned").length + "/" + ps.length + " tried"; });
          return news + (ms.length ? "Missions now:\n" + ms.join("\n") + "\n\n" : "") + "Last round: " + (R.lastRun ? ist(R.lastRun) + " India time" : "not yet") + " · " + next + ". Mark each goal below ✅ Right or ❌ Wrong: your marks go into its next thinking.";
        })(),
        state: "", acts: [{ label: "▶ Run a round now", act: "sb:labrun:now" }, R.paused ? { label: "▶ Resume the Lab", act: "sb:labresume:now" } : { label: "⏸ Pause the Lab", act: "sb:labpause:now" }] };
      // 🎯 each mission: its ways of thinking, its parts and progress (kept right under the Lab panel)
      R.missionCards = labTop.missions = [];
      for (const m of R.missions || []) {
        const parts = m.parts || [], tried = parts.filter(p => p.status !== "planned"), ok = parts.filter(p => /^done/.test(p.status)).length;
        const now = parts.find(p => p.status === "with the junior" || p.status === "working"), next = parts.filter(p => p.status === "planned").slice(0, 3);
        R.missionCards.push({ at: labTop.at, kind: "test", icon: "🎯",
          title: "Mission: " + m.title + " · " + ({ active: "▶ On", paused: "⏸ Paused", "to plan": "🧠 Thinking it through next round", done: "🏁 Done" }[m.status] || m.status) + (parts.length ? " · " + ok + " done / " + tried.length + " tried / " + parts.length + " parts" : ""),
          detail: [m.summary || m.theme, (m.angles || []).length && "Ways of thinking (" + m.angles.length + "): " + m.angles.map(a => a.name).join(" · "),
            now && "Now with the junior: " + now.title, next.length && "Next: " + next.map(p => p.title).join(" · "),
            tried.length && "Tried: " + tried.slice(-6).map(p => ({ "done: ready to test": "✅", failed: "❌", "to learn": "📚" }[p.status] || "⏳") + " " + p.title).join(" · "),
            (m.lookBacks || []).length && "Looked back: " + m.lookBacks[m.lookBacks.length - 1].text, m.error && "Last problem: " + m.error].filter(Boolean).join("\n").slice(0, 3800),
          acts: m.status === "done" ? [] : [m.status === "paused" ? { label: "▶ Resume", act: "sb:labmresume:" + m.id } : { label: "⏸ Pause", act: "sb:labmpause:" + m.id }, { label: "🧠 Think again", act: "sb:labmreplan:" + m.id }, { label: "🗑 Drop", act: "sb:labmdrop:" + m.id }] });
      }
      labTop.detail += " 🎯 Missions are big themes it thinks through in many ways and builds part by part, every round. Give it a new one: Improve Habit → start your message with \u201cMission:\u201d.";
      for (const e of R.journal) for (const g of e.goals || []) {
        const rq = g.request ? (j.requests || []).find(q => q.id === g.request) : null;
        const steps = rq && Array.isArray(rq.steps) ? rq.steps.slice(-6).join(" · ") : "";
        ev.push({ at: e.at, kind: "test", icon: { fix: "🩹", improve: "📈", "new": "💡", knowledge: "📚" }[g.type] || "🧪",
          title: "Lab goal: " + g.title + (g.owner ? "   " + g.owner : ""),
          detail: [g.why && "Why: " + g.why, g.evidence && "Evidence: " + g.evidence, g.score != null && g.score !== 0 && "Judge's score: " + g.score + (g.reason ? " (" + g.reason + ")" : ""), g.check && "Will check: " + g.check,
            "Status: " + g.status + (g.result ? " · " + String(g.result).slice(0, 200) : "") + (g.outcome ? " · " + g.outcome : ""), steps && "Junior's last steps: " + steps].filter(Boolean).join("\n").slice(0, 1600),
          acts: g.owner ? [] : [{ label: "✅ Right", act: "sb:labok:" + g.id }, { label: "❌ Wrong", act: "sb:labwrong:" + g.id }] });
      }
    } } catch (e) { }
    try { if (lab) for (const e of lab.report(10).journal) ev.push({ at: e.at, kind: "test", icon: "🧪", title: "Habit Lab: " + (e.error ? "couldn't plan today (" + e.error + ")" : (e.goals || []).length + " goal(s) of its own"),
      detail: (e.noticed ? "Noticed: " + e.noticed + " · " : "") + (e.goals || []).map(g => ({ fix: "🩹", improve: "📈", "new": "💡", knowledge: "📚" }[g.type] || "•") + " " + g.title + " → " + g.status + (g.result ? " (" + g.result.slice(0, 120) + ")" : "")).join(" · ").slice(0, 1400) + ((e.missions || []).length ? "\n🎯 " + e.missions.join(" · ").slice(0, 600) : "") }); } catch (e) { }
    // 4. the daily checks
    try {
      const rep = health.report();
      if (rep.selfTest) ev.push({ at: rep.selfTest.at, kind: "test", icon: ICON.test, title: "Self-test " + (rep.selfTest.ok ? "✅ all good" : "❌ something is off"), detail: rep.selfTest.parts.map(p => (p.ok ? "✅ " : "❌ ") + p.name).join(" · ") });
      if (rep.exam) ev.push({ at: rep.exam.at, kind: "exam", icon: ICON.exam, title: "Subject exam", detail: rep.exam.results.map(r => r.brain + " " + r.right + "/" + r.of).join(" · ") });
      for (const d of rep.trouble || []) if (d.total) ev.push({ at: d.day + "T23:59:00+05:30", kind: "diary", icon: ICON.diary, title: `Problem diary ${d.day}: ${d.total} notes`, detail: d.items.slice(0, 6).join(" · ") });
    } catch (e) { }
    // (an item without a date counts as oldest: a NaN in the comparison scrambled the whole order)
    const when = x => Date.parse(x.at) || 0;
    ev.sort((a, b) => when(b) - when(a));
    if (labTop) { ev.unshift(...(labTop.missions || [])); ev.unshift(labTop); }
    // 🎓 the career ladder (junior and Lab), their promise for this week, and the code book: always on top
    try { if (career) {
      career.sync();
      const now = new Date().toISOString(), pct = x => Math.round(x * 100) + "%";
      for (const who of ["lab", "junior"]) {
        const L = career.level(who), P = career.promises(who), n = L.numbers;
        const nums = who === "junior" ? "Jobs " + n.jobs + " · made a working change " + n.made + " · success (last 20) " + pct(n.rate) + " · released by you " + n.released
          : "Goals tried " + n.tried + " · done " + n.done + " · your ✅ " + n.right + " / ❌ " + n.wrong + " · success " + pct(n.rate);
        const next = L.next ? "\n\nNext: " + L.next.name + " — needs " + (L.next.needs.join(", ") || "nothing more") + ". When: " + L.next.eta + ".\nThen it gets: " + L.next.gets : "\n\nTop of the ladder.";
        const prom = P.now && P.now.items.length ? "\n\n🗣 This week I promise:\n" + P.now.items.map(i => (i.kept ? "✅ " : "⬜ ") + i.text).join("\n") : "\n\n🗣 This week: nothing waiting to promise.";
        const lastWk = P.last && P.last.result ? "\nLast week: kept " + P.last.result.kept + " of " + P.last.result.of + " promises." : "";
        ev.unshift({ at: now, kind: "test", icon: who === "junior" ? "🎓" : "🧭", title: (who === "junior" ? "Junior programmer: " : "Habit Lab: ") + L.name, detail: nums + "\nNow it can: " + L.gets + next + prom + lastWk, state: "" });
      }
      const PR = practice && practice();
      if (PR) { const S = PR.stats();
        ev.unshift({ at: now, kind: "learn", icon: "🗣", title: "Practice talks: our own brain " + (S.avg == null ? "—" : S.avg.toFixed(1) + "/10") + " today · " + S.today + " talk(s) · " + S.toLearn + " lesson(s) waiting",
          detail: PR.report(), state: "" }); }
      const SH = shelf && shelf();
      if (SH) { const S = SH.stats(), d = S.days[new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10)] || {};
        ev.unshift({ at: now, kind: "learn", icon: "📚", title: "Habit's shelf (learns by itself): " + S.docs + " sources · " + S.sections + " sections" + (d.added ? " · +" + d.added + " today" : ""),
          detail: "Before writing, Habit works out which Acts, rules, G.O.s or official pages apply, finds them (the shelf first, then the web through the home PC), reads them and writes only from the sections that apply — every section / G.O. number it writes must be in what it read. Everything read stays on the shelf, by section, with its link. No limit.\n" +
            "Kinds: " + (Object.entries(S.kinds).map(([k, v]) => k + " " + v).join(" · ") || "none yet") + "\nToday: asked " + (d.asked || 0) + " · from the shelf " + (d.fromShelf || 0) + " · searched " + (d.searched || 0) + " · pages read " + (d.read || 0) + " · studied " + (d.studied || 0) + " topics" +
            (S.recent.length ? "\nNewest:\n" + S.recent.slice(0, 6).map(x => "• " + x.title.slice(0, 80) + " (" + x.kind + ", " + x.n + " sections)").join("\n") : ""), state: "" }); }
      if (skillBook) { const S = skillBook.stats(); const fresh = skillBook.list().slice(0, 6);
        const W = { habit: "🐶 Habit", lab: "🧪 Lab", junior: "👨‍💻 Junior", claude: "🎓 Principal" };
        const T = skillBook.trialStats();
        const tl = Object.entries(T.by).map(([k, v]) => (W[k] || k) + " " + v.passed + "/" + v.tried).join(" · ");
        ev.unshift({ at: now, kind: "learn", icon: "🧪", title: "Skill trials: " + T.results + " done (" + T.today + " today)" + (tl ? " · passed: " + tl : ""),
          detail: "Each skill is tried in practice by turns: one mind sets a real situation, another does it with the skill, the third judges; the principal (Claude) sets hard trials, has the final word (" + T.principalChecked + " checked) and takes tests himself, judged by the three. A skill that fails twice goes back to the principal.", state: "" });
        ev.unshift({ at: now, kind: "learn", icon: "📘", title: "Skill book: " + S.total + " skills · " + S.toReview + " waiting for the principal's check",
          detail: "Habit, the Lab and the junior write what they learn; each reads the skills that fit its work (its own and the others'); Claude checks every new one (✅ ok · ✏️ corrected · ❌ no). No limit.\n" +
            Object.entries(S.by).map(([k, v]) => (W[k] || k) + ": " + (v.ok || 0) + " ✅ · " + (v.new || 0) + " new" + (v.no ? " · " + v.no + " ❌" : "")).join("\n") +
            "\n" + [["🧠 ఆలోచనా రకాలు (ways of thinking)", "thinking"], ["🎭 మాట్లాడే తీరులు (manners)", "manners"], ["🌟 టాలెంట్లు (talents)", "talents"], ["📘 పని స్కిల్స్ (work skills)", "skills"]].map(([t, k]) => { const x = S.kinds[k]; return t + ": " + x.n + " · used " + x.used + " · tried " + x.tried + " (passed " + x.passed + ")" + (x.top.length ? " · most used: " + x.top.join(", ") : ""); }).join("\n") +
            (fresh.length ? "\nNewest:\n" + fresh.map(x => "• " + (W[x.who] || x.who) + " — " + x.name + (x.status === "new" ? " (to check)" : x.status === "no" ? " ❌" : " ✅")).join("\n") : ""), state: "" }); }
      if (stories) { const S = stories.report(), TE = { fun: "నవ్వు", thrill: "ఎక్సైట్‌మెంట్", feeling: "ఫీలింగ్స్", people: "క్యారెక్టర్లు", talk: "డైలాగ్స్", picture: "సినిమాటిక్", start: "మొదలు", dull: "బోర్", end: "ముగింపు", sense: "లాజిక్" };
        ev.unshift({ at: now, kind: "learn", icon: "🎬", title: "Story workshop: " + S.told + " stories told · " + S.better + " told in a better second version",
          detail: "Habit reads its own story again like a film editor, finds the dull place, the peak and the missing feeling, and rewrites it. What was weak most often goes into the next story (only the kind of weakness is kept, never the story)." +
            (S.usual.length ? "\nబలహీనతలు (weak spots now): " + S.usual.map(x => x.replace(/^\w+/, k => TE[k] || k)).join(" · ") : ""), state: "" }); }
      if (drill) { const D = drill.report(), L = D.last;
        ev.unshift({ at: now, kind: "test", icon: "🔁", title: "Brain-switch drill (Habit checks itself): " + (L ? "big brains " + L.paths.big.ok + "/" + L.paths.big.of + " · own brain " + L.paths.own.ok + "/" + L.paths.own.of : "first run at 7:10 tomorrow morning"),
          detail: "Every morning the same everyday requests go through every brain (" + D.cases + " requests in the list, growing by itself): did the phone really do it, did it promise without doing, did it answer in the right language?" +
            (L && L.misses.length ? "\nMisses found (the Lab plans the fixes):\n" + L.misses.slice(0, 8).map(m => "• " + (m.path === "own" ? "own brain" : "big brain") + " · “" + m.q.slice(0, 50) + "” → " + m.miss.join("; ")).join("\n") : L ? "\nNo misses in the last run. ✅" : "") +
            (D.trend.length > 1 ? "\nLast days: " + D.trend.map(t => t.day.slice(5) + " big " + t.big + " own " + t.own).join(" · ") : ""), state: "" }); }
      if (lists) { const S = lists.stats(), names = { "model-features": "app features to model", "model-wanted": "apps people want", "design-looks": "design looks", "design-thinking": "design thinking ways", "study-apps": "apps to study", "study-areas": "technologies to study", "lab-thinking": "Lab thinking ways", "joke-worlds": "joke worlds" };
        ev.unshift({ at: now, kind: "update", icon: "🌱", title: "Growing idea lists: " + Object.values(S).reduce((a, x) => a + x.items, 0) + " ideas, never closed",
          detail: Object.entries(S).map(([n, x]) => "• " + (names[n] || n) + ": " + x.items + (x.grown ? " (+" + x.grown + " grown by itself)" : "") + " · used " + x.used + " times").join("\n") + "\nEach list grows by about 10 new ideas every 6 hours while the free brains have room.", state: "" }); }
      if (study) { const ns = study.list().slice(0, 4);
        ev.unshift({ at: now, kind: "update", icon: "📖", title: "What Habit studied by itself: " + study.list().length + " tech note(s)",
          detail: ns.length ? ns.map(n => "• " + n.title + " (" + n.at.slice(0, 10) + ")\n  Inside: " + n.inside.slice(0, 220) + "\n  For Habit: " + (n.forHabit[0] || "").slice(0, 200) + "\n  From: " + n.sources.map(x => x.title).slice(0, 3).join(", ")).join("\n\n")
            : "Nothing yet: the Lab's 'knowledge' parts are now studied from open-source projects, research papers and Wikipedia; notes appear here.", state: "" }); }
      if (codeBook) { const b = codeBook.stats(), c = (codeBook.changes() || [])[0];
        ev.unshift({ at: now, kind: "update", icon: "📚", title: "Habit's code book: " + b.files + " pages and parts read · " + b.functions + " functions · " + b.words + " screen texts",
          detail: "Read again after every update (last: " + String(b.at || "").slice(0, 16).replace("T", " ") + " UTC, version " + b.head + "). The junior and the Lab plan on it, so they always know the app as it is now." + (c ? "\nLatest changes it learned: " + c.titles.slice(0, 5).map(t => t.replace(/^\w+ /, "").slice(0, 120)).join(" · ") : ""), state: "" }); }
    } } catch (e) { }
    try { if (training) ev.unshift(training.feedItem()); } catch (e) { }   // 🎓 today's training, always first
    const v = await git(["log", "-1", "--format=%h %cI"]);
    // 🧪 WAITING FOR YOU (16 Dec, the owner: "these get lost in the whole list; show them separately at the top"): only
    // the fixes where the owner's tap is the next step, each with its Telugu description and the check's advice
    const waiting = [];
    try {
      for (const i of junior.list().items || []) {
        const s = selfBuild ? selfBuild.get(i.id) : null; if (!s || !["test-ok", "test-failed", "queued-build", "building"].includes(s.status)) continue;
        const app = s.kind === "app", t = s.te || {};
        const acts = [];
        if (s.status === "test-ok") {
          if (app && s.apk) acts.push({ label: "📲 టెస్ట్ యాప్ ఇన్‌స్టాల్", en: "📲 Install test app", act: "open:" + s.apk });
          if (!s.claude || s.claude.advice === "release") acts.push({ label: app ? "🚀 అందరికీ రిలీజ్" : "🚀 సర్వర్‌లో పెట్టు", en: app ? "🚀 Release to everyone" : "🚀 Put on the server", act: "sb:release:" + i.id });
        }
        if (s.status !== "building") acts.push({ label: "🗑 వద్దు (Drop)", en: "🗑 Drop", act: "sb:drop:" + i.id });
        waiting.push({ id: i.id, at: s.built || s.asked || i.at, app, status: s.status,
          state: s.status === "test-ok" ? (app ? "🧪 టెస్ట్ యాప్ రెడీ" : "🧪 సర్వర్ టెస్ట్ పాస్") : s.status === "test-failed" ? "❌ బిల్డ్ ఫెయిల్ అయింది" : "⏳ టెస్ట్ యాప్ తయారవుతోంది (సుమారు 15 నిమిషాలు)",
          title: String(i.request || i.error || "").replace(/^🧪 Lab goal \(Habit's own idea\): |^🎯 /, "").split("\n")[0].slice(0, 140),
          // (20 Dec, the owner's screenshot: "❌ build failed" yet "Habit check: release") a failed build is never "release"
          what: t.what || "", see: t.see || "", advice: s.status === "test-failed" ? "fix" : (t.advice || ""),
          why: s.status === "test-failed" ? "టెస్ట్ యాప్ బిల్డ్ అవ్వలేదు — జూనియర్ సరిచేసి మళ్ళీ బిల్డ్ చేయాలి. ఇప్పుడు రిలీజ్ చేయడానికి ఏమీ లేదు." : (t.why || ""),
          claude: s.claude ? { found: s.claude.found, advice: s.claude.advice, at: s.claude.at } : null, acts });
      }
      waiting.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
    } catch (e) { }
    return { version: v.trim(), waiting, items: ev.slice(0, limit) };
  }
  return { feed };
};
