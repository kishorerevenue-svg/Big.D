// 🎓 THE GRADUATION TABLE (blueprint, 31 Dec — the owner: "the big brains are only for teaching; our Habit's own brain
// should answer"). For every subject, how our own brain (habit-gemma) does next to the teacher brains, from every exam
// Habit already runs — nothing is asked twice:
//   • the daily subject exam (health-check.js, 06:40): one question per subject, every brain — our PC brain vs the best teacher
//   • the training exam on Kaggle (report.json on Hugging Face): habit-gemma vs plain Gemma, by kind of question
//   • court papers (own-vs-teacher.jsonl): the cross-check findings our brain kept vs the teacher, and made-up numbers
//   • practice talks (practice.js): the open teacher's marks out of 10, by kind
// A subject GRADUATES when, over its last samples (at least 5), our brain is at 80% or more AND within 5 points of the
// teacher. "close" at 60%+. Graduated subjects are answered by our own brain first (the teacher only checks beside it).
// Each day is kept (data/graduation.json), so the table shows whether our brain really improves.
"use strict";
const fs = require("fs");
const path = require("path");

module.exports = function makeGraduation({ DATA_DIR, health, practice, ownVsTeacher, hfReport }) {
  const F = path.join(DATA_DIR, "graduation.json");
  let st = { subjects: {}, days: {} };
  try { st = Object.assign(st, JSON.parse(fs.readFileSync(F, "utf8"))); } catch (e) { }
  const save = () => { try { fs.writeFileSync(F, JSON.stringify(st)); } catch (e) { } };
  const day = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
  const subj = k => (st.subjects[k] = st.subjects[k] || { samples: [] });
  /** One sample: our brain's mark and the teacher's (0-100), from [src], once per source and day. */
  function add(k, own, teacher, src, n = 1) {
    if (!Number.isFinite(own)) return;
    const s = subj(k), d = day(), key = src + "|" + d;
    s.samples = s.samples.filter(x => x.key !== key).concat([{ key, d, src, own: Math.round(own), teacher: Number.isFinite(teacher) ? Math.round(teacher) : null, n }]).slice(-40);
  }
  /** Reads every exam Habit already ran and writes today's samples. */
  async function refresh() {
    // 1) the daily subject exam: our PC brain vs the best teacher, per subject
    try {
      const ex = health && health.report && health.report().exam; const res = (ex && ex.results) || [];
      const pc = res.find(r => /PC brain/.test(r.brain)), teachers = res.filter(r => /Gemini|🟣/.test(r.brain));
      if (pc && pc.bySubject) for (const [k, v] of Object.entries(pc.bySubject)) {
        const t = teachers.map(r => (r.bySubject || {})[k]).filter(x => typeof x === "number" && x >= 0 && x <= 1);
        add(k, v * 100, t.length ? Math.max(...t) * 100 : null, "daily-exam");
      }
    } catch (e) { }
    // 2) the training exam (Kaggle): habit-gemma vs plain Gemma, by kind
    try {
      const r = hfReport ? await hfReport() : null; const ex = r && r.report && r.report.exam;
      const hb = ex && ex.habit && ex.habit.byCat, bb = ex && ex.base && ex.base.byCat;
      if (hb) for (const [k, v] of Object.entries(hb)) { const [ok, n] = v; const b = bb && bb[k]; if (n) add(k, ok * 100 / n, null, "training-exam", n); }
    } catch (e) { }
    // 3) court papers: share of the cross-check findings kept, minus made-up numbers (each costs 20)
    try {
      const rows = (ownVsTeacher ? ownVsTeacher(20) : []).filter(r => r.kind === "court" && r.own && r.own.findings);
      const mark = x => Math.max(0, x.kept * 100 / x.findings - 20 * (x.madeUpNumbers || []).length);
      if (rows.length) add("court papers", rows.reduce((a, r) => a + mark(r.own), 0) / rows.length, rows.reduce((a, r) => a + mark(r.teacher), 0) / rows.length, "court-shadow", rows.length);
    } catch (e) { }
    // 4) practice talks: the open teacher's marks out of 10 (the teacher itself counts as 100)
    try {
      const items = practice && practice.items ? practice.items(7) : [];
      const by = {}; for (const i of items) { const b = by[i.cat] || (by[i.cat] = { s: 0, n: 0 }); b.s += i.score; b.n++; }
      for (const [k, v] of Object.entries(by)) add(k, v.s * 10 / v.n, 100, "practice", v.n);
    } catch (e) { }
    // 5) (2 Jan) paper exams: our brain does a whole case job on real-shaped papers, marked by code (no teacher)
    try {
      const rows = fs.readFileSync(path.join(DATA_DIR, "paper-exam.jsonl"), "utf8").trim().split("\n").slice(-60).map(l => { try { return JSON.parse(l); } catch (e) { return null; } }).filter(r => r && r.mark && r.at.slice(0, 10) >= new Date(Date.now() - 86400e3).toISOString().slice(0, 10));
      const by = {}; for (const r of rows) { const b = by[r.subject] || (by[r.subject] = []); b.push(r.mark.pct); }
      for (const [k, v] of Object.entries(by)) add(k + " (paper exam)", v.reduce((a, b) => a + b, 0) / v.length, null, "paper-exam", v.length);
    } catch (e) { }
    st.days[day()] = table().map(r => ({ k: r.subject, own: r.own, state: r.state }));
    for (const k of Object.keys(st.days).sort().slice(0, -60)) delete st.days[k];
    save();
    return table();
  }
  /** The table: every subject, our brain's average over its last 10 samples, the teacher's, and its state. */
  function table() {
    return Object.entries(st.subjects).map(([k, s]) => {
      const last = s.samples.slice(-10), own = last.reduce((a, x) => a + x.own, 0) / Math.max(1, last.length);
      const tl = last.filter(x => x.teacher != null), teacher = tl.length ? tl.reduce((a, x) => a + x.teacher, 0) / tl.length : null;
      const enough = last.length >= 5;
      const state = enough && own >= 80 && (teacher == null || own >= teacher - 5) ? "graduated" : own >= 60 ? "close" : "learning";
      // the trend: within ONE exam only (different exams have different marks), its first marks vs its latest
      let trend = 0;
      for (const src of [...new Set(last.map(x => x.src))]) { const xs = last.filter(x => x.src === src); if (xs.length >= 2) { const h = Math.floor(xs.length / 2), a1 = xs.slice(0, h), a2 = xs.slice(h);
        trend = Math.round(a2.reduce((a, x) => a + x.own, 0) / a2.length - a1.reduce((a, x) => a + x.own, 0) / a1.length); break; } }
      return { subject: k, own: Math.round(own), teacher: teacher == null ? null : Math.round(teacher), samples: last.length, state, trend, from: [...new Set(last.map(x => x.src))].join("+") };
    }).sort((a, b) => (b.state === "graduated") - (a.state === "graduated") || b.own - a.own);
  }
  const is = k => { const r = table().find(x => x.subject === k); return !!r && r.state === "graduated"; };
  function text() {
    const t = table(); if (!t.length) return "🎓 Graduation table: no marks yet.";
    const icon = s => s === "graduated" ? "🎓" : s === "close" ? "🟡" : "🔴";
    return "🎓 Our brain, subject by subject (last 10 marks; 🎓 = answers itself, 🟡 close, 🔴 learning)\n" +
      t.map(r => `${icon(r.state)} ${r.subject}: ours ${r.own}%` + (r.teacher != null ? ` · teacher ${r.teacher}%` : "") + ` · ${r.samples} marks` + (r.trend ? ` · ${r.trend > 0 ? "▲" : "▼"}${Math.abs(r.trend)}` : "") + ` (${r.from})`).join("\n") +
      `\n${t.filter(r => r.state === "graduated").length} graduated · ${t.filter(r => r.state === "close").length} close · ${t.filter(r => r.state === "learning").length} learning`;
  }
  // every 6 hours (after the 06:40 exam too), by itself
  setTimeout(() => refresh().catch(() => {}), 90e3).unref();
  setInterval(() => refresh().catch(() => {}), 6 * 3600e3).unref();
  return { refresh, table, text, is };
};
