// 🩺 The problem diary + 🧪 the daily self-test.
//  - Problem diary: the app sends only the KIND of a problem (words stayed but no answer, mic error number, no answer,
//    too slow), its version and the phone model: counted per day (14 days kept), shown in the hourly report.
//  - Daily self-test (06:40 IST and on demand): every brain gets one small question, and the free today-sources
//    (weather, panchangam, news) are read once. ✅/❌ per part, shown in the hourly report, so a breakage is seen early.
const fs = require("fs");
const path = require("path");

module.exports = function makeHealthCheck({ dataDir, learn, ownBrain }) {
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
  }, 60e3).unref();

  /** The report: the last 3 days of the problem diary, most frequent first, and the last self-test. */
  function report() {
    const days = Object.keys(diary).sort().slice(-3).reverse();
    return { trouble: days.map(d => ({ day: d, total: Object.values(diary[d]).reduce((a, b) => a + b, 0),
      items: Object.entries(diary[d]).sort((a, b) => b[1] - a[1]).slice(0, 30).map(([k, n]) => n + "× " + k) })), selfTest: lastTest };
  }
  return { note, selfTest, report };
};
