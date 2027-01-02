// 🎓 THE PC BRAIN LEARNS FROM ITS OWN WORK (16 Dec, the owner: "more work on the PC — then our brain on the PC learns too").
// A brain doesn't learn just by answering; it learns when its answers are marked and the marks go into training. So every
// piece of work our own brain (habit-gemma) does on the home PC is kept; an OPEN teacher brain (gpt-oss / Qwen — open
// licences; never Claude or Gemini, by their terms) gives it a mark and writes a better answer. That makes a pair:
// "better" vs "ours". Good answers (8+/10) become plain lessons; weak ones become pairs that teach it what to prefer (the
// weekly training reads them: habit-lessons/pc-pairs.jsonl). Shown with numbers in the status (id pc-learn).
"use strict";
const fs = require("fs");
const path = require("path");

module.exports = function makePcLearn({ DATA_DIR, learn }) {
  const F = path.join(DATA_DIR, "pc-learn.json");
  let st = { waiting: [], pairs: [], good: 0, weak: 0, marked: 0, avg: 0, pushedAt: 0 };
  try { st = Object.assign(st, JSON.parse(fs.readFileSync(F, "utf8"))); } catch (e) { }
  const save = () => { try { fs.writeFileSync(F, JSON.stringify(st)); } catch (e) { } };
  const flat = m => typeof m.content === "string" ? m.content : (m.content || []).filter(c => c.type === "text").map(c => c.text).join("\n");

  /** A piece of work the PC's brain just did. */
  function record({ system, messages, text }) {
    const prompt = (messages || []).map(m => (m.role === "user" ? "" : m.role + ": ") + flat(m)).join("\n").slice(-3000);
    if (!prompt.trim() || !String(text || "").trim()) return;
    st.waiting.push({ at: Date.now(), system: String(system || "").slice(0, 2500), prompt, ours: String(text).slice(0, 4000) });
    st.waiting = st.waiting.slice(-300); save();
  }

  // 🎓 (23 Dec, the owner: "learning matters more than replies") people's GENERAL questions (the brain marked the answer
  // right for anyone: no name, place, list or memory in it) answered by a free brain are marked too (the PC on or off),
  // in the background, so nobody waits. An open brain's or our own brain's answer may be kept as it is (open licences);
  // Gemini's never is (its terms don't allow training on its words): from those only the teacher's own better answer is kept.
  // Phone numbers, e-mails and long numbers are taken out first.
  const scrub = t => String(t == null ? "" : t)
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "[email]")
    .replace(/\+?\d[\d -]{6,}\d/g, m => (m.replace(/\D/g, "").length >= 9 ? "[number]" : m))
    .replace(/\b[A-Z]{5}\d{4}[A-Z]\b/g, "[pan]");
  const REAL_SYSTEM = "You are Habit, a friendly helper for people in Andhra Pradesh. Answer in the language of the question (Telugu script, Telugu in English letters, or English), briefly, correctly and kindly. If you don't know, say so.";
  const KEEPS = new Set(["open", "own"]);      // whose words may be a lesson as they are
  const MAY_MARK = new Set(["open", "own", "gemini"]);
  /** A person's general question and the free brain's answer ([by]: open, own or gemini; never Claude's). true = kept. */
  // (2 Jan) exam: our PC brain's WRONG exam answers go first in the queue (short answers allowed) — the open teacher marks
  // them and writes the right answer, which becomes the lesson (never the exam's answer key, which Claude wrote)
  function recordReal({ question, answer, by, exam = false }) {
    const q = scrub(question).trim(), a = scrub(answer).trim();
    if (!MAY_MARK.has(by) || q.length < 8 || q.length > 1500 || a.length < (exam ? 1 : 30)) return false;
    if (st.waiting.some(w => w.prompt === q)) return false;
    st.waiting[exam ? "unshift" : "push"]({ at: Date.now(), system: REAL_SYSTEM, prompt: q, ours: a.slice(0, 4000), by, real: true, exam: exam || undefined });
    st.waiting = st.waiting.slice(-300); st.real = (st.real || 0) + 1; save();
    return true;
  }

  const TEACH = `You are a strict, fair teacher for a small AI model ("ours"). You get a task (the instructions and the request) and ours's answer.
Mark the answer 1–10 for correctness, following the instructions (format too), usefulness and clear language (Telugu or English as asked).
Then write the BEST answer to the same task yourself, following the same instructions and format exactly.
Reply with JSON only: {"score": <1-10>, "why": "one short line", "better": "your complete best answer"}`;

  /** The teacher marks one piece (open brains only, at the day's pace, so people and the junior keep their room). */
  async function markOne() {
    const w = st.waiting.shift(); if (!w) return false;
    // (2 Jan, the watchdog: by 09:00 IST the feeds, the model box and the lists had used the teachers' room, and teaching
    // stopped at 40% left while background work goes on to 35% — teaching came LAST) teaching our brain comes first: it
    // waits only when the day's room is nearly gone (15% kept for people; an exam mistake is taught down to 5%)
    const floor = w.exam ? 0.05 : 0.15;
    if (learn.open.dayLeft && learn.open.dayLeft() < floor) { st.waiting.unshift(w); return false; }
    if (!w.exam && learn.open.paceOk && !learn.open.paceOk() && learn.open.dayLeft && learn.open.dayLeft() < 0.5) { st.waiting.unshift(w); return false; }
    try {
      // (1 Jan) a Gemini answer is not even SHOWN to the teacher: its lesson must be the open brain's own work, not a
      // rewrite of Gemini's words — it answers the question from nothing (score 1 = "no answer of ours to keep")
      const gem = w.by && !KEEPS.has(w.by);
      const out = await learn.open.call({ system: TEACH, maxTokens: 1800, messages: [{ role: "user", content: "INSTRUCTIONS:\n" + w.system.slice(0, 1800) + "\n\nREQUEST:\n" + w.prompt.slice(0, 2200) + "\n\nOURS'S ANSWER:\n" + (gem ? "(none — write the best answer yourself; give score 1)" : w.ours.slice(0, 2500)) }] });
      const t = String(out.text || ""); const j = JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1));
      const score = Math.max(1, Math.min(10, Number(j.score) || 0)), better = String(j.better || "").trim();
      st.marked++; st.avg = Math.round(((st.avg * (st.marked - 1)) + score) / st.marked * 10) / 10;
      const keep = !w.by || KEEPS.has(w.by);       // (the PC's own work has no "by": it is ours)
      const from = w.real ? "real" : "pc";
      if (score >= 8) { if (keep) { st.good++; st.pairs.push({ system: w.system, prompt: w.prompt, chosen: w.ours, score, by: out.model, from }); } }
      else if (better.length > 20) {
        st.weak++;
        st.pairs.push(keep ? { system: w.system, prompt: w.prompt, chosen: better, rejected: w.ours, score, why: String(j.why || "").slice(0, 200), by: out.model, from }
          : { system: w.system, prompt: w.prompt, chosen: better, score, why: String(j.why || "").slice(0, 200), by: out.model, from });   // (a Gemini answer is never kept)
      }
      st.pairs = st.pairs.slice(-4000); save();
      return true;
    } catch (e) { st.waiting.unshift(w); save(); return false; }
  }
  setInterval(() => { markOne().catch(() => {}); }, 12 * 60e3).unref();

  /** The pairs go next to the owner's lessons on Hugging Face (private), where the weekly training reads them. */
  async function push() {
    const token = String(process.env.HF_TOKEN || "").trim(); if (!token || (!st.pairs.length && !st.waiting.length)) return { ok: false };
    const base = (process.env.HF_BASE || "https://huggingface.co").replace(/\/+$/, ""), H = { authorization: "Bearer " + token };
    const who = await fetch(base + "/api/whoami-v2", { headers: H, signal: AbortSignal.timeout(20000) }).then(r => r.json()).catch(() => ({}));
    if (!who.name) return { ok: false };
    const content = Buffer.from(st.pairs.map(p => JSON.stringify(p)).join("\n"), "utf8").toString("base64");
    const body = [{ key: "header", value: { summary: "Our PC brain's work, marked by an open teacher brain", description: "" } },
      { key: "file", value: { content, path: "pc-pairs.jsonl", encoding: "base64" } },
      // (1 Jan) the lesson line: the waiting QUESTIONS only (already scrubbed), for Big Gemma to answer in the weekly run
      { key: "file", value: { content: Buffer.from(st.waiting.map(w => JSON.stringify({ q: w.prompt.slice(0, 1500), real: !!w.real })).join("\n"), "utf8").toString("base64"), path: "pc-waiting.jsonl", encoding: "base64" } }]
      .map(x => JSON.stringify(x)).join("\n");
    const r = await fetch(base + "/api/datasets/" + who.name + "/habit-lessons/commit/main", { method: "POST", headers: Object.assign({ "content-type": "application/x-ndjson" }, H), body, signal: AbortSignal.timeout(60000) });
    if (r.ok) { st.pushedAt = Date.now(); save(); }
    return { ok: r.ok };
  }
  setInterval(() => push().catch(() => {}), 6 * 3600e3).unref();

  function status() {
    return "🎓 Habit learns from its work: " + (st.real ? st.real + " of people's general questions taken for the teacher · " : "") + st.marked + " answers marked (average " + st.avg + "/10) · " + st.good + " good ones kept as lessons · " +
      st.weak + " weak ones with the teacher's better answer · " + st.waiting.length + " waiting for the teacher" + (st.pushedAt ? " · sent to the training store " + new Date(st.pushedAt).toISOString().slice(0, 16).replace("T", " ") : "");
  }
  return { record, recordReal, status, push, markOne };
};
