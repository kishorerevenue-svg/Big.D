// 📄 node server/makefiles.test.js — PowerPoint and PDF files (made-up data only; needs the server's node_modules; the PDFs
// are printed only where Python's playwright is there)
const fs = require("fs"), os = require("os"), path = require("path"), JSZip = require("jszip"), { execFileSync } = require("child_process");
const S = require("./slides.js"), P = require("./pdf.js"), M = require("./slidemaker.js"), F = require("./files.js");
let n = 0, bad = 0; const ok = (name, v, got) => { n++; if (!v) { bad++; console.log("❌", name, got === undefined ? "" : JSON.stringify(got).slice(0, 300)); } };
const deck = { theme: "green", slides: [{ title: "నీటి సంరక్షణ: మన ఊరు", subtitle: "గ్రామ సభ" }, { title: "ఎందుకు", points: ["**నీటి మట్టం** తగ్గుతోంది", "Wells & <pumps> dry up"], note: "గుర్తుంచుకోండి", say: "స్పీకర్ నోట్" },
  { title: "లెక్క", stats: [{ n: "1,240", t: "ఇళ్ళు" }, { n: "86", t: "బోర్లు" }], points: ["మళ్ళీ సర్వే"] }, { title: "ఎలా", steps: ["ఒకటి", "రెండు", "మూడు", "నాలుగు", "ఐదు"] }, { title: "పోలిక", columns: [{ h: "ముందు", points: ["అ"] }, { h: "తర్వాత", points: ["ఆ"] }] },
  { title: "పట్టిక", table: [["వార్డు", "ఇళ్ళు"], ...Array.from({ length: 30 }, (_, i) => ["వార్డు " + (i + 1), String(60 + i)])] }, { title: "Long", points: Array.from({ length: 16 }, (_, i) => `Line ${i + 1}: ` + "keep the well clean and write the reading every month ".repeat(2)) }, { title: "ధన్యవాదాలు" }] };
(async () => {
  // the design: nothing leaves the slide, nothing is lost
  const L = S.layout(deck, "నీరు").pages, text = JSON.stringify(L);
  ok("long ones go on to a next slide", L.length > 9 && /\(2\)/.test(text), L.length);
  ok("every row and line is there", Array.from({ length: 30 }, (_, i) => `"వార్డు ${i + 1}"`).every(x => text.includes(x)) && Array.from({ length: 16 }, (_, i) => `Line ${i + 1}:`).every(x => text.includes(x)));
  ok("inside the slide", L.every(p => p.items.every(q => q.x >= 0 && q.x + q.w <= 13.34 && q.y + (q.k === "table" ? q.heights.reduce((a, b) => a + b, 0) : q.h) <= 7.51)), L.flatMap(p => p.items).filter(q => q.y + (q.h || 0) > 7.5));
  ok("readable size", L.every(p => p.items.every(q => q.k === "rect" || q.foot || q.size >= 11)));
  // the PowerPoint file
  const z = await JSZip.loadAsync(await S.pptx(deck, "నీరు")), names = Object.keys(z.files), x = (await Promise.all(names.filter(f => /^ppt\/slides\/slide\d+\.xml$/.test(f)).map(f => z.file(f).async("string")))).join("");
  ok("slides in the file", names.filter(f => /^ppt\/slides\/slide\d+\.xml$/.test(f)).length === L.length); ok("title boxes", (x.match(/type="title"/g) || []).length === L.length); ok("marks are safe", x.includes("&lt;pumps&gt;") && !x.includes("**"));
  ok("one setting per paragraph (no 'repair')", (x.match(/<a:p>[\s\S]*?<\/a:p>/g) || []).every(p => (p.match(/<a:pPr/g) || []).length <= 1)); ok("speaker notes", (await Promise.all(names.filter(f => /notesSlides\/notesSlide\d+\.xml$/.test(f)).map(f => z.file(f).async("string")))).join("").includes("స్పీకర్ నోట్"));
  // words that are broken or odd
  for (const c of [null, {}, { slides: "x" }, { slides: [null, 5, { title: "", points: [null, {}] }, { title: "ok", table: [[]], stats: [{}], columns: [3] }] }]) { let e = ""; try { S.layout(c, "t"); S.lines(c); P.page(c, "t"); } catch (q) { e = q.message; } ok("odd content is safe", !e, e); }
  const cut = M.read('{"title":"నీరు","content":{"theme":"green","slides":[{"title":"a"},{"title":"b {x}","points":["1\n2"]},{"title":"c","poi'); ok("a cut answer gives its whole slides", cut && cut.cut && cut.content.slides.length === 2 && cut.title === "నీరు", cut);
  ok("numbers nobody gave", JSON.stringify(M.stray({ slides: [{ title: "x", points: ["1,240 ఇళ్ళు, 77% పని"] }] }, "మా ఊరిలో 1240 ఇళ్ళు")) === '["77"]');
  const d = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10).split("-").reverse().join("-"); ok("today's date is no doubt", M.stray({ slides: [{ title: "గ్రామ సభ · " + d }] }, "").length === 0, M.stray({ slides: [{ title: d }] }, "")); ok("another date is", M.stray({ slides: [{ title: "14-08-2031" }] }, "").length === 3);
  const en = await M.write({ call: async () => ({ text: JSON.stringify({ title: "t", content: { slides: [{ title: "Clean room" }, { title: "Why", points: ["x"] }, { title: "ధన్యవాదాలు" }] } }) }), ask: "x", lang: "auto" }); ok("English slides end in English", en.content.slides[2].title === "Thank you", en.content);
  let lost = ""; try { await M.write({ call: async () => ({ text: '{"title":"t","content":{"slides":[{"title":"a"},{"title":"b"},{"title":"c"},{"title":"d","po' }), ask: "x", change: "y", now: deck, lang: "te" }); } catch (e) { lost = e.message; } ok("a cut change never loses slides", /cut/.test(lost), lost);
  // Excel sums for paper
  const w = P.sheetOf({ title: "T", columns: ["a", "q", "r", "t"], rows: [["x", 25, 62.5, "=B4*C4"], ["y", "2", "1,000", "=(B5*C5)-10%*100"], ["", "", "", "=SUM(D4:D5)"], ["loop", "", "", "=D7"], ["bad", "", "", "=HACK(1)"], ["uses bad", "", "", "=D8+1"], ["sums bad", "", "", "=SUM(D4:D8)"]] }).rows;
  ok("sums", w[0][3] === 1562.5 && w[1][3] === 1990 && w[2][3] === 3552.5 && w[3][3] === "" && w.slice(4).every(q => q[3] === ""), w);
  ok("sums on slides too", JSON.stringify(S.fromAny({ sheets: [{ columns: ["a"], rows: [[2], [3], ["=SUM(A2:A3)"]] }] }, "t")).includes('"5"'));
  // the page of a letter
  const h = P.page({ blocks: [{ sub: "విషయం <b>" }, { p: "అ **ఆ** ఇ" }, { table: [["a", "b"], ["1", "2,000"]] }, { list: ["x"], numbered: true }] }, "t").html; ok("letter page", h.includes("విషయం &lt;b&gt;") && h.includes("<b>ఆ</b>") && h.includes("<ol>") && h.includes('class="n"'));
  // which kinds a content can be given in
  for (const [c, want, got] of [[{ blocks: [] }, "pdf", "pdf"], [{ blocks: [] }, "xlsx", "docx"], [{ sheets: [] }, "docx", "xlsx"], [{ slides: [] }, "docx", "docx"], [{ slides: [] }, "", "pptx"], [{ blocks: [] }, "exe", "docx"]]) ok("kind " + want, F.kindFor(c, want) === got, F.kindFor(c, want));
  let browser = true; try { execFileSync(process.env.PYTHON || "python3", ["-c", "import playwright"], { stdio: "ignore" }); } catch (e) { browser = false; }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mf-")), files = F({ DATA_DIR: dir }), log = console.log; console.log = () => { };
  const made = []; for (const k of ["docx", "pptx", ...(browser ? ["pdf"] : [])]) made.push(await files.create({ title: "నమూనా", format: k, content: deck }, { who: "phone" })); console.log = log;
  ok("files made", made.every((f, i) => f.name.endsWith([".docx", ".pptx", ".pdf"][i]) && !f.failed), made); ok("remembered for that phone only", files.recall("phone").title === "నమూనా" && !files.recall("other") && !files.recall(""));
  if (browser) { const b = await P.make({ blocks: Array.from({ length: 60 }, (_, i) => ({ p: `పేరా ${i + 1}: ` + "నీటి సంరక్షణ చాలా ముఖ్యం. ".repeat(5) })) }, "t"); ok("a long PDF", b.slice(0, 4).toString() === "%PDF" && (b.toString("latin1").match(/\/Type\s*\/Page(?![a-zA-Z])/g) || []).length > 2); } else console.log("(no browser here: the PDF itself was not printed)");
  fs.rmSync(dir, { recursive: true, force: true }); console.log(`${n - bad}/${n} right`); process.exit(bad ? 1 : 0);
})();
