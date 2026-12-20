// 📄 node server/filewish.test.js — which file do the words ask for?
const { wish, order } = require("./filewish.js");
let n = 0, bad = 0; const is = (q, f, only) => { n++; const w = wish(q); if (w.format !== f || (only !== undefined && w.only !== only)) { bad++; console.log("❌", q, "→", JSON.stringify(w), "should be", f || "(none)", only); } };
// only the kind of file
for (const [q, f] of [["దీన్ని PDF చెయ్యి", "pdf"], ["దాన్ని PDF గా మార్చు", "pdf"], ["PDF కావాలి", "pdf"], ["పీడీఎఫ్ ఇవ్వు", "pdf"], ["ఈ లెటర్‌ని PDF లో ఇవ్వండి", "pdf"], ["pdf ga ivvu", "pdf"], ["dinni pdf cheyyi", "pdf"], ["naku pdf kavali", "pdf"],
  ["make it a PDF", "pdf"], ["Convert this to pdf please", "pdf"], ["PDF", "pdf"], ["give me the pdf version", "pdf"], ["ఈ వర్డ్ ఫైల్‌ని PDF చెయ్యి", "pdf"], ["word file ni pdf ga marchu", "pdf"], ["PDF ని Word గా మార్చు", "docx"], ["వర్డ్ ఫైల్ ఇవ్వు", "docx"],
  ["దీన్ని PPT చెయ్యి", "pptx"], ["పవర్ పాయింట్ గా మార్చు", "pptx"], ["make it a powerpoint", "pptx"], ["ppt ga kavali", "pptx"], ["PDF కాపీ కూడా కావాలి", "pdf"], ["can you convert it to pdf?", "pdf"]]) is(q, f, true);
// the kind of file and more
for (const [q, f] of [["నీటి సంరక్షణ మీద 6 స్లైడ్స్ PPT చెయ్యి", "pptx"], ["భూముల రీసర్వే గురించి పవర్ పాయింట్ ప్రెజెంటేషన్ తయారు చెయ్యి", "pptx"], ["make a presentation on water saving for village meeting", "pptx"], ["Create 5 slides about land resurvey", "pptx"], ["voter awareness meeda ppt cheyyi", "pptx"],
  ["సెలవు కోసం లెటర్ రాసి PDF లో ఇవ్వు", "pdf"], ["ఈ నెల ఖర్చుల లిస్ట్ PDF చేసి ఇవ్వు", "pdf"], ["write a leave letter and give it as pdf", "pdf"], ["prepare a report on the well in pdf format", "pdf"], ["గ్రామ సభ రిపోర్ట్ పీడీఎఫ్ కావాలి రేపటికి", "pdf"], ["ఈ PDF చదివి ఒక PPT తయారు చెయ్యి", "pptx"], ["read this pdf and make 5 slides", "pptx"],
  ["ఖర్చుల లిస్ట్ ఎక్సెల్ ఫైల్ చెయ్యి", "xlsx"]]) is(q, f, false);
// a file they talk about is not a wish
for (const q of ["ఈ PDF చదివి చెప్పు", "ఈ PDF లో ఏముంది", "reply to this PDF", "read the pdf and write a reply", "PDF ప్రకారం రిపోర్ట్ రాయి", "ఈ ppt చూసి సారాంశం చెప్పు", "ఎలా ఉన్నావు", "say it in one word", "what is the meaning of this word", "sliding door repair complaint letter",
  "the attached pdf says 24/2, write a memo", "RDO గారు పంపిన PDF కి రిప్లై రాయి", "ee pdf chadivi letter rayi", "బిల్లు ప్రజెంటేషన్ ఆలస్యం గురించి లెటర్", "keep your word"]) is(q, "");
for (const [q, v] of [["PDF ఎలా చెయ్యాలి?", false], ["PPT అంటే ఏమిటి", false], ["how to make a pdf on my phone", false], ["నీటి మీద PPT చెయ్యి", true]]) { n++; if (order(q) !== v) { bad++; console.log("❌ order", q); } }
console.log(`${n - bad}/${n} right`); process.exitCode = bad ? 1 : 0;
