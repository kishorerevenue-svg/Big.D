// 🎓 node server/learnmore.test.js — Habit keeps learning when the PC is off (23 Dec): practice with the server's brain,
// people's general questions marked by an open teacher, never Gemini's or Claude's words kept. Made-up data only.
const fs = require("fs"), os = require("os"), path = require("path");
let n = 0, bad = 0; const ok = (name, v, got) => { n++; if (!v) { bad++; console.log("❌", name, got === undefined ? "" : JSON.stringify(got).slice(0, 500)); } };
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "learnmore-"));
const realSetInterval = global.setInterval; global.setInterval = () => ({ unref() {} });   // no timers in the test

(async () => {
  // ---- a fake open teacher
  let teacherScore = 4;
  const learn = { open: { on: () => true, paceOk: () => true, dayLeft: () => 1,
    call: async ({ system, messages }) => {
      const u = messages[0].content;
      if (/strict, fair teacher/.test(system)) return { text: JSON.stringify({ score: teacherScore, why: "missed a step", better: "సరైన జవాబు: ముందు దరఖాస్తు ఇవ్వాలి, తర్వాత రశీదు తీసుకోవాలి." }), model: "fake-open" };
      if (/short, practical question/.test(system)) return { text: "పట్టాదారు పాసుపుస్తకం ఎలా తీసుకోవాలి?", model: "fake-open" };
      return { text: JSON.stringify({ score: 5, better: "The right answer, short.", why: "too short" }), model: "fake-open" };
    } } };

  // ---- pclearn: people's general questions
  const PL = require("./pclearn.js")({ DATA_DIR: dir, learn });
  ok("an open brain's answer is taken", PL.recordReal({ question: "పట్టాదారు పాసుపుస్తకం ఎలా తీసుకోవాలి?", answer: "మీసేవ కేంద్రంలో దరఖాస్తు ఇవ్వండి, ఫీజు కట్టండి.", by: "open" }));
  ok("the same question again is not", !PL.recordReal({ question: "పట్టాదారు పాసుపుస్తకం ఎలా తీసుకోవాలి?", answer: "మీసేవ కేంద్రంలో దరఖాస్తు ఇవ్వండి, ఫీజు కట్టండి.", by: "open" }));
  ok("Claude's answer is never taken", !PL.recordReal({ question: "How do I renew a ration card?", answer: "Go to the village secretariat with your old card and Aadhaar.", by: "smart" }));
  ok("a too-short answer is not", !PL.recordReal({ question: "What is VRO?", answer: "An officer.", by: "open" }));
  ok("a Gemini answer is taken for marking", PL.recordReal({ question: "How do I renew a ration card? Call me on 98765 43210 or test@example.com", answer: "Go to the village secretariat with your old card. Write to help@example.org.", by: "gemini" }));
  const st = () => JSON.parse(fs.readFileSync(path.join(dir, "pc-learn.json"), "utf8"));
  const w = st().waiting;
  ok("phone numbers and e-mails are taken out", w.length === 2 && !/98765|example/.test(JSON.stringify(w)), w);

  teacherScore = 4;
  await PL.markOne(); await PL.markOne();
  let pairs = st().pairs;
  const openPair = pairs.find(p => /పాసుపుస్తకం/.test(p.prompt)), gemPair = pairs.find(p => /ration/.test(p.prompt));
  ok("a weak open answer becomes a pair (better vs ours)", openPair && openPair.rejected && /సరైన జవాబు/.test(openPair.chosen) && openPair.from === "real", openPair);
  ok("a weak Gemini answer: only the teacher's answer is kept", gemPair && !gemPair.rejected && !/secretariat/.test(JSON.stringify(gemPair)) && /సరైన జవాబు/.test(gemPair.chosen), gemPair);

  teacherScore = 9;
  PL.recordReal({ question: "What does a Tahsildar do?", answer: "A Tahsildar heads the mandal revenue office: land records, certificates and relief work.", by: "gemini" });
  PL.recordReal({ question: "What is Adangal?", answer: "Adangal is the village land register that shows who cultivates each survey number.", by: "own" });
  await PL.markOne(); await PL.markOne();
  pairs = st().pairs;
  ok("a good Gemini answer is not kept at all", !pairs.some(p => /Tahsildar/.test(p.prompt)), pairs.map(p => p.prompt));
  ok("a good answer of our own brain is kept as a lesson", pairs.some(p => /Adangal/.test(p.prompt) && /village land register/.test(p.chosen) && !p.rejected));
  ok("the PC's own work still counts as ours", (() => { PL.record({ system: "s", messages: [{ role: "user", content: "a task for the PC" }], text: "the PC's answer, long enough" }); return st().waiting.some(x => !x.by && !x.real); })());
  ok("status says what it learned", /general questions taken for the teacher/.test(PL.status()), PL.status());

  // ---- practice: the server's brain is the student when the PC is off
  let asked = [];
  const ownBrain = { homeReady: async () => false, localReady: async () => true, homeWhy: () => "is off", homeModel: () => "habit-gemma", model: () => "gemma3:1b", busyNow: () => false,
    askPlain: async (q, where) => { asked.push(where); return "మీసేవలో దరఖాస్తు ఇవ్వండి."; } };
  const PR = require("./practice.js")({ DATA_DIR: dir, learn, ownBrain, shelf: null, homeRelay: { alive: () => false, status: () => ({}) }, lists: null });
  const it = await PR.once();
  ok("the server's brain practises when the PC is off", it && it.student === "server" && asked[0] === "here" && it.score === 5 && it.better, it);
  const s1 = PR.stats();
  ok("its marks don't change the PC brain's progress line", s1.today === 0 && s1.toLearn === 1, s1);
  ok("the report shows the server's practice", /On the server \(the PC was away\): today 1/.test(PR.report()), PR.report().slice(0, 300));
  ownBrain.homeReady = async () => true;
  const it2 = await PR.once();
  ok("the PC is the student again when it is back", it2 && it2.student === "pc" && asked[1] === "home" && PR.stats().today === 1, it2);
  ownBrain.homeReady = async () => false; ownBrain.localReady = async () => false;
  const it3 = await PR.once();
  ok("no brain of ours: it waits, plainly", it3 && /no brain of ours is ready/.test(it3.skipped), it3);

  // ---- the PC's bigger brains for a big card
  const PB = require("./pcbig.js")({ homeRelay: { status: () => ({ gpu: "NVIDIA RTX 4090, 24564 MiB" }), alive: () => false, url: "http://127.0.0.1:9" } });
  ok("a 24 GB card gets the 32B brain", PB.wanted() === "qwen3:32b", PB.wanted());
  const PB2 = require("./pcbig.js")({ homeRelay: { status: () => ({ gpu: "NVIDIA GeForce GT 740" }), alive: () => false, url: "http://127.0.0.1:9" } });
  ok("today's GT 740 changes nothing", PB2.wanted() === "", PB2.wanted());

  global.setInterval = realSetInterval;
  fs.rmSync(dir, { recursive: true, force: true });
  console.log(bad ? `❌ ${bad} of ${n} failed` : `✅ all ${n} learning checks passed`);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log("❌ crashed:", e); process.exit(1); });
