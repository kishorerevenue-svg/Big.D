// 🗣 PRACTICE TALKS (the owner, 12 Dec: "let the pet talk with the Habit brain, and train it with the big brain"):
// our own brain (habit-gemma on the home PC — free) answers a practice question; a big brain is the teacher: it marks the
// answer out of 10 and writes the right one (from the official text on Habit's shelf when the question came from there).
// The corrected answers become lessons for the next training run, and the daily score shows whether our brain improves.
// Questions: the daily exam's questions and questions made from the shelf's official sections (never anyone's own chats).
"use strict";
const fs = require("fs");
const path = require("path");

module.exports = function makePractice({ DATA_DIR, learn, ownBrain, shelf, homeRelay }) {
  const FILE = path.join(DATA_DIR, "practice.json");
  let st = { items: [], days: {} };
  try { st = Object.assign(st, JSON.parse(fs.readFileSync(FILE, "utf8"))); } catch (e) { }
  // (12 Dec: the first two talks got empty answers — a technical fault, not our brain's: they don't count)
  { const bad = st.items.filter(i => !String(i.own || "").trim()); if (bad.length) { st.items = st.items.filter(i => String(i.own || "").trim());
    for (const i of bad) { const d = new Date(i.at + 5.5 * 3600e3).toISOString().slice(0, 10), x = st.days[d]; if (x) { x.n--; x.sum -= i.score; if (i.score < 8) x.low--; } } } }
  const save = () => { try { fs.writeFileSync(FILE + ".tmp", JSON.stringify(st)); fs.renameSync(FILE + ".tmp", FILE); } catch (e) { } };
  const today = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
  let exam = [];
  try { const j = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "brain", "exam.json"), "utf8")); exam = (j.items || j || []).filter(x => x && x.q); } catch (e) { }
  const DAILY = () => Number(process.env.PRACTICE_DAILY || 30);
  const json = t => { try { return JSON.parse((String(t).match(/\{[\s\S]*\}/) || ["{}"])[0]); } catch (e) { return {}; } };
  const teach = async (system, user, maxTokens = 700) => (await learn.callClaude({ system, messages: [{ role: "user", content: user }], maxTokens, search: false, low: true })).text;

  /** One practice talk. */
  let busy = false;
  async function once() {
    if (busy) return null; busy = true;
    try {
      const d = today(); st.days[d] = st.days[d] || { n: 0, sum: 0, low: 0 };
      // a question: from the shelf's official text (every other time, when there is some) or the exam
      let q = "", cat = "", src = null;
      const docs = shelf ? shelf.stats().docs : 0;
      if (docs && st.days[d].n % 2 === 0) {
        const pick = shelf.randomSection && shelf.randomSection();
        if (pick && pick.t.length > 300) {
          src = pick;
          q = (await teach("You write ONE short, practical question that an ordinary person in Andhra Pradesh, or a clerk in a revenue office, could ask, which this official text answers. Write it in Telugu. Reply with only the question.",
            `Official text (${pick.title} — ${pick.h}):\n<<<\n${pick.t.slice(0, 2500)}\n>>>`, 200)).trim().split("\n")[0].slice(0, 300);
          cat = "shelf";
        }
      }
      if (!q) { const e = exam[Math.floor(Math.random() * exam.length)]; if (!e) return null; q = e.q; cat = e.cat || "exam"; }
      // our own brain answers (on the PC)
      let own = "";
      // (which brains the PC has must be looked at first, else it asks for one it doesn't have and gets nothing)
      if (!(await ownBrain.homeReady())) return { skipped: "our own brain on the PC isn't ready: " + (ownBrain.homeWhy() || "?") };
      try { own = await ownBrain.askPlain(q, "home", 240000, "You are Habit, a friendly helper for people in Andhra Pradesh. Answer in the language of the question, briefly and correctly. If you don't know, say so."); }
      catch (e) { return { skipped: "our own brain didn't answer: " + String(e.message || e).slice(0, 80) }; }
      if (!own.trim()) return { skipped: "our own brain gave an empty answer (" + ownBrain.homeModel() + ")" };
      // the teacher marks it and writes the right answer
      const g = json(await teach("You are a strict, kind teacher checking a small AI assistant's answer. Reply ONLY with JSON: {\"score\": 0-10, \"better\": \"the correct, complete answer — short, in the question's language" + (src ? ", based ONLY on the official text, naming the Act and section as written there" : "") + "\", \"why\": \"one short line: what was wrong or missing\"}",
        (src ? `Official text (${src.title} — ${src.h}):\n<<<\n${src.t.slice(0, 2500)}\n>>>\n\n` : "") + `Question: ${q}\n\nThe assistant's answer: ${own || "(no answer)"}`, 900));
      const score = Math.max(0, Math.min(10, Number(g.score)));
      if (!Number.isFinite(score) || !g.better) return { skipped: "the teacher brain didn't answer properly" };
      const it = { at: Date.now(), cat, q, own: own.slice(0, 1200), score, better: String(g.better).slice(0, 1500), why: String(g.why || "").slice(0, 200), src: src ? { title: src.title, h: src.h, url: src.url } : null };
      st.items.unshift(it); st.items = st.items.slice(0, 600);
      st.days[d].n++; st.days[d].sum += score; if (score < 8) st.days[d].low++;
      const ks = Object.keys(st.days).sort(); while (ks.length > 60) delete st.days[ks.shift()];
      save();
      console.log(`Practice: our brain ${score}/10 on "${q.slice(0, 60)}" (${cat})`);
      return it;
    } finally { busy = false; }
  }

  // every 15 minutes, when the PC is idle and the day's practice isn't done (the free brains' background share)
  setInterval(() => {
    try {
      const d = st.days[today()] || { n: 0 };
      if (d.n >= DAILY() || !homeRelay || !homeRelay.alive()) return;
      const s = homeRelay.status(); if (s.waiting || s.working) return;
      once().catch(() => {});
    } catch (e) { }
  }, 15 * 60e3).unref();

  /** Lessons for the next training run: what our brain got wrong, with the teacher's answer (and the official text). */
  function lessonTopics(max = 200) {
    return st.items.filter(i => i.score < 8).slice(0, max).map(i => [i.q.slice(0, 200), i.q.slice(0, 200),
      i.better + (i.src ? `\n(Source: ${i.src.title} — ${i.src.h})` : ""), i.src ? i.src.url : ""]);
  }
  function report() {
    const days = Object.entries(st.days).sort().slice(-7);
    const avg = x => x.n ? (x.sum / x.n).toFixed(1) : "-";
    const t = st.days[today()] || { n: 0, sum: 0, low: 0 };
    return `🗣 Practice talks (our own brain answers, a big brain teaches): today ${t.n} talk(s), average ${avg(t)}/10, ${t.low} to learn\n` +
      `Last days: ${days.map(([d, x]) => d.slice(5) + " " + avg(x)).join(" · ") || "none yet"}\n` +
      `Lessons waiting for the next training run: ${st.items.filter(i => i.score < 8).length}\n` +
      st.items.slice(0, 5).map(i => `\n• ${i.score}/10 (${i.cat}) ${i.q.slice(0, 90)}\n  ours: ${i.own.slice(0, 140).replace(/\n/g, " ")}\n  teacher: ${i.better.slice(0, 160).replace(/\n/g, " ")}${i.why ? "\n  why: " + i.why : ""}`).join("");
  }
  function stats() { const t = st.days[today()] || { n: 0, sum: 0, low: 0 }; return { today: t.n, avg: t.n ? t.sum / t.n : null, toLearn: st.items.filter(i => i.score < 8).length, days: st.days }; }
  return { once, report, stats, lessonTopics };
};
