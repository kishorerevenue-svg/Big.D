// Habit AI files: turns the AI's "make_file" content into real Word (.docx), Excel (.xlsx), PowerPoint (.pptx, slides.js) and
// PDF (pdf.js) files. The same content can be given in another kind ("దీన్ని PDF చెయ్యి") with no AI.
// Files are kept for 24 hours under data/files and then deleted.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const docx = require("docx");
const ExcelJS = require("exceljs");
const slides = require("./slides.js"), pdf = require("./pdf.js"), charts = require("./charts.js");
const TYPES = { docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation", pdf: "application/pdf", png: "image/png" };
/** Slides written out as a Word document's blocks. */
function slideBlocks(content) {
  const out = []; slides.clean(content).slides.forEach((s, i) => {
    out.push(i ? { h: s.title, align: "left" } : { head: s.title }); if (s.subtitle) out.push({ center: s.subtitle });
    if (s.stats) out.push({ list: s.stats.map(k => `**${k.n}** ${k.t}`) }); if (s.points) out.push({ list: s.points }); if (s.steps) out.push({ list: s.steps, numbered: true });
    (s.columns || []).forEach(k => { if (k.h) out.push({ p: "**" + k.h.replace(/\*\*/g, "") + "**" }); if (k.points.length) out.push({ list: k.points }); });
    if (s.table) out.push({ table: s.table }); if (s.chart) out.push({ chart: s.chart }); if (s.note) out.push({ p: s.note }); if (s.say) out.push({ p: s.say }); });
  return { blocks: out };
}
/** The kind of file this content can really be given in (a letter can't become an Excel file by itself). */
function kindFor(content, want) {
  const c = content && typeof content === "object" ? content : {}, own = Array.isArray(c.slides) ? "pptx" : Array.isArray(c.sheets) || Array.isArray(c.rows) ? "xlsx" : "docx";
  want = String(want || "").toLowerCase();
  if (c.poster) return ["pdf", "docx", "pptx"].includes(want) ? want : "png";              // 🖼 (a poster is a picture; in Word and PowerPoint it fills the page)
  if (want === "pdf" || want === "pptx") return want;
  if (want === "png" && charts.has(c)) return "png";                                   // (a chart as a picture)
  if (want === "docx") return own === "xlsx" && !charts.has(c) ? "xlsx" : "docx";
  return own === "pptx" ? "pptx" : own;
}

module.exports = function makeFiles({ DATA_DIR }) {
  const DIR = path.join(DATA_DIR, "files");
  fs.mkdirSync(DIR, { recursive: true });
  const KEEP_MS = 24 * 3600 * 1000;

  // Telugu needs a complex-script font; Word and phone viewers fall back to their own Telugu font if missing.
  const FONT = { ascii: "Arial", hAnsi: "Arial", cs: "Nirmala UI", eastAsia: "Arial" };
  const str = (v, n = 4000) => String(v == null ? "" : v).slice(0, n);

  function safeName(title, ext) {
    const base = str(title, 60).replace(/[^\p{L}\p{M}\p{N} _-]/gu, "").trim().replace(/\s+/g, "-") || "Habit-file";
    return `${base}.${ext}`;
  }

  /** Paragraph runs; "**bold**" parts become bold. Line breaks are kept. */
  function runs(text, opts = {}) {
    const out = [];
    str(text).split(/(\*\*[^*]+\*\*)/).forEach(part => {
      if (!part) return;
      const bold = /^\*\*.*\*\*$/.test(part) || !!opts.bold;
      const t = part.replace(/^\*\*|\*\*$/g, "");
      t.split("\n").forEach((line, i) => out.push(new docx.TextRun({ text: line, bold, break: i > 0 ? 1 : 0, font: FONT, size: opts.size || 24, sizeComplexScript: opts.size || 24 })));
    });
    return out;
  }

  async function buildDocx(doc) {
    const { Paragraph, Table, TableRow, TableCell, WidthType, AlignmentType, HeadingLevel, BorderStyle } = docx;
    const children = [];
    const blocks = Array.isArray(doc.blocks) ? doc.blocks.slice(0, 200) : [];
    // 📊 the charts are drawn first, all in one go (a picture each, so every phone's Word viewer shows them)
    const pics = new Map(); for (const [i, b] of blocks.entries()) if (b && b.chart) { const k = charts.ofBlock(blocks, i); if (k.length) pics.set(b, await pdf.picture(k, doc.ms || 45000, { w: 820 })); }
    for (const b of blocks) {
      if (!b || typeof b !== "object") continue;
      if (b.chart) { const p = pics.get(b); if (!p) continue; const w = Math.min(600, 900 * p.w / p.h); children.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 120, after: 200 }, children: [new docx.ImageRun({ type: "png", data: p.png, transformation: { width: Math.round(w), height: Math.round(w * p.h / p.w) }, altText: { title: "chart", description: str(b.chart.title || "chart", 200), name: "chart" } })] })); }
      else if (b.head) children.push(new Paragraph({ children: runs(b.head, { bold: true, size: 30 }), alignment: AlignmentType.CENTER, spacing: { after: 240 },
        border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: "1C2140", space: 6 } } }));
      else if (b.sub) children.push(new Paragraph({ children: [new docx.TextRun({ text: "Sub:\t", bold: true, font: FONT, size: 24 }), ...runs(b.sub, { bold: true })],
        indent: { left: 1440, hanging: 1440 }, tabStops: [{ type: "left", position: 1440 }], spacing: { before: 120, after: 120 } }));
      else if (b.ref) children.push(new Paragraph({ children: [new docx.TextRun({ text: "Ref:\t", bold: true, font: FONT, size: 24 }), ...runs(b.ref)],
        indent: { left: 1440, hanging: 1440 }, tabStops: [{ type: "left", position: 1440 }], spacing: { after: 160 } }));
      else if (b.h) children.push(new Paragraph({ children: runs(b.h, { bold: true, size: 28 }), heading: HeadingLevel.HEADING_2, alignment: b.align === "left" ? AlignmentType.LEFT : AlignmentType.CENTER, spacing: { before: 120, after: 160 } }));
      else if (b.right) children.push(new Paragraph({ children: runs(b.right), alignment: AlignmentType.RIGHT, spacing: { after: 80 } }));
      else if (b.center) children.push(new Paragraph({ children: runs(b.center), alignment: AlignmentType.CENTER, spacing: { after: 80 } }));
      else if (b.sign) children.push(new Paragraph({ children: runs(b.sign, { bold: true }), alignment: AlignmentType.RIGHT, spacing: { before: 480 } }));
      else if (Array.isArray(b.list)) b.list.slice(0, 100).forEach((item, i) => children.push(new Paragraph({ children: runs(`${b.numbered ? (i + 1) + "." : "•"} ${str(item)}`), indent: { left: 360 }, spacing: { after: 60 } })));
      else if (Array.isArray(b.table) && b.table.length) {
        const rows = b.table.slice(0, 200).filter(Array.isArray);
        const cols = Math.max(...rows.map(r => r.length)) || 1;
        // column widths in percent (b.widths), turned into page units: Word and LibreOffice both keep them
        const wsum = Array.isArray(b.widths) && b.widths.length === cols ? b.widths.reduce((a, x) => a + (Number(x) > 0 ? Number(x) : 0), 0) : 0;
        const dxa = wsum > 0 ? b.widths.map(x => Math.round((Number(x) > 0 ? Number(x) : 0) / wsum * 9638)) : null;
        children.push(new Table({
          width: dxa ? { size: 9638, type: WidthType.DXA } : { size: 100, type: WidthType.PERCENTAGE },
          ...(dxa ? { columnWidths: dxa, layout: docx.TableLayoutType ? docx.TableLayoutType.FIXED : undefined } : {}),
          rows: rows.map((r, ri) => new TableRow({
            tableHeader: ri === 0,
            children: Array.from({ length: cols }, (_, ci) => new TableCell({
              ...(dxa ? { width: { size: dxa[ci], type: WidthType.DXA } } : {}),
              children: String(r[ci] == null ? "" : r[ci]).split("\n").map(line => new Paragraph({ children: runs(line, { bold: ri === 0 || (ci === 1 && !!b.boldCol2), size: 22 }), alignment: ci === 2 && ri > 0 ? AlignmentType.JUSTIFIED : AlignmentType.LEFT, spacing: { after: 40 } })),
              shading: ri === 0 ? { fill: "E3E7F8" } : undefined
            }))
          }))
        }));
        children.push(new Paragraph({ children: [] }));
      }
      else if (b.p != null) children.push(new Paragraph({ children: runs(b.p, { bold: !!b.bold }), alignment: b.justify === false ? AlignmentType.LEFT : AlignmentType.JUSTIFIED, spacing: { after: 160, line: 300 } }));
    }
    if (!children.length) children.push(new Paragraph({ children: runs("(empty)") }));
    const d = new docx.Document({
      creator: "Habit AI", title: str(doc.title, 200),
      styles: { default: { document: { run: { font: FONT, size: 24 } } } },
      sections: [{ properties: { page: { margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } }, children }]
    });
    return docx.Packer.toBuffer(d);
  }

  async function buildXlsx(book) {
    const wb = new ExcelJS.Workbook();
    wb.creator = "Habit AI";
    const sheets = Array.isArray(book.sheets) && book.sheets.length ? book.sheets.slice(0, 10) : [{ name: book.title || "Sheet1", rows: book.rows || [] }];
    const used = new Set(), jobs = [], calc = [];            // jobs: the charts, put in after the sheets are written
    for (const [si, sh] of sheets.entries()) {
      let name = str(sh.name || "Sheet", 31).replace(/[\\/?*[\]:]/g, " ").trim() || "Sheet";
      while (used.has(name)) name = name.slice(0, 28) + "_" + used.size;
      used.add(name);
      const ws = wb.addWorksheet(name);
      const header = Array.isArray(sh.columns) ? sh.columns.map(c => str(c, 200)) : null;
      const rows = (Array.isArray(sh.rows) ? sh.rows : []).slice(0, 5000).filter(Array.isArray);
      if (sh.title) { ws.addRow([str(sh.title, 200)]).font = { name: "Arial", bold: true, size: 14 }; ws.addRow([]); }
      if (header) {
        const hr = ws.addRow(header);
        hr.eachCell(c => { c.font = { name: "Arial", bold: true, color: { argb: "FFFFFFFF" } }; c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1C2140" } }; c.alignment = { vertical: "middle", wrapText: true }; });
        ws.views = [{ state: "frozen", ySplit: hr.number }];
      }
      for (const r of rows) {
        const row = ws.addRow(r.slice(0, 50).map(v => {
          if (typeof v === "number") return v;
          const s = str(v, 2000);
          if (/^=[A-Za-z(]/.test(s)) return { formula: s.slice(1) };
          if (/^-?\d+(\.\d+)?$/.test(s) && s.length < 12 && !/^0\d/.test(s)) return Number(s);
          return s;
        }));
        row.eachCell(c => { c.font = { name: "Arial" }; c.alignment = { vertical: "top", wrapText: true }; });
      }
      const n = Math.max(header ? header.length : 0, ...rows.map(r => r.length), 1), widths = [];
      for (let i = 1; i <= n; i++) {
        let w = 8;
        ws.getColumn(i).eachCell({ includeEmpty: false }, c => { const v = c.value && c.value.formula ? 10 : String(c.value == null ? "" : c.value).length; w = Math.max(w, Math.min(v + 2, 50)); });
        ws.getColumn(i).width = w; widths.push(w);
        ws.getColumn(i).eachCell(c => { c.border = { top: { style: "thin", color: { argb: "FFBFC5D6" } }, bottom: { style: "thin", color: { argb: "FFBFC5D6" } }, left: { style: "thin", color: { argb: "FFBFC5D6" } }, right: { style: "thin", color: { argb: "FFBFC5D6" } } }; });
      }
      if (Array.isArray(sh.charts) && sh.charts.length) { ws.pageSetup = { paperSize: 9, orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 };     // beside a narrow list, under a wide one
        const at = widths.reduce((a, b) => a + b, 0) < 60 ? { col: n + 1, row: 1 } : { col: 0, row: ws.rowCount + 2 }, q = "'" + name.replace(/'/g, "''") + "'!", top = sh.title ? 2 : 0; let down = 0;
        for (const c of charts.ofSheet(sh, pdf.sheetOf(sh))) {
          const cell = { col: at.col, row: at.row + down }; down += c.type === "bar" ? Math.ceil((1.3 + c.labels.length * (0.16 + 0.17 * c.series.length)) * 4.8) + 3 : 21;
          const d = c.direct, L = charts.letter;
          if (d && header) jobs.push({ sheet: si, cell, chart: c, refs: { labels: `${q}$${L(d.label)}$${top + d.from + 1}:$${L(d.label)}$${top + d.to + 1}`, names: d.cols.map(j => `${q}$${L(j)}$${top + d.head + 1}`), values: d.cols.map(j => `${q}$${L(j)}$${top + d.from + 1}:$${L(j)}$${top + d.to + 1}`) } });
          else calc.push({ si, cell, c });
        }
      }
    }
    // a chart of sums or counts worked out from the list: its own small table, on a sheet of its own
    if (calc.length) {
      let name = "Chart"; while (used.has(name)) name += "_"; const ws = wb.addWorksheet(name); let col = 0; ws.getColumn(1).width = 30;
      for (const { si, cell, c } of calc) {
        const L = charts.letter, n = c.labels.length; ws.getCell(1, col + 1).value = c.title || ""; c.series.forEach((s, k) => { ws.getCell(1, col + 2 + k).value = s.name; s.values.forEach((v, i) => { ws.getCell(i + 2, col + 2 + k).value = v; }); }); c.labels.forEach((x, i) => { ws.getCell(i + 2, col + 1).value = x; });
        jobs.push({ sheet: si, cell, chart: c, refs: { labels: `'${name}'!$${L(col)}$2:$${L(col)}$${n + 1}`, names: c.series.map((_, k) => `'${name}'!$${L(col + 1 + k)}$1`), values: c.series.map((_, k) => `'${name}'!$${L(col + 1 + k)}$2:$${L(col + 1 + k)}$${n + 1}`) } }); col += c.series.length + 2;
      }
      ws.getRow(1).font = { bold: true };
    }
    return charts.xlsx(Buffer.from(await wb.xlsx.writeBuffer()), jobs);
  }

  // 🖼 (21 Dec) posters, banners and cards. The person's photo for one is kept like a file (24 hours), and found again by its number.
  const PHOTO = /^[a-f0-9]{24}$/;
  function keepPhoto(type, b64) {
    const k = { "image/jpeg": "jpg", "image/jpg": "jpg", "image/png": "png", "image/webp": "webp" }[String(type || "").toLowerCase()], buf = Buffer.from(String(b64 || ""), "base64"); if (!k || buf.length < 500 || buf.length > 12e6) return "";
    const id = crypto.randomBytes(12).toString("hex"); fs.mkdirSync(path.join(DIR, id), { recursive: true }); fs.writeFileSync(path.join(DIR, id, "photo." + k), buf); return id;
  }
  const photoOf = id => { if (!PHOTO.test(String(id || ""))) return ""; for (const [k, t] of [["jpg", "jpeg"], ["png", "png"], ["webp", "webp"]]) try { return `data:image/${t};base64,${fs.readFileSync(path.join(DIR, id, "photo." + k)).toString("base64")}`; } catch (e) { } return ""; };
  async function buildPoster(format, title, content, ms) {
    if (format === "pdf") return (await pdf.poster(content, "pdf", ms, photoOf)).buf;
    const x = await pdf.poster(content, "png", ms, photoOf); if (format === "png") return x.buf;
    if (format === "pptx") { const P = require("pptxgenjs"), d = new P(), k = 10 / Math.max(x.w, x.h); d.defineLayout({ name: "P", width: x.w * k, height: x.h * k }); d.layout = "P"; d.title = title; d.addSlide().addImage({ data: "image/png;base64," + x.buf.toString("base64"), x: 0, y: 0, w: x.w * k, h: x.h * k, altText: title }); return d.write({ outputType: "nodebuffer" }); }
    const wide = x.w > x.h, k = Math.min((wide ? 1040 : 710) / x.w, (wide ? 700 : 1030) / x.h);
    return docx.Packer.toBuffer(new docx.Document({ creator: "Habit AI", title: str(title, 200), sections: [{ properties: { page: { size: { width: 11906, height: 16838, orientation: wide ? docx.PageOrientation.LANDSCAPE : docx.PageOrientation.PORTRAIT }, margin: { top: 567, bottom: 400, left: 567, right: 567 } } }, children: [new docx.Paragraph({ alignment: docx.AlignmentType.CENTER, children: [new docx.ImageRun({ type: "png", data: x.buf, transformation: { width: Math.round(x.w * k), height: Math.round(x.h * k) }, altText: { title, description: title, name: "poster" } })] })] }] }));
  }

  async function build(format, title, content, ms) {
    if (content && content.poster) return buildPoster(format, title, content, ms);
    if (format === "pptx") return slides.pptx(slides.fromAny(content, title), title);
    if (format === "pdf") return pdf.make(content, title, ms);
    if (format === "png") { const k = charts.all(content); if (!k.length) throw new Error("no chart in it"); return (await pdf.picture(k, ms)).png; }
    if (format === "xlsx") return buildXlsx({ title, ...content });
    return buildDocx({ title, ms, ...(Array.isArray(content.slides) ? slideBlocks(content) : Array.isArray(content.sheets) ? charts.pageOf(content) : content) });
  }
  /** Builds the file and returns { path, name, format }. A PDF or PowerPoint file that can't be made now is given as Word or
   *  Excel with failed: "pdf" | "pptx" | "png" | "chart" (a Word page without its chart), or, with strict, throws. ms: how long the person can wait for a PDF. */
  async function create(action, opt = {}) {
    const content = action.content && typeof action.content === "object" ? action.content : action, title = str(action.title, 120);
    let format = kindFor(content, action.format), failed = "", buf;
    try { buf = await build(format, title, content, opt.ms); }
    catch (e) {
      if (opt.strict || content.poster || (!["pdf", "pptx", "png"].includes(format) && !(format === "docx" && charts.has(content)))) throw e;
      console.error("File: couldn't make the " + format + " (" + String(e.message || e).slice(0, 160) + "), another kind is given");
      failed = format; format = kindFor(content, ""); if (format === failed) format = "docx";
      // (a Word page with a chart needs the same picture maker: without it, the page is given without the chart)
      buf = await build(format, title, format === "docx" && charts.has(content) ? charts.add(content, { remove: true }).content : content, opt.ms); if (failed === "docx") failed = "chart";
    }
    const f = save(Buffer.from(buf), action.title, format); console.log(`File: ${format} made (${Math.round(buf.length / 1024)} KB)`);
    if (opt.who) remember(opt.who, { title, content, path: f.path, name: f.name, format });     // (✉️ the path: "ఈ లెటర్ని … కి మెయిల్ చెయ్యి")
    return failed ? Object.assign(f, { failed }) : f;
  }
  // the last file of each phone, for "దీన్ని PDF చెయ్యి" (in memory only, and no longer than the file itself is kept)
  const lastOf = new Map();
  function remember(who, x) { if (!who || JSON.stringify(x.content).length > 400000) return; lastOf.delete(who); lastOf.set(who, Object.assign({ at: Date.now() }, x)); while (lastOf.size > 300) lastOf.delete(lastOf.keys().next().value); }
  function recall(who) { const x = who && lastOf.get(who); return x && Date.now() - x.at < KEEP_MS ? x : null; }
  /** The phone a request comes from ("" when it doesn't say: then nothing is remembered). */
  const who = req => { const d = String((req && req.headers && req.headers["x-device"]) || ""); return d ? crypto.createHash("sha256").update("file|" + d).digest("hex").slice(0, 24) : ""; };

  /** A ready file (the person's own Word file with its changes) kept for download like the others. */
  function save(buf, title, format = "docx") {
    const id = crypto.randomBytes(12).toString("hex"), name = safeName(title, format);
    fs.mkdirSync(path.join(DIR, id), { recursive: true });
    fs.writeFileSync(path.join(DIR, id, name), buf);
    return { path: `/files/${id}/${encodeURIComponent(name)}`, name, format };
  }

  /** The bytes of a file this server made ("/files/<id>/<name>"), for a mail's attachment; null when it is gone. */
  function bytes(p) {
    const m = String(p || "").match(/^\/files\/([a-f0-9]{24})\/([^/]+)$/); if (!m) return null;
    const file = path.join(DIR, m[1], path.basename(decodeURIComponent(m[2])));
    try { return file.startsWith(DIR) && fs.statSync(file).size < 20 * 1024 * 1024 ? fs.readFileSync(file) : null; } catch (e) { return null; }
  }
  /** Serves /files/<id>/<name>. Returns true if handled. */
  function serve(url, res) {
    const m = url.pathname.match(/^\/files\/([a-f0-9]{24})\/([^/]+)$/);
    if (!m) return false;
    const file = path.join(DIR, m[1], path.basename(decodeURIComponent(m[2])));
    if (!file.startsWith(DIR) || !fs.existsSync(file)) { res.writeHead(404, { "Content-Type": "text/plain" }); res.end("This file has expired. Ask Habit to make it again."); return true; }
    const type = TYPES[file.split(".").pop()] || "application/octet-stream";
    res.writeHead(200, { "Content-Type": type, "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(path.basename(file))}`, "Cache-Control": "private, max-age=3600" });
    fs.createReadStream(file).pipe(res);
    return true;
  }

  function cleanup() {
    const now = Date.now();
    for (const [k, x] of lastOf) if (now - x.at > KEEP_MS) lastOf.delete(k);
    for (const id of fs.readdirSync(DIR)) {
      const p = path.join(DIR, id);
      try { if (now - fs.statSync(p).mtimeMs > KEEP_MS) fs.rmSync(p, { recursive: true, force: true }); } catch (e) { }
    }
  }
  setInterval(cleanup, 3600 * 1000).unref();

  return { create, save, serve, remember, recall, who, keepPhoto, photoOf, bytes };
};
module.exports.kindFor = kindFor;
module.exports.slideBlocks = slideBlocks;
