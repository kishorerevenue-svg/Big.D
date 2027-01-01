// Example letters ("formats"): sample letters, reports and proceedings the owner adds on the Teach page (from a computer:
// Word, PDF, photo or text). When a letter of that kind is written, the closest example is given to the AI as the
// FORMAT to follow (layout, headings, salutation, numbering, tone): never its facts. Kept as text in data/formats/.
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");
const crypto = require("crypto");

/** The files inside a zip (Word .docx, Excel .xlsx, .odt): those whose name passes [want], unpacked. */
function zipRead(buf, want) {
  const eocd = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (eocd < 0) throw Object.assign(new Error("That file couldn't be opened. Save it as PDF and try again."), { user: true });
  const count = buf.readUInt16LE(eocd + 10);
  let at = buf.readUInt32LE(eocd + 16);
  const out = {};
  for (let i = 0; i < count && at + 46 <= buf.length; i++) {
    const method = buf.readUInt16LE(at + 10), size = buf.readUInt32LE(at + 20);
    const nameLen = buf.readUInt16LE(at + 28), extraLen = buf.readUInt16LE(at + 30), noteLen = buf.readUInt16LE(at + 32);
    const local = buf.readUInt32LE(at + 42);
    const name = buf.toString("utf8", at + 46, at + 46 + nameLen);
    if (want(name)) {
      const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
      const raw = buf.subarray(start, start + size);
      try { out[name] = (method === 8 ? zlib.inflateRawSync(raw) : raw).toString("utf8"); } catch (e) { }
    }
    at += 46 + nameLen + extraLen + noteLen;
  }
  return out;
}
const unxml = s => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&apos;/g, "'")
  .replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(Number(n)));
const tidy = s => s.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();

/** The text of a Word (.docx) file: its word/document.xml, paragraphs on their own lines. */
function docxText(buf) {
  const xml = zipRead(buf, n => n === "word/document.xml")["word/document.xml"];
  if (!xml) throw Object.assign(new Error("No text was found in that Word file."), { user: true });
  return tidy(unxml(xml.replace(/<w:tab\/>/g, "\t").replace(/<w:br\/>/g, "\n").replace(/<\/w:p>/g, "\n").replace(/<[^>]+>/g, "")));
}

/** Old Telugu typing fonts (Anu, Shree-Lipi, Priyanka…) keep Telugu as English letters: the words can't be read as Telugu. */
const OLD_FONT = /\b(anu|shree|sree|priyanka|telugu ?lipi|tlw|eenadu|vaartha|hemalatha|kruti)/i;
function oldFontOf(buf) {
  try {
    const f = zipRead(buf, n => n === "word/fontTable.xml" || n === "word/document.xml");
    const used = new Set([...String(f["word/document.xml"] || "").matchAll(/w:ascii="([^"]+)"/g)].map(m => m[1]));
    for (const u of used) if (OLD_FONT.test(u)) return u;
  } catch (e) { }
  return "";
}

/** The text of an Excel (.xlsx) file: each sheet's rows, cells split by tabs. */
function xlsxText(buf) {
  const f = zipRead(buf, n => n === "xl/sharedStrings.xml" || n === "xl/styles.xml" || /^xl\/worksheets\/sheet\d+\.xml$/.test(n));
  // (20 Dec) empty cells keep their place, so every number stays under its own heading; dates and percents are written as they look
  const st = String(f["xl/styles.xml"] || ""), own = new Map([...st.matchAll(/<numFmt [^>]*?\/>/g)].map(m => [Number((/numFmtId="(\d+)"/.exec(m[0]) || [])[1]), unxml((/formatCode="([^"]*)"/.exec(m[0]) || [])[1] || "")]));
  const kinds = [...String((/<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/.exec(st) || [])[1] || "").matchAll(/<xf\b[^>]*>/g)].map(m => { const id = Number((/numFmtId="(\d+)"/.exec(m[0]) || [])[1] || 0), c = (own.get(id) || "").replace(/"[^"]*"|\[[^\]]*\]|\\./g, ""); return id === 9 || id === 10 || /%/.test(c) ? "%" : (id >= 14 && id <= 17) || id === 22 || /[dy]/i.test(c) && !/[#0]/.test(c) ? "date" : ""; });
  const look = (v, s) => { if (!/^-?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(v)) return v; const n = Number(v), k = kinds[s] || ""; if (k === "date" && n > 366 && n < 80000) return new Date(Math.round((Math.floor(n) - 25569) * 864e5)).toISOString().slice(0, 10).split("-").reverse().join("-"); return k === "%" ? String(Number((n * 100).toPrecision(12))) + "%" : v.length > 12 ? String(Number(n.toPrecision(12))) : v; };
  const colOf = r => [...r].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
  const shared = [...String(f["xl/sharedStrings.xml"] || "").matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => unxml(m[1].replace(/<rPh[\s\S]*?<\/rPh>/g, "").replace(/<[^>]+>/g, "")));
  const sheets = Object.keys(f).filter(n => n.startsWith("xl/worksheets/")).sort((a, b) => parseInt(a.replace(/\D/g, "")) - parseInt(b.replace(/\D/g, "")));
  const out = [];
  for (const n of sheets) {
    for (const row of f[n].matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
      const cells = [];
      for (const c of row[1].matchAll(/<c([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const t = (/\bt="([^"]+)"/.exec(c[1]) || [])[1], body = c[2] || "";
        const v = (/<v>([\s\S]*?)<\/v>/.exec(body) || [])[1];
        const at = /\br="([A-Z]+)\d+"/.exec(c[1]), j = at ? colOf(at[1]) : cells.length; while (cells.length < Math.min(j, 200)) cells.push("");
        cells.push((t === "s" ? (shared[Number(v)] || "") : t === "inlineStr" ? unxml(body.replace(/<[^>]+>/g, "")) : t ? unxml(v || "") : look(unxml(v || ""), Number((/\bs="(\d+)"/.exec(c[1]) || [])[1] || 0))).replace(/\s*[\r\n\t]+\s*/g, " "));
      }
      if (cells.some(x => x.trim())) out.push(cells.join("\t"));
    }
    out.push("");
  }
  const text = out.join("\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").replace(/^\n+|\s+$/g, "");      // (an empty first cell stays)
  if (!text) throw Object.assign(new Error("No text was found in that Excel file."), { user: true });
  return text;
}

/** The text of an OpenDocument (.odt) file. */
function odtText(buf) {
  const xml = zipRead(buf, n => n === "content.xml")["content.xml"];
  if (!xml) throw Object.assign(new Error("No text was found in that file."), { user: true });
  return tidy(unxml(xml.replace(/<text:tab\/>/g, "\t").replace(/<text:line-break\/>/g, "\n").replace(/<\/text:(p|h)>/g, "\n").replace(/<[^>]+>/g, "")));
}

/** Old Word (.doc) and Excel (.xls) files: read with catdoc / antiword / xls2csv (free, on the server; update.sh installs them). */
function runTool(cmd, args, input) {
  const { execFile } = require("child_process");
  return new Promise(ok => {
    const p = execFile(cmd, args, { timeout: 60000, maxBuffer: 20 * 1024 * 1024, encoding: "utf8" }, (e, out) => ok(e ? null : out));
    if (input) { p.stdin.on("error", () => { }); p.stdin.end(input); }
  });
}
async function oldOfficeText(name, buf) {
  const os = require("os");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "habit-old-"));
  try {
    const xls = /\.xls$/i.test(name);
    const f = path.join(dir, xls ? "in.xls" : "in.doc"); fs.writeFileSync(f, buf);
    let t = xls ? await runTool("xls2csv", ["-d", "utf-8", f]) : await runTool("catdoc", ["-d", "utf-8", "-w", f]);
    if (!xls && (!t || t.replace(/\s+/g, "").length < 40)) t = await runTool("antiword", ["-m", "UTF-8.txt", f]);
    t = tidy(String(t || "").replace(/\r/g, ""));
    if (t.replace(/\s+/g, "").length < 20) throw Object.assign(new Error((xls ? "That old Excel" : "That old Word") + " file couldn't be read. Open it in Word/Excel and save it as .docx/.xlsx or PDF."), { user: true });
    return t;
  } finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { } }
}
/** Files read here for free, by name. */
const OWN_FORMAT = /\.(docx|doc|xlsx|xls|odt)$/i;
async function ownText(name, type, buf) {
  const n = String(name || "").toLowerCase();
  if (n.endsWith(".docx") || String(type).includes("wordprocessingml")) return docxText(buf);
  if (n.endsWith(".xlsx") || String(type).includes("spreadsheetml")) return xlsxText(buf);
  if (n.endsWith(".odt")) return odtText(buf);
  return oldOfficeText(n, buf);
}

module.exports = function makeFormats({ DATA_DIR, learn, MODEL }) {
  const DIR = path.join(DATA_DIR, "formats");
  try { fs.mkdirSync(DIR, { recursive: true }); } catch (e) { }
  const str = (v, n) => String(v == null ? "" : v).trim().slice(0, n);
  const words = s => String(s || "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w.length >= 3);

  let cache = null;
  function list() {
    if (cache) return cache;
    const out = [];
    try { for (const f of fs.readdirSync(DIR)) if (f.endsWith(".json")) try { out.push(JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8"))); } catch (e) { } } catch (e) { }
    cache = out.sort((a, b) => b.at - a.at);
    return cache;
  }
  const hashOf = t => crypto.createHash("sha1").update(String(t).replace(/\s+/g, " ").trim()).digest("hex").slice(0, 16);
  /** The text of an uploaded file: Word and text files are read here (free); PDF and photos by the AI. */
  async function textOf(name, type, data, opt) {
    if (OWN_FORMAT.test(name || "") || String(type).includes("wordprocessingml") || String(type).includes("spreadsheetml")) return ownText(name, type, Buffer.from(data, "base64"));
    return learn.fileToText(name || "file", type, data, opt);
  }
  // ---------- many files at once: the same file is never read twice, and the AI reads only so many a day ----------
  const SEEN = path.join(DIR, "seen.json");
  let seen = {};
  try { seen = JSON.parse(fs.readFileSync(SEEN, "utf8")); } catch (e) { }
  let seenTimer = null;
  const saveSeen = () => { if (!seenTimer) seenTimer = setTimeout(() => { seenTimer = null; try { fs.writeFileSync(SEEN, JSON.stringify(seen)); } catch (e) { } }, 2000); };
  const rawHash = data => crypto.createHash("sha1").update(String(data || "")).digest("hex").slice(0, 20);
  const AI_DAILY = Math.max(0, Number(process.env.BULK_AI_DAILY || 300));
  let aiDay = "", aiUsed = 0;
  /** A file's text for the bulk upload: { text } or { same } (this very file came before) or { wait } (the AI's daily count is used up). */
  async function bulkText(name, type, data, scope = "") {
    const h = (scope ? scope + ":" : "") + rawHash(data);      // (each office keeps its own: the same file can go to two offices)
    if (seen[h]) return { same: true };
    const free = /\.(docx|doc|xlsx|xls|odt|txt|md|csv)$/i.test(name) || type.includes("wordprocessingml") || type.includes("spreadsheetml") || /^text\//.test(type);
    let text = null;
    if (!free) {
      // PDFs and photos: first read here for free (pdftotext, and Telugu+English OCR for scans and photos); the AI only
      // when that can't read it, and only so many a day
      try { text = (await learn.fileToTextVia(name || "file", type, data, { free: true })).text; } catch (e) { text = null; }
      if (!text) {
        const day = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
        if (day !== aiDay) { aiDay = day; aiUsed = 0; }
        if (aiUsed >= AI_DAILY) return { wait: true };
        aiUsed++;
      }
    }
    // (the regular AI, not the bigger one: many files, and plain text is enough)
    if (!text) text = await textOf(name, type, data, { model: MODEL || undefined, maxTokens: 8000 });
    seen[h] = Date.now(); saveSeen();
    return { text };
  }
  /** What kind of document a file is, from its name and folder ("Reports/RDO survey.docx" → Report). */
  function kindOf(p) {
    const s = String(p || "").toLowerCase();
    for (const [k, re] of [["Court instructions", /instruction|\bwrits?\b|w\.?\s?p\.?\s?no|counter|para-?wise|govt\.?\s?pleader|government pleader|రిట్|కౌంటర్/],
      ["Proceedings", /proceed|procd|ప్రొసీడింగ్/], ["Report", /report|నివేదిక|రిపోర్ట్/], ["Memo", /memo|మెమో/], ["Notice", /notice|నోటీసు/],
      ["Endorsement", /endorse|ఎండార్స్/], ["Certificate", /certif|సర్టిఫికెట్|ధృవ/], ["Application", /applic|petition|దరఖాస్తు/], ["Letter", /letter|లేఖ|lr/]]) if (re.test(s)) return k;
    return "Letter";
  }
  // (a file whose text couldn't be read has no text: show it as empty instead of failing the whole list)
  const view = x => ({ id: x.id, title: x.title, kind: x.kind, chars: (x.text || "").length, at: x.at, start: (x.text || "").slice(0, 160) });

  /** Adds an example: a file ({ name, mediaType, data } in base64) or pasted { text }. */
  async function add(body) {
    let text = str(body.text, 30000);
    const name = str(body.name, 120), type = str(body.mediaType, 120), data = String(body.data || "");
    if (!text && data) text = await textOf(name, type, data);
    text = String(text || "").replace(/\r/g, "").trim().slice(0, 30000);
    if (text.length < 40) throw Object.assign(new Error("Too little text was found in that example."), { user: true });
    const h = hashOf(text), same = list().find(x => x.hash === h);
    if (same) return Object.assign(view(same), { same: true });
    if (list().length >= 3000) throw Object.assign(new Error("3000 examples are kept at most: delete old ones first."), { user: true });
    const x = { id: crypto.randomBytes(6).toString("hex"), title: str(body.title, 100) || name.replace(/^.*[\\/]/, "").replace(/\.[a-z0-9]+$/i, "") || "Example",
      kind: str(body.kind, 60) || kindOf(str(body.path, 300) + " " + name), text, at: Date.now(), hash: h, from: str(body.path, 300) };
    fs.writeFileSync(path.join(DIR, x.id + ".json"), JSON.stringify(x));
    list().unshift(x);
    return view(x);
  }
  function remove(id) {
    if (!/^[a-f0-9]{12}$/.test(String(id || ""))) return false;
    if (cache) cache = cache.filter(x => x.id !== id);
    try { fs.unlinkSync(path.join(DIR, id + ".json")); return true; } catch (e) { return false; }
  }

  /** The example closest to this letter (its kind first, then the words of the matter), or null. */
  /** An old office file with the people and numbers taken out: only its format and wording are left (for everyone). */
  function blank(t) {
    return String(t || "")
      .replace(/\b(Sri|Smt|Kum|Kumari|Shri|Mr|Mrs|Ms|Miss|Dr|Late|Advocate|Adv|M\/s)\.?[ \t]+((?![SWDC]\/)[A-Z][\w.]*\.?[ \t]*){1,4}/g, "$1 <name> ")
      .replace(/\b([SWDC])\/o\.?[ \t]+([A-Z][\w.]*\.?[ \t]*){1,4}/g, "$1/o <name> ")
      .replace(/(^|[\s(,:])((?:శ్రీమతి|శ్రీ|కుమారి|దివంగత)[ \t]+)?[\u0C00-\u0C7F.]+([ \t]+[\u0C00-\u0C7F.]+){0,2}[ \t]+(గారు|గారి|గారికి|గారిని)(?![\u0C00-\u0C7F])/g, "$1$2<పేరు> $4")
      .replace(/(శ్రీమతి|శ్రీ|కుమారి|దివంగత)[ \t]+(?!<)[\u0C00-\u0C7F.]+([ \t]+(?!గారు|గారి|సంబంధ|మరియు|లకు|యొక్క|వారి)[\u0C00-\u0C7F.]+){0,2}/g, "$1 <పేరు>")
      .replace(/\b(From|To)\b(\s*:?\s*\n)([A-Z][\w.]*\.?[ \t]*){1,4},?[ \t]*\n/g, "$1$2<name>,\n")
      .replace(/\d{4}\s?\d{4}\s?\d{4}/g, "<number>").replace(/\+?\d[\d -]{8,}\d/g, "<number>").replace(/[A-Z]{5}\d{4}[A-Z]/g, "<number>")
      .replace(/\d+/g, "__");
  }
  function pick(docType, request, owner = false) {
    const all = list().filter(x => String(x.text || "").trim().length > 40);   // (an example whose file couldn't be read has no text: it can't be followed)
    if (!all.length) return null;
    const kw = words(docType), rw = new Set(words(request));
    let best = null, bs = 0;
    for (const x of all) {
      const tw = words(x.title + " " + x.kind);
      let s = kw.filter(w => tw.includes(w)).length * 5;
      s += words(x.title + " " + x.kind + " " + x.text.slice(0, 1500)).filter(w => rw.has(w)).length * 0.2;
      if (s > bs) { bs = s; best = x; }
    }
    return bs >= 1 ? best : null;
  }

  /** The words for the AI: an example to follow for its FORMAT only. */
  function block(x, owner = false) {
    if (!x || !String(x.text || "").trim()) return "";
    const text = String((x.from && !owner ? blank(x.text) : x.text) || "");
    return `\n\nEXAMPLE FORMAT (${x.from && !owner ? "an office letter" : '"' + x.title + '"'}${x.kind ? ", a " + x.kind : ""}). Follow its format closely: its layout, the order of its parts, its headings, the way it addresses and signs off, its reference/date lines, numbering and tone. Do NOT copy its facts, names, numbers, dates or places: those come only from the matter and the papers.\n<<<\n${text.slice(0, 8000)}\n>>>`;
  }

  return { list: () => list().map(view), add, remove, pick, block, blank, textOf, kindOf, hashOf, bulkText, aiLeft: () => Math.max(0, AI_DAILY - aiUsed) };
};
module.exports.docxText = docxText;
module.exports.xlsxText = xlsxText;
module.exports.oldFontOf = oldFontOf;
module.exports.OWN_FORMAT = OWN_FORMAT;
module.exports.ownText = ownText;
