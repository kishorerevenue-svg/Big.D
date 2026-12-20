// 📊 node server/charts.test.js — charts (made-up data only; needs the server's node_modules; pictures only where Python's playwright is)
const fs = require("fs"), os = require("os"), path = require("path"), JSZip = require("jszip"), { execFileSync } = require("child_process");
const C = require("./charts.js"), M = require("./chartmaker.js"), P = require("./pdf.js"), F = require("./files.js"), S = require("./slides.js"), FMT = require("./formats.js");
let n = 0, bad = 0; const ok = (name, v, got) => { n++; if (!v) { bad++; console.log("❌", name, got === undefined ? "" : JSON.stringify(got).slice(0, 400)); } };
const eq = (name, a, b) => ok(name, JSON.stringify(a) === JSON.stringify(b), a);

// ---- what the words ask for
for (const [q, type] of [["దీనికి చార్ట్ పెట్టు", ""], ["ఈ అంకెలతో బార్ చార్ట్ చెయ్యి", "bar"], ["పై చార్ట్ చెయ్యి", "pie"], ["లైన్ గ్రాఫ్ గీయి", "line"], ["make a pie chart of this", "pie"], ["draw a graph", ""], ["ee ankelatho bar chart cheyyi", "bar"], ["chart pettu", ""], ["గ్రాఫ్ కావాలి", ""],
  ["జనవరి 40, ఫిబ్రవరి 60 చార్ట్", ""], ["గ్రామాల వారీగా చార్ట్ తయారు చెయ్యి", ""], ["plot a line chart for these numbers", "line"], ["రిపోర్ట్ రాయి, చార్ట్ కూడా పెట్టు", ""]]) { const w = C.wish(q); ok("asks: " + q, w && w.type === type && !w.remove, w); }
for (const q of ["ఫ్లో చార్ట్ చెయ్యి", "diet chart ivvu", "చార్ట్ అంటే ఏమిటి", "how to read a pie chart", "ఈ చార్ట్ లో ఏముంది", "write a paragraph about water", "charter flight price cheppu", "photograph tiyyi", "రైతుల గురించి చెప్పు", "what is a bar graph", "రిజర్వేషన్ చార్ట్ ఎప్పుడు వస్తుంది", "birth chart cheyyi", "నిన్న ఆఫీసులో ఒక పెద్ద చార్ట్ కనిపించింది", "explain this chart"]) ok("not a chart: " + q, !C.wish(q), C.wish(q));
ok("take it out", C.wish("చార్ట్ తీసెయ్యి").remove && C.wish("remove the chart").remove && C.wish("చార్ట్ వద్దు").remove);
ok("only the chart", C.wish("దీనికి బార్ చార్ట్ పెట్టు").only && C.wish("make a chart of this").only && !C.wish("తేదీ మార్చు, చార్ట్ కూడా పెట్టు").only);
ok("another kind", C.retype("పై చార్ట్ లా మార్చు").type === "pie" && C.retype("make it a line chart").type === "line" && C.retype("ఆకుపచ్చ రంగులో చెయ్యి").colour === "008a17" && !C.retype("పేరు రవి గా మార్చు") && !C.retype("ఎలా ఉన్నావు"));
eq("what it is about", [C.subject("ఈ నెల ఖర్చుల పై చార్ట్ చెయ్యి"), C.subject("make a bar chart of village houses"), C.subject("బార్ చార్ట్ చెయ్యి")], ["ఈ నెల ఖర్చులు", "village houses", ""]);

// ---- numbers as written
eq("numbers", ["₹1,200", "12%", "2.5 లక్షలు", "40 kg", "(300)", "1,00,000/-", "౧౨౩", "43/4", "12-11-2026", "abc", "3 కోట్లు", "Rs. 500"].map(x => { const v = C.num(x); return v && [v.v, v.unit]; }),
  [[1200, "₹"], [12, "%"], [250000, ""], [40, "kg"], [-300, ""], [100000, "₹"], [123, ""], null, null, null, [30000000, ""], [500, "₹"]]);
const w = (q, rows, title) => { const v = C.words(q); ok("list: " + q, v && JSON.stringify(v.grid.slice(1)) === JSON.stringify(rows) && (title === undefined || v.title === title), v); return v; };
w("ఈ నెల ఖర్చుల బార్ చార్ట్ చెయ్యి: అద్దె 5000, కూరగాయలు 3,200, కరెంట్ 1450", [["అద్దె", 5000], ["కూరగాయలు", 3200], ["కరెంట్", 1450]], "ఈ నెల ఖర్చులు");
w("జనవరి 40, ఫిబ్రవరి 60, మార్చి 55 బార్ చార్ట్ చెయ్యి", [["జనవరి", 40], ["ఫిబ్రవరి", 60], ["మార్చి", 55]]);
w("వార్డు 1: 120, వార్డు 2: 85 మరియు వార్డు 3: 140. వీటికి పై చార్ట్ కావాలి", [["వార్డు 1", 120], ["వార్డు 2", 85], ["వార్డు 3", 140]]);
w("make a pie chart: rent 5000, food 3000 and power 900", [["rent", 5000], ["food", 3000], ["power", 900]]);
w("addde 5000, paalu 1800, current 1450 bar chart cheyyi", [["addde", 5000], ["paalu", 1800], ["current", 1450]]);
w("draw a line chart of Jan 10, Feb 20, Mar 15", [["Jan", 10], ["Feb", 20], ["Mar", 15]]);
ok("a sentence is left to a brain", !((C.words("మా ఊరిలో మొదటి వార్డులో 120 ఇళ్ళు ఉంటే రెండో వార్డులో 85 ఉన్నాయి, మూడో దాంట్లో చాలా ఎక్కువ") || {}).sure));
ok("unit", C.words("వరి 40 ఎకరాలు, పత్తి 25 ఎకరాలు చార్ట్ చెయ్యి").unit === "ఎకరాలు");

// ---- tables
const reg = "క్ర.సం\tగ్రామం\tఅర్జీలు\tపెండింగ్\n1\tకొత్తూరు\t120\t30\n2\tరామాపురం\t137\t38\n3\tసీతంపేట\t154\t46\n\tమొత్తం\t411\t114";
const a = C.plan(C.grids(reg)[0], { ask: "చార్ట్" }); eq("serial number and total left out", a.map(c => [c.labels, c.series.map(s => [s.name, s.values])]), [[["కొత్తూరు", "రామాపురం", "సీతంపేట"], [["అర్జీలు", [120, 137, 154]], ["పెండింగ్", [30, 38, 46]]]]]);
eq("a title over the table", C.book(C.grids("మండల వివరాలు\n" + reg)[0], {}).sheets[0].title, "మండల వివరాలు"); eq("the column they name", C.plan(C.grids(reg)[0], { ask: "పెండింగ్ చార్ట్ చెయ్యి" })[0].series.map(s => s.name), ["పెండింగ్"]);
eq("other ways of a table", [C.grids("| a | b |\n|---|---|\n| x | 1 |\n| y | 2 |")[0], C.grids("Month,Rain\nJan,\"1,200\"\nFeb,30")[0]], [[["a", "b"], ["x", "1"], ["y", "2"]], [["Month", "Rain"], ["Jan", "1,200"], ["Feb", "30"]]]);
eq("years are not numbers to draw", C.plan([["Year", "Count"], ["2021", "5"], ["2022", "9"], ["2023", "7"]], {}).map(c => [c.type, c.labels, c.series[0].values]), [["column", ["2021", "2022", "2023"], [5, 9, 7]]]);
const y = C.plan([["గ్రామం", "2021", "2022", "2023"], ["అ", 1, 2, 3], ["ఆ", 4, 5, 6]], {}); ok("years along the bottom", y[0].labels[0] === "2021" && y[0].series[1].name === "ఆ" && y[0].series[1].values[2] === 6, y);
const two = C.plan([["Month", "Rain mm", "Income"], ["Jan", 10, 50000], ["Feb", 20, 70000]], {}); ok("never two scales in one picture", two.length === 2 && two.every(c => c.series.length === 1), two);
const people = [["S.No", "Name", "Village", "Status"], ...Array.from({ length: 30 }, (_, i) => [i + 1, "P" + i, ["A", "B", "C"][i % 3], ["Pending", "Closed"][i % 2]])];
eq("a register without amounts is counted", C.plan(people, { ask: "village wise chart" }).map(c => [c.labels, c.series[0].values]), [[["A", "B", "C"], [10, 10, 10]]]);
eq("the same name is added up", C.plan([["Village", "Houses"], ["A", 5], ["B", 2], ["A", 4]], {})[0].series[0].values, [9, 2]); ok("percentages never are", !C.plan([["Village", "Rate %"], ["A", "5%"], ["B", "2%"], ["A", "4%"]], {}).length);
const pie = C.plan([["x", "v"], ...Array.from({ length: 12 }, (_, i) => ["n" + i, 10 + i])], { type: "pie" })[0]; ok("small slices together, nothing lost", pie.labels.length === 7 && pie.series[0].values.reduce((p, q) => p + q, 0) === 186, pie);
ok("a pie that can't be", C.plan([["Month", "Profit"], ["Apr", 5], ["May", -3]], { type: "pie" })[0].type !== "pie"); ok("phone numbers are no chart", !C.plan([["Name", "Phone"], ["a", "9000000001"], ["b", "9000000002"]], {}).length);
for (const g of [null, [], [[]], [["a"]], [["a", "b"]], [[null, undefined], [{}, []]], [["", ""], ["", 5]]]) { let e = ""; try { C.plan(g, {}); C.plan(g); } catch (q) { e = q.stack; } ok("odd table " + JSON.stringify(g), !e, e); }
for (const c of [...a, ...y, pie, ...C.plan([["M", "v"], ["a", -5], ["b", 8]], {}), C.clean({ type: "line", labels: ["1"], values: [5] }), C.clean({ type: "pie", labels: ["a", "b"], values: [100, 0] })]) { const s = C.svg(c).svg; ok("drawn " + c.type, /<svg/.test(s) && !/NaN|undefined|Infinity/.test(s), s.match(/.{30}(?:NaN|undefined|Infinity)/)); }
ok("marks are safe", C.svg(C.clean({ labels: ["<b>x", "y"], values: [1, 2], title: "a & <i>" })).svg.includes("&lt;b&gt;x"));

// ---- inside a document
const doc = { blocks: [{ sub: "అర్జీలు" }, { table: C.grids(reg)[0] }, { p: "ముగింపు" }, { sign: "తహశీల్దారు" }] }, put = C.add(doc, C.wish("చార్ట్ పెట్టు"));
ok("under its table", put.n === 1 && put.content.blocks[2].chart && !doc.blocks[2].chart); put.content.blocks[1].table[1][2] = "500"; ok("always drawn from the table as it is now", C.all(put.content)[0].series[0].values[0] === 500);
ok("another kind, then out", C.all(C.add(put.content, C.retype("పై చార్ట్ లా మార్చు")).content)[0] && C.add(put.content, C.wish("చార్ట్ తీసెయ్యి")).content.blocks.length === 4); ok("a brain that forgot it", C.has(C.keep(put.content, doc))); ok("nothing to draw", C.add({ blocks: [{ p: "x" }] }, C.wish("చార్ట్ పెట్టు")).n === 0);
const sh = { sheets: [{ title: "T", columns: ["a", "q", "r", "t"], rows: [["x", 2, 3, "=B4*C4"], ["y", 4, 5, "=B5*C5"]], charts: [{ ask: "t" }] }] }; ok("sums in a sheet", C.all(sh).length > 0 && JSON.stringify(C.all(sh)).includes("[6,20]"), C.all(sh));
const deck = S.clean({ slides: [{ title: "a" }, { title: "b", chart: { type: "bar", labels: ["x", "y"], series: [{ name: "n", values: [5, "1,200"] }], unit: "₹" } }, { title: "c", chart: { labels: "bad" } }] }); ok("on a slide", deck.slides[1].chart.series[0].values[1] === 1200 && !deck.slides[2].chart && S.lines(deck).some(l => /y: ₹1,200/.test(l)), S.lines(deck));
ok("another kind on a slide, then out", C.add(deck, C.retype("పై చార్ట్ చెయ్యి")).content.slides[1].chart.type === "pie" && C.add(deck, C.wish("చార్ట్ తీసెయ్యి")).content.slides.length === 2, C.add(deck, C.wish("చార్ట్ తీసెయ్యి")).content);

// ---- an Excel file: cells left empty keep their place, dates and percents as they look
(async () => {
  const X = require("exceljs"), wb = new X.Workbook(), ws = wb.addWorksheet("S"); ws.getCell("B1").value = "Report"; ws.addRow(["No", "Village", "Date", "Share", "Amount"]); ws.addRow([1, "A", new Date(Date.UTC(2026, 10, 12)), 0.25, 0.1 + 0.2]); ws.addRow([2, "B", null, null, 900]); ws.getCell("C3").numFmt = "dd-mm-yyyy"; ws.getCell("D3").numFmt = "0%";
  eq("Excel text", FMT.xlsxText(Buffer.from(await wb.xlsx.writeBuffer())).split("\n"), ["\tReport", "No\tVillage\tDate\tShare\tAmount", "1\tA\t12-11-2026\t25%\t0.3", "2\tB\t\t\t900"]);

  // ---- the letter page, no brain
  const L = o => M.letter(Object.assign({ body: {}, draft: true, te: true, request: "", change: "", papers: [], scans: false }, o));
  let r = L({ request: "ఈ Excel ఫైల్‌కి బార్ చార్ట్ చెయ్యి", papers: [{ name: "arjilu.xlsx", text: reg }] }); ok("an Excel file → chart", r && r.format === "docx" && r.title === "arjilu" && C.all(r.content)[0].type === "bar", r);
  r = L({ request: "దీనికి చార్ట్ PDF గా ఇవ్వు", papers: [{ name: "a.xlsx", text: reg }] }); ok("as PDF", r && r.format === "pdf", r); ok("a report is written by a brain", !L({ request: "ఈ ఎక్సెల్ చూసి కలెక్టర్ గారికి రిపోర్ట్ రాయి, చార్ట్ పెట్టు", papers: [{ name: "a", text: reg }] }));
  ok("no table: says so", L({ request: "చార్ట్ చెయ్యి", papers: [{ name: "a", text: "hello" }] }).error && L({ request: "చార్ట్ చెయ్యి" }).error); ok("a letter that only says 'chart'", !L({ request: "ఆఫీసులో రిజర్వేషన్ చార్ట్ అతికించమని మెమో రాయి" }));
  r = L({ draft: false, body: { content: doc, title: "t", format: "docx" }, change: "చార్ట్ పెట్టు" }); ok("a chart added by a change", r && C.has(r.content) && r.format === "docx", r); ok("their own Word file", L({ draft: false, body: { content: { blocks: [], inplace: "x" } }, change: "చార్ట్ పెట్టు" }).error); ok("another change", !L({ draft: false, body: { content: doc }, change: "తేదీ 12-11-2026 అని మార్చు" }));
  r = M.after({ draft: true, te: true, request: "రిపోర్ట్ రాయి, చార్ట్ కూడా పెట్టు", content: { blocks: [{ p: "x" }, { sign: "s" }] }, papers: [{ name: "a", text: reg }] }); ok("the paper's table goes in before the signature", r.content.blocks[1].table && r.content.blocks[2].chart && r.content.blocks[3].sign, r);
  r = M.after({ draft: false, te: true, change: "తేదీ మార్చు", before: put.content, content: doc }); ok("a change keeps the chart", C.has(r.content));

  r = M.after({ draft: true, te: true, request: "రిపోర్ట్ రాయి, బార్ చార్ట్ పెట్టు", content: { blocks: [{ table: C.grids(reg)[0] }, { p: "చార్ట్:\nఅ : [█████  ] 5\nఆ : [███] 3" }, { p: "██████" }, { sign: "s" }] } }); ok("a chart typed with blocks is taken out, the real one put in", r.content.blocks.length === 4 && r.content.blocks[1].chart && r.content.blocks[2].p === "చార్ట్:" && !/█/.test(JSON.stringify(r.content)), r);

  // ---- the pet
  let asked = 0; const brain = j => async () => { asked++; return { text: JSON.stringify(j) }; }, pet = (q, o = {}) => M.pet(Object.assign({ q, messages: (o.before || []).concat([{ role: "user", content: q }]), te: true, last: null, canCall: true, call: brain({ labels: [] }) }, o));
  r = await pet("అద్దె 5000, పాలు 1800, కరెంట్ 1450 బార్ చార్ట్ చెయ్యి"); ok("the pet, with no brain", r && r.file && r.file.format === "png" && asked === 0 && /అద్దె/.test(r.reply), r); const last = r.file;
  r = await pet("పై చార్ట్ లా మార్చు", { last }); ok("then as a pie", r && C.all(r.file.content)[0].type === "pie", r); r = await pet("దీన్ని ఫోటోగా ఇవ్వు", { last }); ok("as a picture", r && r.file.format === "png", r);
  ok("not about a chart", !(await pet("ఎలా ఉన్నావు", { last })) && !(await pet("దీన్ని Excel చెయ్యి", { last })) && !(await pet("నీటి పొదుపు మీద PPT చెయ్యి")));
  r = await pet("చార్ట్ చెయ్యి"); ok("asks for the numbers", r && !r.file && /ఏ అంకెలతో/.test(r.reply), r); r = await pet("అద్దె 5000, పాలు 1800", { before: [{ role: "user", content: "పై చార్ట్ చెయ్యి" }, { role: "assistant", content: r.reply }] }); ok("and then makes it", r && r.file && C.all(r.file.content)[0].type === "pie", r);
  const long = "మా ఊరిలో మొదటి వార్డులో 120 ఇళ్ళు ఉంటే రెండో వార్డులో 85 ఇళ్ళు ఉన్నాయి, దీనికి బార్ చార్ట్ చెయ్యి";
  r = await pet(long, { call: brain({ title: "ఇళ్ళు", labels: ["వార్డు 1", "వార్డు 2"], series: [{ name: "ఇళ్ళు", values: [120, 85] }] }) }); ok("a long sentence, read by a brain", r && r.file && JSON.stringify(C.all(r.file.content)[0].series[0].values) === "[120,85]", r);
  r = await pet(long, { call: brain({ title: "ఇళ్ళు", labels: ["వార్డు 1", "వార్డు 2"], series: [{ name: "ఇళ్ళు", values: [120, 95] }] }) }); ok("a number nobody said is never drawn", !r || !r.file, r);
  r = await pet("బంగారం ధర చార్ట్ చెయ్యి"); ok("no numbers: no chart", r && !r.file, r); r = await pet("make a bar chart: rent 5000, food 3000", { te: false }); ok("English", r && r.file && /Here is your/.test(r.reply), r);
  r = await pet("వీటికి చార్ట్ చెయ్యి", { before: [{ role: "assistant", content: "ఇదిగో:\n| పంట | ఎకరాలు |\n|---|---|\n| వరి | 40 |\n| పత్తి | 25 |" }] }); ok("a table in the talk", r && r.file, r);
  r = await pet("చార్ట్ పెట్టు", { last: { title: "t", content: { sheets: [{ columns: ["a", "b"], rows: [["x", 5], ["y", 6]] }] } } }); ok("put in the last Excel file", r && r.file.format === "xlsx" && C.has(r.file.content), r);

  // ---- the files
  let browser = true; try { execFileSync(process.env.PYTHON || "python3", ["-c", "import playwright"], { stdio: "ignore" }); } catch (e) { browser = false; }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ct-")), files = F({ DATA_DIR: dir }), log = console.log, read = f => fs.readFileSync(path.join(dir, decodeURIComponent(f.path))); console.log = () => { };
  const book = C.book(C.grids(reg)[0], { title: "అర్జీలు", ask: "చార్ట్" }), x = await JSZip.loadAsync(read(await files.create({ title: "t", format: "xlsx", content: book }))), cx = await x.file("xl/charts/chart1.xml").async("string"), reg2 = await JSZip.loadAsync(read(await files.create({ title: "t", format: "xlsx", content: C.book(people, { title: "R", ask: "status wise" }) }))), p = await JSZip.loadAsync(read(await files.create({ title: "t", format: "pptx", content: book })));
  ok("a real Excel chart on the list's own cells", cx.includes("'అర్జీలు'!$C$4:$C$6") && cx.includes("'అర్జీలు'!$B$4:$B$6") && /<drawing r:id/.test(await x.file("xl/worksheets/sheet1.xml").async("string")) && (await x.file("[Content_Types].xml").async("string")).includes("/xl/charts/chart1.xml"), cx.match(/<c:f>[^<]*/g));
  ok("counts on a sheet of their own", (await reg2.file("xl/charts/chart1.xml").async("string")).includes("'Chart'!$B$2:$B$3")); ok("a real PowerPoint chart", Object.keys(p.files).some(f => /^ppt\/charts\/chart\d+\.xml$/.test(f)));
  if (browser) { const png = read(await files.create({ title: "t", format: "png", content: book })), d = await JSZip.loadAsync(read(await files.create({ title: "t", format: "docx", content: book }))), f = await files.create({ title: "t", format: "pdf", content: put.content }); ok("a picture", png.slice(1, 4).toString() === "PNG" && png.readUInt32BE(16) === 1800); ok("in Word", Object.keys(d.files).some(k => /^word\/media\/.*png$/.test(k))); ok("in a PDF", f.format === "pdf" && !f.failed, f); }
  console.log = log; if (!browser) console.log("(no browser here: the pictures were not made)");
  const e = console.error; console.error = () => { }; console.log = () => { }; const real = P.picture; P.picture = () => Promise.reject(new Error("x")); const g1 = await files.create({ title: "t", format: "png", content: book }), g2 = await files.create({ title: "t", format: "docx", content: put.content }); P.picture = real; console.error = e; console.log = log;
  ok("no picture maker: the Excel file is given, and it is told", g1.format === "xlsx" && g1.failed === "png" && g2.format === "docx" && g2.failed === "chart", [g1, g2]);
  fs.rmSync(dir, { recursive: true, force: true }); console.log(`${n - bad}/${n} right`); process.exit(bad ? 1 : 0);
})();
