// 🌱 Lists that never close (the owner, 9 Dec: "you keep giving limited lists — 7 joke worlds, 10 looks, 12 features,
// 27 topics — and add more only when I ask again. Don't restrict: let it grow, and let us watch how it performs").
// Every idea list Habit works from (features of other apps to model, apps people want, design looks, ways of thinking,
// apps and technologies to study, joke worlds…) starts from a seed and GROWS by itself: every few hours a free brain
// adds new items that aren't in it yet. Picking takes the least-used item, so new ones get their turn and nothing is
// stuck. The numbers (how many, how often each was used) are kept, so the owner can see the lists grow.
const fs = require("fs");
const path = require("path");

module.exports = function makeLists({ dataDir, learn }) {
  const FILE = path.join(dataDir, "growlists.json");
  let st = { lists: {} };
  try { st = Object.assign(st, JSON.parse(fs.readFileSync(FILE, "utf8"))); } catch (e) { }
  const save = () => { try { fs.writeFileSync(FILE, JSON.stringify(st)); } catch (e) { } };
  const key = t => String(t).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const about = {};

  /** Starts a list (or adds missing seeds) and says what it is about, so it can grow. */
  function seed(name, items, what) {
    const L = st.lists[name] || (st.lists[name] = { items: [], grownAt: 0 });
    const have = new Set(L.items.map(i => key(i.t)));
    for (const t of items) if (!have.has(key(t))) { L.items.push({ t: String(t), used: 0, at: new Date().toISOString(), from: "seed" }); have.add(key(t)); }
    if (what) about[name] = what;
    save();
  }
  /** The least-used item (new items get their turn first); marks it used. */
  function pick(name) {
    const L = st.lists[name]; if (!L || !L.items.length) return "";
    const min = Math.min(...L.items.map(i => i.used));
    const pool = L.items.filter(i => i.used === min);
    const it = pool[Math.floor(Math.random() * pool.length)];
    it.used++; it.last = new Date().toISOString(); save();
    return it.t;
  }
  const all = name => ((st.lists[name] || {}).items || []).map(i => i.t);
  /** Adds new items with a free brain (never one that is already there). */
  async function grow(name, n = 10) {
    const what = about[name]; const L = st.lists[name]; if (!what || !L) return 0;
    const have = new Set(L.items.map(i => key(i.t)));
    const out = await learn.callClaude({ bulk: true, low: true, search: false, maxTokens: 1500,
      system: "You add NEW ideas to a list Habit AI (a Telugu + English AI friend app in Andhra Pradesh: a talking pet, office letters, media, chat — its name is only a name, it is NOT a habit tracker, so never write about \"habits\" or \"streaks\" unless the list is about that) works from. Be specific and varied; never repeat or reword one that is already there. Reply with JSON only: {\"items\":[\"…\"]}",
      messages: [{ role: "user", content: "The list is about: " + what + "\nAdd " + n + " NEW items.\nAlready in it (don't repeat):\n" + L.items.slice(-120).map(i => "- " + i.t).join("\n") }] });
    let j = null; try { j = JSON.parse((String(out.text || "").match(/\{[\s\S]*\}/) || [""])[0]); } catch (e) { }
    let added = 0;
    for (const t of (j && Array.isArray(j.items) ? j.items : [])) {
      const s = String(t || "").trim().slice(0, 300);
      if (s.length < 3 || have.has(key(s))) continue;
      L.items.push({ t: s, used: 0, at: new Date().toISOString(), from: "grown" }); have.add(key(s)); added++;
    }
    L.grownAt = Date.now(); save();
    if (added) console.log("Lists: “" + name + "” grew by " + added + " (now " + L.items.length + ")");
    return added;
  }
  const stats = () => Object.fromEntries(Object.entries(st.lists).map(([n, L]) => [n, { items: L.items.length, grown: L.items.filter(i => i.from === "grown").length, used: L.items.reduce((a, i) => a + i.used, 0) }]));

  // every few hours, each list that hasn't grown for 6 hours grows (while the free brains have room; people first)
  function room() {
    try { const g = (learn.aiStatus().geminiToday) || {}, people = (g.used || 0) - (g.bulk || 0), keep = Math.max((g.limit || 0) * 0.1, people * 2 + 20);
      return (g.limit && g.used + keep < g.limit && !g.restingUntil) || (learn.open && learn.open.on && learn.open.on()); } catch (e) { return false; }
  }
  let busy = false;
  async function tick() {
    if (busy || !room()) return; busy = true;
    try { for (const name of Object.keys(about)) { const L = st.lists[name]; if (L && Date.now() - (L.grownAt || 0) > 6 * 3600e3) { try { await grow(name); } catch (e) { } break; } } }
    finally { busy = false; }
  }
  setTimeout(() => tick().catch(() => { }), 3 * 60000);
  setInterval(() => tick().catch(() => { }), 30 * 60000).unref();
  return { seed, pick, all, grow, stats };
};
