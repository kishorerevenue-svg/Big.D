// ✏️ The Word file editor's own test: node server/docxedit.test.js (needs the server's node_modules)
const D = require("./docxedit.js"), docx = require("docx"), JSZip = require("jszip"), W = require("./inplace.js").wants;
let bad = 0, n = 0; const ok = (name, v, got) => { n++; if (!v) { bad++; console.log("❌", name, got === undefined ? "" : JSON.stringify(got).slice(0, 400)); } };
const R = (text, o = {}) => new docx.TextRun({ text, ...o }), P = (...c) => new docx.Paragraph({ children: c });
const cell = t => new docx.TableCell({ children: [new docx.Paragraph(t)] });
// hand-written XML for what Word itself writes: a text box kept twice, a tracked deletion, a field, a section break, an empty paragraph, a nested table
const RAW = `<w:p><w:r><mc:AlternateContent><mc:Choice Requires="wps"><w:drawing><w:txbxContent><w:p><w:r><w:t>Box 24/2</w:t></w:r></w:p></w:txbxContent></w:drawing></mc:Choice><mc:Fallback><w:pict><w:txbxContent><w:p><w:r><w:t>Box 24/2</w:t></w:r></w:p></w:txbxContent></w:pict></mc:Fallback></mc:AlternateContent></w:r><w:r><w:t xml:space="preserve">Beside the box 24/</w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>2</w:t></w:r></w:p>` +
  `<w:p><w:r><w:t>Kept</w:t></w:r><w:del w:id="9" w:author="a"><w:r><w:delText>OLD 24/2</w:delText></w:r></w:del><w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText>PAGE 24/2</w:instrText></w:r><w:r><w:t xml:space="preserve"> &amp; done &lt;ok&gt;</w:t></w:r></w:p><w:p/>` +
  `<w:p><w:pPr><w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr></w:pPr><w:r><w:t>Last of part one</w:t></w:r></w:p>` +
  `<w:tbl><w:tblPr/><w:tblGrid><w:gridCol/></w:tblGrid><w:tr><w:tc><w:p><w:r><w:t>outer</w:t></w:r></w:p><w:tbl><w:tblPr/><w:tr><w:tc><w:p><w:r><w:t>inner 24/2</w:t></w:r></w:p></w:tc></w:tr></w:tbl><w:p/></w:tc></w:tr></w:tbl>`;
(async () => {
  const d = new docx.Document({ sections: [{ headers: { default: new docx.Header({ children: [new docx.Paragraph("O/o Tahsildar, Gajuwaka")] }) }, children: [
    P(R("Sub: ", { bold: true }), R("Land in Sy.No. "), R("24/", { italics: true }), R("2", { italics: true }), R(" – reg.")), P(R("గాజువాకలో 24/2 మరియు 24/21. గాజువాకేతర.")),
    new docx.Table({ rows: [["Sl", "Extent"], ["1", "Ac.1.10"], ["Total", "Ac.1.10"]].map(r => new docx.TableRow({ children: r.map(cell) })) }), P(R("End")) ] }] });
  let buf = await docx.Packer.toBuffer(d);
  const z = await JSZip.loadAsync(buf); let x = await z.file("word/document.xml").async("string"); x = x.replace(/(<w:sectPr)(?![\s\S]*<w:sectPr)/, RAW + "$1"); z.file("word/document.xml", x); buf = await z.generateAsync({ type: "nodebuffer" });
  const xmlOf = async b => (await JSZip.loadAsync(b)).file("word/document.xml").async("string"), v = await D.read(buf), at = s => v.all.find(q => q.text.includes(s)).n;
  ok("reads once, not the old-version copy", v.all.filter(q => q.text === "Box 24/2").length === 1, v.all);
  const sw = D.swaps("ఈ ఫైల్‌లో 24/2 ని 24/7 గా మార్చు. గాజువాక బదులు పెందుర్తి పెట్టు", v.all); ok("swaps", JSON.stringify(sw) === '[["24/2","24/7"],["గాజువాక","పెందుర్తి"]]', sw);
  let r = await D.apply(buf, D.swapOps(sw, v.all)), y = await xmlOf(r.buf), t = (await D.read(r.buf)).all.map(q => q.text).join("\n");
  ok("all places", (t.match(/24\/7/g) || []).length === 5 && !/24\/2(?!1)/.test(t), t); ok("24/21 stays", t.includes("24/21")); ok("other Telugu word stays", t.includes("గాజువాకేతర") && t.includes("పెందుర్తిలో"), t);
  ok("both copies of the box", (y.match(/Box 24\/7/g) || []).length === 2); ok("deleted text and field untouched", y.includes("OLD 24/2") && y.includes("PAGE 24/2")); ok("bold 2 → bold 7", /<w:b\/><\/w:rPr><w:t[^>]*>7</.test(y), y.slice(-3000));
  r = await D.apply(buf, [{ n: at("Kept"), text: "Kept & finished <ok>\nnew line" }, { rowAfter: v.all.find(q => q.text === "1").n, cells: ["2", "Ac.0.90"] }, { n: v.all.filter(q => q.text === "Ac.1.10")[1].n, text: "Ac.2.00" }, { after: at("End"), text: "One more" }, { after: at("End"), text: "And more" }, { remove: at("Last of part") }, { remove: at("inner") }, { n: v.all.find(q => !q.text).n, text: "filled" }, { n: 9999, text: "x" }, { n: 1 }]);
  y = await xmlOf(r.buf); t = (await D.read(r.buf)).all.map(q => q.text).join("\n");
  ok("row and total", t.includes("2\nAc.0.90\nTotal\nAc.2.00"), t); ok("order of added", t.includes("End\nOne more\nAnd more"), t); ok("section break kept", (y.match(/<w:sectPr/g) || []).length === (x.match(/<w:sectPr/g) || []).length && !t.includes("Last of part")); ok("cell never empty", !/<w:tcPr[^>]*\/?>\s*<\/w:tc>/.test(y)); ok("escaped", y.includes("&amp; finished") && t.includes("<ok>\nnew line"), t); ok("empty filled", t.includes("filled")); ok("wrong numbers skipped", r.skipped === 2, r.skipped);
  ok("nothing to do = same file", (await D.apply(buf, [{ n: at("End"), text: "End" }])).buf === buf);
  let e = null; try { await D.read(Buffer.from("not a zip")); } catch (z) { e = z; } ok("bad file is told kindly", e && e.user);
  for (const [q, w] of [["ఈ ఫైల్‌లో తప్పులు సరిచేయి", 1], ["మన పెందుర్తిది కూడా సేమ్ ఆ ఫార్మాట్లో రెడీ చెయ్యు", 1], ["దీన్ని ఇంగ్లీష్‌లోకి అనువాదం చేయి", 1], ["3వ పాయింట్ తీసేయి", 1], ["ఈ లెటర్‌లో తేదీ మార్చి ఇవ్వు", 1], ["ఈ లెటర్‌కి రిప్లై రాయి", 0], ["దీని సారాంశం చెప్పు", 0], ["write a letter to tahsildar to correct name in adangal", 0], ["RDO కి రిపోర్ట్ తయారు చేయి", 0], ["same format lo reply rayi", 0]]) ok("wants: " + q, W(q) === !!w);
  console.log(`${n - bad}/${n} right`); process.exitCode = bad ? 1 : 0;
})();
