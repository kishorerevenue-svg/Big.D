// 📐 THE FORMAT BOOK (31 Dec, the owner: "the 14-point proforma is enough for me — but others have their own formats; can
// Habit learn them by itself?"). Every person's own ways of writing each kind of document are learned and kept FOR THAT
// PERSON: when they give a model ("in this format", "ఇదే ఫార్మాట్‌లో", a file named model/format/నమూనా) or a finished
// document they approved, Habit keeps its shape — the order of parts, headings, numbered points, the opening and closing
// lines, a short sample — under the kind of document (written instructions, RTI reply, endorsement, notice, letter to the
// RDO, minutes…). The next time that person asks for that kind, their own shape is given to the brain first. Open: any kind.
const fs = require("fs");
const path = require("path");

module.exports = function makeFormatBook({ DATA_DIR }) {
  const F = path.join(DATA_DIR, "formatbook.json");
  let st = { users: {} };
  try { st = Object.assign(st, JSON.parse(fs.readFileSync(F, "utf8"))); } catch (e) { }
  const save = () => { try { fs.writeFileSync(F + ".tmp", JSON.stringify(st)); fs.renameSync(F + ".tmp", F); } catch (e) { } };
  // the kinds we know by name (others are named from the person's own words: the list is open)
  const KINDS = [
    ["written instructions", /written instructions|ఇన్‌స్ట్రక్షన్స్|ఇన్స్ట్రక్షన్స్|ప్రొఫార్మా|proforma|para[ -]?wise|పేరా ?వారీ|counter|కౌంటర్/i],
    ["RTI reply", /\brti\b|ఆర్‌టీఐ|సమాచార హక్కు/i], ["endorsement", /endorsement|ఎండార్స్‌మెంట్|ఎండార్స్/i],
    ["proceedings", /proceedings|ప్రొసీడింగ్స్|ఉత్తర్వులు/i], ["notice", /notice|నోటీసు|షోకాజ్|show ?cause/i],
    ["report", /report|నివేదిక|రిపోర్ట్|statement/i], ["minutes", /minutes|మినిట్స్|సమావేశ వివరాలు/i],
    ["petition reply", /petition reply|అర్జీకి జవాబు|పిటిషన్‌కి రిప్లై|grievance/i], ["letter", /letter|లేఖ|లెటర్|ఉత్తరం/i]];
  const kindOf = t => { const k = KINDS.find(([, re]) => re.test(String(t || ""))); return k ? k[0] : ""; };
  // the shape of a document: its headings, numbered parts and opening/closing lines (not its facts)
  function shapeOf(text) {
    const lines = String(text || "").split(/\n+/).map(l => l.trim()).filter(Boolean);
    const parts = lines.filter(l => /^(\d{1,2}[.)]|[ivx]+[.)]|[a-z][.)]|from\b|to\b|sub\b|ref\b|sir|విషయం|సూచిక|సూచన|yours|భవదీయ|encl|copy to|prayer|నకలు)/i.test(l) || (l.length < 70 && /:\s*$/.test(l)))
      .map(l => { const lead = (l.match(/^\s*\d{1,2}[.)]\s*/) || [""])[0]; return (lead + l.slice(lead.length).replace(/\d{1,2}[./-]\d{1,2}[./-]\d{2,4}/g, "<date>").replace(/\b\d{2,}(\/\d+)*/g, "<no>")).slice(0, 110); });
    return { parts: parts.slice(0, 40), open: lines.slice(0, 3).map(l => l.slice(0, 120)), close: lines.slice(-4).map(l => l.slice(0, 120)) };
  }
  const MODEL_WORDS = /ఫార్మాట్|ఫార్మెట్|మోడల్|నమూనా|ఇలాగే|ఇదే విధంగా|సేమ్|format|model copy|template|sample|like this one|same way/i;
  /** A model or a finished document of this person: keep its shape under its kind. */
  function learn(uid, { kind, text, title = "", why = "" }) {
    if (!uid || !text || String(text).length < 200) return null;
    kind = kind || kindOf(title + " " + text.slice(0, 600)); if (!kind) return null;
    const u = st.users[uid] = st.users[uid] || {};
    u[kind] = { at: Date.now(), title: String(title).slice(0, 120), why: String(why).slice(0, 80), shape: shapeOf(text), sample: String(text).slice(0, 3500), uses: (u[kind] && u[kind].uses) || 0 };
    save();
    console.log("Format book: learned a “" + kind + "” shape for a person (" + u[kind].shape.parts.length + " parts)");
    return kind;
  }
  /** From the person's message and files: if they point at a model, learn it. */
  function watch(uid, message, files = []) {
    const t = String(message || "");
    for (const f of files) if (MODEL_WORDS.test(f.title || "") || (MODEL_WORDS.test(t) && files.length <= 3)) learn(uid, { text: f.text, title: f.title, kind: kindOf(t) || kindOf(f.title), why: "their model" });
  }
  /** What the brain is told about THIS person's own format for what they ask now (empty if none). */
  function forRequest(uid, message) {
    const kind = kindOf(message); if (!uid || !kind) return "";
    const f = ((st.users[uid] || {})[kind]); if (!f) return "";
    f.uses++; save();
    return "THIS PERSON'S OWN FORMAT for a " + kind + " (learned from their model" + (f.title ? " “" + f.title + "”" : "") + " — follow its shape exactly: the same parts in the same order, the same opening and closing; put the NEW facts in it, never the sample's facts):\n" +
      "Parts in order:\n" + f.shape.parts.map(p => "  " + p).join("\n") + "\nIt begins:\n  " + f.shape.open.join("\n  ") + "\nIt ends:\n  " + f.shape.close.join("\n  ") + "\nSample (shape only):\n" + f.sample.slice(0, 1800);
  }
  const stats = () => ({ people: Object.keys(st.users).length, formats: Object.values(st.users).reduce((a, u) => a + Object.keys(u).length, 0) });
  return { learn, watch, forRequest, kindOf, stats };
};
