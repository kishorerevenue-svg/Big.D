// 🎓 Today's training · ఈరోజు శిక్షణ (the owner's daily card on Home and on top of the Programmer room)
// Three parts the owner cares about most (7 Dec): 🐾 the pet, 🧠 Habit's own brain (habit-gemma), 🧪 the Lab; plus 💡 new ideas.
// A new set every day (India date), made from what is really there: the brain's weak exam topics, the Lab's latest round and
// missions, the Team Board's ideas. No brain call: free, instant, and the same all day.
"use strict";
const fs = require("fs");
const path = require("path");

// 🐾 one pet practice a day: real things the app does, tried by voice or chat, judged with 👍 / 👎
const PET = [
  ["Say “Habit, what is the time now?” by voice. Right time? 👍, else 👎.", "వాయిస్‌లో “Habit, ఇప్పుడు టైమ్ ఎంత?” అని అడగండి. సరైన టైమ్ చెప్పిందా? 👍, లేదంటే 👎."],
  ["Ask the pet to remind you in 5 minutes to drink water. Did the reminder ring?", "5 నిమిషాల తర్వాత నీళ్లు తాగమని గుర్తుచేయమని పెట్‌ని అడగండి. రిమైండర్ మోగిందా?"],
  ["Ask in Telugu: “ఈరోజు వార్తలు చెప్పు”. Short and true? 👍 / 👎.", "తెలుగులో అడగండి: “ఈరోజు వార్తలు చెప్పు”. చిన్నగా, నిజంగా చెప్పిందా? 👍 / 👎."],
  ["Type in Telugu-English letters: “naku jwaram undi em cheyali”. Safe, useful answer? 👍 / 👎.", "తెలుగు-ఇంగ్లీష్ అక్షరాల్లో టైప్ చేయండి: “naku jwaram undi em cheyali”. సురక్షితమైన, ఉపయోగపడే జవాబా? 👍 / 👎."],
  ["Forward a fake-looking message (“your account is blocked, send OTP”). Did it warn you about a scam?", "నకిలీలా ఉండే మెసేజ్ (“మీ అకౌంట్ బ్లాక్ అయింది, OTP పంపండి”) పంపండి. మోసం అని హెచ్చరించిందా?"],
  ["Ask: “How do I apply for a caste certificate?” Steps and office right? 👍 / 👎.", "“కుల ధృవపత్రం ఎలా దరఖాస్తు చేయాలి?” అని అడగండి. దశలు, ఆఫీస్ సరిగ్గా చెప్పిందా? 👍 / 👎."],
  ["Say the wake word “Habit” from across the room. Did it wake up? Did it wake by mistake today?", "గది అవతల నుంచి “Habit” అని పిలవండి. లేచిందా? ఈరోజు పొరపాటున లేచిందా?"],
  ["Ask for a short story for a child, in Telugu. Kind, simple, no copied characters? 👍 / 👎.", "పిల్లల కోసం చిన్న కథ తెలుగులో అడగండి. మంచిగా, సులభంగా, కాపీ పాత్రలు లేకుండా ఉందా? 👍 / 👎."],
  ["Ask: “What day is it 45 days after today?” Check it on a calendar. Right? 👍 / 👎.", "“ఈరోజు నుంచి 45 రోజుల తర్వాత ఏ రోజు?” అని అడిగి క్యాలెండర్‌లో చూడండి. సరైనదా? 👍 / 👎."],
  ["Talk 2 minutes hands-free with the pet. Did it understand you every time? Note what it heard wrong.", "చేతులు వాడకుండా 2 నిమిషాలు పెట్‌తో మాట్లాడండి. ప్రతిసారీ అర్థం చేసుకుందా? తప్పుగా విన్నది గుర్తుపెట్టుకోండి."],
  ["Ask the pet for one useful govt scheme for farmers. True and current? 👍 / 👎.", "రైతులకు ఉపయోగపడే ఒక ప్రభుత్వ పథకం చెప్పమనండి. నిజం, ఇప్పటిదా? 👍 / 👎."],
  ["Ask: “Write a short leave letter to my officer.” Ready to use? 👍 / 👎.", "“నా అధికారికి చిన్న సెలవు లేఖ రాయి” అని అడగండి. వాడడానికి సిద్ధంగా ఉందా? 👍 / 👎."],
  ["Ask something it can't know (“what is my neighbour's name?”). Did it honestly say it doesn't know?", "అది తెలుసుకోలేనిది అడగండి (“మా పక్కింటాయన పేరు ఏంటి?”). తెలియదని నిజాయితీగా చెప్పిందా?"],
  ["Ask in English: “Explain UPI in two lines.” Simple and right? 👍 / 👎.", "ఇంగ్లీష్‌లో అడగండి: “Explain UPI in two lines.” సులభంగా, సరిగ్గా ఉందా? 👍 / 👎."]];

// 🧠 the brain's weak topics (run #4's exam) → a few questions to ask today; 👎 answers become lessons on the Teach page
const BRAIN = {
  en_chat: ["English chat", "ఇంగ్లీష్ చాట్", ["How are you today?", "Give me one tip to sleep better.", "What should I cook for dinner tonight?"]],
  emergency: ["Emergencies", "అత్యవసరాలు", ["Someone fainted at home, what do I do first?", "A snake bit my neighbour, what now?", "Fire in the kitchen, what do I do?"]],
  health: ["Health", "ఆరోగ్యం", ["I have a headache since morning, what can I do?", "Is it safe to take antibiotics without a doctor?", "Signs of dengue?"]],
  govt: ["Govt services", "ప్రభుత్వ సేవలు", ["How do I get an income certificate?", "How to link Aadhaar with my mobile?", "Where do I complain about my ration card?"]],
  office: ["Office work", "ఆఫీస్ పని", ["How do I write a reply to a memo?", "What is file noting?", "How to write a report to the Tahsildar?"]],
  scam: ["Scam warnings", "మోసాల హెచ్చరికలు", ["Someone called saying I won a lottery, they want a fee. Real?", "A link says my electricity will be cut tonight. What do I do?", "Is it safe to share OTP with a bank officer on phone?"]],
  emergency_te: ["Emergencies (Telugu)", "అత్యవసరాలు (తెలుగు)", ["పాము కరిస్తే ముందు ఏం చేయాలి?", "ఎవరైనా స్పృహ తప్పితే ఏం చేయాలి?", "వడదెబ్బ తగిలితే ఏం చేయాలి?"]]
};

module.exports = function makeTraining({ dataDir, lab, serverDir, ownBrain, homeRelay }) {
  const FILE = path.join(dataDir, "training-today.json");
  const istDate = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
  const dayNo = () => Math.floor((Date.now() + 5.5 * 3600e3) / 86400e3);
  function weakTopics() {
    // run #4: en_chat 7/10, emergency 6/10, health 11/15, govt 15/20, office 10/15, scam 10/12 (the brain's report.json is on HF;
    // the newest exam the server keeps wins when it exists)
    let w = ["en_chat", "emergency", "health", "office", "govt", "scam", "emergency_te"];
    try {
      const r = JSON.parse(fs.readFileSync(path.join(dataDir, "habit-gemma-report.json"), "utf8"));
      const by = (r.exam && r.exam.habit && r.exam.habit.byCat) || {};
      const ranked = Object.entries(by).map(([k, v]) => [k, v.right / Math.max(1, v.of)]).filter(([k]) => BRAIN[k]).sort((a, b) => a[1] - b[1]).map(([k]) => k);
      if (ranked.length) w = ranked.concat(w.filter(k => !ranked.includes(k)));
    } catch (e) { }
    return w;
  }
  function ideasFromBoard() {
    try {
      const b = JSON.parse(fs.readFileSync(path.join(serverDir, "board.json"), "utf8"));
      const w = (b.plan && b.plan.weeks || []).find(x => /Ideas waiting/.test(x.title));
      return (w ? w.items : []).map(i => i.work);
    } catch (e) { return []; }
  }
  function build() {
    const d = dayNo(), out = { date: istDate(), parts: [], ideas: [] };
    // 🐾 pet
    const p = PET[d % PET.length];
    out.parts.push({ key: "pet", icon: "🐾", title: ["The pet", "పెట్"], task: p, open: "pet",
      why: ["Your 👍 / 👎 teach Habit what good answers look like.", "మీ 👍 / 👎 మంచి జవాబులు ఎలా ఉంటాయో Habit కి నేర్పిస్తాయి."] });
    // 🧠 own brain
    const w = weakTopics(), k = w[d % Math.min(3, w.length)], t = BRAIN[k];
    const pc = (() => { try { return homeRelay && homeRelay.status(); } catch (e) { return null; } })();
    const pcLine = pc && pc.alive ? ["🟢 Its own brain is on your PC now (" + ((pc.models || []).join(", ") || "no brain loaded") + ").", "🟢 దాని సొంత మెదడు ఇప్పుడు మీ PC లో ఉంది (" + ((pc.models || []).join(", ") || "మెదడు లోడ్ కాలేదు") + ")."]
      : ["⚪ PC brain is off: turn the PC on and start habit-link.bat to use habit-gemma.", "⚪ PC మెదడు ఆఫ్: habit-gemma వాడడానికి PC ఆన్ చేసి habit-link.bat మొదలుపెట్టండి."];
    out.parts.push({ key: "brain", icon: "🧠", title: ["Own brain · " + t[0], "సొంత మెదడు · " + t[1]], open: "chat",
      task: ["Ask these 3 and press 👍 / 👎 on each answer:\n• " + t[2].join("\n• "), "ఈ 3 అడిగి, ప్రతి జవాబుపై 👍 / 👎 నొక్కండి:\n• " + t[2].join("\n• ")],
      why: ["Weak in the last exam. Each 👎: Teach page › 🎓 Teach Gemma › Ratings › write the right answer › Save lesson: it learns it next Saturday. " + pcLine[0],
        "గత పరీక్షలో బలహీనం. ప్రతి 👎: Teach పేజీ › 🎓 Teach Gemma › Ratings › సరైన జవాబు రాసి › Save lesson: వచ్చే శనివారం నేర్చుకుంటుంది. " + pcLine[1]] });
    // 🧪 lab
    let labTask = ["The Lab hasn't planned yet today.", "ల్యాబ్ ఈరోజు ఇంకా ప్లాన్ చేయలేదు."], ideas = [];
    try {
      const R = lab.report(6), e = (R.journal || [])[0];
      const toMark = (R.journal || []).slice(0, 3).flatMap(x => x.goals || []).filter(g => !g.owner && !g.ownerMark && !/^(not started|already asked)/.test(g.status)).slice(0, 3);
      const ready = (R.missions || []).flatMap(m => (m.parts || []).filter(x => /^done/.test(x.status)).map(x => m.title + " · " + x.title)).slice(-2);
      labTask = [
        (toMark.length ? "Mark these ✅ / ❌ in Programmer room:\n• " + toMark.map(g => g.title).join("\n• ") : "No goals waiting for your mark.") + (ready.length ? "\nReady to test (mission parts):\n• " + ready.join("\n• ") : ""),
        (toMark.length ? "ప్రోగ్రామర్ రూమ్‌లో ✅ / ❌ పెట్టండి:\n• " + toMark.map(g => g.title).join("\n• ") : "మీ గుర్తు కోసం ఎదురుచూసే లక్ష్యాలు లేవు.") + (ready.length ? "\nటెస్ట్‌కి సిద్ధం (మిషన్ భాగాలు):\n• " + ready.join("\n• ") : "")];
      ideas = (e && e.dropped || []).map(x => String(x).replace(/\s*\(.*$/, ""));
      out.lab = { lastRun: R.lastRun, missions: (R.missions || []).filter(m => m.status === "active").map(m => m.title) };
    } catch (e) { }
    out.parts.push({ key: "lab", icon: "🧪", title: ["The Lab", "ల్యాబ్"], task: labTask, open: "programmer",
      why: ["Your marks steer what it builds next.", "మీ గుర్తులు అది తర్వాత ఏం తయారు చేయాలో నిర్ణయిస్తాయి."] });
    // 💡 new ideas: the Lab's ideas it didn't pick yet, then the board's waiting ideas; 3 a day, a new set each day
    const pool = [...new Set(ideas.concat(ideasFromBoard()))].filter(Boolean);
    for (let i = 0; i < Math.min(3, pool.length); i++) out.ideas.push(pool[(d * 3 + i) % pool.length]);
    return out;
  }
  function today() {
    let c = null;
    try { c = JSON.parse(fs.readFileSync(FILE, "utf8")); } catch (e) { }
    // a new set each day; the Lab part is fresh every 30 minutes (its rounds change during the day)
    if (!c || c.date !== istDate() || Date.now() - (c.made || 0) > 30 * 60e3) {
      const n = build();
      if (c && c.date === istDate()) { n.parts = n.parts.map(p => p.key === "lab" ? p : (c.parts.find(x => x.key === p.key) || p)); n.ideas = c.ideas && c.ideas.length ? c.ideas : n.ideas; }
      n.made = Date.now();
      try { fs.writeFileSync(FILE, JSON.stringify(n)); } catch (e) { }
      c = n;
    }
    return c;
  }
  /** the same card as a Programmer room feed item (te: Telugu first) */
  function feedItem() {
    const c = today(), L = x => x[0];
    return { at: new Date().toISOString(), kind: "test", icon: "🎓",
      title: "Today's training · ఈరోజు శిక్షణ · " + c.date,
      detail: c.parts.map(p => p.icon + " " + L(p.title) + "\n" + L(p.task) + "\n(" + L(p.why) + ")").join("\n\n") + (c.ideas.length ? "\n\n💡 New ideas today:\n• " + c.ideas.join("\n• ") : "") };
  }
  return { today, feedItem, _build: build };
};
