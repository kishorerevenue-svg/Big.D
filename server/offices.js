// Offices: any office (a Tahsildar office, an MRO, a school, a hospital…) makes its own private space in Habit. The one
// who makes it is its head and gets a code for the staff; staff join with the code. Each office keeps its old letters
// and files ONLY as text (the files themselves are not kept), and only its own members can search and use them. Other
// offices get only the way of writing (names and numbers hidden), and only when the office allows it ("share").
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

module.exports = function makeOffices({ DATA_DIR, formats, ownBrain, h }) {
  const DIR = path.join(DATA_DIR, "offices");
  fs.mkdirSync(DIR, { recursive: true });
  const INDEX = path.join(DIR, "index.json");
  let offices = {};
  try { offices = JSON.parse(fs.readFileSync(INDEX, "utf8")); } catch (e) { }
  const saveIndex = () => fs.writeFileSync(INDEX, JSON.stringify(offices));
  const str = (v, n) => String(v == null ? "" : v).trim().slice(0, n);
  const hash = s => crypto.createHash("sha256").update("office|" + String(s).trim().toUpperCase()).digest("hex");
  const userError = m => Object.assign(new Error(m), { user: true });
  const newCode = name => {
    const p = (str(name, 40).replace(/[^A-Za-z]/g, "").toUpperCase() + "OFC").slice(0, 3);
    const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let r = ""; for (const b of crypto.randomBytes(6)) r += abc[b % abc.length];
    return p + "-" + r;
  };
  const dev = s => crypto.createHash("sha256").update("dev|" + String(s || "")).digest("hex").slice(0, 16);
  const filesDir = id => { const d = path.join(DIR, id); fs.mkdirSync(d, { recursive: true }); return d; };

  /** The office this request belongs to (its code in X-Office-Code), and whether it is its head (X-Office-Head). */
  function who(req) {
    const code = String(req.headers["x-office-code"] || "").trim();
    if (!code) return null;
    const hc = hash(code);
    const o = Object.values(offices).find(x => x.codeHash === hc);
    if (!o) return null;
    const head = String(req.headers["x-office-head"] || "");
    const isHead = !!head && crypto.timingSafeEqual(Buffer.from(hash(head)), Buffer.from(o.headHash));
    const d = dev(req.headers["x-device"] || "");
    if (!isHead && o.removed && o.removed.includes(d)) return null;
    return { excerpt, office: o, head: isHead, device: d };
  }
  const view = (o, head) => ({ id: o.id, name: o.name, place: o.place, share: o.share !== false, files: count(o.id), at: o.at,
    ...(head ? { members: (o.members || []).filter(m => !(o.removed || []).includes(m.d)).map(m => ({ d: m.d, name: m.name, at: m.at })) } : {}) });

  // ---------- the office's files (text only) ----------
  const cache = new Map();   // office id → [ { id, title, kind, text, at } ]
  function files(id) {
    if (cache.has(id)) return cache.get(id);
    const out = [];
    try { for (const f of fs.readdirSync(filesDir(id))) if (f.endsWith(".json")) try { out.push(JSON.parse(fs.readFileSync(path.join(filesDir(id), f), "utf8"))); } catch (e) { } } catch (e) { }
    cache.set(id, out);
    return out;
  }
  const count = id => files(id).length;
  async function addFile(o, body) {
    const name = str(body.name, 200), type = str(body.mediaType, 120);
    // (only the text is kept, a few KB a file; the owner can raise it with OFFICE_MAX_FILES as the server grows)
    const max = Math.max(1000, Number(process.env.OFFICE_MAX_FILES || 20000));
    if (count(o.id) >= max) throw userError(`This office already keeps ${max} files. Ask the Habit owner to allow more.`);
    const got = await formats.bulkText(name, type, String(body.data || ""), "o" + o.id);
    if (got.same) return { same: true };
    if (got.wait) throw Object.assign(userError("Today's AI reading for PDFs and photos is used up. Word and text files still go in; the rest tomorrow."), { wait: true });
    const text = String(got.text || "").replace(/\r/g, "").trim().slice(0, 60000);
    if (text.length < 40) throw userError("No text could be read.");
    const hh = formats.hashOf(text);
    if (files(o.id).some(f => f.hash === hh)) return { same: true };
    const where = str(body.path, 300) || name;
    const f = { id: crypto.randomBytes(6).toString("hex"), title: name.replace(/^.*[\\/]/, "").replace(/\.[a-z0-9]+$/i, "") || "File",
      kind: formats.kindOf(where + " " + name), text, at: Date.now(), hash: hh, by: str(body.by, 40) };
    fs.writeFileSync(path.join(filesDir(o.id), f.id + ".json"), JSON.stringify(f));
    files(o.id).push(f);
    // typed in an old Telugu font (Anu, Shree-Lipi…): the Telugu in it reads as English letters; say so
    let oldFont = "";
    if (/\.docx$/i.test(name)) try { oldFont = require("./formats.js").oldFontOf(Buffer.from(String(body.data || ""), "base64")); } catch (e) { }
    return { added: true, title: f.title, kind: f.kind, ...(oldFont ? { oldFont } : {}) };
  }

  /** A finished letter of this office: kept as an example and as history (learning by itself). */
  function addText(o, title, text, kind) {
    text = String(text || "").trim().slice(0, 60000);
    if (text.length < 80) return;
    const hh = formats.hashOf(text);
    if (files(o.id).some(f => f.hash === hh)) return;
    const f = { id: crypto.randomBytes(6).toString("hex"), title: str(title, 100) || "Letter", kind: str(kind, 60) || formats.kindOf(title), text, at: Date.now(), hash: hh, by: "made in Habit" };
    try { fs.writeFileSync(path.join(filesDir(o.id), f.id + ".json"), JSON.stringify(f)); files(o.id).push(f); } catch (e) { }
  }

  // ---------- what each file is about ("Election: polling stations", "GO 388 regularisation", "COVID-19 relief, 2021") ----------
  // Right away from its name and words (below); then Habit's home brain writes a better line (labeler); and anyone in the
  // office can say it in their own words (✏️ in the app): that one is kept and never changed by the brain.
  // (staff lists name villages too: a VRO posted at a village. Only the file's name or staff words say it is a staff list.)
  const STAFF_TITLE = /\b(promotion|seniority|transfer|posting|establishment|increment|pay ?fixation|deputation|panel|staff|employees?|vro'?s|vra'?s|grade[- ]?i)/i;
  const TOPICS = [
    [/\b(promotion|seniority|pay fixation|increment|deputation|service register|sr entries)/i, "Staff / establishment"],
    [/\b(polling station|ps names?|blo'?s?|booth level|epic|electoral|voter|e-?roll|form[ -]?[678]\b|assembly constituency|ac[ -]?no)/i, "Election work"],
    [/\b(covid|corona|quarantine|isolation|vaccinat)/i, "COVID-19 (old relief work)"],
    [/\b(census|houselisting|enumerat|npr)\b/i, "Census"],
    [/\b(pension|ysr pension|ntr bharosa|old age|widow)/i, "Pensions"],
    [/\b(ration|rice card|civil supplies|fp shop|pds)\b/i, "Civil supplies / ration"],
    [/\b(npi|house sites?|navaratnalu|pedalandariki|patta|d\.?\s?form patta|assignment|assigned land)\b/i, "House sites / land assignment"],
    [/\b(regulari[sz]|encroach)/i, "Regularisation of encroachments"],
    [/\b(land acquisition|\bla\b|award|compensation)/i, "Land acquisition"],
    [/\b(water bod|tank|vagu|kunta|cheruvu|canal)/i, "Water bodies"],
    [/\b(mutation|adangal|pahani|1-?b|webland|rsr|fmb|resurvey|re-survey)/i, "Land records / resurvey"],
    [/\b(caste|income|residence|ews|nativity) certificate/i, "Certificates"],
    [/\b(grievance|spandana|pgrs|petition)/i, "Public grievances"],
    [/\b(flood|cyclone|relief|crop loss|enumeration of damage)/i, "Disaster relief"],
  ];
  function guessAbout(f) {
    const head = (f.title + " \n" + String(f.text || "").slice(0, 4000));
    const go = (/\bG\.?\s?O\.?\s*(?:Ms\.?|Rt\.?|MS|RT)?\s*(?:No\.?)?\s*(\d{1,4})\b/i.exec(f.title) || /\bG\.?\s?O\.?\s*(?:Ms\.?|Rt\.?)\s*(?:No\.?)?\s*(\d{1,4})\b/i.exec(head) || [])[1];
    const topic = STAFF_TITLE.test(f.title) ? "Staff / establishment" : (TOPICS.find(([re]) => re.test(f.title)) || TOPICS.find(([re]) => re.test(head)) || [])[1] || "";
    const years = [...head.matchAll(/\b(19[89]\d|20[0-3]\d)\b/g)].map(m => Number(m[1]));
    const year = years.length ? Math.max(...years) : 0;
    const list = String(f.text || "").split(/\n/).filter(l => /\t|\s{2,}/.test(l)).length > 30;
    const parts = [topic, go ? "GO " + go : "", list ? "list" : "", year ? String(year) : ""].filter(Boolean);
    return parts.join(" · ");
  }
  const aboutOf = f => f.about || (f._guess ??= guessAbout(f));
  /** The kind of work a file belongs to (from what staff said, the brain's line or the guess). */
  const topicOf = f => { const a = aboutOf(f) + " " + f.title; return STAFF_TITLE.test(f.title) ? "Staff / establishment" : ((TOPICS.find(([re]) => re.test(a)) || [])[1] || ""); };
  // a land question (a Sy.No. and a village) has nothing to do with these
  const NOT_LAND = new Set(["Staff / establishment", "Election work", "COVID-19 (old relief work)", "Census", "Pensions", "Civil supplies / ration"]);
  function saveFile(o, f) { const { _guess, _skel, ...keep } = f; try { fs.writeFileSync(path.join(filesDir(o.id), f.id + ".json"), JSON.stringify(keep)); } catch (e) { } }
  /** Someone in the office says what a file is (it stays: the brain doesn't change it). */
  function setAbout(o, id, about, by) {
    const f = files(o.id).find(x => "o" + x.id === id || x.id === id);
    if (!f) throw userError("That file isn't here any more.");
    f.about = str(about, 120); f.aboutBy = f.about ? "staff" : ""; delete f._guess;
    saveFile(o, f);
    return { id: "o" + f.id, about: aboutOf(f) };
  }
  // the home brain writes a one-line "what is this" for each file, one at a time, only while the home PC is on
  let labeling = false;
  async function labelOne() {
    if (labeling || !ownBrain || !ownBrain.homeReady || !(await ownBrain.homeReady())) return;
    labeling = true;
    try {
      for (const o of Object.values(offices)) {
        const f = files(o.id).find(x => !x.aboutBy);
        if (!f) continue;
        try {
          const j = await ownBrain.writeJson({
            system: "You label old files of an Indian government office (a Tahsildar / revenue office in Andhra Pradesh). Read the start of a file and say in a few words what it is: the subject, the scheme or GO, the kind (letter, list, report, proforma) and the year if seen. English, at most 12 words. No names of people. If unsure, say what you can see.",
            prompt: `File name: ${f.title}\n\nStart of the file:\n${String(f.text || "").slice(0, 1800)}`,
            schema: { type: "object", properties: { about: { type: "string" } }, required: ["about"] }, maxTokens: 60, timeoutMs: 120000 });
          const a = str(j && j.about, 120).replace(/^["']|["']$/g, "");
          f.about = a || guessAbout(f); f.aboutBy = "brain"; delete f._guess; saveFile(o, f);
        } catch (e) { f.aboutBy = "tried"; }
        break;
      }
    } finally { labeling = false; }
  }
  setInterval(() => { labelOne().catch(() => { }); }, 20000).unref?.();

  // ---------- search: by Sy.No., village or name (no AI) ----------
  // In lists (election lists, beneficiary lists…) a number and a village far apart in the file mean nothing: what counts is
  // the same row. So files where one line has all of it come first; files that only have them apart come only when
  // nothing better is found (marked "weak").
  function search(o, q, max = 3) {
    q = str(q, 120);
    const nums = (q.match(/\d+(?:\s*[\/-]\s*\w+)*/g) || []).map(n => n.replace(/\s+/g, ""));
    const words = q.replace(/\d+(?:\s*[\/-]\s*\w+)*/g, " ").split(/[^\p{L}\p{M}]+/u).map(w => w.toLowerCase())
      .filter(w => w.length >= 3 && !/^(sy|syno|survey|no|number|of|the|and|village|గ్రామం|సర్వే|నెంబర్|నంబర్|వివరాలు|details)$/.test(w));
    if (!nums.length && !words.length) return [];
    const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const numRe = nums.map(n => new RegExp("(?<![\\d/])" + esc(n) + "(?![\\d])", "i"));
    // village names are spelt many ways (Chinamushidiwada / Chinna Musidivada): compare the letters without vowels and doubles
    const skel = w => w.toLowerCase().replace(/[^a-z]/g, "").replace(/([bcdgjkpst])h/g, "$1").replace(/w/g, "v").replace(/z/g, "j")
      .replace(/[aeiouy]/g, "").replace(/(.)\1+/g, "$1");
    const skelText = t => skel(t);      // (spaces too go: "Chinna Musidivada" = "Chinamushidiwada")
    const wordRe = words.map(w => /^[a-z]+$/.test(w) && w.length >= 5 && skel(w).length >= 2 ? { test: (t, sk) => t.toLowerCase().includes(w) || (sk ?? skelText(t)).includes(skel(w)) } : { test: t => t.toLowerCase().includes(w) });
    const all = l => numRe.every(r => r.test(l)) && wordRe.every(r => r.test(l));
    const land = nums.length > 0 && (words.length > 0 || /\b(sy|survey|patta|land|extent|acre)|సర్వే|భూమి|పట్టా/i.test(q));
    // in a list, which column a number is in: 165 under "S.No." is a row number, under "Sy.No." it is the survey number
    const SERIAL = /^\s*(s\.?\s?no|sl\.?\s?no|sr\.?\s?no|serial|no\.?$|క్ర\.?\s?సం)/i, SURVEY = /\bsy\b|sy\.|survey|సర్వే/i;
    function header(lines) {
      for (const l of lines.slice(0, 25)) {
        const c = l.split("\t");
        if (c.length >= 3 && !/^\s*\d+\s*$/.test(c[0]) && c.filter(x => /\p{L}{2,}/u.test(x) && !/\d{2,}/.test(x)).length >= 2) return c.map(x => x.trim());
      }
      return null;
    }
    /** How a number sits in this row: "sy" (in a Sy.No. column, or after "Sy.No."), "serial" (only as the row number), or "" */
    function numPlace(l, hd, list) {
      for (const n of nums) if (new RegExp("(sy|survey|సర్వే)[^\\d\\n]{0,8}" + n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?![\\d])", "i").test(l)) return "sy";
      const cells = l.split("\t");
      if (hd && cells.length >= 3) {
        let place = "";
        for (const [i, c] of cells.entries()) if (numRe.some(r => r.test(c))) {
          const h = hd[i] || "";
          if (SURVEY.test(h)) return "sy";
          place = SERIAL.test(h) ? (place || "serial") : "other";
        }
        if (place) return place;
      }
      for (const n of nums) {
        if (new RegExp("(sy|survey|సర్వే)[^\\d\\n]{0,8}" + n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?![\\d])", "i").test(l)) return "sy";
        if (list && new RegExp("^\\s*" + n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?![\\d])").test(l) && !numRe.every(r => r.test(l.replace(/^\s*\d+/, "")))) return "serial";
      }
      return "other";
    }
    const strong = [], weak = [], aside = [];
    for (const f of files(o.id)) {
      if (!numRe.every(r => r.test(f.text))) continue;
      const whole = f.text + " " + f.title;
      if (!wordRe.every(r => r.test(whole, (f._skel ??= skelText(whole))))) continue;
      const lines = String(f.text || "").split(/\n+/).map(l => l.trim()).filter(Boolean);
      const list = lines.length >= 40, hd = header(lines);
      let best = lines.filter(all);
      let sy = false;
      if (nums.length && best.length) {
        const placed = best.map(l => [l, numPlace(l, hd, list)]);
        sy = placed.some(([, p]) => p === "sy");
        best = placed.filter(([, p]) => p !== "serial").sort((a, b) => (b[1] === "sy") - (a[1] === "sy")).map(([l]) => l);
      }
      const isStrong = best.length > 0 || (!list && lines.length < 40);          // a short letter: anywhere in it counts
      const hits = (best.length ? best : lines.filter(l => numRe.some(r => r.test(l)) || wordRe.some(r => r.test(l)))).slice(0, max).map(l => l.slice(0, 300));
      const date = (f.text.match(/\b(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{4})\b/) || [])[0] || "";
      const rc = ((f.text.match(/\b(?:\(M\))?\s*(?:R\.?\s?C\.?|Lr|D\.Dis)\.?\s*No\.?[^\n]{0,40}/i) || [])[0] || "").trim().slice(0, 60);
      const sort = date ? date.replace(/^(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{4})$/, (m, d, mo, y) => y + mo.padStart(2, "0") + d.padStart(2, "0")) : "0";
      const topic = topicOf(f);
      const ex = excerpt(f.text, q, 10);
      const item = { id: "o" + f.id, title: f.title, about: aboutOf(f), topic, date, rc, hits, sort, rows: best.length, sy, head: ex.head, cells: ex.rows, part: ex.rows.length ? "" : ex.text.slice(0, 1200) };
      if (isStrong && land && NOT_LAND.has(topic)) aside.push({ ...item, aside: true });   // a staff or election list: not for a land question
      else (isStrong ? strong : weak).push(isStrong ? item : { ...item, weak: true });
    }
    const out = strong.length ? strong : weak.length ? weak : aside;
    return out.sort((a, b) => (b.sy - a.sy) || a.sort.localeCompare(b.sort)).slice(0, 40).map(({ sort, ...r }) => r);
  }

  // ---------- the part of a file that matters (the owner, 11 Dec: "show the one row, not the whole Excel") ----------
  /** For a list (Excel): its header and only the rows with the Sy.No./words asked; for a letter or report: the paragraphs
   *  that have them, with a line around each; a short paper: all of it. {head, rows:[[cells]], text} */
  function excerpt(text, q, maxRows = 40) {
    text = String(text || "");
    const nums = (String(q).match(/\d+(?:\s*[\/-]\s*\w+)*/g) || []).map(n => n.replace(/\s+/g, ""));
    const words = String(q).replace(/\d+(?:\s*[\/-]\s*\w+)*/g, " ").split(/[^\p{L}\p{M}]+/u).map(w => w.toLowerCase())
      .filter(w => w.length >= 3 && !/^(sy|syno|survey|no|number|of|the|and|village|గ్రామం|సర్వే|నెంబర్|నంబర్|వివరాలు|details|letter|report|write|రాయి|లేఖ)$/.test(w));
    const esc = x => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const numRe = nums.map(n => new RegExp("(?<![\\d/])" + esc(n) + "(?![\\d])", "i"));
    const lines = text.split(/\n+/).map(l => l.replace(/\s+$/, "")).filter(l => l.trim());
    const hit = l => (numRe.length ? numRe.every(r => r.test(l)) : false) || (words.length ? words.filter(w => l.toLowerCase().includes(w)).length >= Math.max(1, Math.ceil(words.length * 0.6)) : false);
    const tabbed = lines.filter(l => l.includes("\t")).length >= Math.min(10, lines.length * 0.5);
    if (tabbed) {
      let head = null;
      for (const l of lines.slice(0, 25)) { const c = l.split("\t"); if (c.length >= 3 && !/^\s*\d+\s*$/.test(c[0]) && c.filter(x => /\p{L}{2,}/u.test(x) && !/\d{2,}/.test(x)).length >= 2) { head = c.map(x => x.trim()); break; } }
      const rows = lines.filter(l => l.includes("\t") && hit(l) && (!head || l.split("\t").map(x => x.trim()).join("|") !== head.join("|"))).slice(0, maxRows).map(l => l.split("\t").map(x => x.trim()));
      const asText = (head ? head.join(" | ") + "\n" : "") + rows.map(r => r.join(" | ")).join("\n");
      return { head, rows, text: rows.length ? asText : "" };
    }
    if (text.length < 3500) return { head: null, rows: [], text: lines.some(hit) || !nums.length ? text : "" };
    const keep = new Set();
    lines.forEach((l, i) => { if (hit(l)) for (let k = Math.max(0, i - 1); k <= Math.min(lines.length - 1, i + 2); k++) keep.add(k); });
    const out = []; let last = -2;
    [...keep].sort((a, b) => a - b).forEach(i => { if (i > last + 1 && out.length) out.push("…"); out.push(lines[i]); last = i; });
    return { head: null, rows: [], text: out.join("\n").slice(0, 6000) };
  }

  // ---------- for letters: the office's old information, and examples of the format ----------
  const tokens = s => [...new Set(String(s || "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w.length >= 3))];
  /** The office's old files that belong to this matter (shared words, the same Sy.No.): for its own members only. */
  function related(officeId, request, max = 3) {
    const q = tokens(request);
    if (!q.length) return "";
    const nums = (String(request).match(/\d+(?:\/\w+)?/g) || []);
    const scored = files(officeId).map(f => {
      const t = new Set(tokens(f.title + " " + String(f.text || "").slice(0, 20000)));
      let s = q.filter(w => t.has(w)).length;
      for (const n of nums) if (new RegExp("(?<![\\d/])" + n.replace(/[/]/g, "\\/") + "(?![\\d])").test(f.text)) s += 4;
      return { f, s };
    }).filter(x => x.s >= 4).sort((a, b) => b.s - a.s).slice(0, max);
    if (!scored.length) return "";
    // (11 Dec: only the first 3,500 letters of each file went in — in a big Excel list the row asked for is usually further down)
    return "\n\nYOUR OFFICE'S EARLIER FILES ABOUT THIS (history of the matter; only the parts with this Sy.No./name — use only what really belongs to it, and quote the facts exactly):\n" +
      scored.map(({ f }) => { const e = excerpt(f.text, request); return `--- ${f.title}${aboutOf(f) ? " (" + aboutOf(f) + ")" : ""} ---\n${(e.text || String(f.text || "").slice(0, 1500)).slice(0, 5000)}`; }).join("\n\n");
  }
  /** The closest earlier letter of this kind: the member's own office as it is; else another office that shares, blanked. */
  function example(officeId, docType, request) {
    const kw = tokens(docType), rw = new Set(tokens(request));
    const score = f => tokens(f.title + " " + f.kind).filter(w => kw.includes(w)).length * 5 + tokens(f.title + " " + String(f.text || "").slice(0, 1500)).filter(w => rw.has(w)).length * 0.2;
    const best = list => { let b = null, s = 0; for (const f of list) { const x = score(f); if (x > s) { s = x; b = f; } } return s >= 1 ? b : null; };
    if (officeId) { const own = best(files(officeId)); if (own) return { text: own.text, own: true, kind: own.kind }; }
    const shared = Object.values(offices).filter(o => o.share !== false && o.id !== officeId).flatMap(o => files(o.id));
    const b = best(shared);
    return b ? { text: formats.blank(b.text), own: false, kind: b.kind } : null;
  }

  // ---------- routes ----------
  const addHits = new Map();
  async function handle(req, res, url, origin) {
    const p = url.pathname;
    if (!p.startsWith("/api/office/") || p === "/api/office/search" || p === "/api/office/read" || p === "/api/office/ask") return false;
    const send = (c, b) => h.send(res, c, b, origin);
    if (req.method !== "POST") { send(404, { error: "Not found" }); return true; }
    // (a folder of old files is many requests: adding files has its own, bigger allowance)
    if (p === "/api/office/add" ? !h.allowed(h.clientIp(req), addHits, 600) : !h.allowed(h.clientIp(req))) { send(429, { error: "Too many requests. Please wait a few minutes." }); return true; }
    let body;
    try { body = await h.readBody(req, p === "/api/office/add" ? 22 * 1024 * 1024 : 64 * 1024); } catch (e) { send(400, { error: "Bad request." }); return true; }
    try {
      if (p === "/api/office/create") {
        const name = str(body.name, 100);
        if (name.length < 3) throw userError("Write the office's name.");
        if (Object.keys(offices).length >= 20000) throw userError("No more offices can be made now.");
        const code = newCode(name), headKey = crypto.randomBytes(9).toString("base64url");
        const o = { id: crypto.randomBytes(6).toString("hex"), name, place: str(body.place, 120), codeHash: hash(code), headHash: hash(headKey),
          share: body.share !== false, at: Date.now(), members: [], removed: [] };
        offices[o.id] = o; saveIndex();
        send(200, { office: view(o, true), code, headKey }); return true;
      }
      if (p === "/api/office/join") {
        const hc = hash(str(body.code, 40));
        const o = Object.values(offices).find(x => x.codeHash === hc);
        if (!o) throw userError("No office has this code. Check it with your office head.");
        const d = dev(req.headers["x-device"] || body.device || "");
        if ((o.removed || []).includes(d)) throw userError("The office head has removed this phone.");
        o.members = (o.members || []).filter(m => m.d !== d).concat([{ d, name: str(body.name, 40) || "Staff", at: Date.now() }]).slice(-500);
        saveIndex();
        send(200, { office: view(o, false) }); return true;
      }
      const w = who(req);
      if (!w) { send(403, { error: "Join your office first (Office letters › My office)." }); return true; }
      const o = w.office;
      if (p === "/api/office/me") { send(200, { office: view(o, w.head), head: w.head }); return true; }
      if (p === "/api/office/about") { send(200, setAbout(o, str(body.id, 40), body.about, w.head ? "head" : w.device)); return true; }
      if (p === "/api/office/add") {
        const out = await addFile(o, { ...body, by: w.head ? "head" : w.device });
        send(200, out); return true;
      }
      if (!w.head) { send(403, { error: "Only the office head can do this." }); return true; }
      if (p === "/api/office/new-code") {
        const code = newCode(o.name); o.codeHash = hash(code); saveIndex();
        send(200, { code }); return true;
      }
      if (p === "/api/office/remove") {
        const d = str(body.d, 16); o.removed = [...new Set([...(o.removed || []), d])].slice(-1000); saveIndex();
        send(200, { office: view(o, true) }); return true;
      }
      if (p === "/api/office/settings") {
        if (typeof body.share === "boolean") o.share = body.share;
        if (str(body.name, 100).length >= 3) o.name = str(body.name, 100);
        saveIndex(); send(200, { office: view(o, true) }); return true;
      }
      if (p === "/api/office/delete-file") {
        const id = str(body.id, 20).replace(/^o/, "");
        try { fs.unlinkSync(path.join(filesDir(o.id), path.basename(id) + ".json")); } catch (e) { }
        cache.delete(o.id); send(200, { ok: true }); return true;
      }
      send(404, { error: "Not found" }); return true;
    } catch (e) {
      if (e.user) { send(e.wait ? 429 : 400, { error: e.message }); return true; }
      console.error("Office:", e.message);
      send(500, { error: "Something went wrong. Please try again." }); return true;
    }
  }

  /** For the app owner (Teach page): every office, and deleting one (its files go too). */
  const listAll = () => Object.values(offices).map(o => ({ id: o.id, name: o.name, place: o.place, share: o.share !== false, files: count(o.id),
    members: (o.members || []).filter(m => !(o.removed || []).includes(m.d)).length, at: o.at })).sort((a, b) => b.at - a.at);
  function removeOffice(id) {
    if (!offices[id]) return false;
    delete offices[id]; saveIndex(); cache.delete(id);
    try { fs.rmSync(path.join(DIR, path.basename(id)), { recursive: true, force: true }); } catch (e) { }
    return true;
  }

  return { handle, who, search, related, example, excerpt, addText, listAll, removeOffice, read: (o, id) => { const f = files(o.id).find(x => "o" + x.id === id); return f ? f.text : ""; }, count };
};
