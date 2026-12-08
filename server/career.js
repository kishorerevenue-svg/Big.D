// 🎓 The career ladder of Habit's junior programmer and of Habit Lab (the owner, 8 Dec: "when does the junior become a
// senior, a super senior, a professor, a pro? the Lab too; when will they tell us by themselves 'I'll do this'?").
// Promotion is earned by numbers, never by words: work that passed the check, work the owner released, and no update
// that had to go back. Each level unlocks more room (more steps per job now; bigger work as they grow). The release
// button always stays with the owner, at every level.
// Every Monday each of them PROMISES the week's work in its own words, and the next Monday the promise is counted.
const fs = require("fs");
const path = require("path");

const LADDER = {
  junior: [
    { name: "🐣 Junior programmer", need: null, gets: "Small fixes; every change waits for Claude's review and your ✅." },
    { name: "👨‍💻 Senior programmer", need: { made: 15, rate: 0.6, released: 3 }, gets: "10 more steps per job; changes across 2–3 files." },
    { name: "🧑‍🔬 Super senior", need: { made: 40, rate: 0.7, released: 10, calm: 14 }, gets: "20 more steps; finds and fixes problems from the server log by itself every night." },
    { name: "🎓 Professor", need: { made: 100, rate: 0.8, released: 30, calm: 30 }, gets: "30 more steps; writes lessons from its own mistakes and reviews the Lab's work." },
    { name: "🏆 Pro", need: { made: 200, rate: 0.9, released: 60, calm: 60 }, gets: "40 more steps; plans and builds whole features end to end (you still press 🚀 Release)." },
  ],
  lab: [
    { name: "🌱 Learner", need: null, gets: "Sets small goals for itself; you mark them ✅ / ❌." },
    { name: "🔭 Explorer", need: { done: 15, right: 5, rate: 0.5 }, gets: "One more mission part per round." },
    { name: "🧭 Planner", need: { done: 40, right: 15, rate: 0.6 }, gets: "Starts missions of its own from what people ask most." },
    { name: "🏛 Architect", need: { done: 100, right: 40, rate: 0.7 }, gets: "Plans a month ahead and compares Habit with other apps by itself." },
    { name: "🚀 Visionary", need: { done: 200, right: 80, rate: 0.8 }, gets: "Proposes new products and big features with a full plan for you." },
  ],
};

module.exports = function makeCareer({ dataDir, junior, selfBuild, lab, updateLog = "/root/quick-update.log" }) {
  const FILE = path.join(dataDir, "career.json");
  let st = { jobs: {}, builds: {}, goals: {}, promises: { junior: [], lab: [] } };
  try { st = Object.assign(st, JSON.parse(fs.readFileSync(FILE, "utf8"))); } catch (e) { }
  const save = () => { try { fs.writeFileSync(FILE, JSON.stringify(st)); } catch (e) { } };
  const DAY = 86400e3;

  /** Takes in what happened since last time (the junior's jobs, the builds, the Lab's goals); keeps the totals forever. */
  function sync() {
    try { for (const it of junior.list().items || []) {
      const made = !!(it.diff && it.tested !== false && it.status !== "failed");
      st.jobs[it.id] = { at: it.at, made, failed: it.status === "failed" };
    } } catch (e) { }
    try { for (const b of selfBuild.list() || []) st.builds[b.id] = { status: b.status, at: b.released || b.built || b.asked || "" }; } catch (e) { }
    try { for (const e of (lab.report(60).journal || [])) for (const g of e.goals || []) {
      st.goals[g.id] = { at: e.at, done: /^(done|✅|made|ready)/i.test(String(g.status || "")), failed: /fail|couldn't|✖/i.test(String(g.status || "")), right: /✅/.test(g.owner || ""), wrong: /❌/.test(g.owner || "") };
    } } catch (e) { }
    try { for (const m of lab.missions() || []) for (const p of m.parts || []) if (p.status !== "planned") st.goals["p" + p.id] = { at: p.startedAt || m.at, done: /^done/.test(p.status), failed: p.status === "failed", right: false, wrong: false }; } catch (e) { }
    save();
  }
  function rollbacks(days) {
    try {
      const txt = fs.readFileSync(updateLog, "utf8").split("\n").slice(-4000);
      let n = 0, cur = 0;
      for (const l of txt) { const m = l.match(/^== (\d{4}-\d\d-\d\d \d\d:\d\d)/); if (m) cur = Date.parse(m[1].replace(" ", "T") + ":00Z"); if (/going back|rolled back|❌/.test(l) && Date.now() - cur < days * DAY) n++; }
      return n;
    } catch (e) { return 0; }
  }

  function numbers(who) {
    if (who === "junior") {
      const jobs = Object.values(st.jobs).sort((a, b) => (a.at < b.at ? -1 : 1));
      const last = jobs.slice(-20), made = jobs.filter(j => j.made).length;
      const released = Object.values(st.builds).filter(b => b.status === "released").length;
      const recent = jobs.filter(j => j.made && Date.now() - Date.parse(j.at) < 14 * DAY).length;
      return { jobs: jobs.length, made, rate: last.length ? last.filter(j => j.made).length / last.length : 0, released, perDay: recent / 14 };
    }
    const g = Object.values(st.goals), last = g.filter(x => x.done || x.failed).slice(-30);
    const recent = g.filter(x => x.done && Date.now() - Date.parse(x.at) < 14 * DAY).length;
    return { tried: g.filter(x => x.done || x.failed).length, done: g.filter(x => x.done).length, right: g.filter(x => x.right).length, wrong: g.filter(x => x.wrong).length,
      rate: last.length ? last.filter(x => x.done).length / last.length : 0, perDay: recent / 14 };
  }
  function meets(need, n, who) {
    if (!need) return true;
    for (const [k, v] of Object.entries(need)) {
      if (k === "calm") { if (rollbacks(v) > 0) return false; continue; }
      if ((n[k] || 0) < v) return false;
    }
    return true;
  }
  /** Where one of them stands: its level, its numbers, what the next level needs and, at this speed, when. */
  function level(who) {
    const L = LADDER[who], n = numbers(who);
    let k = 0; while (k + 1 < L.length && meets(L[k + 1].need, n, who)) k++;
    const next = L[k + 1];
    let needs = [], eta = "";
    if (next) {
      const lab = { made: "changes that passed the check", released: "released by you", rate: "success in the last jobs", done: "goals done", right: "your ✅", calm: "days with no update going back" };
      for (const [key, v] of Object.entries(next.need)) {
        if (key === "calm") { if (rollbacks(v) > 0) needs.push(v + " " + lab.calm); continue; }
        const have = n[key] || 0;
        if (have < v) needs.push(key === "rate" ? Math.round(v * 100) + "% " + lab.rate + " (now " + Math.round(have * 100) + "%)" : (v - have) + " more " + lab[key] + " (" + have + "/" + v + ")");
      }
      const main = who === "junior" ? "made" : "done", left = Math.max(0, next.need[main] - (n[main] || 0));
      eta = n.perDay > 0 ? (left ? "about " + Math.ceil(left / n.perDay) + " days at this speed" : "as soon as the other numbers are met") : "not moving yet: it needs to finish work first";
    }
    if ((st.level || {})[who] !== k) { st.level = Object.assign({}, st.level, { [who]: k }); save(); if (k > 0) console.log("Career: the " + who + " is now " + L[k].name); }
    return { who, level: k, name: L[k].name, gets: L[k].gets, numbers: n, next: next ? { name: next.name, gets: next.gets, needs, eta } : null };
  }
  /** Extra steps the junior earned (10 per level). */
  const extraSteps = () => level("junior").level * 10;

  // ---------- 🗣 the weekly promise ----------
  const weekOf = t => { const d = new Date(t + 5.5 * 3600e3); d.setUTCHours(0, 0, 0, 0); return new Date(d - ((d.getUTCDay() + 6) % 7) * DAY).toISOString().slice(0, 10); };   // Monday (India)
  function promiseNow(who) {
    const items = [];
    try {
      if (who === "junior") {
        for (const r of (junior.list().requests || []).filter(r => /^(new|working|stopped)$/.test(r.status)).slice(0, 5)) items.push({ text: String(r.text).split("\n")[0].slice(0, 140), ref: "req:" + r.id });
      } else {
        for (const m of (lab.missions() || []).filter(m => m.status === "active")) for (const p of (m.parts || []).filter(p => p.status === "planned").slice(0, 2)) if (items.length < 5) items.push({ text: "🎯 " + m.title.slice(0, 50) + " · " + p.title.slice(0, 90), ref: "part:" + p.id });
      }
    } catch (e) { }
    return items;
  }
  function kept(ref) {
    try {
      if (ref.startsWith("req:")) { const r = (junior.list().requests || []).find(x => x.id === ref.slice(4)); return !!r && r.status === "proposed"; }
      if (ref.startsWith("part:")) { for (const m of lab.missions() || []) for (const p of m.parts || []) if (p.id === ref.slice(5)) return /^done/.test(p.status); }
    } catch (e) { }
    return false;
  }
  function weekly() {
    const wk = weekOf(Date.now());
    for (const who of ["junior", "lab"]) {
      const list = st.promises[who] || (st.promises[who] = []);
      const cur = list[0];
      if (cur && cur.week === wk) continue;
      if (cur && !cur.result) { const k = cur.items.filter(i => kept(i.ref)).length; cur.result = { kept: k, of: cur.items.length, at: new Date().toISOString() }; }
      const items = promiseNow(who);
      list.unshift({ week: wk, at: new Date().toISOString(), items });
      st.promises[who] = list.slice(0, 12);
    }
    save();
  }
  function promises(who) {
    const list = st.promises[who] || [];
    const cur = list[0] ? Object.assign({}, list[0], { items: list[0].items.map(i => Object.assign({}, i, { kept: kept(i.ref) })) }) : null;
    return { now: cur, last: list[1] || null };
  }

  setTimeout(() => { sync(); weekly(); }, 30000);
  setInterval(() => { sync(); weekly(); }, 3 * 3600e3).unref();
  return { sync, level, extraSteps, promises, weekly, LADDER };
};
