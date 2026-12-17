// ✏️ CHANGES INSIDE THE PERSON'S OWN WORD FILE (the owner, 17 Dec: "yes, the second one").
// Before this, Habit read the words of a Word file and made a NEW file: the letterhead, fonts, tables, seals and spacing were
// lost. Here the file itself is opened and only the words that change are touched; everything else stays byte for byte:
//   read(buf)        → its paragraphs and table rows, numbered (the same line numbers the person sees on the rough copy)
//   apply(buf, ops)  → the same file with the changes: { n, text } · { after, text } · { remove } · { rowAfter, cells } · { removeRow }
//   swap(text)       → "24/2 ని 24/3 గా మార్చు", "replace A with B", "A → B": done by code, with no AI at all
// Bold words stay bold: a changed line is compared word by word with the old one and only the changed words are replaced, in
// the run (the piece of formatting) where they stood.
const JSZip = require("jszip");

const unx = s => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&apos;/g, "'").replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(+n)).replace(/&amp;/g, "&");
// (letters that XML doesn't allow are dropped: one of them makes Word refuse the whole file)
const esc = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "").replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const bad = m => Object.assign(new Error(m), { user: true });

/** Every paragraph of one part of the file (the body, a header, a footer) with the exact places of its words. */
function scan(xml) {
  const paras = [], rows = [], stack = [];
  const TAG = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<(\/?)([\w:.-]+)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/g;
  let m, p = null, run = null, tbl = 0, tables = 0, fallback = 0; const pst = [], rst = [], cst = [];
  while ((m = TAG.exec(xml))) {
    const name = m[2]; if (!name) continue;
    const at = m.index, end = TAG.lastIndex;
    if (!m[1]) {                                                     // an opening (or empty) tag
      const self = !!m[4];
      if (!self) stack.push(name);
      if (name === "w:p") {
        const row = rst[rst.length - 1] || null;
        const q = { s: at, open: end, e: end, close: end, self, parts: [], pPr: null, row, cell: row ? row.cells.length - 1 : -1, fallback: fallback > 0, inner: false, keep: false, num: false, up: p };
        if (p) p.inner = true;
        paras.push(q); if (row) row.cells[row.cells.length - 1].paras.push(q);
        if (!self) { pst.push([p, run]); p = q; run = null; }
      } else if (name === "w:tbl" && !self) { tables++; tbl = tables; cst.push(tbl); }
      else if (name === "w:tr" && !self) { const r = { s: at, e: end, open: end, cells: [], tbl: cst[cst.length - 1], fallback: fallback > 0 }; rows.push(r); rst.push(r); }
      else if (name === "w:tc" && !self) { const r = rst[rst.length - 1]; if (r) r.cells.push({ s: at, open: end, e: end, tcPr: null, paras: [], depth: rst.length }); }
      else if (name === "mc:Fallback" && !self) fallback++;
      else if (p) {
        if (name === "w:pPr") { if (self) p.pPr = { s: at, e: end }; else { p.pPr = { s: at, e: end }; } }
        else if (name === "w:sectPr") p.keep = true;
        else if (name === "w:numPr") p.num = true;
        else if (name === "w:drawing" || name === "w:pict" || name === "w:object") p.keep = true;
        else if (name === "w:r" && !self) run = { rPr: null, s: at };
        else if (name === "w:rPr" && run && !stack.includes("w:pPr")) { run.rPr = { s: at, e: end, self }; }
        else if (name === "w:t" && run) { if (self) p.parts.push({ k: "t", s: at, e: end, cs: end, ce: end, text: "", run, self: true }); else p.parts.push({ k: "t", s: at, cs: end, ce: end, e: end, text: "", run }); }
        else if (run && (name === "w:tab" || name === "w:br" || name === "w:cr" || name === "w:noBreakHyphen") && !/w:type="(page|column)"/.test(m[3])) p.parts.push({ k: "x", s: at, e: end, text: name === "w:tab" ? "\t" : name === "w:noBreakHyphen" ? "-" : "\n", run, self });
      }
      if (name === "w:tcPr") { const r = rst[rst.length - 1], c = r && r.cells[r.cells.length - 1]; if (c && !c.tcPr) c.tcPr = { s: at, e: end }; }
    } else {
      stack.pop();
      if (name === "w:p" && p) { p.close = at; p.e = end; [p, run] = pst.pop(); }
      else if (name === "w:pPr" && p && p.pPr) p.pPr.e = end;
      else if (name === "w:rPr" && run && run.rPr && !run.rPr.self && !stack.includes("w:pPr")) run.rPr.e = end;
      else if (name === "w:r") run = null;
      else if (name === "w:t" && p) { const t = p.parts[p.parts.length - 1]; if (t && t.k === "t" && !t.self) { t.ce = at; t.e = end; t.text = unx(xml.slice(t.cs, at)); } }
      else if (name === "w:tr") { const r = rst.pop(); if (r) r.e = end; }
      else if (name === "w:tc") { const r = rst[rst.length - 1], c = r && r.cells[r.cells.length - 1]; if (c) { c.e = end; c.close = at; } }
      else if (name === "w:tcPr") { const r = rst[rst.length - 1], c = r && r.cells[r.cells.length - 1]; if (c && c.tcPr && c.tcPr.e < at) c.tcPr.e = end; }
      else if (name === "w:tbl") cst.pop();
      else if (name === "mc:Fallback") fallback--;
    }
  }
  for (const q of paras) q.text = q.parts.map(x => x.text).join("");
  return { xml, paras, rows, ok: stack.length === 0 };
}

const PARTS = /^word\/(document|header\d*|footer\d*)\.xml$/;
async function open(buf) {
  let zip; try { zip = await JSZip.loadAsync(buf); } catch (e) { throw bad("That Word file couldn't be opened. Save it again as .docx and attach it. ఆ Word ఫైల్ తెరవలేకపోయాను; .docx గా మళ్ళీ సేవ్ చేసి జత చేయండి."); }
  if (!zip.file("word/document.xml")) throw bad("That isn't a Word (.docx) file. అది Word (.docx) ఫైల్ కాదు.");
  const names = Object.keys(zip.files).filter(n => PARTS.test(n)).sort((a, b) => (a === "word/document.xml" ? -1 : b === "word/document.xml" ? 1 : a.localeCompare(b)));
  const parts = []; let size = 0;
  for (const n of names) { const x = await zip.file(n).async("string"); size += x.length; if (size > 40e6) throw bad("That Word file is too big to change here. ఆ Word ఫైల్ చాలా పెద్దది."); parts.push(Object.assign(scan(x), { name: n })); }
  if (!parts[0].ok) throw bad("That Word file's inside isn't in order. Open it in Word, save it again, and attach it. ఆ ఫైల్‌ను Word లో తెరిచి మళ్ళీ సేవ్ చేసి జత చేయండి.");
  let n = 0; for (const part of parts) for (const q of part.paras) if (!q.fallback) q.n = ++n;
  return { zip, parts };
}
const cellText = c => c.paras.map(q => q.text).filter(t => t.trim()).join(" ").replace(/\s*\n\s*/g, " ");

/** What the person sees (blocks → numbered lines) and what a brain reads (each line with its paragraph number). */
function view(doc) {
  const blocks = [], list = [], body = doc.parts[0]; let line = 0, t = null;
  const seen = new Set();
  for (const q of body.paras) {
    if (q.fallback) continue;
    if (q.row) {                                                     // a table: one line for a row
      const top = q.row; if (seen.has(top)) continue; seen.add(top);
      const cells = top.cells.map(cellText); if (!t || t.tbl !== top.tbl) { t = { tbl: top.tbl, table: [] }; blocks.push(t); }
      t.table.push(cells);
      const any = cells.some(c => c.trim()); if (any) line++;
      list.push({ n: top.cells[0] && top.cells[0].paras[0] ? top.cells[0].paras[0].n : q.n, row: true, len: cells.join("").length + 30,
        show: `${any ? "L" + line : "  "} TABLE ${top.tbl} ROW: ` + top.cells.map(c => c.paras.filter((x, i) => i === 0 || x.text.trim()).map(x => `[${x.n}] ${x.text.replace(/\n/g, "⏎")}`).join(" / ")).join(" | ") });
      continue;
    }
    t = null;
    const shown = q.text.split("\n").map(x => x.trim()).filter(Boolean);
    if (q.text.trim()) blocks.push({ p: q.text.replace(/\t+/g, "  ") });
    const from = line + 1; line += shown.length;
    list.push({ n: q.n, len: q.text.length + 12, show: `${shown.length ? "L" + from + (shown.length > 1 ? "-" + line : "") : "  "} [${q.n}]${q.num ? " (numbered by Word itself)" : ""} ${q.text.replace(/\n/g, "⏎").replace(/\t/g, "⇥")}` });
  }
  for (const part of doc.parts.slice(1)) for (const q of part.paras) if (!q.fallback && q.text.trim()) list.push({ n: q.n, len: q.text.length + 20, show: `(page ${/header/.test(part.name) ? "header" : "footer"}) [${q.n}] ${q.text.replace(/\n/g, "⏎")}` });
  for (const b of blocks) delete b.tbl;
  return { blocks, list };
}

// ---------- one paragraph's words ----------
const words = s => s.match(/\s|[^\s]+/g) || [];
/** The changed places between two texts, word by word: [{ s, e, t }] in the old text. */
function hunks(a, b) {
  if (a === b) return [];
  const A = words(a), B = words(b); let i = 0, j = 0;
  while (i < A.length && i < B.length && A[i] === B[i]) i++;
  while (j < A.length - i && j < B.length - i && A[A.length - 1 - j] === B[B.length - 1 - j]) j++;
  const a2 = A.slice(i, A.length - j), b2 = B.slice(i, B.length - j), start = A.slice(0, i).join("").length;
  const one = [{ s: start, e: start + a2.join("").length, t: b2.join("") }];
  let out = one;
  if (a2.length && b2.length && a2.length * b2.length < 4e6) {
    const W = b2.length + 1, L = new Uint16Array((a2.length + 1) * W);
    for (let x = a2.length - 1; x >= 0; x--) for (let y = b2.length - 1; y >= 0; y--) L[x * W + y] = a2[x] === b2[y] ? L[(x + 1) * W + y + 1] + 1 : Math.max(L[(x + 1) * W + y], L[x * W + y + 1]);
    const real = a2.filter(w => w.trim()).length; let same = 0;
    const hs = []; let x = 0, y = 0, pos = start, cur = null;
    while (x < a2.length || y < b2.length) {
      if (x < a2.length && y < b2.length && a2[x] === b2[y]) { if (a2[x].trim()) same++; if (cur && a2[x].trim()) { hs.push(cur); cur = null; } if (cur) { cur.t += b2[y]; cur.e += a2[x].length; } pos += a2[x].length; x++; y++; continue; }
      if (!cur) cur = { s: pos, e: pos, t: "" };
      if (y >= b2.length || (x < a2.length && L[(x + 1) * W + y] >= L[x * W + y + 1])) { pos += a2[x].length; cur.e = pos; x++; } else cur.t += b2[y++];
    }
    if (cur) hs.push(cur);
    if (same >= real * 0.35) out = hs;                               // (a rewritten line goes in as one piece)
  }
  // plain letters and digits that stay (the "24/" of 24/2 → 24/3) are left where they are
  return out.map(h => { let { s, e, t } = h;
    while (s < e && t && a[s] === t[0] && a.charCodeAt(s) < 128) { s++; t = t.slice(1); }
    while (e > s && t && a[e - 1] === t[t.length - 1] && a.charCodeAt(e - 1) < 128) { e--; t = t.slice(0, -1); }
    return { s, e, t }; }).filter(h => h.s !== h.e || h.t);
}
const inRun = t => esc(t).replace(/\n/g, "</w:t><w:br/><w:t xml:space=\"preserve\">").replace(/\t/g, "</w:t><w:tab/><w:t xml:space=\"preserve\">");
const rPrOf = (xml, q) => { const t = q.parts.filter(x => x.k === "t" && x.text.trim()).sort((a, b) => b.text.length - a.text.length)[0] || q.parts[0]; if (t && t.run.rPr) return xml.slice(t.run.rPr.s, t.run.rPr.e);
  if (!t && q.pPr) { const m = xml.slice(q.pPr.s, q.pPr.e).match(/<w:rPr>[\s\S]*?<\/w:rPr>/); if (m) return m[0].replace(/<w:(ins|del|moveFrom|moveTo)\b[^>]*\/>/g, ""); } return ""; };
const runXml = (rPr, text) => text ? `<w:r>${rPr}<w:t xml:space="preserve">${inRun(text)}</w:t></w:r>` : "";

/** The patches that turn paragraph q's words into [text]. */
function setText(xml, q, text) {
  text = String(text).replace(/\r/g, "");
  if (q.text === text) return [];
  const T = q.parts.filter(x => x.k === "t");
  if (q.self) return [{ s: q.s, e: q.e, t: xml.slice(q.s, q.e).replace(/\s*\/>$/, ">") + runXml("", text) + "</w:p>" }];
  if (!T.length) { const drop = q.parts.map(x => ({ s: x.s, e: x.e, t: "" })); return drop.concat({ s: q.close, e: q.close, t: runXml(rPrOf(xml, q), text) }); }
  const news = new Map(T.map(x => [x, x.text])), gone = new Set();
  let at = 0; for (const x of q.parts) { x.at = at; at += x.text.length; }
  for (const h of hunks(q.text, text).reverse()) {                    // from the end, so earlier places don't move
    const inside = q.parts.filter(x => x.at < h.e && x.at + x.text.length > h.s);
    // where the new words go: the run that holds most of the replaced words; for words only added, the run just before them
    let home = inside.filter(x => x.k === "t").sort((a, b) => (Math.min(h.e, b.at + b.text.length) - Math.max(h.s, b.at)) - (Math.min(h.e, a.at + a.text.length) - Math.max(h.s, a.at)))[0];
    if (!home) home = T.filter(x => x.at + x.text.length <= h.s && x.text.length).pop() || T.find(x => x.at >= h.s) || T[0];
    for (const x of inside) if (x.k === "x") gone.add(x); else if (x !== home) { const v = news.get(x), a = Math.max(0, h.s - x.at), b = Math.min(x.text.length, h.e - x.at); news.set(x, v.slice(0, a) + v.slice(b)); }
    const v = news.get(home), a = Math.max(0, Math.min(home.text.length, h.s - home.at)), b = Math.max(a, Math.min(home.text.length, h.e - home.at));
    news.set(home, v.slice(0, a) + h.t + v.slice(b));
  }
  const out = [];
  for (const x of T) if (news.get(x) !== x.text) out.push({ s: x.s, e: x.e, t: `<w:t xml:space="preserve">${inRun(news.get(x))}</w:t>` });
  for (const x of gone) out.push({ s: x.s, e: x.e, t: "" });
  return out;
}
/** A new paragraph in the same look as q. */
function likeIt(xml, q, text) {
  const pPr = q.pPr ? xml.slice(q.pPr.s, q.pPr.e).replace(/<w:sectPr[\s\S]*?<\/w:sectPr>|<w:sectPr[^>]*\/>/g, "").replace(/<w:pPrChange[\s\S]*?<\/w:pPrChange>/g, "").replace(/<w:pageBreakBefore[^>]*\/>/g, "") : "";
  return `<w:p>${pPr}${runXml(rPrOf(xml, q), String(text))}</w:p>`;
}
function rowLike(xml, r, cells) {
  const head = xml.slice(r.s, r.open).replace(/\s(w14:paraId|w14:textId|w:rsid\w*)="[^"]*"/g, ""), pre = (xml.slice(r.open, r.cells[0].s).match(/<w:trPr>[\s\S]*?<\/w:trPr>/) || [""])[0].replace(/<w:tblHeader[^>]*\/>/g, "");
  return head + pre + r.cells.map((c, i) => { const q = c.paras.find(x => x.text.trim()) || c.paras[0];
    return "<w:tc>" + (c.tcPr ? xml.slice(c.tcPr.s, c.tcPr.e) : "") + (q ? likeIt(xml, q, cells[i] == null ? "" : cells[i]) : "<w:p/>") + "</w:tc>"; }).join("") + "</w:tr>";
}

/** The changes made in the file. { buf, changes:[{ n, from, to }], skipped } */
async function apply(buf, ops) {
  const doc = await open(buf), changes = []; let skipped = 0;
  const find = n => { for (const part of doc.parts) { const q = part.paras.find(x => x.n === Number(n)); if (q) return [part, q]; } return [null, null]; };
  const P = new Map(doc.parts.map(x => [x, []])), dead = new Set(), done = new Set();
  const flat = t => String(t == null ? "" : t).replace(/⏎/g, "\n").replace(/⇥/g, "\t").replace(/\*\*/g, "");
  for (const o of (Array.isArray(ops) ? ops : []).slice(0, 1500)) {
    if (!o || typeof o !== "object") { skipped++; continue; }
    const key = ["removeRow", "rowAfter", "remove", "after", "n"].find(k => o[k] != null); const [part, q] = key ? find(o[key]) : [null, null];
    if (!q) { skipped++; continue; }
    const xml = part.xml, out = P.get(part);
    if (key === "n") {
      if (o.text == null || done.has(q)) { skipped++; continue; } done.add(q);
      const text = flat(o.text); if (text === q.text) continue;
      out.push(...setText(xml, q, text).map(x => Object.assign(x, { q })));
      // Word keeps a second copy of a text box for old versions: the same words there change too
      const twin = part.paras.find(x => x.fallback && !x.used && x.text === q.text); if (twin && q.up) { twin.used = true; out.push(...setText(xml, twin, text)); }
      changes.push({ n: q.n, from: q.text, to: text });
    } else if (key === "after") { const text = flat(o.text); if (!text.trim()) { skipped++; continue; } out.push({ s: q.e, e: q.e, t: likeIt(xml, q, text), add: true, q }); changes.push({ n: q.n, from: "", to: text }); }
    else if (key === "remove") {
      const only = q.row && q.row.cells.some(c => c.paras.includes(q) && c.paras.length === 1);
      if (q.keep || q.inner || only) { if (!q.text) { skipped++; continue; } out.push(...setText(xml, q, "").map(x => Object.assign(x, { q }))); } else { dead.add(q); out.push({ s: q.s, e: q.e, t: "", whole: true }); }
      changes.push({ n: q.n, from: q.text, to: "" });
    } else if (!q.row) skipped++;
    else if (key === "rowAfter") { const cells = (Array.isArray(o.cells) ? o.cells : []).map(flat); if (!cells.some(c => c.trim())) { skipped++; continue; } out.push({ s: q.row.e, e: q.row.e, t: rowLike(xml, q.row, cells), add: true }); changes.push({ n: q.n, from: "", to: cells.join(" | ") }); }
    else { const inTable = part.rows.filter(r => r.tbl === q.row.tbl && !dead.has(r)); if (inTable.length < 2 || dead.has(q.row)) { skipped++; continue; } dead.add(q.row); out.push({ s: q.row.s, e: q.row.e, t: "", whole: true }); changes.push({ n: q.n, from: q.row.cells.map(cellText).join(" | "), to: "" }); }
  }
  if (!changes.length) return { buf, changes, skipped };
  for (const part of doc.parts) {
    let list = P.get(part); if (!list.length) continue;
    const gone = list.filter(x => x.whole); list = list.filter(x => x.whole || x.add || !gone.some(g => x.s >= g.s && x.e <= g.e));
    let xml = part.xml;
    // from the end of the file; at one place, what was added later goes after what was added first
    list.map((x, i) => [x, i]).sort((a, b) => b[0].s - a[0].s || b[0].e - a[0].e || b[1] - a[1]).forEach(([x]) => { xml = xml.slice(0, x.s) + x.t + xml.slice(x.e); });
    if (!scan(xml).ok) throw new Error("the changed Word file isn't in order");
    doc.zip.file(part.name, xml);
  }
  return { buf: await doc.zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }), changes, skipped };
}
async function read(buf) { const doc = await open(buf); return Object.assign(view(doc), { all: doc.parts.flatMap(x => x.paras).filter(q => !q.fallback).map(q => ({ n: q.n, text: q.text })) }); }

// ---------- "A ని B గా మార్చు": by code, no AI ----------
const ZW = "[\\u200b-\\u200d]*";                                // joiner letters hide inside Telugu words
const reOf = s => {
  const body = s.trim().split(/\s+/).map(w => [...w].map(c => c.replace(/[.*+?^${}()|[\]\\\/]/g, "\\$&")).join(/[\u0c00-\u0c7f]/.test(w) ? ZW : "")).join("\\s+");
  const left = /^\d/.test(s) ? "(?<![\\d/.-])" : /^[\p{L}]/u.test(s) ? "(?<![\\p{L}\\p{M}\\p{N}])" : "";
  // a number must end there (24/2 is not in 24/21); a Telugu name may carry a small ending (పెందుర్తిలో) but రమ is not in రమణ
  const right = /\d$/.test(s) ? "(?![\\d/]|[.-]\\d)" : /[a-z]$/i.test(s) ? "(?![\\p{L}\\p{N}])" : /[\u0c00-\u0c7f]$/.test(s) ? `(?!${ZW}\\p{M})(?=${ZW}(?:$|[^\\p{L}\\p{M}]|లో|లకు|లకి|కి|కు|ని|ను|తో|గా|నుంచి|నుండి|పై|యొక్క|వద్ద|వారి|వారు|గారి|గారు))` : "";
  return new RegExp(left + body + right, "gimu");
};
const Q = "[\"'“”‘’`]?", END = "(?:\\s+(?:please|pls|అన్ని చోట్లా?|అంతటా|everywhere|all places))*";
const DO = "(?:మార్చు|మార్చండి|మార్చాలి|మార్చి|మార్చి ఇవ్వు|మార్చేయి|చేయి|చెయ్యి|చేయండి|పెట్టు|పెట్టండి|రాయి|రాయండి|marchu|marchandi|marchali|cheyi|chey|cheyyi|pettu|rayi|rayandi)";
const SWAPS = [
  new RegExp(`^(?:replace|change|correct)\\s+${Q}(.+?)${Q}\\s+(?:with|to|by|as|into)\\s+${Q}(.+?)${Q}${END}$`, "iu"),
  new RegExp(`^${Q}(.+?)${Q}\\s*(?:→|->|=>)\\s*${Q}(.+?)${Q}(?:\\s*(?:గా|ga|అని|ani)?\\s*${DO})?${END}$`, "iu"),
  new RegExp(`^${Q}(.+?)${Q}\\s*(?:కి|కు|\\bki|\\bku)?\\s*(?:బదులుగా|బదులు|స్థానంలో|badulu|sthanamlo)\\s*${Q}(.+?)${Q}\\s*(?:అని|గా|ani|ga)?\\s*${DO}${END}$`, "iu"),
  new RegExp(`^${Q}(.+?)${Q}\\s*(?:ని|ను|అని ఉన్నది|అని ఉన్న చోట|\\bni|\\bnu)\\s*${Q}(.+?)${Q}\\s*(?:గా|అని|కి|\\bga|\\bani)\\s*${DO}${END}$`, "iu"),
  new RegExp(`^${Q}(.+?)${Q}\\s*(?:కాదు|తప్పు|kadu|not)\\s*,?\\s*${Q}(.+?)${Q}\\s*(?:అని|గా|ani|ga)?\\s*(?:${DO}|సరైనది|correct)${END}$`, "iu"),
];
/** [[from, to]] when every sentence of the request is a plain swap of words that are really in the file; else null. */
function swaps(request, all) {
  const t = String(request || "").replace(/\u200b/g, ""), lines = t.split(/\n|;|(?<=మార్చు|మార్చండి|చేయి|పెట్టు|రాయి|marchu|pettu)[,.]\s*/iu).map(x => x.replace(/^\s*(?:[-•*]|\d+[.)])\s+/, "").replace(/[.\s]+$/, "").trim()).filter(Boolean);
  if (!lines.length || lines.length > 20) return null;
  const doc = all.map(q => q.text).join("\n"), out = [];
  for (const line of lines) {
    const m = SWAPS.map(r => r.exec(line)).find(Boolean); if (!m) return null;
    let from = null; const w = m[1].trim().split(/\s+/);             // "in this file, survey number 24/2" → the longest ending that is in the file
    for (let i = 0; i < w.length && !from; i++) { const c = w.slice(i).join(" ").replace(/^["'“‘]|["'”’]$/g, ""); if (c.length >= 2 && reOf(c).test(doc)) from = c; }
    const to = m[2].trim().replace(/^["'“‘]|["'”’]$/g, "");
    if (!from || !to || to.length > 200 || from.toLowerCase() === to.toLowerCase() && from === to) return null;
    // the words left out before it must only point at the file, not ask for something more
    const lead = m[1].trim().slice(0, m[1].trim().length - from.length).replace(/[\u200b-\u200d]/g, "").replace(/["'“‘\s]+$/, "");
    if (lead && !/^(?:(?:ఈ|ee|this|the|in|lo|లో|దీంట్లో|ఇందులో|అందులో|ఫైల్|ఫైల్ ?లో|ఫైల్ని|లెటర్ ?లో|లేఖ ?లో|file|letter|document|word|వర్డ్|సర్వే|నంబర్|నెంబర్|survey|number|sy\.?no\.?|పేరు|తేదీ|name|date|అన్ని|చోట్ల|చోట్లా|all|every|ఉన్న|అని)[\s,:]*)+$/iu.test(lead)) return null;
    out.push([from, to]);
  }
  return out;
}
/** The swaps as changes of whole paragraphs. */
function swapOps(list, all) {
  const ops = [];
  for (const q of all) { let t = q.text; for (const [a, b] of list) t = t.replace(reOf(a), x => /[A-Z]{3}/.test(x) && x === x.toUpperCase() && /[a-z]/.test(a) ? b.toUpperCase() : b);   // (capitals stay capitals)
     if (t !== q.text) ops.push({ n: q.n, text: t }); }
  return ops;
}

module.exports = { read, apply, swaps, swapOps, hunks };
