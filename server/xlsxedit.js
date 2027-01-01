// 📊 REMARKS INSIDE THE OFFICE'S OWN EXCEL FILE (31 Dec, the owner: "they send a spreadsheet in the group; we must write
// our remarks in it — will do / can't do — in THAT file"). Like docxedit.js for Word: the file is opened as it is and only
// the remark cells are written; every other byte (borders, colours, merged cells, formulas, other sheets) stays.
//   read(buf, sheet)          → the sheets, the header row, the remarks column (found by its heading, or a new one at the
//                               end), and the data rows as short lines ("1. Sy.No 24/2 · Ramaiah · 2.35")
//   apply(buf, { sheet, col, header, remarks: { excelRow: "text" } }) → the same file with those cells written
//   said(text, rows)          → "1 నుండి 5 చేస్తాం, 6 చేయలేం, మిగతావి పూర్తైంది" → { excelRow: remark } (code, no AI)
"use strict";
const JSZip = require("jszip");

const unx = s => String(s).replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&apos;/g, "'")
  .replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(+n)).replace(/&amp;/g, "&");
const esc = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const bad = m => Object.assign(new Error(m), { user: true });
const colNum = L => { let n = 0; for (const ch of String(L).toUpperCase()) n = n * 26 + ch.charCodeAt(0) - 64; return n; };
const colName = n => { let s = ""; while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); } return s; };
const REMARK = /remark|రిమార్క|అభిప్రాయ|వ్యాఖ్య|action\s*taken|compliance|status|స్థితి|స్టేటస్|వివరణ|reply|జవాబు|observation/i;

async function open(buf) {
  let zip; try { zip = await JSZip.loadAsync(buf); } catch (e) { throw bad("This is not an Excel (.xlsx) file. An old .xls file: open it in Excel or Google Sheets and save it as .xlsx first."); }
  const wb = await (zip.file("xl/workbook.xml") || { async: () => null }).async("string");
  if (!wb) throw bad("This is not an Excel (.xlsx) file.");
  const rels = await zip.file("xl/_rels/workbook.xml.rels").async("string");
  const target = {}; for (const m of rels.matchAll(/<Relationship\b[^>]*>/g)) { const id = (m[0].match(/\bId="([^"]+)"/) || [])[1], t = (m[0].match(/\bTarget="([^"]+)"/) || [])[1]; if (id && t) target[id] = t.replace(/^\/?xl\//, "").replace(/^\//, ""); }
  const sheets = [...wb.matchAll(/<sheet\b[^>]*>/g)].map(m => ({ name: unx((m[0].match(/\bname="([^"]*)"/) || [])[1] || ""), hidden: /state="(hidden|veryHidden)"/.test(m[0]),
    path: "xl/" + (target[(m[0].match(/\br:id="([^"]+)"/) || m[0].match(/\bid="([^"]+)"/) || [])[1]] || "") })).filter(s => zip.file(s.path));
  const ss = zip.file("xl/sharedStrings.xml") ? await zip.file("xl/sharedStrings.xml").async("string") : "";
  const shared = [...ss.matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => [...m[1].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map(x => unx(x[1])).join(""));
  return { zip, sheets, shared };
}

/** The rows of a sheet: [{ r, cells: { col: value } }] (values as text), from the sheet's XML. */
function rowsOf(xml, shared, limit = 2000) {
  const out = [];
  for (const m of xml.matchAll(/<row\b([^>]*?)(\/>|>([\s\S]*?)<\/row>)/g)) {
    const r = +((m[1].match(/\br="(\d+)"/) || [])[1] || 0); if (!r) continue;
    const cells = {};
    for (const c of String(m[3] || "").matchAll(/<c\b([^>]*?)(\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = (c[1].match(/\br="([A-Z]+)\d+"/) || [])[1]; if (!ref) continue;
      const t = (c[1].match(/\bt="([^"]+)"/) || [])[1] || "", body = c[3] || "";
      let v = "";
      if (t === "s") v = shared[+((body.match(/<v>([\s\S]*?)<\/v>/) || [])[1] || -1)] || "";
      else if (t === "inlineStr") v = [...body.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map(x => unx(x[1])).join("");
      else v = unx((body.match(/<v>([\s\S]*?)<\/v>/) || [])[1] || "");
      v = v.replace(/\s+/g, " ").trim();
      if (v) cells[colNum(ref)] = v;
    }
    out.push({ r, cells });
    if (out.length >= limit) break;
  }
  return out;
}

async function read(buf, sheetIx = -1) {
  const { zip, sheets, shared } = await open(buf);
  if (!sheets.length) throw bad("No sheet found in this file.");
  const ix = sheetIx >= 0 && sheetIx < sheets.length ? sheetIx : Math.max(0, sheets.findIndex(s => !s.hidden));
  const xml = await zip.file(sheets[ix].path).async("string");
  const rows = rowsOf(xml, shared);
  // the header: among the first 15 rows, the one with the most text cells (at least 2), a title row above it is skipped
  let head = null;
  for (const row of rows.slice(0, 15)) {
    const n = Object.values(row.cells).filter(v => /[A-Za-zఀ-౿]/.test(v)).length;
    if (n >= 2 && (!head || n > Object.values(head.cells).filter(v => /[A-Za-zఀ-౿]/.test(v)).length)) head = row;
  }
  if (!head) head = rows[0] || { r: 0, cells: {} };
  const heads = head.cells;
  const lastCol = Math.max(0, ...rows.flatMap(x => Object.keys(x.cells).map(Number)));
  // (1 Jan) a column NAMED remarks wins over "Status"/"Reply" (a sheet with both got its remarks written over its Status)
  const pick = re => Object.keys(heads).find(k => re.test(heads[k]));
  let col = Number(pick(/remark|రిమార్క/i) || pick(/action\s*taken|compliance|observation|వివరణ|అభిప్రాయ|వ్యాఖ్య/i) || pick(REMARK) || 0), isNew = false;
  if (!col) { col = lastCol + 1; isNew = true; }
  const data = rows.filter(x => x.r > head.r && Object.keys(x.cells).some(k => +k !== col));
  const show = data.slice(0, 500).map((x, i) => {
    const parts = Object.keys(x.cells).map(Number).filter(k => k !== col).sort((a, b) => a - b).slice(0, 5).map(k => x.cells[k]);
    return { n: i + 1, r: x.r, text: parts.join(" · ").slice(0, 160), remark: x.cells[col] || "" };
  });
  return { sheets: sheets.map(s => s.name), sheet: ix, headerRow: head.r, header: Object.keys(heads).map(Number).sort((a, b) => a - b).map(k => heads[k]).slice(0, 12),
    col, colName: colName(col), colHead: heads[col] || "Remarks / రిమార్క్స్", isNew, rows: show, more: Math.max(0, data.length - show.length), dash: dashboard(heads, data, col) };
}

/** 📊 (1 Jan, the owner's office desk: "a daily dashboard — MeeSeva, online pendency") the sheet's own summary, by code:
 *  each column of a few repeating values (Status, Service, Village, Officer…) counted; number columns totalled; and the
 *  PENDING rows grouped by the village / officer / service column — every number exact, no brain. */
function dashboard(heads, data, remarkCol) {
  const out = [], n = data.length; if (n < 3) return out;
  const cols = Object.keys(heads).map(Number).filter(k => k !== remarkCol);
  const vals = k => data.map(x => String(x.cells[k] == null ? "" : x.cells[k]).trim());
  const num = v => { const t = String(v).replace(/,/g, ""); return /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : null; };
  // (whole words: "Pendurthi" is a village, not "pending")
  const PEND = /\bpending\b|\bpendency\b|beyond\s*sla|\bsla\b|not (yet )?(done|disposed)|\bopen\b|పెండింగ్|పెండింగు|చేయలేదు|రాలేదు|under process|in process/i;
  let pendCol = -1;
  for (const k of cols) {
    const v = vals(k), filled = v.filter(Boolean);
    if (filled.length < n * 0.5) continue;
    const nums = filled.map(num).filter(x => x !== null);
    if (nums.length >= filled.length * 0.9 && !/s\.?\s*no|sl\.?\s*no|క్ర\.?\s*సం|number|no\.?$|id$|code|phone|mobile|aadhaar|year/i.test(heads[k])) {
      out.push(`${heads[k]}: మొత్తం ${Math.round(nums.reduce((a, x) => a + x, 0) * 100) / 100}`); continue; }
    const c = new Map(); for (const x of filled) c.set(x, (c.get(x) || 0) + 1);
    if (c.size >= 2 && c.size <= 15 && c.size < filled.length * 0.6) {
      out.push(`${heads[k]}: ` + [...c.entries()].sort((a, b) => b[1] - a[1]).map(([x, m]) => `${x} ${m}`).join(" · "));
      if ([...c.keys()].some(x => PEND.test(x)) && (pendCol < 0 || /status|స్థితి|స్టేటస్|stage/i.test(heads[k]))) pendCol = k;
    }
  }
  if (pendCol >= 0) {
    const pend = data.filter(x => PEND.test(String(x.cells[pendCol] || "")));
    out.unshift(`⏳ పెండింగ్: ${pend.length} / ${n}`);
    // pending by village, by officer, by service (each such column the sheet has, village first)
    const bys = [/village|గ్రామ|mandal|మండల/i, /officer|అధికారి|vro|staff|ఉద్యోగి|section|సెక్షన్|desk/i, /service|సేవ/i].map(re => cols.find(k => k !== pendCol && re.test(heads[k]))).filter(k => k != null);
    bys.forEach((by, i) => { const c = new Map(); for (const x of pend) { const v = String(x.cells[by] || "(ఖాళీ)").trim(); c.set(v, (c.get(v) || 0) + 1); }
      out.splice(1 + i, 0, `⏳ పెండింగ్ — ${heads[by]} వారీగా: ` + [...c.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20).map(([v, m]) => `${v} ${m}`).join(" · ")); });
  }
  return out.slice(0, 12);
}

/** Writes one cell's text into a row's XML (keeping the cell's style, or the left cell's style for a new cell). */
function putCell(rowXml, rowNum, col, text) {
  const ref = colName(col) + rowNum;
  const m = rowXml.match(/^<row\b([^>]*?)(\/>|>([\s\S]*)<\/row>)$/);
  const attrs = m[1], inner = m[3] || "";
  const cells = [...inner.matchAll(/<c\b([^>]*?)(\/>|>[\s\S]*?<\/c>)/g)].map(c => ({ xml: c[0], col: colNum((c[1].match(/\br="([A-Z]+)\d+"/) || [])[1] || "A"), attrs: c[1] }));
  const old = cells.find(c => c.col === col);
  const left = [...cells].reverse().find(c => c.col < col);
  const style = (old && (old.attrs.match(/\bs="(\d+)"/) || [])[1]) || (left && (left.attrs.match(/\bs="(\d+)"/) || [])[1]) || "";
  const cell = text === "" ? "" : `<c r="${ref}"${style ? ` s="${style}"` : ""} t="inlineStr"><is><t xml:space="preserve">${esc(text)}</t></is></c>`;
  let body;
  if (old) body = inner.replace(old.xml, () => cell);
  else {
    const after = cells.find(c => c.col > col);
    body = after ? inner.replace(after.xml, () => cell + after.xml) : inner + cell;
  }
  // the row's "spans" (a hint for Excel) must cover the new column
  const a2 = attrs.replace(/\bspans="(\d+):(\d+)"/, (x, s, e) => `spans="${Math.min(+s, col)}:${Math.max(+e, col)}"`);
  return `<row${a2}>${body}</row>`;
}

async function apply(buf, { sheet = -1, col, header = "", headerRow = 0, remarks = {} }) {
  const { zip, sheets } = await open(buf);
  const ix = sheet >= 0 && sheet < sheets.length ? sheet : Math.max(0, sheets.findIndex(s => !s.hidden));
  const p = sheets[ix].path;
  let xml = await zip.file(p).async("string");
  col = Math.max(1, Math.min(16384, Number(col) || 1));
  const want = Object.entries(remarks).map(([r, t]) => [+r, String(t || "").slice(0, 1000)]).filter(([r]) => r >= 1 && r <= 1048576);
  if (header && headerRow) want.push([+headerRow, String(header).slice(0, 120)]);
  let n = 0;
  for (const [r, text] of want) {
    const re = new RegExp(`<row\\b[^>]*?\\br="${r}"[^>]*?(?:\\/>|>[\\s\\S]*?<\\/row>)`);
    const hit = xml.match(re);
    if (hit) { const nw = putCell(hit[0], r, col, text); xml = xml.replace(hit[0], () => nw); n++; }
    else if (text) {          // an empty row Excel didn't write: made, in its place among the rows
      const row = `<row r="${r}"><c r="${colName(col)}${r}" t="inlineStr"><is><t xml:space="preserve">${esc(text)}</t></is></c></row>`;
      const nextRow = [...xml.matchAll(/<row\b[^>]*?\br="(\d+)"/g)].find(x => +x[1] > r);
      xml = nextRow ? xml.slice(0, nextRow.index) + row + xml.slice(nextRow.index) : xml.replace(/<\/sheetData>|<sheetData\s*\/>/, x => x === "</sheetData>" ? row + x : `<sheetData>${row}</sheetData>`);
      n++;
    }
  }
  // the used area grows to the remarks column; a new column gets a readable width (only where no width is set yet)
  xml = xml.replace(/<dimension ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"/, (x, a, b, c, d) => `<dimension ref="${a}${b}:${colName(Math.max(colNum(c), col))}${d}"`);
  const covered = [...xml.matchAll(/<col\b[^>]*\bmin="(\d+)"[^>]*\bmax="(\d+)"/g)].some(m => +m[1] <= col && col <= +m[2]);
  if (!covered) {
    const def = `<col min="${col}" max="${col}" width="28" customWidth="1"/>`;
    xml = /<cols>/.test(xml) ? xml.replace("</cols>", () => def + "</cols>") : xml.replace(/<sheetData\b/, `<cols>${def}</cols><sheetData`);
  }
  zip.file(p, xml);
  const out = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
  return { buf: out, written: n };
}

/** The person's words → remarks: "1 నుండి 5 చేస్తాం, 6, 8 చేయలేం, మిగతావి పూర్తైంది" / "all done" / "3 - కోర్టు కేసు ఉంది". */
const SHORT = [[/^(చేస్తాం|చేస్తాము|will do|will be done|ok|అవుతుంది)$/i, "చేస్తాం"], [/^(చేయలేం|చేయలేము|cannot|can'?t( do)?|not possible|కాదు)$/i, "చేయలేం"],
  [/^(పూర్తైంది|పూర్తయింది|పూర్తి|done|completed|complete)$/i, "పూర్తైంది"], [/^(పెండింగ్|pending)$/i, "పెండింగ్"]];
function said(text, rows) {
  const out = {}; const serial = new Map(rows.map(x => [x.n, x.r]));
  const tidy = s => { const t = s.trim().replace(/^[-:–—]+\s*/, "").replace(/[.।]$/, "").trim(); const k = SHORT.find(([re]) => re.test(t)); return k ? k[1] : t; };
  let rest = ""; const waiting = [];
  for (const part of String(text || "").split(/[;\n]|(?<=\D)[.।]\s+|,\s*(?=(?:\d|మిగ|rest|others|all|అన్ని))/i).map(s => s.trim()).filter(Boolean)) {
    const all = part.match(/^(అన్నిటికీ|అన్నింటికీ|అన్నీ|all( rows)?|every row)\s*(.*)$/i);
    if (all) { for (const x of rows) out[x.r] = tidy(all[3]); continue; }
    const others = part.match(/^(మిగతావి|మిగతా|మిగిలినవి|మిగిలిన|rest|others|the rest)\s*(.*)$/i);
    if (others) { rest = tidy(others[2]); continue; }
    const nums = part.match(/^((?:\d+\s*(?:-|to|నుండి|నుంచి|నుంచి|–)\s*\d+|\d+)(?:\s*(?:,|and|మరియు|&)\s*(?:\d+\s*(?:-|to|నుండి|నుంచి|–)\s*\d+|\d+))*)\s*(?:వ\s?(?:వరుస|లైన్)|వరుసలు|rows?)?\s*(.*)$/i);
    if (!nums) continue;
    if (!nums[2].trim()) { waiting.push(nums[1]); continue; }      // "5, 7 చేయలేం": the 5 waits for the 7's remark
    const remark = tidy(nums[2]);
    for (const seg of [...waiting.splice(0), nums[1]].join(",").split(/\s*(?:,|and|మరియు|&)\s*/i)) {
      const r = seg.match(/(\d+)\s*(?:-|to|నుండి|నుంచి|–)\s*(\d+)/);
      const [a, b] = r ? [+r[1], +r[2]] : [+seg, +seg];
      for (let k = Math.min(a, b); k <= Math.max(a, b) && k - Math.min(a, b) < 1000; k++) if (serial.has(k)) out[serial.get(k)] = remark;
    }
  }
  if (rest) for (const x of rows) if (!(x.r in out) && !x.remark) out[x.r] = rest;
  return out;
}

module.exports = { read, apply, said, colName, colNum };
