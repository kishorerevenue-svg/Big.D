// 📋 Whole-file search for TABLES (31 Dec, the owner: "it can't find what is in an Excel or a register — it doesn't read
// the whole thing and pick out the points that matter"). The library gave the brain only the 4 best-matching pieces of a
// file, so "how many assignments in Sy.No.122?", "list everything in Teketi's name", "total extent" got half answers.
// Here CODE reads EVERY row of the table file the question is about, keeps the rows that match the question's names,
// survey numbers and villages (Telugu names matched to English ones by their consonants), counts them, adds up the
// extents and flags rows written twice. The brain gets the exact rows and totals — no brain is needed for the reading,
// so it works the same with Habit's own small brain.
module.exports = function makeTableFind({ learn }) {
  const cache = new Map();   // id -> { at, rows, header }
  // Telugu → rough Latin consonants (enough to match "టేకేటి" with "Teketi", "సాలాపు" with "Salapu")
  const TE = { "క": "k", "ఖ": "k", "గ": "g", "ఘ": "g", "చ": "c", "ఛ": "c", "జ": "j", "ఝ": "j", "ట": "t", "ఠ": "t", "డ": "d", "ఢ": "d", "ణ": "n", "త": "t", "థ": "t", "ద": "d", "ధ": "d", "న": "n",
    "ప": "p", "ఫ": "p", "బ": "b", "భ": "b", "మ": "m", "య": "y", "ర": "r", "ఱ": "r", "ల": "l", "ళ": "l", "వ": "v", "శ": "s", "ష": "s", "స": "s", "హ": "h", "ఙ": "n", "ఞ": "n" };
  const skelTe = w => [...w].map(c => TE[c] || "").join("").replace(/(.)\1+/g, "$1");
  const skelEn = w => String(w).toLowerCase().replace(/ch/g, "c").replace(/sh/g, "s").replace(/th/g, "t").replace(/dh/g, "d").replace(/ph/g, "p").replace(/bh/g, "b").replace(/kh/g, "k").replace(/gh/g, "g").replace(/w/g, "v")
    .replace(/[^a-z]/g, "").replace(/[aeiou]/g, "").replace(/(.)\1+/g, "$1");
  const STOP = new Set("the and for with from what how many much list all show give tell file sheet table register which who whose total extent number numbers name names village survey in of to is are was were a an me my our this that there please details".split(" "));
  const TE_STOP = /^(ఎన్ని|ఎంత|ఎవరు|ఎవరెవరు|ఎవరెవరి|ఎవరెవరికి|ఎవరి|ఏవి|ఏయే|పేరు|మీద|ఎవరికి|ఏమి|ఏంటి|లిస్ట్|ఫైల్|ఫైలు|మొత్తం|విస్తీర్ణం|సర్వే|నంబర్|నెంబర్|గ్రామం|పేరు|పేర్లు|లో|కి|ఉన్నాయి|ఉంది|చెప్పు|చూపించు|ఇవ్వు|అసైన్|అసైన్‌మెంట్|అసైన్మెంట్లు|ఇచ్చారు|చేశారు|వాళ్ళకి|వారికి|రెండుసార్లు|ఏమైనా)$/;

  /** rows of a table file, or null when the file isn't a table */
  function tableOf(id) {
    const it = (learn.listKnowledge(true) || []).find(i => i.id === id); if (!it) return null;
    const c = cache.get(id); if (c && c.chars === it.chars) return c.t;
    const text = learn.readKnowledge(id) || "";
    const lines = text.split(/\n/).map(l => l.replace(/\s+$/, "")).filter(Boolean);
    const rowRe = /^\s*\d{1,5}[.)]?\s+\S+.*\s\S+/;            // "12 Pendurthi 122-1 0.960 Teketi …" or "1. …"
    const rows = lines.filter(l => rowRe.test(l) || (l.includes("\t") && l.split("\t").length >= 3) || (l.split("|").length >= 4));
    const header = lines.find(l => /sl\.?\s*no|s\.?\s*no|క్ర\.?\s*సం/i.test(l)) || "";
    const t = rows.length >= 8 && rows.length >= lines.length * 0.3 ? { title: it.title, rows, header: header.trim(), scope: it.scope, cols: colsOf(lines) } : null;
    cache.set(id, { chars: it.chars, t });
    return t;
  }
  // 📊 (1 Jan, blueprint skill 3 "Word/Excel sheet columns by name") a sheet saved from Excel keeps its columns (tabs):
  // the header row names them, so "village-wise", "total amount", "status pending" work on the right COLUMN, by code
  function colsOf(lines) {
    const tabbed = lines.filter(l => l.split("\t").length >= 3);
    if (tabbed.length < 5) return null;
    const hi = tabbed.findIndex(l => { const c = l.split("\t").map(x => x.trim()).filter(Boolean); return c.length >= 3 && c.filter(x => !/^[\d.,%\/-]+$/.test(x)).length >= c.length * 0.7; });
    if (hi < 0) return null;
    const names = tabbed[hi].split("\t").map(x => x.trim());
    const data = tabbed.slice(hi + 1).map(l => l.split("\t").map(x => x.trim())).filter(r => r.filter(Boolean).length >= 2 && r.join("\t") !== tabbed[hi]);
    return data.length >= 3 ? { names, data } : null;
  }
  const COL_TE = [[/గ్రామ|ఊరు|village/i, "village"], [/మండల|mandal/i, "mandal"], [/జిల్లా|district/i, "district"], [/స్థితి|స్టేటస్|status|state/i, "status"], [/సర్వే|survey|sy/i, "survey"],
    [/పేరు|పేర్లు|name/i, "name"], [/తేదీ|date/i, "date"], [/మొత్తం|అమౌంట్|రూపాయ|amount|rs|value/i, "amount"], [/విస్తీర్ణ|ఎకరా|extent|acre/i, "extent"], [/సేవ|service/i, "service"], [/కులం|caste|category|వర్గ/i, "category"], [/పెండింగ్|pending/i, "pending"], [/అధికారి|officer|vro|ఉద్యోగి|staff/i, "officer"]];
  /** the column a word of the question names: by its own name, or by the Telugu word for it */
  function colFor(cols, word) {
    const w = String(word || "").toLowerCase().replace(/(లో|కి|ల|ల్లో|వారీగా|వారీ|wise|-)$/g, ""); if (w.length < 2) return -1;
    let i = cols.names.findIndex(n => n && (n.toLowerCase() === w || n.toLowerCase().includes(w) || (w.length >= 4 && w.includes(n.toLowerCase()))));
    if (i >= 0) return i;
    const key = (COL_TE.find(([re]) => re.test(w)) || [])[1]; if (!key) return -1;
    return cols.names.findIndex(n => (COL_TE.find(([re]) => re.test(n)) || [])[1] === key);
  }
  const num = x => { const v = Number(String(x || "").replace(/,/g, "").replace(/^rs\.?\s*/i, "")); return Number.isFinite(v) && String(x).trim() !== "" ? v : null; };
  /** the columns' part of the answer: group by a column, the total of a column, rows where a column has a value */
  function colWork(cols, q) {
    if (!cols) return "";
    const out = [], words = String(q).replace(/[?,.!()"“”]/g, " ").split(/\s+/).filter(Boolean);
    // "village-wise" / "గ్రామం వారీగా" / "by village"
    const gw = (String(q).match(/(\S+?)\s*-?\s*(వారీగా|వారీ|wise)(?=[\s?,.!]|$)|\bby\s+(\w+)/i) || []); const gword = gw[1] || gw[3];
    const gi = gword ? colFor(cols, gword) : -1;
    const sumWord = words.find((w, k) => /total|sum|మొత్తం/i.test(w) && (colFor(cols, words[k + 1]) >= 0 || colFor(cols, words[k - 1]) >= 0));
    let si = -1; if (sumWord) { const k = words.indexOf(sumWord); si = colFor(cols, words[k + 1]); if (si < 0 || si === gi) si = colFor(cols, words[k - 1]); }
    if (si < 0) si = cols.names.findIndex((n, i) => i !== gi && /amount|మొత్తం|rs|extent|విస్తీర్ణ|total/i.test(n) && cols.data.filter(r => num(r[i]) !== null).length >= cols.data.length * 0.6);
    // a value named in the question that is in one column (e.g. "pending" in Status)
    let fi = -1, fv = "";
    for (const w of words) { if (w.length < 3) continue; const lw = w.toLowerCase();
      for (let i = 0; i < cols.names.length; i++) if (i !== gi && cols.data.filter(r => String(r[i] || "").toLowerCase() === lw).length >= 1) { fi = i; fv = lw; break; }
      if (fi >= 0) break; }
    let data = cols.data;
    if (fi >= 0) { data = data.filter(r => String(r[fi] || "").toLowerCase() === fv); out.push(`Rows where “${cols.names[fi]}” is “${fv}”: ${data.length} (of ${cols.data.length})`); }
    if (si >= 0) { const vals = data.map(r => num(r[si])).filter(v => v !== null); if (vals.length) out.push(`Total of “${cols.names[si]}”${fi >= 0 ? " in those rows" : ""}: ${Math.round(vals.reduce((a, v) => a + v, 0) * 1000) / 1000} (${vals.length} rows with a number)`); }
    if (gi >= 0) {
      const g = new Map(); for (const r of data) { const k = String(r[gi] || "(blank)"); const e = g.get(k) || { n: 0, s: 0 }; e.n++; if (si >= 0 && num(r[si]) !== null) e.s += num(r[si]); g.set(k, e); }
      const list = [...g.entries()].sort((a, b) => b[1].n - a[1].n);
      out.push(`By “${cols.names[gi]}” (${list.length} different): ` + list.slice(0, 40).map(([k, e]) => `${k} ${e.n}` + (si >= 0 ? ` (${cols.names[si]} ${Math.round(e.s * 1000) / 1000})` : "")).join(" · "));
    }
    return out.length ? "COLUMNS (worked out by code on the sheet's own columns: " + cols.names.filter(Boolean).join(" | ") + "):\n" + out.join("\n") + "\n" : "";
  }
  const isSy = w => /^\d{1,4}(?:[-\/]\d{0,4}[A-Za-z]?){0,3}$/.test(w);
  // (2 Jan, Claude's exam: "census … list lo VROs enthamandi unnaru? vaalla perlu, ye sachivalayam cheppu" matched 31 of 40
  // rows — every row says "Sachivalayam" — and not one VRO: "VROs" is "VRO" said many, "enthamandi/unnaru/vaalla/perlu" are
  // Telugu question words in English letters, and "Village Revenue Officer" is a VRO written out) the question's words
  // work the way a clerk reads the register: Telugu-in-English question words are not names, a plural is its one, a short
  // capital word also matches the words it stands for, and a word found in most rows names a column, not the rows wanted
  const LATIN_STOP = /^(enni|entha|enta|enthamandi|entamandi|evaru|evaro|evari|evariki|ekkada|eppudu|emi|emiti|enti|ela|elaa|undi|unnayi|unnaru|unnara|unnaya|vaalla|valla|vallu|vaallu|vaari|vari|perlu|peru|perlatho|cheppu|cheppandi|chupinchu|chupinchandi|ivvu|ivvandi|kavali|kaavali|mottam|motham|list|lo|loni|ki|ku|ni|nu|ye|ee|aa|ayina|ante|kuda|kooda|matrame|matram|okka|rayi|raayi|ivala|ninna|repu)$/i;
  const single = w => /^[A-Za-z]{3,}s$/.test(w) && !/ss$/i.test(w) ? w.slice(0, -1) : "";
  /** "VRO" in "Village Revenue Officer": a 2-5 letter capital word also matches full words whose first letters spell it */
  const spelled = (abbr, toks) => { const a = String(abbr).toLowerCase(); if (a.length < 2 || a.length > 5) return false;
    for (let i = 0; i + a.length <= toks.length; i++) { let ok = true;
      for (let j = 0; j < a.length; j++) { const t = toks[i + j]; if (!/^[A-Za-z]{3,}$/.test(t) || t[0].toLowerCase() !== a[j]) { ok = false; break; } }
      if (ok) return true; }
    return false; };
  function termsOf(q) {
    const words = String(q).replace(/[?,.!()"“”]/g, " ").split(/\s+/).filter(Boolean);
    const out = [];
    for (let wi = 0; wi < words.length; wi++) { let w = words[wi];
      if (TE_STOP.test(w) || LATIN_STOP.test(w)) continue;
      w = w.replace(/^(sy\.?no\.?|s\.no\.?|సర్వే|నంబర్|నెంబర్)/i, "").replace(/(లో|కి|కు|లోని|గారి|గారికి|వారి)$/, "");
      if (!w || TE_STOP.test(w)) continue;
      if (/^\d/.test(w) && isSy(w) && !/^(19|20)\d\d$/.test(w)) out.push({ kind: "sy", v: w.replace(/\//g, "-") });
      else if (/^[A-Za-z][A-Za-z.]{2,}$/.test(w) && !STOP.has(w.toLowerCase())) { const one = single(w.replace(/\.$/, ""));
        const caps = /^[A-Z]{2,5}s?$/.test(w) ? w.replace(/s$/, "") : "";
        // "Village Surveyors" is also written "VS" in a register: the first letters of this word and the one or two before it
        const ini = [1, 2].map(k => words.slice(Math.max(0, wi - k), wi + 1)).filter(a => a.length >= 2 && a.every(x => /^[A-Za-z]{3,}$/.test(x) && !LATIN_STOP.test(x) && !/^(the|and|for|with|from|what|how|many|much|list|all|show|give|tell|in|of|to|is|are|who|which)$/i.test(x))).map(a => a.map(x => x[0].toUpperCase()).join(""));
        out.push({ kind: "en", v: w.toLowerCase().replace(/\.$/, ""), s: skelEn(w), one: one.toLowerCase(), abbr: caps, ini }); }
      else if (/[\u0C00-\u0C7F]/.test(w) && !TE_STOP.test(w) && w.length >= 3) { const s = skelTe(w); if (s.length >= 3) out.push({ kind: "te", v: w, s }); }
    }
    return out;
  }
  const rowToks = r => r.split(/[\s|\t,]+/).filter(Boolean);
  function hit(term, toks) {
    if (term.kind === "sy") { const v = term.v; return toks.some(t => { const x = t.replace(/\//g, "-"); return x === v || x === v + "-" || (!v.includes("-") && x.startsWith(v + "-")) || (v.includes("-") && x === v); }); }
    if (term.kind === "en") return toks.some(t => { const x = t.toLowerCase().replace(/[.,]$/, ""); return x === term.v || (term.one && (x === term.one || single(x) === term.one)) || (term.s.length >= 3 && skelEn(t) === term.s); }) || (!!term.abbr && spelled(term.abbr, toks)) || (!!(term.ini && term.ini.length) && toks.some(t => term.ini.includes(t)));
    const loose = term.s.replace(/[yv]/g, "");
    return toks.some(t => /^[A-Za-z]/.test(t) && skelEn(t).length >= 3 && (skelEn(t) === term.s || (loose.length >= 3 && skelEn(t).replace(/[yv]/g, "") === loose)));
  }
  /** the table file the question is about: its title named, or the table whose rows match the most terms */
  function pick(q, uid, owner) {
    const vis = (learn.listKnowledge(true) || []).filter(i => !i.scope || i.scope === "public" || i.scope === "my:" + uid || (owner && !String(i.scope).startsWith("my:")) || !String(i.scope).startsWith("my:"));
    const ql = String(q).toLowerCase(), terms = termsOf(q);
    // (1 Jan, the exam: "RDO గారికి … కవరింగ్ లెటర్ రాయి" was taken as naming an old file "✍️ RDO గారి లేఖ Rc.No.B/512…",
    // whose facts went into the new letter) a file is NAMED only by its distinctive words (not RDO, గారి, లేఖ, report…),
    // matched as whole words of the question (Telugu endings taken off), not as pieces of other words
    const COMMON = /^(rdo|vro|mro|tahsildar|collector|గారి|గారికి|గారు|లేఖ|లేఖకు|లెటర్|letter|report|రిపోర్ట్|నివేదిక|జవాబు|రాయాలి|రాయి|dt|rc|no|file|ఫైల్|the|and|for|from|to|of|కి|కు|లో|మరియు|office|ఆఫీస్|కార్యాలయం|submit|reply)$/i;
    const stem = w => w.replace(/(లో|కి|కు|లోని|గారి|గారికి|ల్లో|ను|ని)$/, "");
    const qWords = new Set(String(q).toLowerCase().split(/[^a-z0-9\u0C00-\u0C7F\/.-]+/).filter(Boolean).flatMap(w => [w, stem(w)]));
    // (1 Jan, the exam: "check slips" did not name the file "Revenue Checkslips", so a new talk about it got general
    // knowledge) words written together or apart are the same word: two or three question words joined ("check"+"slips")
    // also count, and a title word written apart ("Web land") is looked for joined
    { const ws = String(q).toLowerCase().split(/[^a-z0-9\u0C00-\u0C7F]+/).filter(Boolean);
      for (let i = 0; i < ws.length - 1; i++) { qWords.add(ws[i] + ws[i + 1]); qWords.add(stem(ws[i] + ws[i + 1])); if (i < ws.length - 2) qWords.add(ws[i] + ws[i + 1] + ws[i + 2]); } }
    // a long title word counts alone only when it is RARE among the files (a village name in 20 titles names none of them)
    const wordFiles = new Map(); for (const it of vis) for (const w of new Set(String(it.title || "").toLowerCase().split(/[^a-z0-9\u0C00-\u0C7F]+/))) wordFiles.set(w, (wordFiles.get(w) || 0) + 1);
    const nearFileWord = (qq, w) => { const ws = String(qq).toLowerCase().replace(/22\s*-?\s*a\s*(list|లిస్ట్|జాబితా)|prohibit\w*\s*list|web\s*land|వెబ్\s*ల్యాండ్/g, " ").split(/[^a-z0-9\u0C00-\u0C7F]+/).filter(Boolean);
      const at = ws.findIndex(x => x === w || stem(x) === w || x.startsWith(w)); if (at < 0) return false;
      return ws.slice(Math.max(0, at - 3), at + 4).some(x => /^(ఫైల్|ఫైలు|file|విషయం|register|రిజిస్టర్|slip|slips|list|జాబితా)|^(ఫైల్|file|list)/.test(x)); };
    const rareLong = w => w.length >= 7 && qWords.has(w) && (wordFiles.get(w) || 0) <= 2;
    let best = null;
    for (const it of vis) {
      const titleWords = String(it.title || "").toLowerCase().split(/[^a-z0-9\u0C00-\u0C7F]+/).filter(w => w.length >= 3 && !COMMON.test(w) && !/^\d+$/.test(w));
      const nHit = titleWords.filter(w => qWords.has(w) || qWords.has(stem(w))).length;
      // one long, distinctive title word ("checkslips", 7+ letters) said with a file word is enough to name it
      // (2 Jan, Claude's exam: "…Sy.No.269/2 Pendurthi village … 22-A list lo…" took "Pendurthi" + "list" as naming the
      // file "Final Lr to Police Pendurthi", whose whole text came into a court remark) one rare title word names a file
      // only when the file word stands right by it ("Revenue Checkslips ఫైల్లో"), and a record's own name (22-A list,
      // Webland) is not a file word
      const named = titleWords.length && (nHit >= Math.min(2, titleWords.length) || (nHit === 1 && titleWords.some(w => rareLong(w) && nearFileWord(q, w))));
      if (!named && !terms.length) continue;
      const t = tableOf(it.id);
      if (!t) {
        // (1 Jan, the exam: "Revenue Checkslips ఫైల్లో ఎన్ని రకాల…" — the named file is not a table, so the search jumped to
        // ANOTHER file whose rows shared a word and answered from it.) A file named in the question is THE file: it is kept
        // (whole) even when it is not a table, and no other file is picked in its place.
        const tl = String(it.title || "").toLowerCase().trim();
        const longHit = titleWords.some(rareLong);
        const strong = titleWords.length >= 2 ? (nHit >= 2 || (named && longHit)) : (tl.length >= 4 && new RegExp(tl.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*(ఫైల్|ఫైలు|file|లో|register|రిజిస్టర్)", "i").test(ql));
        if (named && strong) { const sc = 20 + titleWords.filter(w => qWords.has(w)).length + (it.scope === "my:" + uid ? 1 : 0);
          if (!best || sc > best.score) best = { it, t: null, score: sc, named: true, whole: true }; }
        continue;
      }
      let score = named ? 10 : 0;
      // (31 Dec, the exam: ordinary Telugu words — "సంతకం", "పాయింట్లు" — sounded like a name in some register and the
      // register was answered instead of the case) without the file named, a survey number or an English name must
      // match, or at least two Telugu name-words
      if (terms.length) { const used = terms.filter(tm => t.rows.some(r => hit(tm, rowToks(r))));
        const strong = used.filter(tm => tm.kind !== "te").length, te = used.length - strong;
        if (!named && strong === 0 && te < 2 && !/అసైన్|పట్టా|రిజిస్టర్|ఫైల్|జాబితా|లిస్ట్|ఎక్సెల్|షీట్|రికార్డు|register|list|sheet|file|excel|assign|record/i.test(q)) continue;
        score += used.length * 2; }
      if (score >= 2 && (!best || score > best.score)) best = { it, t, score, named };
    }
    return best;
  }
  /** the block for the brain (or "" when no table file is about the question) */
  /** a named file that is not a table: the WHOLE text, with its parts listed by code */
  function wholeBlock(it) {
    const text = String(learn.readKnowledge(it.id) || "");
    const lines = text.split(/\n/).map(l => l.trim()).filter(Boolean);
    const parts = lines.filter(l => l.length <= 90 && ((/[A-Z]{2,}/.test(l) && l === l.toUpperCase() && /[A-Z]/.test(l)) || /^(form|statement|register|part|chapter|section)\b/i.test(l) || /\b(check ?slip|proforma|annexure|schedule)\b/i.test(l)));
    console.log("Table search: the named file “" + it.title + "” is not a table — given whole (" + text.length + " chars, " + parts.length + " part(s))");
    return `THE FILE NAMED IN THE QUESTION (read WHOLE by code — answer from THIS file only, not from any other file or from general knowledge):
File: “${it.title}” (${text.length} characters)
Headings/parts found by code, in order (${parts.length}): ${parts.slice(0, 40).join(" | ")}
--- the whole file ---
${text.slice(0, 14000)}${text.length > 14000 ? "\n… (the rest is cut)" : ""}
--- end of the file ---
Count and list from the file itself (each part once; a part repeated under another name is still one). If the file has a slip/heading that does not fit its part (e.g. a heading copied from another part), point it out as a mistake in the file. The whole file is right here: answer NOW from it — never say you will check, look it up or tell later.`;
  }
  function forQuestion(q, uid = "", owner = false) {
    { const b0 = pick(q, uid, owner); if (b0 && b0.whole) return wholeBlock(b0.it); }
    // (1 Jan, the exam: "…Sy.No.88/3… Sub and Ref lines మాత్రమే రాయి" pulled the 348-row assignment register in because of
    // "మొత్తం" and the survey number; an EMI question pulled in another register by "ఎంత") a request to WRITE something or
    // a money sum is not a question about a register — unless it names a register, list or file
    const FILE_WORDS = /రిజిస్టర్|జాబితా|లిస్ట్|ఎక్సెల్|షీట్|పట్టిక|ఫైల్|ఫైలు|register|list|sheet|excel|table|file|rows|entries|assignments?|అసైన్/i;
    // (2 Jan, Claude's exam: a W.P. remarks request "… 22-A list lo … proforma lo rayi" pulled a 19-row register of another
    // village in by "list" and the land words) a record's own name (22-A list, Webland) is not a file word, and "rayi"
    // (write, in English letters) is a request to write
    const qf = String(q).replace(/22\s*-?\s*a\s*(list|లిస్ట్|జాబితా)|prohibit\w*\s*list|web\s*land|వెబ్\s*ల్యాండ్/gi, " ");
    if (!FILE_WORDS.test(qf) && (/రాయి|రాసి|రాయండి|డ్రాఫ్ట్|తయారు చేయి|\b(write|draft|prepare|rayi|raayi|rayandi|rasi|raasi)\b|proforma|ప్రొఫార్మా|remarks|రిమార్క్స్/i.test(q) || /\b(emi|interest|loan)\b|వడ్డీ|ఈఎంఐ|లోన్|అప్పు/i.test(q))) return "";
    if (!/వారీగా|వారీ|wise|\bby\b|ఎన్ని|ఎంత|ఎవరు|ఎవరెవరు|ఎవరెవరి|ఎవరికి|ఎవరి |ఏవి|ఏయే|లిస్ట్|మొత్తం|ఏ ఏ|ఏమేమి|రెండుసార్లు|వివరాలు|how many|how much|who|whose|list|total|which|all the|details|twice|duplicate|rows|entries|sheet|excel|register|table|ఎక్సెల్|రిజిస్టర్|పట్టిక|జాబితా/i.test(q)) return "";
    const b = pick(q, uid, owner); if (!b) return "";
    // the file's own name is not a filter ("Pendurthi Assg" names the file, not the village Pendurthi)
    const tw = new Set(String(b.it.title || "").toLowerCase().split(/[^a-z0-9\u0C00-\u0C7F]+/).filter(w => w.length >= 3));
    let terms = termsOf(q).filter(tm => !(b.named && tw.has(String(tm.v).toLowerCase()))).filter(tm => b.t.rows.some(r => hit(tm, rowToks(r))));
    // a word in most rows ("Sachivalayam", the one village of the whole register) names a column, not the rows asked for
    { const many = tm => b.t.rows.filter(r => hit(tm, rowToks(r))).length > b.t.rows.length * 0.6;
      const narrow = terms.filter(tm => !many(tm)); if (narrow.length && narrow.length < terms.length) terms = narrow; }
    let rows = terms.length ? b.t.rows.filter(r => { const k = rowToks(r); return terms.every(tm => hit(tm, k)); }) : [];
    let how = "matching ALL of: " + terms.map(t => t.v).join(", ");
    if (!rows.length && terms.length > 1) { rows = b.t.rows.filter(r => { const k = rowToks(r); return terms.some(tm => hit(tm, k)); }); how = "matching ANY of: " + terms.map(t => t.v).join(", ") + " (no row has all of them)"; }
    const ext = r => { const m = rowToks(r).slice(2).find(t => /^\d{1,3}\.\d{1,4}$/.test(t)); return m ? Number(m) : null; };
    const sum = rows.map(ext).filter(x => x !== null).reduce((a, x) => a + x, 0);
    const body = rows.map(r => r.replace(/^\s*\d{1,5}[.)]?\s+/, "")).map(r => r.replace(/\s+/g, " "));
    const dup = [...new Set(body.filter((r, i) => body.indexOf(r) !== i))];
    const allBody = b.t.rows.map(r => r.replace(/^\s*\d{1,5}[.)]?\s+/, "").replace(/\s+/g, " "));
    const dupAll = terms.length ? [] : [...new Set(allBody.filter((r, i) => allBody.indexOf(r) !== i))];
    console.log("Table search: “" + b.it.title + "” — " + b.t.rows.length + " rows read, " + rows.length + " match");
    const cw = colWork(b.t.cols, q); if (cw) console.log("Table search: the sheet's columns worked out by code");
    return `WHOLE-FILE SEARCH (done by code: EVERY row of the file was read — these counts are exact; use them, don't count again):
File: “${b.it.title}” — ${b.t.rows.length} rows in all.${b.t.header ? "\nColumns: " + b.t.header : ""}
${cw}${terms.length ? "Rows " + how + ": " + rows.length + (sum ? " · total of the extent column: " + (Math.round(sum * 1000) / 1000) : "") : "(the question names no person/number/village found in the file: answer from the whole list below if it asks for counts)"}
${rows.slice(0, 70).map(r => "  " + r.replace(/\s+/g, " ").trim()).join("\n")}${rows.length > 70 ? "\n  … and " + (rows.length - 70) + " more rows" : ""}${dup.length ? "\nWRITTEN TWICE (same row repeated): " + dup.slice(0, 8).join(" | ") : ""}${dupAll.length ? "\nRows written twice in the file: " + dupAll.slice(0, 8).join(" | ") : ""}
Say the number of rows and the total plainly, then the list (name, survey number, extent, DR/order no.) — and point out rows written twice. Copy names, numbers and words EXACTLY as the file writes them (never translate or re-spell a name).`;
  }
  return { forQuestion, tableOf, termsOf, skelTe, skelEn, colWork, colsOf };
};
