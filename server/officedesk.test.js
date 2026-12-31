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
fs.rmSync(dir, { recursive: true, force: true });
console.log(bad ? bad + " wrong" : "all " + (T.length + 4) + " right");
process.exit(bad ? 1 : 0);
