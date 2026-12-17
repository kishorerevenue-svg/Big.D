// 🧮 The calculator's own exam: node server/calc.test.js — every line is worked out by hand. Add a line for each new mistake.
const C = require("./calc.js");
const NOW = Date.parse("2026-12-17T06:00:00Z");
// [question, what a direct answer must contain] · null = the calculator must NOT answer by itself
const T = [
  ["What is 17 × 23? Give only the number.", "391"], ["17*23", "391"], ["1250 + 340 - 90 ఎంత", "1,500"], ["(12+8)/4 = ?", "5"], ["10/4 entha", "2.5"], ["100 divided by 3", "about 33.3333"], ["5/0 ఎంత", "సున్నాతో"],
  ["0.1 + 0.2", "= 0.3"], ["రెండు లక్షల యాభై వేలు + 5000 ఎంత", "2,55,000"], ["120, 340, 560 కలిపితే ఎంత", "1,020"], ["ఇరవై ఐదు ఇంటు నాలుగు ఎంత", "100"],
  ["18% of 2500", "450"], ["2500 లో 18 శాతం ఎంత", "450"], ["39895 లో 14975 ఎంత శాతం", "37.54%"], ["14975 is what percent of 39,895", "37.54%"], ["₹1200 ki 10% discount", "₹1,080"], ["5000 + 18% GST", "5,900"],
  ["Simple interest on Rs 10,000 at 10% per year for 2 years? Give only the amount.", "₹2,000"], ["లక్ష రూపాయలకు 2 రూపాయల వడ్డీ 6 నెలలకు ఎంత", "₹12,000"], ["50 వేలకు 12 శాతం వడ్డీ 3 సంవత్సరాలకు ఎంత", "₹18,000"],
  ["compound interest on 10000 at 10% for 2 years", "₹2,100"], ["emi for 500000 at 9% for 60 months", "₹10,379"], ["1 lakh ki 2 rupayala vaddi 1 year ki entha", "₹24,000"],
  ["2 ఎకరాల 35 సెంట్లు ఎన్ని గజాలు", "11,374 చదరపు గజాలు"], ["5 cents enni gajalu", "242"], ["1 acre to sq yards", "4,840"], ["2.5 acres in hectares", "1.0117"], ["Ac.4.40 cents ఎన్ని గజాలు", "21,296"], ["అర ఎకరం ఎన్ని సెంట్లు", "50 సెంట్లు"],
  ["10 గుంటలు ఎన్ని సెంట్లు", "25 సెంట్లు"], ["200 square yards enni cents", "4.1322"], ["ఎకరన్నర ఎన్ని సెంట్లు", "150"],
  ["Ac.1.20 + Ac.0.85 + Ac.2.15 మొత్తం ఎంత", "Ac.4.20"], ["1 ఎకరం 20 సెంట్లు, 85 సెంట్లు కలిపితే ఎంత", "2 ఎకరాల 5 సెంట్లు"], ["5 ఎకరాలు - 1 ఎకరం 35 సెంట్లు ఎంత", "3 ఎకరాల 65"], ["Ac.1-05 + Ac.2-10 total", "Ac.3.15"],
  ["గజం 12000 చొప్పున 5 సెంట్లు ధర ఎంత", "₹29,04,000"], ["ఎకరం 50 లక్షలు అయితే 35 సెంట్లు ఎంత", "₹17,50,000"], ["30 x 40 feet plot", "133.33"], ["30 x 40 అడుగుల స్థలం ఎన్ని గజాలు", "133.33"],
  ["ఒక గంటకు 60 నిమిషాలు. 3 గంటలకు ఎన్ని నిమిషాలు? సంఖ్య మాత్రమే చెప్పు.", "180"], ["01-12-2026 నుంచి 17-12-2026 వరకు ఎన్ని రోజులు", "16 రోజులు"], ["If today is Monday, what day is it after 10 days?", "Thursday"], ["60 రోజుల తర్వాత ఏ తేదీ", "15-02-2027, సోమవారం"],
  ["average of 10, 20, 40", "23.33"],
  ["ఎకరం అంటే ఎన్ని సెంట్లు", "100 సెంట్లు"], ["how many cents in an acre", "100 cents"], ["సెంటుకి ఎన్ని గజాలు", "48.4"], ["5 ఎకరాలు నలుగురికి సమానంగా పంచితే ఎంత", "1 ఎకరం 25 సెంట్లు"], ["1 acre 20 cents enni gajalu", "5,808"],
  ["నెలకి 2% వడ్డీ 50000 కి 10 నెలలు ఎంత", "₹10,000"], ["10 lakhs home loan emi 8.5% 20 years", "₹8,678"], ["5 ఎకరాలలో 2 ఎకరాల 30 సెంట్లు అమ్మితే ఎంత మిగులుతుంది", "2 ఎకరాల 70"], ["100 రోజుల క్రితం ఏ తేదీ", "08-09-2026, మంగళవారం"],
  ["If today is Monday, what day of the week is it after 10 days? One word.", "Thursday"],
  // never by itself
  ["what is 24x7", null], ["బీపీ 140/90 ఎంత ఉండాలి", null], ["39895-14975", null], ["score 250/5 (48 overs)", null], ["CRPC section 145/2", null],
  ["Sy.No. 24/2 వివరాలు చెప్పు", null], ["24/2", null], ["సర్వే నంబర్ 269/2 లో ఎంత భూమి ఉంది", null], ["9848022338", null], ["call 98480 22338", null], ["set alarm for 5 am", null], ["remind me after 3 hours", null], ["10-12 మంది వస్తారు", null],
  ["add 2 kg rice and 3 kg dal to my list", null], ["గోల్డ్ రేటు ఎంత", null], ["హాయ్", null], ["5 నిమిషాలు టైమర్ పెట్టు", null], ["రవి దగ్గర 5 మామిడి పళ్ళు ఉన్నాయి 2 ఇచ్చాడు ఎన్ని మిగిలాయి", null], ["what is the population of 2 states", null], ["WP No. 8003/2017 ఏమిటి", null],
  ["నాకు 2 ఎకరాలు ఉంది రైతు భరోసా వస్తుందా", null], ["G.O.Ms.No.72 ఏమిటి", null], ["లక్ష రూపాయలకు వడ్డీ ఎంత", null], ["what is 5G", null], ["1 cent land price in pendurthi", null], ["iphone 17 price", null], ["2 + 2 అంటే ఏమిటి అని పిల్లలకు ఎలా నేర్పాలి", null], ["today gold 22 carat 1 gram entha", null],
];
let bad = 0;
for (const [q, want] of T) { const r = C.direct(q, "auto", NOW), got = r ? r.reply : null; const ok = want === null ? got === null : !!got && got.includes(want); if (!ok) { bad++; console.log("❌", q, "\n   want:", want, "\n   got: ", got); } }
const P = C.tableProblems({ blocks: [{ table: [["Sl", "Sy.No.", "Extent"], ["1", "24/1", "Ac.1-05"], ["2", "24/2", "2.10"], ["", "Total", "Ac.3.20"]] }, { table: [["Village", "Pages"], ["A", "1,200"], ["B", "800"], ["Total", "2,000"]] }] });
if (P.length !== 1 || !P[0].includes("3.15")) { bad++; console.log("❌ table", P); }
console.log(`${T.length + 1 - bad}/${T.length + 1} right`); process.exitCode = bad ? 1 : 0;
