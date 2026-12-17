// 🎬 node server/storycraft.test.js
const fs = require("fs"), os = require("os"), path = require("path"), S = require("./storycraft.js"), I = require("./imagine.js");
let bad = 0, n = 0; const ok = (name, v, got) => { n++; if (!v) { bad++; console.log("❌", name, got === undefined ? "" : JSON.stringify(got).slice(0, 300)); } };
const U = c => ({ role: "user", content: c }), A = c => ({ role: "assistant", content: c }), dir = fs.mkdtempSync(path.join(os.tmpdir(), "story-"));
for (const [q, w] of [["పాపకి నిద్రపోయే కథ చెప్పు", "bedtime"], ["ఒక కామెడీ కథ చెప్పు", "comedy"], ["suspense story cheppu", "thrill"], ["దెయ్యం కథ చెప్పు", "spooky"], ["అమ్మ గురించి ఎమోషనల్ కథ", "tender"], ["ఒక కథ చెప్పు", "any"], ["ఒక హీరో కథ, మాస్ ఎలివేషన్‌తో", "courage"]]) ok("flavour " + q, S.flavour(q)[0] === w, S.flavour(q)[0]);
for (const [q, w] of [["ఇంకా ఫన్‌గా చెప్పు", "fun"], ["excitement add cheyi", "thrill"], ["ఇందులో ఫీలింగ్స్ యాడ్ చేయలేదు", "feeling"], ["బోర్ కొట్టింది", "dull"], ["సినిమాటిక్ లాగా మళ్ళీ చెప్పు", "picture"], ["ఇంకా బాగా చెప్పు", "dull"]]) ok("wish " + q, S.wishes(q).includes(w), S.wishes(q));
for (const q of ["బాగుంది", "ఈరోజు వార్తలు చెప్పు", "thank you", "ఎకరం ఎన్ని సెంట్లు"]) ok("no wish " + q, !S.wishes(q).length, S.wishes(q));
const talk = [U("ఒక పిల్లి పోస్ట్‌మ్యాన్ కథ ఊహించి చెప్పు"), A("మన ఊళ్లో బిల్లు…"), U("ఇందులో ఫన్ యాడ్ చేయలేదు, ఎక్సైట్‌మెంట్ యాడ్ చేయలేదు, ఫీలింగ్స్ కూడా లేవు. క్యారెక్టర్స్ సినిమాటిక్ లాగా ఉండాలి")];
ok("the owner's own words after a story", I.mode(talk) === "free", I.mode(talk));
ok("work talk after a story", I.mode([U("ఒక కథ చెప్పు"), A("…"), U("కలెక్టర్‌కి రిపోర్ట్‌లో తేదీ మార్చి రాయి")]) === "");
const st = S({ dataDir: dir }), r = st.rule(talk, "free"); ok("asks for a whole new version", /IMPROVE THE STORY ABOVE/.test(r) && /way out that closes/.test(r)); ok("rule not too long", r.length < 2900, r.length);
ok("a true story stays true", /ONLY THE TRUTH/.test(st.rule("అల్లూరి జీవిత కథ", "true")) && !/IMPROVE/.test(st.rule("అల్లూరి జీవిత కథ", "true")));
const one = "బిల్లు అనే పిల్లి ఉంది. అది పోస్ట్‌మ్యాన్. ".repeat(8), two = "“ఆగు!” అని బ్రూనో అరిచింది. బిల్లు టోపీ గాలిలో ఎగిరింది. ".repeat(8), parse = t => { try { return Object.assign({ actions: [] }, JSON.parse(t)); } catch (e) { return null; } };
const run = (reply, o = {}) => st.improve(Object.assign({ p: { reply: one, emotion: "happy", actions: [] }, messages: [U("ఒక కథ చెప్పు")], world: "free", lang: "te", parse, until: Date.now() + 30000, call: async () => ({ text: JSON.stringify({ weak: ["fun", "thrill", "nonsense"], reply, emotion: "excited", sound: "wow" }) }) }, o));
(async () => {
  let p = await run(two); ok("the better version is told", p.reply === two && p.emotion === "excited" && p.sound === "wow", p);
  ok("cut-off version refused", (await run(two.slice(0, -3) + " మరియు")).reply === one); ok("English for Telugu refused", (await run("He ran fast. ".repeat(30))).reply === one); ok("a comment refused", (await run("సరే! ఇదిగో మెరుగైన కథ.")).reply === one);
  ok("no time: the first one", (await run(two, { until: Date.now() + 5000 })).reply === one); ok("a brain that fails: the first one", (await run(two, { call: async () => { throw new Error("busy"); } })).reply === one);
  ok("true story never rewritten", (await run(two, { world: "true" })).reply === one); ok("a short chat is left alone", (await run(two, { p: { reply: "సరే!", actions: [] } })).reply === "సరే!");
  ok("a too short story gets the second look", (await run(two, { p: { reply: "ఒక పిల్లి పోస్ట్‌మ్యాన్‌గా పనిచేసేది. అది ఉత్తరాలు సరదాగా విసిరేసేది. ఒకరోజు కుక్కపిల్లకి ఉత్తరం ఇచ్చింది. అది చేపను బహుమతిగా ఇచ్చింది, అందరూ నవ్వారు.", actions: [] } })).reply === two);
  ok("a question back is left alone", (await run(two, { p: { reply: "తప్పకుండా చెప్తాను! నాకు చాలా కథలు వచ్చు. సరదా కథలు, సాహస కథలు, అమ్మమ్మ కథలు కూడా ఉన్నాయి నా దగ్గర. నీకు వీటిలో ఏ కథ కావాలి?", actions: [] } })).reply.endsWith("?"));
  ok("a poem is left alone", (await run(two, { messages: [U("ఒక కవిత రాయి")] })).reply === one);
  ok("learns the weak spots", st.usual().includes("fun") && /USUAL WEAK SPOTS/.test(st.rule("ఒక కథ చెప్పు", "free")), st.report()); ok("keeps no story", !/బిల్లు|బ్రూనో/.test(fs.readFileSync(path.join(dir, "storycraft.json"), "utf8")));
  console.log(`${n - bad}/${n} right`); process.exitCode = bad ? 1 : 0;
})();
