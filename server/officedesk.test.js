// 🗂 The office desk's own exam: node server/officedesk.test.js (no AI, no internet). Add a line for each new mistake.
const os = require("os"), fs = require("fs"), path = require("path");
const D = require("./officedesk.js");
const AT = Date.UTC(2026, 11, 31, 5, 0);   // 31 Dec 2026, 10:30 India time
// [message, is an instruction?, kind, deadline "YYYY-MM-DDTHH:MM" India time or ""]
const T = [
  ["అందరు తహసీల్దార్లు ఈరోజు సాయంత్రం 5 గంటల లోపు మీసేవ పెండింగ్ వివరాలు జతపరచిన ప్రొఫార్మాలో పంపండి", true, "report", "2026-12-31T17:00"],
  ["All Tahsildars are requested to attend VC tomorrow at 11 AM without fail", true, "meeting", "2027-01-01T11:00"],
  ["Please submit the land acquisition compliance report by 02-01-2027", true, "report", "2027-01-02T23:59"],
  ["VRO లు అందరూ రేపు ఉదయం 10 గంటలకు ఆఫీస్ కి రావాలి", true, "work", "2027-01-01T10:00"],
  ["Most urgent: Dharani pending applications to be cleared within 2 hours", true, "work", "2026-12-31T12:30"],
  ["కలెక్టర్ గారు సమావేశం 3 PM కి ఉంది అందరు హాజరు కావాలి", true, "meeting", "2026-12-31T15:00"],
  ["Good morning sir 🙏", false], ["Happy New Year to all", false], ["ok sir", false], ["పంపాను సార్", false],
  ["Today's weather is nice", false], ["Fwd: పుట్టినరోజు శుభాకాంక్షలు సార్", false],
];
let bad = 0;
for (const [m, yes, kind, due] of T) {
  const j = D.judge(m, AT), got = j.score >= 3;
  const d = j.due ? new Date(j.due.at + 5.5 * 3600e3).toISOString().slice(0, 16) : "";
  const ok = got === yes && (!yes || (j.kind === kind && d === due));
  if (!ok) { bad++; console.log("✗", m, "→", j.score, j.kind, d); }
}
// the desk itself: a message, the same one again, a forward into a second group, done
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "desk-"));
const desk = D({ DATA_DIR: dir, h: {} });
const id = "t1";
desk.setGroups(id, { groups: [{ name: "RDO Office", kind: "higher" }, { name: "Mandal VROs", kind: "vro" }] });
const t = desk.take(id, { chat: "RDO Office", sender: "RDO", text: T[0][0], at: Date.now() });
if (!t) { bad++; console.log("✗ no task made"); }
if (desk.take(id, { chat: "RDO Office", sender: "RDO", text: T[0][0], at: Date.now() }) !== null) { bad++; console.log("✗ the same notification made a second task"); }
desk.take(id, { chat: "Mandal VROs", sender: "Tahsildar", text: T[0][0], at: Date.now() });
const nb = desk.notebook(id);
if (nb.open !== 1) { bad++; console.log("✗ open should be 1, is", nb.open); }
desk.setPend(id, { name: "మీసేవ", count: 14 });
desk.setTask(id, { id: t.id, status: "done" });
if (desk.notebook(id).open !== 0 || !/మీసేవ 14/.test(desk.notebook(id).say)) { bad++; console.log("✗ notebook", desk.notebook(id).say); }
// 📣 the VROs: asked, two answer "sent", one is still waiting
for (const [who, txt] of [["VRO Ramu", "సార్ ఈరోజు ఆఫీస్ కి వస్తాను"], ["VRO Sita", "ok sir noted"], ["VRO Babu", "ఈ వారం రిపోర్ట్ సిద్ధం"]]) desk.take(id, { chat: "Mandal VROs", sender: who, text: txt, at: Date.now() });
const t2 = desk.addTask(id, { text: "రేపు సాయంత్రం 5 గంటలలోపు పంటల నష్టం వివరాలు పంపండి" });
const dr = desk.askDraft(id, { id: t2.id });
if (dr.chat !== "Mandal VROs" || !/రేపు సాయంత్రం 5 గంటల/.test(dr.text)) { bad++; console.log("✗ draft", dr); }
desk.asked(id, { id: t2.id, chat: "Mandal VROs", text: dr.text });
desk.take(id, { chat: "Mandal VROs", sender: "VRO Ramu", text: "పంపాను సార్", at: Date.now() + 1000 });
desk.take(id, { chat: "Mandal VROs", sender: "VRO Sita", text: "📄 crop loss.xlsx", at: Date.now() + 2000 });
const w = (desk.notebook(id).soon.find(x => x.id === t2.id) || {}).waiting || [];
if (w.join() !== "VRO Babu" && !(w.length === 2 && w.includes("VRO Babu"))) { bad++; console.log("✗ waiting", w); }
const rem = desk.askDraft(id, { id: t2.id, remind: true });
if (!/VRO Babu/.test(rem.text) || /VRO Ramu/.test(rem.text)) { bad++; console.log("✗ reminder", rem.text); }
// 🔗 linking (1 Jan): a reminder in other words joins the task, makes it urgent, moves the deadline; an unrelated order is new
const L = "L1";
desk.setGroups(L, { groups: [{ name: "Collector Office", kind: "higher" }, { name: "RDO Office", kind: "higher" }] });
const a1 = desk.take(L, { chat: "Collector Office", sender: "JC", text: "All Tahsildars shall submit the crop loss enumeration report in the prescribed proforma by 05-01-2027", at: Date.now() });
const a2 = desk.take(L, { chat: "RDO Office", sender: "RDO", text: "Reminder: crop loss enumeration report still not received from Pendurthi. Send today itself", at: Date.now() + 1000 });
if (!a1 || !a2 || a2.id !== a1.id) { bad++; console.log("✗ reminder not joined", a1 && a1.id, a2 && a2.id); }
else { if (!a2.urgent || a2.reminded !== 1 || a2.chats.length !== 2) { bad++; console.log("✗ reminder effects", a2.urgent, a2.reminded, a2.chats); } }
const a3 = desk.take(L, { chat: "Collector Office", sender: "JC", text: "All Tahsildars attend the VC on Dharani pendency tomorrow at 11 AM", at: Date.now() + 2000 });
if (!a3 || a3.id === a1.id) { bad++; console.log("✗ a new order was joined to the old one"); }
const nbL = desk.notebook(L);
const r1 = (nbL.today_.concat(nbL.soon, nbL.late, nbL.nodate).find(x => x.id === a1.id) || {}).reply;
if (!r1 || r1.chat !== "Collector Office" || !/క్షమించండి/.test(r1.text) || !r1.must) { bad++; console.log("✗ reply", r1); }
if (nbL.mustReply < 1 || !/జవాబు ఇవ్వాల్సినవి/.test(nbL.say)) { bad++; console.log("✗ mustReply", nbL.mustReply, nbL.say); }
desk.take(L, { chat: "Collector Office", sender: "DRO", text: "Tahsildars may note the revised ration card verification schedule", at: Date.now() + 3000 });
if (!desk.notebook(L).maybe.length) { bad++; console.log("✗ maybe list empty"); }
const ans = desk.answer(L, "crop loss report ఏమైంది?");
if (!/crop loss/i.test(ans) || !/Collector Office/.test(ans)) { bad++; console.log("✗ pet answer", ans); }
if (desk.answer(L, "ఈరోజు వాతావరణం ఎలా ఉంది") !== "") { bad++; console.log("✗ pet answered a non-office question"); }
const hl = desk.health(L); if (hl.found !== 2 || hl.linked !== 1 || hl.reminders !== 1) { bad++; console.log("✗ health", hl); }
// 📊 Excel: open, say, save; the remark lands in the file and nothing else moves
(async () => {
  const ExcelJS = require("exceljs"); const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet("S");
  ws.mergeCells("A1:D1"); ws.getCell("A1").value = "Title $& <x>"; ws.addRow(["S.No", "Mandal", "Pending", "Remarks"]).font = { bold: true };
  for (let i = 1; i <= 5; i++) ws.addRow([i, "M" + i, i * 2, ""]);
  const data = Buffer.from(await wb.xlsx.writeBuffer()).toString("base64");
  const o = await desk.xlsxOpen(id, { name: "pend.xlsx", data, task: t2.id });
  if (o.colName !== "D" || o.rows.length !== 5) { bad++; console.log("✗ xlsx open", o.colName, o.rows.length); }
  const s1 = await desk.xlsxSay(id, { fid: o.fid, sheet: o.sheet, text: "1, 2 చేస్తాం. 4 చేయలేం - స్టే ఉంది. మిగతావి పూర్తైంది" });
  const sv = await desk.xlsxSave(id, { fid: o.fid, sheet: o.sheet, col: o.col, remarks: s1.remarks });
  const wb2 = new ExcelJS.Workbook(); await wb2.xlsx.load(Buffer.from(sv.data, "base64")); const w2 = wb2.getWorksheet("S");
  const got = [3, 4, 5, 6, 7].map(r => w2.getCell("D" + r).value).join("|");
  if (got !== "చేస్తాం|చేస్తాం|పూర్తైంది|చేయలేం - స్టే ఉంది|పూర్తైంది" || w2.getCell("A1").value !== "Title $& <x>" || !w2.getCell("A1").isMerged) { bad++; console.log("✗ xlsx save", got); }
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(bad ? bad + " wrong" : "all " + (T.length + 17) + " right");
  process.exit(bad ? 1 : 0);
})();
