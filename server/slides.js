// 🖥 SLIDES (20 Dec): a brain writes only WHAT is on each slide; this file designs them, and makes a real PowerPoint file
// whose words can be changed (and the same pages as HTML, for a PDF). Nothing overflows: the letter size is worked out for
// Telugu and English, and what doesn't fit goes on to a next slide. Free parts only: PptxGenJS (MIT).
//   clean(content) → safe slides · lines(content) → the slides as lines · layout(content, title) → pages of boxes
//   pptx(content, title) → the file · html(content, title) → the same pages for the PDF · fromAny(content, title) → slides
//   out of a letter or an Excel list, by code
const charts = require("./charts.js");                              // 📊 (20 Dec) a slide may hold a chart of given numbers
const W = 13.333, H = 7.5, M = 0.7, FONT = "Nirmala UI";           // (Windows' own Telugu + English font; phones use theirs)
const COVER = { x: 1.25, y: 1.35, w: 10.9, h: 2.95 };                // where the first page's title sits
const str = (v, n = 600) => String(v == null ? "" : typeof v === "object" ? (v.text || v.t || v.p || "") : v).replace(/[\u0000-\u0008\u000b-\u001f]/g, " ").replace(/[ \t]+/g, " ").trim().slice(0, n);
const plain = t => String(t).replace(/\*\*/g, "");
const THEMES = {                                                   // dark · accent · soft · word on dark
  blue: ["14213D", "2F6FED", "EAF1FE", "C9D8F7"], green: ["12372A", "1B8A5A", "E7F5EE", "C2E5D3"], maroon: ["451524", "BF3350", "FBEBEE", "F3C9D1"],
  orange: ["43260B", "CC6A14", "FCF0E3", "F4D4B4"], violet: ["2A1C4D", "7146CF", "F0EBFC", "D6C8F5"],
};
const themeOf = (c, words) => THEMES[String(c && c.theme || "").toLowerCase()] ? String(c.theme).toLowerCase()
  : /water|farm|crop|tree|green|environment|నీటి|నీరు|వ్యవసాయ|రైతు|పంట|చెట్ల|మొక్క|పర్యావరణ/i.test(words) ? "green" : /health|blood|women|ఆరోగ్య|రక్త|మహిళ/i.test(words) ? "maroon" : "blue";

// ---------- how wide and how tall the words are ----------
function em(t) {
  let w = 0;
  for (const c of String(t)) {
    const u = c.codePointAt(0);
    if (u >= 0x0c00 && u <= 0x0c7f) w += /[\u0c3e-\u0c44\u0c4a-\u0c4c\u0c02\u0c03]/.test(c) ? 0.26 : /[\u0c45-\u0c4d\u0c00\u0c01]/.test(c) ? 0.04 : 0.72;
    else if (c === " ") w += 0.27; else if (/[A-Z@%&₹]/.test(c)) w += 0.66; else if (/[0-9]/.test(c)) w += 0.55; else if (/[iljtfI.,:;'|!()\[\]]/.test(c)) w += 0.3; else w += u > 0x2fff ? 1.1 : 0.53;
  }
  return w;
}
const isTe = t => /[\u0c00-\u0c7f]/.test(t), tall = t => isTe(t) ? 1.5 : 1.3;
function count(t, size, width, bold) {
  let n = 0; const room = width * 72 / size / (bold ? 1.06 : 1);
  for (const line of plain(t).split("\n")) { let at = 0; n++; for (const word of line.split(" ")) { const w = em(word); if (at && at + 0.27 + w > room) { n++; at = 0; } at += (at ? 0.27 : 0) + w; while (at > room) { n++; at -= room; } } }
  return n;
}
/** Height in inches of paragraphs at this size. */
const high = (paras, size, width, gap = 0.45, bold) => paras.reduce((h, p) => h + count(p, size, width, bold) * size * tall(p) / 72 + size * gap / 72, 0);
function fit(paras, width, height, big, small, gap, bold) { for (let s = big; s >= small; s -= 1) if (high(paras, s, width, gap, bold) <= height) return s; return 0; }

// ---------- what the brain wrote, made safe ----------
const list = v => (Array.isArray(v) ? v : typeof v === "string" ? v.split(/\n+/) : []).map(x => str(x).replace(/^\s*(?:[•●▪*-]|\d+[.)])\s+/, "")).filter(Boolean);
function clean(content) {
  const c = content && typeof content === "object" ? content : {}, out = [];
  for (const s of (Array.isArray(c.slides) ? c.slides : []).slice(0, 40)) {
    if (!s || typeof s !== "object") continue;
    const x = { title: str(s.title || s.h || s.head, 160) };
    if (str(s.subtitle || s.sub)) x.subtitle = str(s.subtitle || s.sub, 300);
    const p = list(s.points || s.bullets || s.list || s.content || s.text).slice(0, 30); if (p.length) x.points = p;
    const st = list(s.steps).slice(0, 12); if (st.length) x.steps = st;
    const cols = (Array.isArray(s.columns) ? s.columns : s.left && s.right ? [s.left, s.right] : []).filter(k => k && typeof k === "object" && !Array.isArray(k)).slice(0, 3).map(k => ({ h: str(k.h || k.title || k.head, 100), points: list(k.points || k.list || k.text).slice(0, 10) })).filter(k => k.h || k.points.length);
    if (cols.length) x.columns = cols;
    const sts = (Array.isArray(s.stats) ? s.stats : []).filter(k => k && typeof k === "object").slice(0, 4).map(k => ({ n: str(k.n || k.value || k.number, 24), t: str(k.t || k.label || k.text, 140) })).filter(k => k.n); if (sts.length) x.stats = sts;
    const tb = (Array.isArray(s.table) ? s.table : []).filter(Array.isArray).slice(0, 120).map(r => r.slice(0, 9).map(k => str(k, 300))); if (tb.length && tb[0].length) x.table = tb;
    if (s.chart) { const k = charts.clean(Object.assign({}, s.chart, { title: "" })); if (k) x.chart = { type: k.type, labels: k.labels, series: k.series, unit: k.unit, ...(k.note ? { note: k.note } : {}), ...(k.colour ? { colour: k.colour } : {}) }; }
    if (str(s.note)) x.note = str(s.note, 300);
    if (str(s.say)) x.say = str(s.say, 1500);
    if (s.end === true || s.cover === true) x.cover = true;
    if (x.title || x.points || x.table || x.chart || x.columns || x.stats || x.steps) out.push(x);
  }
  return { slides: out, ...(THEMES[String(c.theme || "").toLowerCase()] ? { theme: String(c.theme).toLowerCase() } : {}) };
}
/** The slides as lines: for the rough copy on the letter page. */
function lines(content) {
  const out = []; let i = 0;
  for (const s of clean(content).slides) {
    out.push(`🖥 ${++i}. ${plain(s.title)}`); if (s.subtitle) out.push(plain(s.subtitle));
    (s.points || []).forEach(p => out.push("• " + plain(p))); (s.steps || []).forEach((p, k) => out.push(`${k + 1}) ${plain(p)}`));
    (s.stats || []).forEach(k => out.push(`${plain(k.n)} — ${plain(k.t)}`)); (s.columns || []).forEach(k => { out.push(plain(k.h) + ":"); k.points.forEach(p => out.push("• " + plain(p))); });
    (s.table || []).forEach(r => out.push(r.map(plain).join(" | ")));
    if (s.chart) { const k = s.chart; out.push("📊 " + charts.nameOf(k.type, isTe(s.title))); k.labels.slice(0, 40).forEach((x, i) => out.push(`${x}: ${k.series.map(q => (k.series.length > 1 && q.name ? q.name + " " : "") + (q.values[i] == null ? "–" : charts.say(q.values[i], k.unit))).join(", ")}`)); }
    if (s.note) out.push("📌 " + plain(s.note));
  }
  return out.slice(0, 400);
}

// ---------- the design: every slide becomes boxes (inches), drawn the same way in PowerPoint and in the PDF ----------
function layout(content, title) {
  const c = clean(content), words = [title, ...c.slides.map(s => s.title)].join(" "), [DARK, ACC, SOFT, ON] = THEMES[themeOf(c, words)], INK = "1E2433", MUTE = "667085", te = isTe(words);
  const pages = [], deck = plain(str(title, 80) || (c.slides[0] && c.slides[0].title) || "");
  const parts = a => { const out = []; let cur = [], n = 0; for (const p of a) { cur.push(p); n++; } if (n) out.push(cur); return out; };
  const page = (s, k) => { const t = plain(s.title) + (k ? ` (${k + 1})` : ""), size = fit([t], W - 2 * M, 1.05, 32, 20, 0, true) || 20, p = { bg: "FFFFFF", say: k ? "" : s.say || "", items: [] };
    p.items.push({ k: "text", title: true, x: M, y: 0.45, w: W - 2 * M, h: 1.05, paras: [t], size, color: DARK, bold: true, valign: "middle" }); pages.push(p); return p; };
  const TOP = 1.75, BOT = 6.85, FULL = W - 2 * M;
  c.slides.forEach((s, i) => {
    const bare = !s.points && !s.table && !s.columns && !s.stats && !s.steps && !s.chart;
    if (bare && !s.note) {                                          // the first page, a chapter page, or "thank you"
      const t = plain(s.title), first = i === 0, size = fit([t], 10.6, 2.9, first ? 48 : 44, 24, 0, true) || 24, p = { bg: DARK, say: s.say || "", dark: true, items: [] };
      const sub = plain(s.subtitle || ""), ss = sub ? fit([sub], 10.6, 1.9, 22, 13, 0) || 13 : 0;
      p.items.push({ k: "rect", x: 0, y: 0, w: 0.38, h: H, fill: ACC });
      p.items.push({ k: "text", title: true, ...COVER, paras: [t], size, color: "FFFFFF", bold: true, valign: "bottom" });
      if (sub) p.items.push({ k: "text", x: COVER.x, y: COVER.y + COVER.h + 0.25, w: COVER.w, h: 2, paras: [sub], size: ss, color: ON, valign: "top" });
      pages.push(p); return;
    }
    let k = 0, bottom = BOT;
    const noteH = s.note ? Math.min(1.3, high([s.note], 16, FULL - 0.5, 0) + 0.3) : 0;
    if (noteH) bottom = BOT - noteH - 0.2;
    const note = p => { if (noteH) { p.items.push({ k: "rect", x: M, y: BOT - noteH, w: FULL, h: noteH, fill: SOFT, r: 0.08 }, { k: "text", x: M + 0.25, y: BOT - noteH, w: FULL - 0.5, h: noteH, paras: [s.note], size: fit([s.note], FULL - 0.5, noteH - 0.1, 16, 11, 0) || 11, color: DARK, valign: "middle" }); } };
    const subs = s.subtitle ? [s.subtitle] : [];
    // each kind of content is laid in turn; one that doesn't fit beside the one before starts a new slide
    if (s.stats) { const p = page(s, k++), n = s.stats.length, g = 0.35, w = (FULL - g * (n - 1)) / n, h = s.points || s.steps || s.columns || s.table || s.chart ? 2 : 2.9, y = h > 2 ? 2.35 : TOP;
      const ns = Math.min(...s.stats.map(q => fit([plain(q.n)], w - 0.5, 0.95, h > 2 ? 46 : 36, 16, 0, true) || 16));
      s.stats.forEach((q, j) => { const x = M + j * (w + g); p.items.push({ k: "rect", x, y, w, h, fill: SOFT, r: 0.1 }, { k: "text", x: x + 0.25, y: y + 0.2, w: w - 0.5, h: h * 0.42, paras: [plain(q.n)], size: ns, color: ACC, bold: true, valign: "middle" },
        { k: "text", x: x + 0.25, y: y + 0.2 + h * 0.42, w: w - 0.5, h: h * 0.5 - 0.15, paras: [q.t], size: fit([q.t], w - 0.5, h * 0.5 - 0.15, 18, 11, 0) || 11, color: INK, valign: "top" }); });
      p.used = y + h + 0.35; if (!s.points && !s.steps && !s.columns && !s.table && !s.chart) note(p); else p.more = true; }
    const start = need => { const last = pages[pages.length - 1]; if (k && last.more && bottom - last.used >= need) { last.more = false; return [last, last.used]; } return [page(s, k++), TOP]; };
    if (s.points || subs.length) {
      let left = subs.concat(s.points || []);
      const BIG = te ? 24 : 26, SMALL = te ? 17 : 18;
      while (left.length) {
        const [p, y] = start(1.6), room = bottom - y;
        let size = fit(left, FULL - 0.5, room, BIG, SMALL, 0.6), take = left.length;
        // what doesn't fit goes to the next slide, shared evenly, never one lonely line
        if (!size) { size = SMALL + 2; const pagesN = Math.max(2, Math.ceil(high(left, size, FULL - 0.5, 0.6) / room)); take = Math.max(1, Math.ceil(left.length / pagesN)); while (take > 1 && high(left.slice(0, take), size, FULL - 0.5, 0.6) > room) take--; if (take === 1) size = fit(left.slice(0, 1), FULL - 0.5, room, size, 10, 0.6) || 10; }
        const now = left.slice(0, take); left = left.slice(take);
        p.items.push({ k: "text", x: M, y, w: FULL, h: Math.min(room, high(now, size, FULL - 0.5, 0.6) + 0.15), paras: now, size, color: INK, valign: "top", bullet: !(now.length === 1 && subs.length), accent: ACC, gap: 0.6 });
        p.used = y + high(now, size, FULL - 0.5, 0.6) + 0.35; p.more = !left.length && !!(s.steps || s.columns || s.table || s.chart); if (!left.length && !p.more) note(p);
      }
    }
    if (s.steps) {
      const n = s.steps.length, cols = n <= 3 ? n : n === 4 ? 2 : 3, per = cols * 2, g = 0.3;
      for (let a = 0; a < n; a += per) {
        const now = s.steps.slice(a, a + per), [p, y] = start(2.6), rows = Math.ceil(now.length / cols), w = (FULL - g * (cols - 1)) / cols, h = Math.min(rows === 1 ? 3.2 : 9, (bottom - y - g * (rows - 1)) / rows);
        const size = Math.min(...now.map(q => fit([q], w - 0.5, h - 1, 20, 11, 0) || 11));
        now.forEach((q, j) => { const x = M + (j % cols) * (w + g), yy = y + Math.floor(j / cols) * (h + g);
          p.items.push({ k: "rect", x, y: yy, w, h, fill: SOFT, r: 0.1 }, { k: "text", x: x + 0.25, y: yy + 0.18, w: 1.2, h: 0.6, paras: [String(a + j + 1)], size: 26, color: ACC, bold: true, valign: "middle" }, { k: "text", x: x + 0.25, y: yy + 0.82, w: w - 0.5, h: h - 0.95, paras: [q], size, color: INK, valign: "top" }); });
        if (a + per >= n && !s.columns && !s.table && !s.chart) note(p);
      }
    }
    if (s.columns) {
      const n = s.columns.length, g = 0.4, w = (FULL - g * (n - 1)) / n, [p, y] = start(3), h = bottom - y;
      const hs = Math.min(...s.columns.map(q => fit([q.h || " "], w - 0.6, 0.75, 22, 13, 0, true) || 13)), size = Math.min(...s.columns.map(q => fit(q.points.length ? q.points : [" "], w - 1, h - 1.25, 20, 10, 0.5) || 10));
      const ch = Math.min(h, Math.max(...s.columns.map(q => high(q.points, size, w - 1, 0.5))) + 1.4);
      s.columns.forEach((q, j) => { const x = M + j * (w + g); p.items.push({ k: "rect", x, y, w, h: ch, fill: j % 2 ? "F4F5F8" : SOFT, r: 0.1 });
        if (q.h) p.items.push({ k: "text", x: x + 0.3, y: y + 0.2, w: w - 0.6, h: 0.75, paras: [q.h], size: hs, color: ACC, bold: true, valign: "middle" });
        if (q.points.length) p.items.push({ k: "text", x: x + 0.3, y: y + 1.05, w: w - 0.6, h: ch - 1.2, paras: q.points, size, color: INK, valign: "top", bullet: true, accent: ACC, gap: 0.5 }); });
      if (!s.table && !s.chart) note(p);
    }
    if (s.chart) { const [p, y] = start(3.6); p.items.push({ k: "chart", x: M, y, w: FULL, h: bottom - y, chart: s.chart, alt: plain(s.title) }); if (!s.table) note(p); }
    if (s.table) {
      const n = Math.max(...s.table.map(r => r.length)), all = s.table.map(r => Array.from({ length: n }, (_, j) => r[j] || "")), head = all[0], rows = all.slice(1);
      const num = Array.from({ length: n }, (_, j) => rows.length > 0 && rows.filter(r => /^[₹\d.,%\s/-]*\d[₹\d.,%\s/-]*$/.test(r[j]) || !r[j]).length >= rows.length * 0.8);
      const want = Array.from({ length: n }, (_, j) => Math.min(22, Math.max(...all.map(r => em(plain(r[j])) + 1.2), 3))), sum = want.reduce((a, b) => a + b, 0), colW = want.map(q => q / sum * FULL);
      const size0 = n > 6 ? 13 : rows.length > 9 ? 14 : 16, rowH = (r, size, b) => Math.max(...r.map((q, j) => count(q, size, colW[j] - 0.22, b) * size * (tall(q) + 0.12) / 72)) + 0.19;
      let at = 0;
      do {
        const [p, y] = start(2.2); let used = rowH(head, size0, true), now = [];
        while (at < rows.length && (used + rowH(rows[at], size0) <= bottom - y || !now.length)) { used += rowH(rows[at], size0); now.push(rows[at++]); }
        if (rows.length - at === 1 && now.length > 2) { at--; now.pop(); }   // (never a lonely last row)
        p.items.push({ k: "table", x: M, y, w: FULL, colW, num, size: size0, head, rows: now, heights: [head, ...now].map((r, j) => rowH(r, size0, !j)), dark: DARK, soft: "F6F8FB", ink: INK });
        if (at >= rows.length) note(p);
      } while (at < rows.length);
    }
    if (bare) note(page(s, k++));
  });
  // the deck's name and the page number, small, at the foot
  pages.forEach((p, i) => { if (!p.dark) p.items.push({ k: "text", foot: true, x: M, y: 7.02, w: 9, h: 0.3, paras: [deck], size: 10, color: MUTE, valign: "middle" }, { k: "text", foot: true, x: W - M - 1.5, y: 7.02, w: 1.5, h: 0.3, paras: [String(i + 1)], size: 10, color: MUTE, align: "right", valign: "middle" }); });
  return { pages, dark: DARK, accent: ACC };
}

// ---------- PowerPoint ----------
const deckName = t => str(t, 60) || "Habit";
const bits = t => String(t).split(/(\*\*[^*]+\*\*)/).filter(Boolean).map(p => /^\*\*.*\*\*$/.test(p) ? { t: p.slice(2, -2), b: true } : { t: p.replace(/\*\*/g, ""), b: false });
async function pptx(content, title) {
  const Pptx = require("pptxgenjs"), d = new Pptx(), L = layout(content, title);
  if (!L.pages.length) throw new Error("no slides");
  d.defineLayout({ name: "WIDE", width: W, height: H }); d.layout = "WIDE"; d.title = str(title, 120) || "Habit"; d.author = "Habit AI"; d.company = "Habit AI"; d.theme = { headFontFace: FONT, bodyFontFace: FONT };
  d.defineSlideMaster({ title: "HABIT", background: { color: "FFFFFF" }, objects: [{ placeholder: { options: { name: "title", type: "title", x: M, y: 0.45, w: W - 2 * M, h: 1.05, fontFace: FONT, margin: 0, align: "left", valign: "middle" }, text: "" } }] });
  d.defineSlideMaster({ title: "HABIT COVER", background: { color: L.dark }, objects: [{ placeholder: { options: { name: "title", type: "title", ...COVER, fontFace: FONT, margin: 0, align: "left", valign: "bottom" }, text: "" } }] });
  for (const p of L.pages) {
    const s = d.addSlide({ masterName: p.dark ? "HABIT COVER" : "HABIT" }); s.background = { color: p.bg };
    for (const q of p.items) {
      if (q.k === "rect") s.addShape(q.r ? d.ShapeType.roundRect : d.ShapeType.rect, { x: q.x, y: q.y, w: q.w, h: q.h, fill: { color: q.fill }, line: { color: q.fill, width: 0 }, ...(q.r ? { rectRadius: q.r } : {}) });
      else if (q.k === "text") {
        const runs = []; q.paras.forEach((t, i) => { const b = bits(t); b.forEach((r, j) => runs.push({ text: r.t, options: { bold: q.bold || r.b, lang: isTe(r.t) ? "te-IN" : "en-IN", ...(j === 0 && q.bullet ? { bullet: { indent: 20 } } : {}), ...(j === b.length - 1 && i < q.paras.length - 1 ? { breakLine: true } : {}) } })); });
        s.addText(runs, { ...(q.title ? { placeholder: "title" } : {}), x: q.x, y: q.y, w: q.w, h: q.h, fontFace: FONT, fontSize: q.size, color: q.color, bold: !!q.bold, align: q.align || "left", valign: q.valign || "top", margin: 0, fit: "shrink", ...(q.gap ? { paraSpaceAfter: Math.round(q.size * q.gap) } : {}) });
      } else if (q.k === "chart") {                              // a real PowerPoint chart: its numbers can be changed there
        const c = q.chart, one = c.series.length === 1, pie = c.type === "pie", hbar = c.type === "bar", few = c.labels.length * c.series.length <= 30 && (c.type !== "line" || one);
        s.addChart(pie ? d.ChartType.pie : c.type === "line" ? d.ChartType.line : d.ChartType.bar, c.series.map((k, i) => ({ name: k.name || deckName(title), labels: c.labels, values: k.values.map(v => v == null ? 0 : v) })), { x: q.x, y: q.y, w: q.w, h: q.h, altText: q.alt, barDir: hbar ? "bar" : "col", barGapWidthPct: 60,
          chartColors: charts.colours(c).slice(0, pie ? c.labels.length : c.series.length), showLegend: pie || !one, legendPos: pie ? "r" : "t", legendFontSize: 14, legendFontFace: FONT, showValue: few && !pie, showPercent: pie, dataLabelFontSize: 13, dataLabelColor: pie ? "FFFFFF" : "191919", dataLabelFontFace: FONT, dataLabelFormatCode: pie ? "0%" : charts.INR, ...(pie ? {} : { dataLabelPosition: c.type === "line" ? "t" : "outEnd" }),
          catAxisLabelFontSize: c.labels.length > 14 ? 11 : 14, catAxisLabelFontFace: FONT, valAxisLabelFontSize: 12, valAxisLabelFontFace: FONT, valAxisLabelFormatCode: charts.INR, valGridLine: { color: "E7E7E7", size: 0.75 }, catGridLine: { style: "none" }, lineSize: 2.5, lineDataSymbolSize: 8, ...(hbar ? { catAxisOrientation: "maxMin", valAxisHidden: true } : {}), ...(c.unit && !pie ? { showValAxisTitle: !hbar, valAxisTitle: c.unit, valAxisTitleFontSize: 12 } : {}) });
      } else if (q.k === "table") {
        const cell = (t, j, head, i) => ({ text: bits(t).map(r => ({ text: r.t, options: { bold: head || r.b, lang: isTe(r.t) ? "te-IN" : "en-IN" } })), options: { color: head ? "FFFFFF" : q.ink, fill: { color: head ? q.dark : i % 2 ? q.soft : "FFFFFF" }, align: q.num[j] ? "right" : "left", valign: "middle" } });
        s.addTable([q.head.map((t, j) => cell(t, j, true)), ...q.rows.map((r, i) => r.map((t, j) => cell(t, j, false, i)))], { x: q.x, y: q.y, w: q.w, colW: q.colW, rowH: q.heights, fontFace: FONT, fontSize: q.size, margin: [0.06, 0.11, 0.06, 0.11], border: { type: "solid", pt: 0.75, color: "D8DDE8" }, autoPage: false });
      }
    }
    if (p.say) s.addNotes(plain(p.say));
  }
  // the library repeats a paragraph's settings before every run of it (bold words inside a line): PowerPoint allows them
  // once, at the start — else it says the file needs repair
  const zip = await require("jszip").loadAsync(await d.write({ outputType: "nodebuffer" }));
  for (const f of Object.keys(zip.files).filter(n => /^ppt\/(?:slides|notesSlides|slideLayouts|slideMasters)\/[^/]+\.xml$/.test(n))) {
    const x = await zip.file(f).async("string");
    const y = x.replace(/<a:p>([\s\S]*?)<\/a:p>/g, (m, inside) => { let first = true; return "<a:p>" + inside.replace(/<a:pPr(?:\s[^>]*)?\/>|<a:pPr(?:\s[^>]*)?>[\s\S]*?<\/a:pPr>/g, q => { const keep = first; first = false; return keep ? q : ""; }) + "</a:p>"; });
    if (y !== x) zip.file(f, y);
  }
  for (const f of Object.keys(zip.files)) if (zip.files[f].dir) delete zip.files[f];       // (folder entries upset some cloud viewers)
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}

// ---------- the same pages as HTML (the PDF is printed from it) ----------
const esc = t => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const rich = t => bits(t).map(r => r.b ? "<b>" + esc(r.t) + "</b>" : esc(r.t)).join("").replace(/\n/g, "<br>");
function html(content, title) {
  const L = layout(content, title), at = q => `left:${q.x.toFixed(3)}in;top:${q.y.toFixed(3)}in;width:${q.w.toFixed(3)}in;height:${q.h ? q.h.toFixed(3) + "in" : "auto"}`;
  return L.pages.map(p => `<section class="slide" style="background:#${p.bg}">` + p.items.map(q => {
    if (q.k === "rect") return `<div style="position:absolute;${at(q)};background:#${q.fill};border-radius:${q.r || 0}in"></div>`;
    if (q.k === "table") return `<table style="position:absolute;${at(q)};font-size:${q.size}pt;color:#${q.ink}"><colgroup>${q.colW.map(w => `<col style="width:${w.toFixed(3)}in">`).join("")}</colgroup>` +
      [q.head, ...q.rows].map((r, i) => `<tr style="background:#${!i ? q.dark : i % 2 ? "FFFFFF" : q.soft}${!i ? ";color:#fff;font-weight:700" : ""}">${r.map((t, j) => `<td style="text-align:${q.num[j] ? "right" : "left"}">${rich(t)}</td>`).join("")}</tr>`).join("") + "</table>";
    if (q.k === "chart") return `<div style="position:absolute;${at(q)}">${charts.svg(q.chart, { w: Math.round(q.w * 96), h: Math.round(q.h * 96), bare: true, big: true }).svg}</div>`;
    const v = q.valign === "middle" ? "center" : q.valign === "bottom" ? "flex-end" : "flex-start";
    return `<div class="t" style="${at(q)};justify-content:${v};font-size:${q.size}pt;color:#${q.color};text-align:${q.align || "left"};font-weight:${q.bold ? 700 : 400}">${q.paras.map(t => q.bullet ? `<p class="b" style="margin-bottom:${(q.gap || 0)}em"><i style="color:#${q.accent}">•</i><span>${rich(t)}</span></p>` : `<p style="margin-bottom:${(q.gap || 0)}em">${rich(t)}</p>`).join("")}</div>`;
  }).join("") + "</section>").join("\n");
}

// ---------- slides out of something already written, by code ----------
function fromAny(content, title) {
  const c = content && typeof content === "object" ? content : {};
  if (Array.isArray(c.slides)) return clean(c);
  const out = [{ title: str(title, 120) || "Habit" }]; let cur = null;
  const open = t => { cur = { title: str(t, 160) || str(title, 120), points: [] }; out.push(cur); };
  if (Array.isArray(c.sheets)) for (const s of c.sheets.slice(0, 8).filter(x => x && typeof x === "object")) { const g = require("./pdf.js").sheetOf(s); out.push({ title: str(s.title || s.name || title, 160), table: (g.head ? [g.head] : []).concat(g.rows).slice(0, 100).map(r => r.map(String)) }); const t = out.pop(); charts.ofSheet(s, g).forEach(c => out.push({ title: str(c.title || t.title, 160), chart: c })); out.push(t); }   // (sums worked out; the chart comes before its numbers)
  for (const [i, b] of (Array.isArray(c.blocks) ? c.blocks : []).entries()) {
    if (!b || typeof b !== "object") continue;
    if (b.chart) charts.ofBlock(c.blocks, i).forEach(k => { out.push({ title: str(k.title || (out[out.length - 1] || {}).title || title, 160), chart: k }); cur = null; });
    else if (b.head) { if (out.length === 1 && !cur) out[0].title = str(b.head, 160); else open(b.head); }
    else if (b.h) open(b.h);
    else if (b.sub) { open(b.sub); }
    else if (Array.isArray(b.table)) { out.push({ title: cur ? cur.title : str(title, 120), table: b.table.filter(Array.isArray) }); cur = null; }
    else if (Array.isArray(b.list)) { if (!cur) open(""); cur.points.push(...b.list.map(x => str(x))); }
    else if (typeof b.p === "string") { const t = str(b.p, 4000); if (!t || /^(?:From|To|Sir|Madam|Respected|ప్రేషకు|స్వీకర్త|అయ్యా|గౌరవ)/i.test(plain(t))) continue; if (!cur) open("");
      // a long paragraph becomes its sentences
      for (const x of t.length > 220 ? t.split(/(?<=[.!?।])\s+(?=[\p{Lu}\p{Script=Telugu}])/u) : [t]) cur.points.push(x.slice(0, 500)); }
  }
  return clean({ slides: out.filter((s, i) => !i || (s.points || s.table || (s.chart ? [1] : [])).length), theme: c.theme });
}

/** What a brain is told when slides are wanted. */
const HOW = `{"slides":[ ... ],"theme":"blue" | "green" | "maroon" | "orange" | "violet"}. Each slide has a short "title" (say the point, not only the topic) and ONE main thing:
{"title":"…","subtitle":"…"} the first slide (subtitle: who it is for, the office, the date if given) · {"title":"…","points":["3 to 5 short points, each one line; **bold** for the key words"]} · {"title":"…","stats":[{"n":"1,240","t":"what this number is"}]} up to 4 big numbers, only real ones that were given · {"title":"…","steps":["first…","then…"]} a process of 3 to 6 steps · {"title":"…","columns":[{"h":"Before","points":["…"]},{"h":"Now","points":["…"]}]} to compare 2 or 3 things · {"title":"…","table":[["Head 1","Head 2"],["a","b"]]} · {"title":"…","chart":{"type":"bar" | "line" | "pie","unit":"…","labels":["…","…"],"series":[{"name":"…","values":[12,30]}]}} a chart, only when they gave the real numbers (line: over time) · {"title":"ధన్యవాదాలు"} at the end ({"title":"Thank you"} when the slides are in English).
Any slide may also have "note":"one line to remember" and "say":"2 to 4 spoken sentences for the speaker" (hidden speaker notes). Slides hold few words; the detail goes in "say". 6 to 10 slides unless they asked for another number. Change the kind of slide, don't make all of them points.`;
module.exports = { clean, lines, layout, pptx, html, fromAny, HOW, esc, rich, isTe, em };
