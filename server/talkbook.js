// 📒 Talk book (31 Dec, the owner: "you take back what we said before and the case I put now, and go on from it — Habit
// doesn't keep the whole talk"). The phone sends only the last 12 messages, so a case talked about yesterday was gone.
// Each person's talk with the pet is kept here (their words in full, the pet's answer and the documents it made, for 120
// days, the newest 600 turns — and the IMPORTANT ones for ever, see importance()), and when a new question points back ("the case I gave before", "నిన్న అడిగినది", or
// the same names / survey numbers / W.P. numbers as an earlier talk), the matching earlier turns go to the brain.
// Kept on this server only, per person; never used for training.
const fs = require("fs"), path = require("path");
module.exports = function makeTalkBook({ DATA_DIR }) {
  const DIR = path.join(DATA_DIR, "talkbook"); try { fs.mkdirSync(DIR, { recursive: true }); } catch (e) { }
  const KEEP_DAYS = 120, MAX = 600;
  const file = uid => path.join(DIR, String(uid).replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 80) + ".json");
  const cache = new Map();
  const { skelTe, skelEn } = require("./tablefind.js")({ learn: {} });   // Telugu names matched to English ones by consonants
  function load(uid) { if (cache.has(uid)) return cache.get(uid); let a = []; try { a = JSON.parse(fs.readFileSync(file(uid), "utf8")); } catch (e) { } cache.set(uid, a); return a; }
  function save(uid) { try { fs.writeFileSync(file(uid), JSON.stringify(load(uid))); } catch (e) { } }
  const toks = t => new Set(String(t).toLowerCase().replace(/[^\p{L}\p{M}\p{N}\/.-]+/gu, " ").split(/\s+/).filter(w => w.length >= 3 || /\d/.test(w)));
  const STRONG = w => /\d/.test(w) || /^[a-z]{4,}$/.test(w) && !/^(this|that|what|with|from|have|they|there|about|please|write|make|give|tell)$/.test(w);
  // (31 Dec, the owner: "keep the IMPORTANT ones for ever — and Habit itself must decide what is important") Habit
  // decides by itself, with no brain: a talk with a document, a case / survey / order number, a date, money, a decision,
  // a plan or promise, a family event, or "remember this" is IMPORTANT and kept for ever; small talk is kept 120 days.
  const IMP_WORDS = /గుర్తుంచుకో|గుర్తు పెట్టుకో|మర్చిపోవద్దు|ముఖ్యం|ముఖ్యమైన|నిర్ణయం|నిర్ణయించా|ఫిక్స్|ప్లాన్|ప్రామిస్|మాట ఇచ్చా|పెళ్ళి|పుట్టినరోజు|ఆపరేషన్|హాస్పిటల్|అప్పు|లోన్|ఈఎంఐ|జీతం|కేసు|కోర్టు|పిటిషన్|ఆర్డర్|నోటీసు|సర్వే|పట్టా|రిజిస్టర్|ఫైల్|remember|don't forget|important|decided|decision|plan|promise|wedding|birthday|surgery|hospital|loan|emi|salary|case|court|petition|order|notice|survey|patta|deadline/i;
  const NUMS = /\b(?:sy\.?\s*no|w\.?\s?p|rc\.?\s*no|o\.?s\.?\s*no|g\.?o)\b|\d{1,2}[./-]\d{1,2}[./-]\d{2,4}|₹\s*\d|\brs\.?\s*\d|\d+\s*(ఎకరా|సెంట్లు|acres?|cents|lakh|లక్ష|కోట్ల)/i;
  function importance(u, r, d) {
    const t = u + " " + r;
    if (d.length) return "a document";
    if (NUMS.test(t)) return "numbers / dates / money";
    if (IMP_WORDS.test(u)) return "an important matter";
    if (u.length > 400) return "a long matter";
    return "";
  }
  function add(uid, user, reply, docs = []) {
    if (!uid || !String(user || "").trim()) return;
    const a = load(uid), now = Date.now();
    const u = String(user).slice(0, 8000), r = String(reply || "").slice(0, 3000), d = docs.slice(0, 3).map(x => String(x).slice(0, 3000));
    const why = importance(u, r, d);
    a.push(Object.assign({ at: now, u, r, d }, why ? { imp: why } : {}));
    // small talk: 120 days and the newest 600; important talks stay (up to 5000)
    const cut = now - KEEP_DAYS * 864e5;
    let small = a.filter(t => !t.imp).length;
    for (let i = 0; i < a.length && (small > MAX || (a[i] && !a[i].imp && a[i].at < cut)); ) { if (!a[i].imp) { a.splice(i, 1); small--; } else i++; }
    while (a.filter(t => t.imp).length > 5000) { const j = a.findIndex(t => t.imp); a.splice(j, 1); }
    save(uid);
  }
  const BACK = /ముందు|ఇంతకుముందు|ఇంతక ముందు|నిన్న|మొన్న|పోయిన వారం|ఆ కేసు|ఆ ఫైల్|ఆ లెటర్|అదే కేసు|మనం మాట్లాడిన|చెప్పాను కదా|అడిగాను కదా|ఇచ్చాను కదా|పెట్టాను కదా|గుర్తుందా|earlier|before|last time|yesterday|last week|we discussed|i told you|i gave you|remember|that case|the same case|previous/i;
  /** the earlier turns this question points back to ("" when none) */
  function recall(uid, q, inHistory = []) {
    if (!uid) return "";
    const a = load(uid); if (a.length < 2) return "";
    const seen = new Set(inHistory.map(m => String(m).slice(0, 120)));
    const qt = toks(q), strongQ = [...qt].filter(STRONG);
    const back = BACK.test(q);
    if (!back && strongQ.length === 0) return "";
    const scored = a.map((t, i) => {
      if (seen.has(t.u.slice(0, 120))) return null;
      const tt = toks(t.u + " " + t.r + " " + t.d.join(" "));
      let s = 0; for (const w of qt) if (tt.has(w)) s += STRONG(w) ? 3 : 1;
      else if (/[\u0C00-\u0C7F]/.test(w)) { const k = skelTe(w.replace(/(లో|కి|కు|ని|ను|గారి|గారు|కేసు|కేసులో)$/, "")).replace(/[yv]/g, ""); if (k.length >= 2 && [...tt].some(x => /^[a-z]{4,}/.test(x) && skelEn(x).replace(/[yv]/g, "") === k)) s += 3; }
      if (back) s += (i / a.length);           // the more recent, the likelier
      return { t, s };
    }).filter(x => x && x.s >= (back ? 1.5 : 6)).sort((x, y) => y.s - x.s).slice(0, 3);
    if (!scored.length) return "";
    const day = ms => new Date(ms + 5.5 * 3600e3).toISOString().slice(0, 16).replace("T", " ");
    return "EARLIER TALKS WITH THIS PERSON (kept by Habit; the question points back to them). They are BACKGROUND only: answer exactly what they ask NOW, using these facts — don't repeat or rewrite the earlier answer or document unless they ask for it again:\n" +
      scored.sort((x, y) => x.t.at - y.t.at).map(({ t }) => `[${day(t.at)} — EARLIER, already answered] They asked then: ${t.u.slice(0, 2500)}\nYou answered then: ${t.r.slice(0, 1200)}${t.d.length ? "\nThe document you made then: " + t.d[0].slice(0, 1800) : ""}`).join("\n\n");
  }
  function forget(uid) { cache.set(uid, []); try { fs.rmSync(file(uid), { force: true }); } catch (e) { } }
  const stats = uid => { const a = load(uid); return { turns: a.length, important: a.filter(t => t.imp).length }; };
  return { add, recall, forget, stats };
};
