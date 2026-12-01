// 🛠 Habit Workshop, phase 1: self-tuning. Every night Habit looks at its own mistakes and prepares corrected lessons;
// the owner approves each with one tap on the teach page, and then every brain answers that way (localfacts.js).
// Mistakes it looks at:
//   - questions people asked that Habit couldn't answer well ("missed"),
//   - answers people marked 👎 (with their correction, if they wrote one),
//   - wrong answers in the daily subject exam.
// The draft is written by a big OPEN brain (Groq: gpt-oss / Qwen, open licences) with facts from Habit's own sources, so an
// approved lesson may also teach habit-gemma. Never Claude's or Gemini's words. Nothing becomes a lesson without the owner.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

module.exports = function makeWorkshop({ dataDir, learn, ownBrain, answers, gemma, health, localFacts }) {
  const FILE = path.join(dataDir, "workshop.json");
  let st = { items: [], lastRun: "" };
  try { st = Object.assign(st, JSON.parse(fs.readFileSync(FILE, "utf8"))); } catch (e) { }
  const save = () => { try { fs.writeFileSync(FILE, JSON.stringify(st)); } catch (e) { } };
  const norm = q => String(q || "").toLowerCase().replace(/[^\p{L}\p{N} ]/gu, " ").replace(/\s+/g, " ").trim();
  const known = q => st.items.some(i => norm(i.q) === norm(q));
  const isTe = s => /[ఀ-౿]/.test(String(s || ""));
  const istDay = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
  let busy = false;

  function problems() {
    const out = [];
    // 👎 answers (newest first), with the person's correction
    try {
      for (const r of (gemma._ratings() || []).slice().reverse()) if (!r.good && r.status === "new" && r.q) out.push({ kind: "dislike", q: r.q, was: r.reply, hint: r.fix || "" });
    } catch (e) { }
    // questions Habit couldn't answer yet
    try { for (const x of answers.list().questions) if (x.missed && !x.found && !x.skipped) out.push({ kind: "missed", q: x.q, was: "", hint: "" }); } catch (e) { }
    // wrong exam answers (with Habit's knowledge)
    try { for (const w of health.examWrong()) out.push({ kind: "exam", q: w.q, was: w.got, hint: "" }); } catch (e) { }
    return out.filter(p => p.q && p.q.length >= 4 && !known(p.q));
  }

  async function draft(p) {
    const te = isTe(p.q);
    let facts = [];
    // (facts that came from Claude's words are left out: an approved lesson may teach habit-gemma)
    try { const used = {}; facts = await ownBrain.facts(p.q, te ? "te" : "en", used); if (used.claude) facts = []; } catch (e) { }
    const k = localFacts.block(p.q);
    const sys = "You are Habit's careful teacher. Habit is a friendly Telugu/English AI pet app in Andhra Pradesh. Write the CORRECT answer to the question, " +
      "as Habit should say it to people: short (2-5 sentences), simple, warm, in the same language as the question" + (te ? " (Telugu script)" : "") + ". " +
      "Use the facts given when they help. If you are not sure of a fact (a number, date, name), say what to check and where, instead of guessing. " +
      "Write only the answer text.";
    const user = "Question: " + p.q.slice(0, 600) +
      (p.was ? "\n\nHabit's earlier answer (was wrong or not good):\n" + String(p.was).slice(0, 800) : "") +
      (p.hint ? "\n\nThe person's correction:\n" + String(p.hint).slice(0, 600) : "") +
      (k ? "\n\n" + k : "") + (facts.length ? "\n\nFacts from Habit's sources:\n" + facts.join("\n").slice(0, 2400) : "");
    const o = await learn.open.call({ system: sys, messages: [{ role: "user", content: user }], maxTokens: 700, deep: true });
    return { text: String(o.text || "").trim(), model: o.model };
  }

  /** Looks at today's mistakes and prepares up to [max] lessons (needs the open brains). */
  async function run(max = Number(process.env.WORKSHOP_PER_NIGHT || 10)) {
    if (busy) return { busy: true };
    if (!learn.open.on()) return { made: 0, why: "the open brains (Groq) are off or resting" };
    busy = true;
    let made = 0;
    try {
      for (const p of problems().slice(0, max)) {
        try {
          const d = await draft(p);
          if (d.text.length < 5) continue;
          st.items.push({ id: crypto.randomBytes(6).toString("hex"), at: new Date().toISOString(), kind: p.kind, q: p.q.slice(0, 600), was: String(p.was || "").slice(0, 800),
            hint: String(p.hint || "").slice(0, 600), draft: d.text.slice(0, 2000), by: d.model, status: "new" });
          made++;
        } catch (e) { console.error("Workshop: couldn't draft:", String(e.message || e).slice(0, 100)); }
      }
      st.items = st.items.filter(i => i.status === "new" || Date.now() - Date.parse(i.at) < 30 * 86400e3).slice(-300);
      st.lastRun = new Date().toISOString();
      save();
      if (made) console.log("Workshop: " + made + " new lessons wait for the owner's ✅");
      return { made, waiting: st.items.filter(i => i.status === "new").length };
    } finally { busy = false; }
  }

  function list() { return { lastRun: st.lastRun, items: st.items.filter(i => i.status === "new").slice(-60).reverse(), approved: st.items.filter(i => i.status === "approved").length, dropped: st.items.filter(i => i.status === "dropped").length }; }
  /** ✅ the owner approves (optionally with their edited answer): it becomes a lesson every brain uses. */
  function approve(id, text) {
    const it = st.items.find(i => i.id === String(id) && i.status === "new");
    if (!it) return { status: 404, error: "Not found (already done?)." };
    const a = String(text || it.draft).trim();
    const r = gemma.addLesson({ q: it.q, a, topic: "workshop" }, text && text.trim() !== it.draft ? "owner" : "workshop");
    if (r.error) return r;
    it.status = "approved"; it.final = a; it.done = new Date().toISOString(); save();
    return { ok: true };
  }
  function drop(id) {
    const it = st.items.find(i => i.id === String(id) && i.status === "new");
    if (!it) return { status: 404, error: "Not found." };
    it.status = "dropped"; it.done = new Date().toISOString(); save();
    return { ok: true };
  }

  // every night at 02:30 IST
  let ranDay = st.lastRun ? new Date(Date.parse(st.lastRun) + 5.5 * 3600e3).toISOString().slice(0, 10) : "";
  setInterval(() => {
    const ist = new Date(Date.now() + 5.5 * 3600e3);
    if (ist.getUTCHours() === 2 && ist.getUTCMinutes() >= 30 && ranDay !== istDay()) { ranDay = istDay(); run().catch(() => {}); }
  }, 60e3).unref();

  return { run, list, approve, drop, problems };
};
