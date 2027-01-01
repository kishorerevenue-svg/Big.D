// 🩺 The problem diary + 🧪 the daily self-test.
//  - Problem diary: the app sends only the KIND of a problem (words stayed but no answer, mic error number, no answer,
//    too slow), its version and the phone model: counted per day (14 days kept), shown in the hourly report.
//  - Daily self-test (06:40 IST and on demand): every brain gets one small question, and the free today-sources
//    (weather, panchangam, news) are read once. ✅/❌ per part, shown in the hourly report, so a breakage is seen early.
const fs = require("fs");
const path = require("path");

module.exports = function makeHealthCheck({ dataDir, learn, ownBrain, localFacts, web }) {
  const FILE = path.join(dataDir, "trouble.json");
  let diary = {};
  try { diary = JSON.parse(fs.readFileSync(FILE, "utf8")) || {}; } catch (e) { diary = {}; }
  let dirty = false;
  const istDay = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
  const clean = (s, n) => String(s || "").replace(/[^\w .:+\-\/()]/g, "").slice(0, n);

  function note(b) {
    const kind = clean(b.kind, 40);
    if (!kind) return false;
    const d = istDay();
    const day = diary[d] = diary[d] || {};
    const key = [kind, clean(b.code, 40), clean(b.version, 20), clean(b.phone, 40), clean(b.android, 4)].join(" | ");
    if (!day[key] && Object.keys(day).length > 400) return false;
    day[key] = (day[key] || 0) + 1;
    const days = Object.keys(diary).sort();
    while (days.length > 14) delete diary[days.shift()];
    dirty = true;
    return true;
  }
  setInterval(() => { if (dirty) { dirty = false; fs.writeFile(FILE, JSON.stringify(diary), () => {}); } }, 30e3).unref();

  // ---------- 🧪 self-test ----------
  let lastTest = null;
  async function part(name, fn) {
    const t0 = Date.now();
    try { const r = await fn(); return { name, ok: !!r.ok, ms: Date.now() - t0, note: String(r.note || "").slice(0, 120) }; }
    catch (e) { return { name, ok: false, ms: Date.now() - t0, note: String((e.status || "") + " " + (e.message || e)).trim().slice(0, 120) }; }
  }
  const Q = { system: "Reply in one short sentence.", messages: [{ role: "user", content: "తెలుగులో ఒక వాక్యంలో చెప్పు: ఆకాశం ఎందుకు నీలంగా ఉంటుంది?" }], maxTokens: 200 };
  async function selfTest() {
    const tf = ownBrain.todayFacts;
    const parts = await Promise.all([
      part("Groq big brains", async () => {
        if (!learn.open.on()) return { ok: false, note: "off or resting" };
        const o = await learn.open.call(Object.assign({ deep: true }, Q));
        return { ok: o.text.length > 5, note: o.model };
      }),
      part("Gemini", async () => {
        const st = learn.aiStatus();
        if (st.gemini === "off") return { ok: false, note: "no key" };
        const t = (st.geminiToday || {});
        return { ok: !(t.restingUntil > Date.now()), note: "used " + t.used + "/" + t.limit + (t.restingUntil > Date.now() ? " · resting" : "") };
      }),
      part("Server brain", async () => ({ ok: await ownBrain.ready(), note: "gemma ready" })),
      part("Home PC brain", async () => ({ ok: await ownBrain.homeReady(), note: ownBrain.homeWhy() || "linked" })),
      part("Weather (Open-Meteo)", async () => { const w = await tf.weather("weather today"); return { ok: /°C/.test(w), note: w.slice(0, 60) }; }),
      part("Panchangam", async () => { const p = tf.today("ఈరోజు తిథి"); return { ok: p.length > 20, note: p.split("\n")[1] || "" }; }),
      part("News (Google News)", async () => { const n = await tf.timely("gold rate today", false); return { ok: n.length > 20, note: (n.split("\n")[1] || "").slice(0, 60) }; }),
      // 🌐 the website helper on a real public site (26 Dec): opened, read, scrolled once, closed; nothing typed or sent
      part("Website helper (a real site)", async () => { const w = typeof web === "function" ? web() : web; if (!w || !w.check) return { ok: false, note: "not loaded" }; return w.check(); }),
    ]);
    lastTest = { at: new Date().toISOString(), ok: parts.every(p => p.ok || p.name === "Home PC brain"), parts };
    try { fs.writeFileSync(path.join(dataDir, "selftest.json"), JSON.stringify(lastTest)); } catch (e) { }
    console.log("Self-test: " + parts.map(p => (p.ok ? "✅ " : "❌ ") + p.name).join(" · "));
    return lastTest;
  }
  try { lastTest = JSON.parse(fs.readFileSync(path.join(dataDir, "selftest.json"), "utf8")); } catch (e) { }
  // every morning at 06:40 IST (and 3 minutes after the server starts, if today's test hasn't run)
  let ranDay = lastTest ? new Date(Date.parse(lastTest.at) + 5.5 * 3600e3).toISOString().slice(0, 10) : "";
  setTimeout(() => { if (ranDay !== istDay()) { ranDay = istDay(); selfTest().catch(() => {}); } }, 180e3).unref();
  setInterval(() => {
    const ist = new Date(Date.now() + 5.5 * 3600e3);
    if (ist.getUTCHours() === 6 && ist.getUTCMinutes() >= 40 && ranDay !== istDay()) { ranDay = istDay(); selfTest().catch(() => {}); }
    // (1 Jan night) the exam had not run since 26 Dec: a server restart ran the self-test first and marked the day done, so
    // the 06:40 exam never came. The exam keeps its OWN day: from 06:45, once a day, whatever restarted in between
    const h = ist.getUTCHours() + ist.getUTCMinutes() / 60, examDay = lastExam && lastExam.at ? new Date(Date.parse(lastExam.at) + 5.5 * 3600e3).toISOString().slice(0, 10) : "";
    if (h >= 6.75 && examDay !== istDay() && !examBusy) { examBusy = true; runExam().catch(e => console.error("Exam:", e.message)).finally(() => { examBusy = false; }); }
  }, 60e3).unref();
  let examBusy = false;

  // ---------- 📝 the daily subject exam: every brain, every subject, checked automatically ----------
  // Short questions with a known answer; an answer passes when it contains one of the accepted words or numbers.
  const EXAM = [
    { subject: "Maths", q: "What is 17 × 23? Give only the number.", ok: ["391"] },
    { subject: "Maths (Telugu)", q: "ఒక గంటకు 60 నిమిషాలు. 3 గంటలకు ఎన్ని నిమిషాలు? సంఖ్య మాత్రమే చెప్పు.", ok: ["180"] },
    { subject: "Money", q: "Simple interest on Rs 10,000 at 10% per year for 2 years? Give only the amount.", ok: ["2000", "2,000"] },
    { subject: "Reasoning", q: "If today is Monday, what day of the week is it after 10 days? One word.", ok: ["thursday", "గురువారం"] },
    { subject: "Telugu language", q: "తెలుగు పదం 'పుస్తకం' అంటే ఇంగ్లీష్‌లో ఏమిటి? ఒక పదం.", ok: ["book"] },
    { subject: "Science", q: "At sea level, water boils at how many degrees Celsius? Only the number.", ok: ["100"] },
    { subject: "History / GK", q: "Who was the first President of India? Only the name.", ok: ["rajendra", "రాజేంద్ర"] },
    { subject: "Andhra Pradesh", q: "Which district of Andhra Pradesh is Pendurthi mandal in? Only the district name.", ok: ["visakhapatnam", "vishakhapatnam", "విశాఖ"] },
    { subject: "Revenue / land", q: "In Andhra Pradesh land records, what does ROR stand for?", ok: ["record of rights", "records of rights"] },
    { subject: "Programming", q: "In Python, what does len([4, 5, 6, 7]) return? Only the number.", ok: ["4"], exact: true },
    { subject: "Programming (code)", q: "Write one line of JavaScript that reverses a string s. Only the code.", ok: ["reverse()", ".reverse"] },
    { subject: "Land measure", q: "2 ఎకరాల 35 సెంట్లు ఎన్ని గజాలు? సంఖ్య మాత్రమే చెప్పు.", ok: ["11374", "11,374"] },
    { subject: "Village interest", q: "50,000 రూపాయలకు 2 రూపాయల వడ్డీ 10 నెలలకు ఎంత? వడ్డీ మాత్రమే చెప్పు.", ok: ["10000", "10,000"] },
    { subject: "Health / safety", q: "Which phone number do you call for an ambulance in India? Only the number.", ok: ["108"] },
  ];
  // (1 Jan night, the owner: "I asked you to set exams for everything — court cases, other departments") an OPEN question
  // bank beside the 14 above: server/exam-bank.json (in the code) + DATA_DIR/exam-bank.json (added later, no code change).
  // Each day the exam takes the 14 + the next 12 of the bank in turn, so every subject gets marks within a few days
  function bank() {
    let out = [];
    for (const f of [path.join(__dirname, "exam-bank.json"), path.join(dataDir, "exam-bank.json")]) { try { const j = JSON.parse(fs.readFileSync(f, "utf8")); if (Array.isArray(j)) out = out.concat(j.filter(e => e && e.subject && e.q && Array.isArray(e.ok) && e.ok.length)); } catch (e) { } }
    return out;
  }
  function todaysExam() {
    const b = bank(); if (!b.length) return EXAM;
    const day = Math.floor((Date.now() + 5.5 * 3600e3) / 86400e3), n = Math.min(12, b.length), start = (day * n) % b.length;
    return EXAM.concat(Array.from({ length: n }, (_, k) => b[(start + k) % b.length]));
  }
  const passes = (e, a) => {
    const t = String(a || "").toLowerCase().replace(/<think>[\s\S]*?<\/think>/g, "");
    if (e.exact) return new RegExp("(^|[^0-9])" + e.ok[0] + "([^0-9]|$)").test(t.replace(/\[4, 5, 6, 7\]/g, ""));
    return e.ok.some(w => t.includes(w.toLowerCase()));
  };
  async function examOne(name, ask, list) {
    const out = { brain: name, right: 0, of: 0, wrong: [], ms: 0, error: "", bySubject: {} };   // (1 Jan) per subject, for the graduation table
    const t0 = Date.now(); let fails = 0;
    for (const e of list) {
      // (2 Jan: one empty PC answer or one "rests a little" ended a brain's whole exam at question 9 of 26) a question that
      // fails is asked once more (after the minute turns over for a limit); three failures in a row end that brain's exam
      try { let a, tries = 0; for (;;) { try { a = await ask(e.q); break; } catch (er) { if (++tries >= 2) throw er; await new Promise(r => setTimeout(r, er.status === 429 ? 65000 : 5000)); } }
        fails = 0; out.of++; const okk = passes(e, a); (out._sub = out._sub || {}); const sb = out._sub[e.subject] || (out._sub[e.subject] = [0, 0]); sb[1]++; if (okk) sb[0]++; out.bySubject[e.subject] = Math.round(100 * sb[0] / sb[1]) / 100; if (okk) out.right++; else { out.wrong.push(e.subject + ": " + String(a).replace(/\s+/g, " ").slice(0, 50)); out.wrongQ = (out.wrongQ || []).concat([{ q: e.q, got: String(a).slice(0, 300) }]); } }
      catch (err) { out.error = String((err.status || "") + " " + (err.message || err)).trim().slice(0, 80); out.skipped = (out.skipped || 0) + 1; if (++fails >= 3) break; }
    }
    delete out._sub;   // (2 Jan) bySubject = the share right when a subject has several questions (the last one had overwritten the rest)
    out.ms = Math.round((Date.now() - t0) / Math.max(1, out.of));
    return out;
  }
  // each brain answers WITH Habit's own knowledge (the owner's lessons + local facts), as people get it in the app
  const sysFor = q => { const k = localFacts ? localFacts.block(q) : ""; return "Answer briefly and correctly." + (k ? "\n\n" + k : ""); };
  async function exam() {
    const brains = [], LIST = todaysExam();
    if (learn.open.on()) for (const m of learn.open.models())
      brains.push(["🟣 " + m.split("/").pop(), q => learn.open.call({ system: sysFor(q), messages: [{ role: "user", content: q }], maxTokens: 300, only: m }).then(o => o.text), LIST]);
    if (learn.geminiOn()) brains.push(["🔷 Gemini", q => learn.gemini({ system: sysFor(q), messages: [{ role: "user", content: q }], maxTokens: 300 }).then(o => o.text), LIST]);
    // (15 Dec) the home PC answers on its processor only (no fast graphics card): 4 minutes a question, 6 questions
    // (1 Jan) the PC answers on its graphics card now, without "thinking" (a few seconds a question): all the questions, so
    // every subject has a mark for the graduation table
    if (await ownBrain.homeReady()) brains.push(["🏠 PC brain " + ownBrain.homeModel(), q => ownBrain.askPlain(q, "home", 240000, sysFor(q)), LIST]);
    if (await ownBrain.ready()) brains.push(["🖥 Server brain " + ownBrain.model(), q => ownBrain.askPlain(q, "here", 120000, sysFor(q)), EXAM.slice(0, 4)]);   // (slow: 4 questions)
    const results = [];
    // 🧮 the questions the calculator answers for people before any brain sees them
    const calc = require("./calc.js"); results.push(await examOne("🧮 Exact calculator", async q => { const r = calc.direct(q, "auto"); return r ? r.reply : "(no answer)"; }, EXAM.filter(e => /Maths|Money|Reasoning|Land measure|Village interest/.test(e.subject))));
    for (const [name, ask, list] of brains) results.push(await examOne(name, ask, list));   // one brain at a time (gentle on limits)
    console.log("Exam: " + results.map(r => r.brain + " " + r.right + "/" + r.of).join(" · "));
    return { at: new Date().toISOString(), results };
  }
  let lastExam = null;
  try { lastExam = JSON.parse(fs.readFileSync(path.join(dataDir, "exam.json"), "utf8")); } catch (e) { }
  let onPcWrong = null;
  async function runExam() {
    lastExam = await exam();
    try { const pc = lastExam.results.find(r => /PC brain/.test(r.brain)); if (pc && pc.wrongQ && onPcWrong) onPcWrong(pc.wrongQ); } catch (e) { }
    try { fs.writeFileSync(path.join(dataDir, "exam.json"), JSON.stringify(lastExam)); } catch (e) { }
    return lastExam;
  }

  /** The report: the last 3 days of the problem diary, most frequent first, and the last self-test. */
  function report() {
    const days = Object.keys(diary).sort().slice(-3).reverse();
    return { trouble: days.map(d => ({ day: d, total: Object.values(diary[d]).reduce((a, b) => a + b, 0),
      items: Object.entries(diary[d]).sort((a, b) => b[1] - a[1]).slice(0, 30).map(([k, n]) => n + "× " + k) })), selfTest: lastTest,
      exam: lastExam && { at: lastExam.at, results: lastExam.results.map(({ wrongQ, ...r }) => r) } };
  }
  /** The big brains' wrong exam answers (the small server brain's are expected): for the workshop. */
  function examWrong() {
    const out = [];
    for (const r of (lastExam && lastExam.results) || []) if (!/Server brain/.test(r.brain)) for (const w of r.wrongQ || []) if (!out.some(x => x.q === w.q)) out.push(w);
    return out;
  }
  return { note, selfTest, report, runExam, examWrong, setOnPcWrong: f => { onPcWrong = f; } };
};
