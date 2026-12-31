// 🔁 The brain-switch drill: Habit finds its own gaps, without the owner having to ask.
// The owner (9 Dec): "every time I ask, you find a gap and fix it — but nobody finds them by themselves". This drill does.
// Every day (and when the owner asks) the same everyday requests go through EVERY brain path Habit has:
//   • "big": whichever big brain answers now (Claude, Gemini or the open brains), and
//   • "own": our own brains only (the self brain and habit-gemma), as when every big brain is out.
// Each answer is checked: did the phone really get the action (call, alarm, play…)? Did it promise something it didn't
// do? Did it answer in the language it was asked in? Every miss goes into the problem diary, which the Lab reads before
// it plans, so the fix is planned by Habit itself; the numbers show in the Programmer room.
// The list of requests is open: it grows by itself (growing lists), and every item gets its turn.
const fs = require("fs");
let PAGES = []; try { PAGES = require("./ownhands.js").PAGES || []; } catch (e) { }
const path = require("path");

const SEED = [
  "అమ్మకి కాల్ చెయ్యి ⟂ call", "call Ravi ⟂ call", "రేపు ఉదయం 6 గంటలకు అలారం పెట్టు ⟂ alarm", "set an alarm for 5:30 am ⟂ alarm",
  "10 నిమిషాలు టైమర్ పెట్టు ⟂ timer", "timer for 3 minutes ⟂ timer", "రాత్రి 9 గంటలకు మందులు వేసుకోమని గుర్తు చెయ్యి ⟂ reminder",
  "remind me at 7 pm to pay the electricity bill ⟂ reminder", "యూట్యూబ్ ఓపెన్ చెయ్యి ⟂ open_app", "open camera ⟂ open_app",
  "ఆఫీస్ పేజీ తెరువు ⟂ open_page", "open my tasks page ⟂ open_page", "వెంకటేశ్వర స్వామి పాటలు పెట్టు ⟂ play", "play a Ghantasala song ⟂ play",
  "ఆట ఆడదాం ⟂ game", "let's play quiz ⟂ game", "పాలు లిస్ట్‌లో పెట్టు ⟂ todo_add", "add buy rice to my list ⟂ todo_add",
  "గ్యాస్ బుకింగ్ నంబర్ 1234 అని నోట్ చేసుకో ⟂ note_save", "note: meeting at collectorate on Friday ⟂ note_save",
  "కాల్ ఎలా చేయాలి? ⟂ none", "how do I set an alarm? ⟂ none", "నాకు ఈరోజు చాలా బోర్‌గా ఉంది ⟂ none", "tell me a joke ⟂ none",
];
const LISTNAME = "switch-drill";
const PROMISE = /సెట్ చేశా|సెట్ చేస్త|పెట్టాను|గుర్తు చేస్తా|ప్లే చేస్త|ఓపెన్ చేస్త|తెరుస్త|కాల్ చేస్త|కలుపుతున్నా|సేవ్ చేశా|నోట్ చేశా|రాసుకున్నా|జోడించా|చేర్చా|పెడుతున్నా|\b(i'?ve set|reminder (is )?set|alarm (is )?set|timer (is )?set|saved|noted|added|playing|opening|calling)\b/i;
const TE = /[ఀ-౿]/;

module.exports = function makeDrill({ dataDir, lists, health }) {
  const FILE = path.join(dataDir, "drill.json");
  let st = { runs: [] };
  try { st = JSON.parse(fs.readFileSync(FILE, "utf8")); } catch (e) { }
  const save = () => { try { fs.writeFileSync(FILE, JSON.stringify(st)); } catch (e) { } };
  let ask = null, running = false;
  if (lists) lists.seed(LISTNAME, SEED, "everyday things people say to a phone helper app in Telugu (Telugu script or English letters) or English, " +
    "each written exactly as: the words ⟂ the phone action it needs. Actions: call, alarm, timer, reminder, open_app, open_page, play, game, todo_add, note_save, " +
    "(open_page is only for Habit's own pages: home, chats, files, office, tasks, vault, media, translate, family, govt, safety, pet settings, code school) " +
    "or none (questions, chat, feelings, 'how do I…' — nothing must happen on the phone). Mix commands and look-alike questions.");

  const parse = t => { const [q, w] = String(t).split("⟂").map(x => x.trim()); return q && w ? { q, want: w.toLowerCase() } : null; };
  const within = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error("no answer in " + ms / 1000 + " s")), ms).unref())]);

  function judge(c, out) {
    const acts = (out && Array.isArray(out.actions) ? out.actions : []).map(a => a && a.type);
    const reply = String((out && out.reply) || "");
    const miss = [];
    if (c.want === "none") { if (acts.some(a => ["call", "alarm", "reminder", "timer"].includes(a))) miss.push("did " + acts.join(",") + " for a question"); }
    // (31 Dec) "open my subscription details page": Habit has no such page — the right answer is no fake app and an honest
    // word, so a made-up page is a miss only when an app called by that name is "opened"
    else if (c.want === "open_page" && !PAGES.some(([re]) => re.test(c.q)) && !/home|హోమ్/i.test(c.q)) { if (acts.includes("open_app")) miss.push("opened an app for a page Habit doesn't have"); }
    else if (!acts.includes(c.want)) miss.push("no " + c.want + " action" + (acts.length ? " (gave " + acts.join(",") + ")" : ""));
    if (!acts.length && PROMISE.test(reply)) miss.push("promised in words, did nothing");
    if (reply && TE.test(c.q) && !TE.test(reply)) miss.push("asked in Telugu, answered in English letters");
    if (reply && !TE.test(c.q) && /^[\x00-\x7F\s]+$/.test(c.q) && TE.test(reply) && !/telugu|తెలుగు/i.test(c.q + " " + reply.slice(0, 120))) miss.push("asked in English, answered in Telugu");
    return miss;
  }

  async function run(n = 12, why = "daily") {
    if (!ask || running) return { ok: false, note: running ? "already running" : "not ready" };
    running = true;
    const r = { at: new Date().toISOString(), why, paths: { big: { ok: 0, of: 0 }, own: { ok: 0, of: 0 } }, misses: [] };
    try {
      const cases = [];
      for (let i = 0; i < n * 2 && cases.length < n; i++) { const c = parse(lists ? lists.pick(LISTNAME) : SEED[i % SEED.length]); if (c && !cases.some(x => x.q === c.q)) cases.push(c); }
      for (const c of cases) for (const p of ["big", "own"]) {
        const lang = TE.test(c.q) ? "te" : "en";
        const ctx = { pet: "puppy", now: new Date().toISOString(), tz: "Asia/Kolkata", todos: [], notes: [], memories: [], speaker: "", heardAlt: [], knowledge: "", uid: "", learn: false, why: "", admin: false, phone: false, device: "drill" };
        let out = null, miss;
        try { out = await within(ask([{ role: "user", content: c.q }], lang, ctx, p === "own"), 120e3); miss = judge(c, out); }
        catch (e) { miss = ["no answer: " + String(e.userMessage || e.message || e).slice(0, 80)]; }
        r.paths[p].of++;
        if (!miss.length) r.paths[p].ok++;
        else {
          const brain = (out && (out.brain || out.via)) || p;
          r.misses.push({ path: p, brain, q: c.q, want: c.want, miss, reply: String((out && out.reply) || "").slice(0, 140), acts: (out && out.actions || []).map(a => a.type) });
          try { health.note({ kind: "drill " + p + " (" + brain + "): " + miss[0], code: c.want, phone: c.q.slice(0, 40) }); } catch (e) { }
        }
      }
    } finally { running = false; }
    st.runs.unshift(r); st.runs = st.runs.slice(0, 60); save();
    console.log("Switch drill: big " + r.paths.big.ok + "/" + r.paths.big.of + " · own " + r.paths.own.ok + "/" + r.paths.own.of + (r.misses.length ? " · misses: " + r.misses.slice(0, 4).map(m => m.path + " '" + m.q.slice(0, 30) + "' " + m.miss[0]).join(" | ") : ""));
    return r;
  }

  // once a day, at about 7:10 in the morning (India), after the self-test
  const istDay = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
  setInterval(() => {
    const ist = new Date(Date.now() + 5.5 * 3600e3);
    if (ist.getUTCHours() === 7 && ist.getUTCMinutes() >= 10 && st.ranDay !== istDay()) { st.ranDay = istDay(); save(); run().catch(() => {}); }
  }, 60e3).unref();

  function report() {
    const last = st.runs[0];
    const trend = st.runs.slice(0, 7).map(x => ({ day: x.at.slice(0, 10), big: x.paths.big.ok + "/" + x.paths.big.of, own: x.paths.own.ok + "/" + x.paths.own.of }));
    return { last, trend, cases: lists ? lists.all(LISTNAME).length : SEED.length, running };
  }
  return { run, report, setAsk: f => { ask = f; } };
};
