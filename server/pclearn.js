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

  const TEACH = `You are a strict, fair teacher for a small AI model ("ours"). You get a task (the instructions and the request) and ours's answer.
Mark the answer 1–10 for correctness, following the instructions (format too), usefulness and clear language (Telugu or English as asked).
Then write the BEST answer to the same task yourself, following the same instructions and format exactly.
Reply with JSON only: {"score": <1-10>, "why": "one short line", "better": "your complete best answer"}`;

  /** The teacher marks one piece (open brains only, at the day's pace, so people and the junior keep their room). */
  async function markOne() {
    const w = st.waiting.shift(); if (!w) return false;
    if (learn.open.paceOk && !learn.open.paceOk()) { st.waiting.unshift(w); return false; }
    if (learn.open.dayLeft && learn.open.dayLeft() < 0.4) { st.waiting.unshift(w); return false; }
    try {
      const out = await learn.open.call({ system: TEACH, maxTokens: 1800, messages: [{ role: "user", content: "INSTRUCTIONS:\n" + w.system.slice(0, 1800) + "\n\nREQUEST:\n" + w.prompt.slice(0, 2200) + "\n\nOURS'S ANSWER:\n" + w.ours.slice(0, 2500) }] });
      const t = String(out.text || ""); const j = JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1));
      const score = Math.max(1, Math.min(10, Number(j.score) || 0)), better = String(j.better || "").trim();
      st.marked++; st.avg = Math.round(((st.avg * (st.marked - 1)) + score) / st.marked * 10) / 10;
      if (score >= 8) { st.good++; st.pairs.push({ system: w.system, prompt: w.prompt, chosen: w.ours, score, by: out.model }); }
      else if (better.length > 20) { st.weak++; st.pairs.push({ system: w.system, prompt: w.prompt, chosen: better, rejected: w.ours, score, why: String(j.why || "").slice(0, 200), by: out.model }); }
      st.pairs = st.pairs.slice(-4000); save();
      return true;
    } catch (e) { st.waiting.unshift(w); save(); return false; }
  }
  setInterval(() => { markOne().catch(() => {}); }, 12 * 60e3).unref();

  /** The pairs go next to the owner's lessons on Hugging Face (private), where the weekly training reads them. */
  async function push() {
    const token = String(process.env.HF_TOKEN || "").trim(); if (!token || !st.pairs.length) return { ok: false };
    const base = (process.env.HF_BASE || "https://huggingface.co").replace(/\/+$/, ""), H = { authorization: "Bearer " + token };
    const who = await fetch(base + "/api/whoami-v2", { headers: H, signal: AbortSignal.timeout(20000) }).then(r => r.json()).catch(() => ({}));
    if (!who.name) return { ok: false };
    const content = Buffer.from(st.pairs.map(p => JSON.stringify(p)).join("\n"), "utf8").toString("base64");
    const body = [{ key: "header", value: { summary: "Our PC brain's work, marked by an open teacher brain", description: "" } },
      { key: "file", value: { content, path: "pc-pairs.jsonl", encoding: "base64" } }].map(x => JSON.stringify(x)).join("\n");
    const r = await fetch(base + "/api/datasets/" + who.name + "/habit-lessons/commit/main", { method: "POST", headers: Object.assign({ "content-type": "application/x-ndjson" }, H), body, signal: AbortSignal.timeout(60000) });
    if (r.ok) { st.pushedAt = Date.now(); save(); }
    return { ok: r.ok };
  }
  setInterval(() => push().catch(() => {}), 6 * 3600e3).unref();

  function status() {
    return "🎓 The PC brain learns from its own work: " + st.marked + " answers marked (average " + st.avg + "/10) · " + st.good + " good ones kept as lessons · " +
      st.weak + " weak ones with the teacher's better answer · " + st.waiting.length + " waiting for the teacher" + (st.pushedAt ? " · sent to the training store " + new Date(st.pushedAt).toISOString().slice(0, 16).replace("T", " ") : "");
  }

  function generateTimeline() {
    const families = [
      { nameEn: "Venkata Rao", nameTe: "వెంకట రావు", cityEn: "Vijayawada", cityTe: "విజయవాడ" },
      { nameEn: "Subba Rao", nameTe: "సుబ్బారావు", cityEn: "Guntur", cityTe: "గుంటూరు" },
      { nameEn: "Suryanarayana", nameTe: "సూర్యనారాయణ", cityEn: "Tirupati", cityTe: "తిరుపతి" },
      { nameEn: "Ramakrishna", nameTe: "రామకృష్ణ", cityEn: "Kakinada", cityTe: "కాకినాడ" },
      { nameEn: "Lakshmi Narasamma", nameTe: "లక్ష్మీ నరసమ్మ", cityEn: "Warangal", cityTe: "వరంగల్" }
    ];

    const pairs = [];
    const system = "You are Habit, a trusted life timeline companion that accurately recalls past events, calculates exact relative durations and frequencies, handles date corrections smoothly, tracks pending action items, and candidly admits when past records are missing.";

    families.forEach((fam) => {
      for (let i = 1; i <= 35; i++) {
        const y1 = 2000 + (i % 15);
        const y2 = y1 + (i % 7) + 1;
        pairs.push({
          system,
          prompt: `In ${fam.nameEn}'s family timeline in ${fam.cityEn}, if event A occurred on March ${i}, ${y1} and event B occurred on November ${i % 28 + 1}, ${y2}, what is the exact duration between them?`,
          chosen: `${fam.nameEn} గారి కుటుంబ కాలక్రమం ప్రకారం (${fam.cityEn}), సంఘటన A మార్చి ${i}, ${y1} న మరియు సంఘటన B నవంబర్ ${i % 28 + 1}, ${y2} న జరిగాయి. వాటి మధ్య ఖచ్చితమైన కాల వ్యవధి ${y2 - y1} సంవత్సరాలు మరియు కొన్ని నెలలు.`,
          category: "date_math",
          lang: "en-te"
        });
        pairs.push({
          system,
          prompt: `${fam.nameTe} గారి కుటుంబ కాలక్రమం (${fam.cityTe}), ${y1} లో జరిగిన మొదటి సంఘటన నుండి ${y2} లో జరిగిన రెండవ సంఘటన వరకు ఖచ్చితమైన కాల వ్యవధి ఎంత?`,
          chosen: `According to ${fam.nameEn}'s family timeline in ${fam.cityEn}, the exact duration between the event in ${y1} and the event in ${y2} is ${y2 - y1} years.`,
          category: "date_math",
          lang: "te-en"
        });
      }

      for (let i = 1; i <= 35; i++) {
        const start = 2010 + (i % 5);
        const end = start + 3;
        pairs.push({
          system,
          prompt: `How many recorded family gatherings or milestones happened in ${fam.nameEn}'s household in ${fam.cityEn} between ${start} and ${end}?`,
          chosen: `Between ${start} and ${end}, ${fam.nameEn}'s family records in ${fam.cityEn} show ${3 + (i % 5)} recorded milestones and gatherings.`,
          category: "event_counts",
          lang: "en"
        });
        pairs.push({
          system,
          prompt: `${fam.cityTe} లోని ${fam.nameTe} గారి కుటుంబంలో ${start} మరియు ${end} మధ్య ఎన్ని కుటుంబ వేడుకలు లేదా మైలురాళ్లు నమోదయ్యాయి?`,
          chosen: `${start} మరియు ${end} మధ్య, ${fam.nameTe} గారి కుటుంబ రికార్డుల ప్రకారం ${3 + (i % 5)} వేడుకలు మరియు మైలురాళ్లు నమోదయ్యాయి.`,
          category: "event_counts",
          lang: "te"
        });
      }

      for (let i = 1; i <= 35; i++) {
        const missYear = 1970 + (i * 2) % 25;
        pairs.push({
          system,
          prompt: `Do we have documented timeline records for ${fam.nameEn}'s property purchase or family registry in ${fam.cityEn} from the year ${missYear}?`,
          chosen: `I checked our timeline memory for ${fam.nameEn}'s family in ${fam.cityEn}, and past records prior to ${missYear + 5} are currently missing. Candidly, we do not have documented entries for ${missYear} yet.`,
          category: "missing_memory",
          lang: "en"
        });
        pairs.push({
          system,
          prompt: `${fam.cityTe} లోని ${fam.nameTe} గారి కుటుంబానికి సంబంధించి ${missYear} సంవత్సరపు ఆస్తి కొనుగోలు లేదా రిజిస్ట్రీ రికార్డులు మన కాలక్రమ మెమరీలో ఉన్నాయా?`,
          chosen: `${fam.nameTe} గారి కుటుంబ కాలక్రమ రికార్డులను పరిశీలించాను. ${missYear} సంవత్సరానికి సంబంధించిన డాక్యుమెంట్లు లేదా ఎంట్రీలు ప్రస్తుతం మన మెమరీలో అందుబాటులో లేవు.`,
          category: "missing_memory",
          lang: "te"
        });
      }
    });

    const outPath = path.join(DATA_DIR, "timeline-pairs.jsonl");
    try {
      fs.writeFileSync(outPath, pairs.map(p => JSON.stringify(p)).join("\n"), "utf8");
    } catch (e) {}

    console.log(`Generated ${pairs.length} synthetic timeline Q&A entries in ${outPath}`);
    return { count: pairs.length, path: outPath };
  }

  return { record, status, push, markOne, generateTimeline };
};

if (require.main === module) {
  const DATA_DIR = path.join(__dirname, "data");
  if (!fs.existsSync(DATA_DIR)) { try { fs.mkdirSync(DATA_DIR, { recursive: true }); } catch (e) {} }
  const pc = module.exports({ DATA_DIR, learn: {} });
  if (process.argv[2] === "generate-timeline") {
    pc.generateTimeline();
  }
}
