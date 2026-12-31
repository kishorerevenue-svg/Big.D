// 😂 THE JOKE BOOK (31 Dec, the owner: "these are all old — teach something NEW"). Habit now LEARNS each person's humour:
// every joke it makes is noted (which way, which world, and an inside-joke line worth bringing back); the person's next
// message shows whether it landed (😂, హహ, super, a joke back…) or fell flat. The ways and worlds that make THIS person
// laugh come first next time, the flat ones rest, and their own inside jokes (running gags) come back days later.
const fs = require("fs");
const path = require("path");
module.exports = function makeJokeBook({ DATA_DIR }) {
  const F = path.join(DATA_DIR, "jokebook.json");
  let st = { users: {} };
  try { st = Object.assign(st, JSON.parse(fs.readFileSync(F, "utf8"))); } catch (e) { }
  let dirty = false; const save = () => { dirty = true; };
  setInterval(() => { if (!dirty) return; dirty = false; try { fs.writeFileSync(F + ".tmp", JSON.stringify(st)); fs.renameSync(F + ".tmp", F); } catch (e) { } }, 30e3).unref();
  const U = uid => (st.users[uid] = st.users[uid] || { ways: {}, worlds: {}, gags: [], last: null, laughs: 0, flat: 0 });
  const LAUGH = /😂|🤣|😆|😁|😄|😹|హ(హ|్హ)+|హా ?హా|హి ?హి|\b(ha){2,}|\blol\b|\blmao\b|super|సూపర్|భలే|అదిరింది|కేక|నవ్వొచ్చ|నవ్వు ఆగ|keka|adirindi|bale|semma/i;
  const FLAT = /అర్థం కాలేదు|జోక్ వద్దు|సీరియస్|బోర్|not funny|boring|stop joking|no jokes|serious/i;
  const key = s => String(s || "").toLowerCase().replace(/\s+/g, " ").trim().slice(0, 80);
  /** Call with the person's new message BEFORE answering: scores the last joke by how they reacted. */
  function react(uid, text) {
    if (!uid) return;
    const u = U(uid), j = u.last; if (!j || j.scored || Date.now() - j.at > 40 * 60e3) return;
    const t = String(text || "");
    const laughed = LAUGH.test(t), flat = FLAT.test(t);
    const d = laughed ? 1 : flat ? -1 : -0.25;                         // no reaction at all is a small "didn't land"
    for (const [book, k] of [["ways", j.way], ["worlds", j.world]]) if (k) { const s = u[book][k] = u[book][k] || { n: 0, score: 0 }; s.n++; s.score = Math.round((s.score + d) * 100) / 100; }
    if (laughed) { u.laughs++; if (j.gag) { const g = u.gags.find(x => key(x.t) === key(j.gag)); if (g) g.hits++; else u.gags.push({ t: String(j.gag).slice(0, 120), hits: 1, at: Date.now(), used: 0 }); u.gags = u.gags.sort((a, b) => b.hits - a.hits).slice(0, 30); } }
    else if (flat) u.flat++;
    j.scored = true; save();
  }
  /** Call with the reply's "joke" field after answering. */
  function note(uid, joke) {
    if (!uid || !joke || typeof joke !== "object") return;
    const way = key(joke.way), world = key(joke.world), gag = String(joke.gag || "").trim();
    if (!way && !world) return;
    const u = U(uid); u.last = { way, world, gag: gag.slice(0, 120), at: Date.now() };
    if (joke.reused) { const g = u.gags.find(x => key(x.t) === key(joke.reused)); if (g) { g.used++; g.lastUsed = Date.now(); } }
    save();
  }
  /** What the pet is told about THIS person's humour (empty when nothing learned yet). */
  function taste(uid) {
    if (!uid || !st.users[uid]) return "";
    const u = st.users[uid];
    const rank = book => Object.entries(u[book]).filter(([, s]) => s.n >= 1).sort((a, b) => b[1].score - a[1].score);
    const good = b => rank(b).filter(([, s]) => s.score > 0).slice(0, 4).map(([k]) => k), bad = b => rank(b).filter(([, s]) => s.score <= -1).slice(-3).map(([k]) => k);
    const gags = u.gags.filter(g => Date.now() - (g.lastUsed || 0) > 2 * 86400e3).slice(0, 4).map(g => "“" + g.t + "”");
    const lines = [];
    if (good("ways").length) lines.push("ways of joking that made them laugh: " + good("ways").join("; "));
    if (good("worlds").length) lines.push("worlds they laughed at: " + good("worlds").join("; "));
    if (bad("ways").length || bad("worlds").length) lines.push("did NOT work for them (rest these): " + bad("ways").concat(bad("worlds")).join("; "));
    if (gags.length) lines.push("your inside jokes with them (running gags they loved — bring ONE back only when it fits naturally, then put it in \"reused\"): " + gags.join(", "));
    return lines.length ? "THIS PERSON'S HUMOUR (learned from how they reacted — " + u.laughs + " laughs so far):\n- " + lines.join("\n- ") : "";
  }
  const stats = () => { const us = Object.values(st.users); return { people: us.length, laughs: us.reduce((a, u) => a + u.laughs, 0), flat: us.reduce((a, u) => a + u.flat, 0), gags: us.reduce((a, u) => a + u.gags.length, 0) }; };
  return { react, note, taste, stats };
};
