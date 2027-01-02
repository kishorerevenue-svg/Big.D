// ⏳ Big jobs — serious work (court instructions, para-wise remarks, replies, reports) that came at a minute when every
// big brain was busy. (31 Dec, Claude's exam: such a request got the smallest brain's nonsense after 111 s, and the phone
// gives up at 60 s anyway.) It is kept here, written when a big brain is free (tried every 3 minutes, for up to a day),
// kept in the person's own files, and shown to them with their next message.
const fs = require("fs"), path = require("path");
module.exports = function makeBigJobs({ DATA_DIR, learn, run, onReady = null }) {
  const F = path.join(DATA_DIR, "bigjobs.json");
  let db = { jobs: [], stats: { added: 0, written: 0, gaveUp: 0 } };
  try { db = Object.assign(db, JSON.parse(fs.readFileSync(F, "utf8"))); } catch (e) { }
  const save = () => { try { fs.writeFileSync(F, JSON.stringify(db)); } catch (e) { } };
  let busy = false;
  function add(uid, messages, lang, asked) {
    // (1 Jan: the same request queued twice was delivered twice) one job per person and request
    const same = db.jobs.find(j => j.uid === uid && j.asked === String(asked).slice(0, 300) && (j.state === "waiting" || j.state === "ready"));
    if (same) return same;
    const j = { id: Date.now().toString(36), uid, messages: messages.slice(-6), lang, asked: String(asked).slice(0, 300), at: Date.now(), tries: 0, state: "waiting" };
    db.jobs.push(j); db.stats.added++; db.jobs = db.jobs.slice(-200); save(); return j;
  }
  // (2 Jan) the longest paper in the answer, never the review board's notes ("🧑‍⚖️ … checked"), is what is kept
  const docOf = p => { const a = (p.actions || []).filter(x => x.type === "show_text" && String(x.text || "").length > 200 && !/^\s*🧑‍⚖️|సరిచూశాను — ఇవి చూడండి|checked it 7 ways/.test(String(x.text).slice(0, 200))).sort((x, y) => String(y.text).length - String(x.text).length)[0]; if (a) return a.text;
    const f = (p.actions || []).find(x => x.type === "make_file" && x.content); if (f) return JSON.stringify(f.content).replace(/\\n/g, "\n").replace(/[{}\[\]"]+/g, " ").replace(/\s+/g, " ");
    return String(p.reply || ""); };
  async function tick() {
    if (busy) return; busy = true;
    try {
      for (const j of db.jobs.filter(j => j.state === "waiting")) {
        if (Date.now() - j.at > 24 * 3600e3) { j.state = "gave-up"; db.stats.gaveUp++; continue; }
        j.tries++;
        let p = null; try { p = await run(j.messages, j.lang, j.uid); } catch (e) { }
        // (1 Jan) our own brain's piece-by-piece paper (brain "habit-gemma") is a real answer; the small guessing brain isn't
        if (!p || (p.own && p.brain !== "habit-gemma") || p.brain === "queue" || docOf(p).length < 300) { save(); break; }   // still no big brain: try again later
        const text = docOf(p);
        try { const it = learn.addKnowledge("✍️ " + j.asked.slice(0, 80), "my:habit", text.slice(0, 200000), "typed", { scope: "my:" + j.uid, by: j.uid, byName: "Habit" }); j.file = it.id; } catch (e) { }
        j.state = "ready"; j.reply = String(p.reply || "").slice(0, 2000); j.actions = (p.actions || []).slice(0, 4); j.doneAt = Date.now(); db.stats.written++;
        console.log("Big jobs: wrote “" + j.asked.slice(0, 50) + "” after " + j.tries + " tries"); save();
        if (onReady) { try { onReady(j); } catch (e) { } }   // 🔔 the phone is told (pet notes)
      }
    } finally { busy = false; }
  }
  setInterval(() => tick().catch(() => {}), 3 * 60e3).unref();
  function ready(uid) { const out = db.jobs.filter(j => j.uid === uid && j.state === "ready").filter((j, i, a) => a.findIndex(x => x.asked === j.asked) === i);
    for (const j of db.jobs) if (j.uid === uid && j.state === "ready") j.state = "given"; for (const j of out) j.state = "given"; if (out.length) save(); return out; }
  // (2 Jan, Claude's exam: "show the answer to what I asked before" got the small brain repeating the question back —
  // the queue's answer had been given once and then could not be found) the person's earlier answers, newest first,
  // found again by their words; waiting ones are said to be waiting
  function recent(uid, q) {
    const mine = db.jobs.filter(j => j.uid === uid && j.state !== "gave-up").sort((a, b) => (b.doneAt || b.at) - (a.doneAt || a.at));
    const words = String(q || "").toLowerCase().split(/[\s,.?!]+/).filter(w => w.length >= 4);
    const score = j => words.filter(w => j.asked.toLowerCase().includes(w)).length;
    return mine.map(j => ({ j, s: score(j) })).sort((a, b) => b.s - a.s || 0).map(x => x.j).slice(0, 3);
  }
  const waiting = () => db.jobs.filter(j => j.state === "waiting").length;
  const stats = () => Object.assign({ waiting: waiting(), ready: db.jobs.filter(j => j.state === "ready").length }, db.stats, { last: db.jobs.slice(-5).map(j => ({ asked: j.asked.slice(0, 60), state: j.state, tries: j.tries })) });
  return { add, tick, ready, recent, waiting, stats };
};
