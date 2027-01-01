// node ownhands.test.js — phone actions read from the person's own words (no network)
const { read } = require("./ownhands.js");
const inMin = n => { const d = new Date(Date.now() + n * 60e3 + 5.5 * 3600e3); return "alarm " + d.getUTCHours() + ":" + d.getUTCMinutes(); };
const show = a => !a.length ? "" : a[0].type === "alarm" ? "alarm " + a[0].hour + ":" + a[0].minute : a[0].type + " " + (a[0].contact || "");
const CASES = [
  ["set a quick alarm for 30 minutes from now", () => inMin(30)], ["పది నిమిషాల తర్వాత అలారం పెట్టు", () => inMin(10)],
  ["alarm in 1 hour 20 minutes", () => inMin(80)], ["set an alarm for 5:30 am", () => "alarm 5:30"],
  ["సాయంత్రం 5 గంటల 30 నిమిషాలకు అలారం పెట్టు", () => "alarm 17:30"], ["cancel the 6 am alarm", () => ""], ["6 గంటల అలారం ఆపు", () => ""],
  ["అన్నయ్యకు ఫోన్ కనెక్ట్ చెయ్యి", () => "call అన్నయ్య"], ["వైఫైకి ఫోన్ కనెక్ట్ చెయ్యి", () => ""], ["అమ్మకి కాల్ చెయ్యి", () => "call అమ్మ"],
  ["add clean the balcony to my todo list", () => "todo_add "], ["కరెంట్ బిల్ కట్టాలని లిస్ట్‌లో యాడ్ చేయి", () => "todo_add "], ["add buy rice to my list", () => "todo_add "],
  ["ఒక కొత్త అడ్రస్ నా నోట్లలో పెట్టు", () => "note_save "], ["save the plumber number in my notes", () => "note_save "], ["అమ్మకి కాల్ చెయ్యి", () => "call అమ్మ"],
  ["open history page", () => ""], ["open the movie tickets page", () => ""], ["open office page", () => "open_page "], ["open youtube", () => "open_app "], ["open instagram page", () => "open_app "]];
let bad = 0;
for (const [q, want] of CASES) { const w = want(), got = show(read(q)); if (got !== w) { bad++; console.log("✗", q, "→", got || "nothing", "(want " + (w || "nothing") + ")"); } }
console.log(bad ? bad + " wrong" : CASES.length + "/" + CASES.length + " right");
process.exit(bad ? 1 : 0);
