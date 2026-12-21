// 📄 PDF FILES (20 Dec): the same content a Word or Excel file is made from (blocks, sheets, or slides) printed as a PDF by
// the server's own headless browser (topdf.py), with the Hind Guntur font (open licence) inside, so Telugu looks the same on
// every phone. One at a time (the server has one processor). When the browser can't, the caller gives the Word file instead.
const fs = require("fs"), path = require("path"), os = require("os"), crypto = require("crypto"), { execFile } = require("child_process");
const slides = require("./slides.js"), charts = require("./charts.js"), { esc, rich } = slides;
const PY = process.env.PYTHON || "python3";
const str = (v, n = 4000) => String(v == null ? "" : typeof v === "object" ? "" : v).slice(0, n);

// ---------- Excel sums inside a sheet, worked out for paper ("=SUM(B2:B10)", "=C2*D2") ----------
const colNo = s => [...s.toUpperCase()].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
const asNum = v => { if (typeof v === "number") return v; const s = String(v == null ? "" : v).replace(/[₹,\s]/g, ""); return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : null; };
/** grid: rows of cells as they are in Excel (row 1 first). Returns the same rows with formulas worked out (unknown ones: ""). */
function workOut(grid) {
  const done = new Map(), BAD = Symbol("a sum that can't be worked out");      // (it and whatever uses it stay empty: never a wrong total)
  const cell = (c, r, seen) => {
    const v = (grid[r - 1] || [])[c - 1]; if (typeof v !== "string" || !/^=[A-Za-z(\d-]/.test(v)) return v;
    const k = c + ":" + r; if (done.has(k)) return done.get(k); if (seen.has(k)) return BAD;
    let x = formula(v.slice(1), new Set([...seen, k])); if (x == null) x = BAD; done.set(k, x); return x;
  };
  const range = (a, b, seen) => { const [, c1, r1] = a.match(/([A-Z]+)(\d+)/i), [, c2, r2] = b.match(/([A-Z]+)(\d+)/i), out = []; for (let r = +r1; r <= Math.min(+r2, +r1 + 6000); r++) for (let c = colNo(c1); c <= colNo(c2); c++) out.push(cell(c, r, seen)); return out; };
  function formula(f, seen) {
    let s = f.replace(/\$/g, "").replace(/\s+/g, ""), ok = true;
    s = s.replace(/\b(SUM|AVERAGE|COUNT|COUNTA|MIN|MAX|PRODUCT)\(([A-Z]+\d+(?::[A-Z]+\d+)?(?:,[A-Z]+\d+(?::[A-Z]+\d+)?)*)\)/gi, (m, fn, args) => {
      const all = args.split(",").flatMap(a => { const [x, y] = a.split(":"); return range(x, y || x, seen); }); if (all.includes(BAD)) { ok = false; return "(0)"; } const n = all.map(asNum).filter(v => v != null), F = fn.toUpperCase();
      const v = F === "SUM" ? n.reduce((a, b) => a + b, 0) : F === "COUNT" ? n.length : F === "COUNTA" ? all.filter(x => x != null && x !== "").length : !n.length ? 0 : F === "AVERAGE" ? n.reduce((a, b) => a + b, 0) / n.length : F === "MIN" ? Math.min(...n) : F === "MAX" ? Math.max(...n) : n.reduce((a, b) => a * b, 1);
      return "(" + v + ")"; });
    s = s.replace(/[A-Z]+\d+/gi, m => { const [, c, r] = m.match(/([A-Z]+)(\d+)/i), v = cell(colNo(c), +r, seen), n = v === BAD ? null : v == null || v === "" ? 0 : asNum(v); if (n == null) ok = false; return "(" + n + ")"; });
    if (!ok) return null;
    // numbers and + - * / ( ) only, worked out here (never run as code)
    const t = s.match(/\d+(?:\.\d+)?(?:e[+-]?\d+)?|[-+*/()%]/gi); if (!t || t.join("") !== s) return null;
    let i = 0;
    const prim = () => { const x = t[i++]; if (x === "(") { const v = sum(); if (t[i++] !== ")") throw 0; return pct(v); } if (x === "-") return -prim(); if (x === "+") return prim(); if (!/^\d/.test(x || "")) throw 0; return pct(Number(x)); };
    const pct = v => { while (t[i] === "%") { i++; v /= 100; } return v; };
    const mul = () => { let v = prim(); while (t[i] === "*" || t[i] === "/") { const o = t[i++], w = prim(); v = o === "*" ? v * w : v / w; } return v; };
    const sum = () => { let v = mul(); while (t[i] === "+" || t[i] === "-") { const o = t[i++], w = mul(); v = o === "+" ? v + w : v - w; } return v; };
    try { const v = sum(); return i === t.length && Number.isFinite(v) ? Math.round(v * 100) / 100 : null; } catch (e) { return null; }
  }
  return grid.map((r, ri) => r.map((v, ci) => { const x = cell(ci + 1, ri + 1, new Set()); return x == null || x === BAD ? "" : x; }));
}
/** A sheet's grid exactly as the Excel file has it (a title takes two rows), then worked out. { title, head, rows } */
function sheetOf(sh) {
  const title = str(sh.title, 200), head = Array.isArray(sh.columns) && sh.columns.length ? sh.columns.map(c => str(c, 200)) : null;
  const rows = (Array.isArray(sh.rows) ? sh.rows : []).filter(Array.isArray).slice(0, 3000).map(r => r.slice(0, 50).map(v => typeof v === "number" ? v : str(v, 2000)));
  const grid = (title ? [[title], []] : []).concat(head ? [head] : [], rows), w = workOut(grid), skip = (title ? 2 : 0) + (head ? 1 : 0);
  return { title, head, rows: w.slice(skip) };
}
const inr = v => { const neg = v < 0, [a, b] = String(Math.abs(v)).split("."), w = a.length > 3 ? a.slice(0, -3).replace(/\B(?=(\d\d)+$)/g, ",") + "," + a.slice(-3) : a; return (neg ? "-" : "") + w + (b ? "." + b : ""); };

// ---------- the page ----------
let FONTS = null;
function fontCss() {
  if (FONTS == null) FONTS = [["Regular", 400], ["Bold", 700]].map(([n, w]) => { try { return `@font-face{font-family:"Habit";font-weight:${w};src:url(data:font/ttf;base64,${fs.readFileSync(path.join(__dirname, "fonts", "HindGuntur-" + n + ".ttf")).toString("base64")})}`; } catch (e) { return ""; } }).join("\n");
  return FONTS;
}
const BASE = `*{box-sizing:border-box;margin:0;padding:0}body{font:12pt/1.5 "Habit","Noto Sans Telugu","DejaVu Sans",sans-serif;color:#000;-webkit-print-color-adjust:exact}`;
const DOC = `p{margin-bottom:8pt;white-space:pre-wrap;orphans:2;widows:2}.j{text-align:justify}.c{text-align:center}.r{display:flex;justify-content:flex-end;margin-bottom:6pt}.r p{margin:0}
h1{font-size:15pt;line-height:1.4;text-align:center;border-bottom:1pt solid #1c2140;padding-bottom:5pt;margin-bottom:12pt;white-space:pre-wrap}h2{font-size:14pt;line-height:1.4;margin:8pt 0;break-after:avoid;white-space:pre-wrap}
.sr{display:flex;margin:6pt 0}.sr>b:first-child{flex:0 0 1in}.sr p{margin:0;flex:1}.sign{display:flex;justify-content:flex-end;margin-top:24pt;break-inside:avoid}.sign p{font-weight:700;text-align:left}
ol,ul{margin:0 0 8pt 22pt}li{margin-bottom:3pt;white-space:pre-wrap}table{border-collapse:collapse;width:100%;margin:4pt 0 12pt;font-size:11pt;line-height:1.4}thead{display:table-header-group}tr{break-inside:avoid}
td,th{border:.75pt solid #444;padding:3pt 5pt;text-align:left;vertical-align:top;overflow-wrap:anywhere;white-space:pre-wrap}th{background:#e3e7f8;font-weight:700}.n{text-align:right;white-space:nowrap}.ch{margin:6pt 0 12pt;break-inside:avoid;text-align:center}.ch svg{width:100%;height:auto;max-height:225mm}`;
const chartHtml = c => `<div class="ch">${charts.svg(c, { w: 760, clear: true }).svg}</div>`;
const isNum = v => typeof v === "number" || /^[₹\s]*-?\d[\d,]*(?:\.\d+)?%?$/.test(String(v));

function table(head, rows, widths) {
  const n = Math.max(head ? head.length : 0, ...rows.map(r => r.length), 1), sum = Array.isArray(widths) && widths.length === n ? widths.reduce((a, x) => a + (Number(x) > 0 ? Number(x) : 0), 0) : 0;
  // amounts are lined up on the right; a first column of serial numbers is not
  const num = Array.from({ length: n }, (_, j) => j > 0 && rows.some(r => isNum(r[j])) && rows.every(r => r[j] == null || r[j] === "" || isNum(r[j])));
  const show = v => typeof v === "number" ? inr(v) : v == null ? "" : v;
  const year = Array.from({ length: n }, (_, j) => /year|సంవత్సరం|phone|ఫోన్|sy|survey|సర్వే|khata|ఖాతా|\bno\b|నెం|నం/i.test(String(head && head[j] || "")));
  return "<table>" + (sum ? `<colgroup>${widths.map(w => `<col style="width:${((Number(w) > 0 ? Number(w) : 0) / sum * 100).toFixed(2)}%">`).join("")}</colgroup>` : "") +
    (head ? `<thead><tr>${Array.from({ length: n }, (_, j) => `<th${num[j] ? ' class="n"' : ""}>${rich(str(head[j]))}</th>`).join("")}</tr></thead>` : "") +
    `<tbody>${rows.map(r => `<tr>${Array.from({ length: n }, (_, j) => `<td${num[j] ? ' class="n"' : ""}>${rich(String(year[j] && r[j] != null ? r[j] : show(r[j])))}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
}
function blocksHtml(blocks) {
  const out = [];
  for (const [i, b] of (Array.isArray(blocks) ? blocks : []).slice(0, 300).entries()) {
    if (!b || typeof b !== "object") continue;
    if (b.chart) charts.ofBlock(blocks, i).forEach(c => out.push(chartHtml(c)));
    else if (b.head) out.push(`<h1>${rich(str(b.head))}</h1>`);
    else if (b.sub) out.push(`<div class="sr"><b>Sub:</b><p><b>${rich(str(b.sub))}</b></p></div>`);
    else if (b.ref) out.push(`<div class="sr"><b>Ref:</b><p>${rich(str(b.ref))}</p></div>`);
    else if (b.h) out.push(`<h2 class="${b.align === "left" ? "" : "c"}">${rich(str(b.h))}</h2>`);
    else if (b.right) out.push(`<div class="r"><p>${rich(str(b.right))}</p></div>`);
    else if (b.center) out.push(`<p class="c">${rich(str(b.center))}</p>`);
    else if (b.sign) out.push(`<div class="sign"><p>${rich(str(b.sign))}</p></div>`);
    else if (Array.isArray(b.list)) { const t = b.numbered ? "ol" : "ul"; out.push(`<${t}>${b.list.slice(0, 100).map(x => `<li>${rich(str(x))}</li>`).join("")}</${t}>`); }
    else if (Array.isArray(b.table) && b.table.length) { const r = b.table.filter(Array.isArray).slice(0, 400).map(x => x.map(v => typeof v === "number" ? v : str(v))); if (r.length) out.push(table(r[0], r.slice(1), b.widths)); }
    else if (b.p != null && str(b.p)) out.push(`<p class="${b.justify === false ? "" : "j"}">${b.bold ? "<b>" + rich(str(b.p)) + "</b>" : rich(str(b.p))}</p>`);
  }
  return out.join("\n");
}
/** The whole page for any content. */
function page(content, title) {
  const c = content && typeof content === "object" ? content : {}; let css = BASE, body = "", numbers = true;
  if (Array.isArray(c.slides)) {
    numbers = false; css += `@page{size:13.333in 7.5in;margin:0}body{line-height:1.45}.slide{position:relative;width:13.333in;height:7.5in;overflow:hidden;break-after:page}.slide:last-child{break-after:auto}.t{position:absolute;display:flex;flex-direction:column}.b{display:flex}.b i{flex:0 0 .28in;font-style:normal}table{border-collapse:collapse;table-layout:fixed;line-height:1.4}td{border:.75pt solid #d8dde8;padding:.06in .11in;vertical-align:middle}`;
    body = slides.html(c, title);
  } else if (Array.isArray(c.pictures)) {                    // photos of papers: one on each page, upright on A4
    numbers = false; css += "@page{size:A4;margin:8mm}.ph{height:280mm;display:flex;align-items:center;justify-content:center;break-after:page}.ph:last-child{break-after:auto}.ph img{max-width:100%;max-height:280mm}";
    body = c.pictures.filter(x => /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(x)).slice(0, 20).map(x => `<div class="ph"><img src="${x}"></div>`).join("");
  } else if (Array.isArray(c.sheets) || Array.isArray(c.rows)) {
    const sh = (Array.isArray(c.sheets) && c.sheets.length ? c.sheets : [{ title, columns: c.columns, rows: c.rows }]).slice(0, 10).filter(s => s && typeof s === "object").map(s => { const d = sheetOf(s); d.charts = charts.ofSheet(s, d); return d; });
    const wide = Math.max(1, ...sh.map(s => Math.max(s.head ? s.head.length : 0, ...s.rows.map(r => r.length)))) > 7;
    css += DOC + `@page{size:A4 ${wide ? "landscape" : "portrait"};margin:15mm 14mm 16mm}${wide ? "table{font-size:9.5pt}" : ""}.sh+.sh{break-before:page}`;
    body = sh.map(s => `<div class="sh">${s.title ? `<h1>${rich(s.title)}</h1>` : ""}${s.charts.map(c => chartHtml(c.title === s.title ? Object.assign({}, c, { title: "" }) : c)).join("")}${table(s.head, s.rows)}</div>`).join("");
  } else { css += DOC + "@page{size:A4;margin:20mm 20mm 18mm}"; body = blocksHtml(c.blocks) || "<p>(empty)</p>"; }
  return { numbers, html: `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(str(title, 200))}</title><style>${fontCss()}\n${css}</style></head><body>${body}</body></html>` };
}

// ---------- printed one at a time ----------
let line = Promise.resolve(), last = { made: 0, failed: 0 };
function print(html, numbers, ms, size) {             // size: { w, h } → a PNG picture of the page instead of a PDF
  return new Promise((ok, no) => {
    const id = crypto.randomBytes(6).toString("hex"), a = path.join(os.tmpdir(), `topdf-${id}.html`), z = a.replace(/html$/, size ? size.as || "png" : "pdf"), gone = () => { for (const f of [a, z]) try { fs.unlinkSync(f); } catch (e) { } };
    fs.writeFileSync(a, html, { mode: 0o600 });
    execFile(PY, [path.join(__dirname, "topdf.py"), a, z, ...(size ? [size.as ? "poster" : "png", String(size.w), String(size.h)] : [numbers ? "1" : "0"])], { timeout: ms, killSignal: "SIGKILL", maxBuffer: 1e6 }, (e, out, err) => {
      let buf = null; try { buf = fs.readFileSync(z); } catch (x) { } gone();
      if (e || !buf || buf.slice(0, 4).toString("latin1") !== (size && size.as !== "pdf" ? "\x89PNG" : "%PDF")) { last.failed++; return no(new Error((size ? "the picture maker: " : "the PDF printer: ") + String(e && e.killed ? "too slow" : err || (e && e.message) || "nothing came out").trim().split("\n").pop().slice(0, 160))); }
      last.made++; ok(buf);
    });
  });
}
/** content → a PDF. ms: how long the person can wait (the turn in the line counts too). */
function make(content, title, ms = 45000) { const p = page(content, title); return turn(left => print(p.html, p.numbers, left), ms); }
function turn(run, ms) {
  const t0 = Date.now(), job = line.then(() => { const left = ms - (Date.now() - t0); if (left < 2500) throw new Error("the PDF printer: too many waiting"); return run(left); });
  line = job.catch(() => { }); return job;
}
/** 📊 Charts (resolved) → one PNG picture, one under the other. → { png, w, h } (h, w in page pixels; the picture has twice as many) */
function picture(list, ms = 45000, o = {}) {
  const s = list.map(c => charts.svg(c, { w: o.w || 900 })), w = s[0].w, h = s.reduce((a, x) => a + x.h, 0);
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${fontCss()}\n*{margin:0;padding:0}body{background:#fff}svg{display:block}</style></head><body>${s.map(x => x.svg).join("")}</body></html>`;
  return turn(left => print(html, false, left, { w, h }), ms).then(png => ({ png, w, h }));
}
/** 🖼 A poster (poster.js) → { buf, w, h }: a PNG picture, or a one-page PDF of the same shape for the printing shop. */
function poster(content, as, ms = 45000, photos) { const p = require("./poster.js").page(content, photos); return turn(left => print(p.html, false, left, { w: p.w, h: p.h, as }), ms).then(buf => ({ buf, w: p.w, h: p.h })); }
module.exports = { make, picture, poster, page, workOut, sheetOf, status: () => last };
