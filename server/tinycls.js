// 🧩 Habit's tiny classifiers (26 Dec): fast, free, no brain needed — the same features and hash as server/tiny/train.py
// and the phone's TinyCls.kt. Models: server/tiny/<name>.json (intent, scam, doc).
const fs = require("fs"), path = require("path");
const models = {};
function load(name) {
  if (models[name] !== undefined) return models[name];
  try {
    const m = JSON.parse(fs.readFileSync(path.join(__dirname, "tiny", name + ".json"), "utf8"));
    m.W = new Int8Array(Buffer.from(m.w, "base64").buffer.slice(0)); delete m.w; models[name] = m;
  } catch (e) { models[name] = null; }
  return models[name];
}
function norm(t) {
  t = String(t || "").normalize("NFC").toLowerCase();
  let o = ""; for (const ch of t) o += /[\p{L}\p{N}\p{M}]/u.test(ch) ? ch : " ";
  return o.split(/\s+/).filter(Boolean).join(" ");
}
function fnv(s) {
  let h = 0x811C9DC5; for (const b of Buffer.from(s, "utf8")) { h ^= b; h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0;
}
function feats(t, B) {
  t = norm(t); const out = new Map(), add = k => out.set(k, (out.get(k) || 0) + 1);
  const p = [..." " + t + " "];
  for (const n of [2, 3, 4]) for (let i = 0; i + n <= p.length; i++) add(fnv("c" + p.slice(i, i + n).join("")) % B);
  const ws = t.split(" ").filter(Boolean);
  for (const w of ws) add(fnv("w" + w) % B);
  for (let i = 0; i + 1 < ws.length; i++) add(fnv("b" + ws[i] + " " + ws[i + 1]) % B);
  let s = 0; for (const [k, c] of out) { const v = 1 + Math.log(c); out.set(k, v); s += v * v; }
  s = Math.sqrt(s) || 1; for (const [k, v] of out) out.set(k, v / s);
  return out;
}
/** { label, p (0-1), all: [[label, p]…] } or null when the model isn't there */
function classify(name, text) {
  const m = load(name); if (!m || !String(text || "").trim()) return null;
  const f = feats(text, m.B), C = m.labels.length, z = new Array(C).fill(0);
  for (let c = 0; c < C; c++) { let s = 0; const row = c * m.B; for (const [k, v] of f) s += m.W[row + k] * v; z[c] = s * m.scale[c] + m.bias[c]; }
  const mx = Math.max(...z), e = z.map(x => Math.exp(x - mx)), sum = e.reduce((a, b) => a + b, 0);
  const all = m.labels.map((l, i) => [l, e[i] / sum]).sort((a, b) => b[1] - a[1]);
  return { label: all[0][0], p: all[0][1], all, logits: z };
}
function info() { return ["intent", "scam", "doc"].map(n => { const m = load(n); return m ? { name: n, labels: m.labels.length, examples: m.examples, score: m.score } : { name: n, missing: true }; }); }
// 👂 office words Telugu voice typing often writes wrongly: a hint to the brain (never a silent change)
let seed = null;
function hearHints(q) {
  if (seed === null) { try { seed = JSON.parse(fs.readFileSync(path.join(__dirname, "tiny", "hearseed.json"), "utf8")).pairs; } catch (e) { seed = []; } }
  const t = String(q || ""), out = [];
  for (const [heard, meant] of seed) if (t.includes(heard) && !out.some(o => o[1] === meant)) out.push([heard, meant]);
  return out.length ? "\n\nVOICE TYPING NOTE: in these words " + out.slice(0, 5).map(([h, m]) => `"${h}" most likely means "${m}"`).join("; ") + ". Understand the question with that meaning (don't mention this note)." : "";
}
module.exports = { classify, info, feats, norm, fnv, hearHints };
