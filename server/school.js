// 🏫 Habit Code School: Habit teaches programming step by step (Telugu and English); Claude (the principal) writes the
// syllabus and the automatic checks here. Each lesson: a short explanation, an example to run, a task, starter code and
// a check (the learner's code runs on their phone in a sandbox; extra lines may be added to call their function; every
// output line must match). "🙋 Ask the teacher": Habit's deep brain looks at the learner's code and gives a hint in
// their language, without giving the whole answer.
// Track 1: JavaScript (runs on the phone, so learners see results at once). Next: HTML/CSS, then Python.

const JS = [
  { id: "js1", title: ["Say hello: console.log", "హలో చెప్పడం: console.log"],
    explain: ["A program is a list of instructions the computer does one by one. console.log(…) shows something on the screen. Text goes inside quotes: \"like this\".",
      "ప్రోగ్రాం అంటే కంప్యూటర్ ఒక్కొక్కటిగా చేసే సూచనల జాబితా. console.log(…) తెరపై ఏదైనా చూపిస్తుంది. మాటలు (టెక్స్ట్) కొటేషన్ గుర్తుల మధ్య రాయాలి: \"ఇలా\"."],
    example: 'console.log("Namaste!");\nconsole.log("I am learning JavaScript");',
    task: ["Print your name on the first line and your town on the second line.", "మొదటి లైన్‌లో మీ పేరు, రెండో లైన్‌లో మీ ఊరి పేరు ప్రింట్ చేయండి."],
    starter: 'console.log("My name");\n',
    check: { add: "", expect: [".+", ".+"], exactLines: true } },
  { id: "js2", title: ["Boxes with names: variables", "పేరున్న పెట్టెలు: వేరియబుల్స్"],
    explain: ["A variable is a box with a name that keeps a value. let name = \"Ravi\"; makes a box called name. Use + to join text and values.",
      "వేరియబుల్ అంటే ఒక విలువను దాచుకునే పేరున్న పెట్టె. let name = \"Ravi\"; అంటే name అనే పెట్టెలో Ravi పెట్టాం. మాటలను, విలువలను + తో కలపవచ్చు."],
    example: 'let name = "Ravi";\nlet age = 20;\nconsole.log(name + " is " + age + " years old");',
    task: ["Make two variables, town and people (a number), and print: Pendurthi has 50000 people (with your own values).", "town, people (సంఖ్య) అనే రెండు వేరియబుల్స్ చేసి ఇలా ప్రింట్ చేయండి: Pendurthi has 50000 people (మీ విలువలతో)."],
    starter: 'let town = "";\nlet people = 0;\n',
    check: { add: "", expect: ["^\\S.* has \\d+ people$"], exactLines: true } },
  { id: "js3", title: ["Maths", "లెక్కలు"],
    explain: ["JavaScript does maths: + add, - subtract, * multiply, / divide. Brackets work like in school: (2 + 3) * 4 is 20.",
      "JavaScript లెక్కలు చేస్తుంది: + కూడిక, - తీసివేత, * గుణకారం, / భాగహారం. బ్రాకెట్లు బడిలోలాగే: (2 + 3) * 4 = 20."],
    example: 'let pens = 3 * 12;\nlet books = 2 * 45;\nconsole.log("Pens: " + pens);\nconsole.log("Books: " + books);',
    task: ["A shop sells rice at 52 rupees a kg. Print the cost of 5 kg of rice plus a 30 rupee bag, as one number.", "బియ్యం కిలో 52 రూపాయలు. 5 కిలోల బియ్యం + 30 రూపాయల సంచి కలిపి మొత్తం ఎంతో ఒక సంఖ్యగా ప్రింట్ చేయండి."],
    starter: 'let rice = 52;\n',
    check: { add: "", expect: ["(^|\\D)290(\\D|$)"], exactLines: true } },
  { id: "js4", title: ["Your own commands: functions", "మీ సొంత ఆదేశాలు: ఫంక్షన్లు"],
    explain: ["A function is a small machine: values go in, an answer comes out with return. function double(n) { return n * 2; } then double(4) gives 8.",
      "ఫంక్షన్ ఒక చిన్న యంత్రం: విలువలు లోపలికి వెళ్తాయి, return తో జవాబు బయటికి వస్తుంది. function double(n) { return n * 2; } అయితే double(4) = 8."],
    example: 'function double(n) {\n  return n * 2;\n}\nconsole.log(double(4));\nconsole.log(double(10));',
    task: ["Write a function greet(name) that returns \"Namaste, \" and the name. greet(\"Ravi\") gives Namaste, Ravi", "greet(name) అనే ఫంక్షన్ రాయండి: \"Namaste, \" తర్వాత పేరు తిరిగి ఇవ్వాలి. greet(\"Ravi\") అంటే Namaste, Ravi"],
    starter: 'function greet(name) {\n  \n}\n',
    check: { add: 'console.log(greet("Ravi"));\nconsole.log(greet("Sita"));', expect: ["^Namaste,? Ravi!?$", "^Namaste,? Sita!?$"], lastLines: true } },
  { id: "js5", title: ["Deciding: if / else", "నిర్ణయం: if / else"],
    explain: ["if (condition) { … } else { … } does one thing or the other. Compare with >= (at least), > , <, === (equal).",
      "if (షరతు) { … } else { … } అంటే షరతు నిజమైతే ఒకటి, లేకపోతే ఇంకొకటి. పోల్చడానికి >= (కనీసం), >, <, === (సమానం)."],
    example: 'function canVote(age) {\n  if (age >= 18) {\n    return "Yes";\n  } else {\n    return "Not yet";\n  }\n}\nconsole.log(canVote(20));\nconsole.log(canVote(15));',
    task: ["Write result(marks): return \"Pass\" when marks are 35 or more, else \"Fail\".", "result(marks) రాయండి: మార్కులు 35 లేదా ఎక్కువ అయితే \"Pass\", లేకపోతే \"Fail\"."],
    starter: 'function result(marks) {\n  \n}\n',
    check: { add: 'console.log(result(72));\nconsole.log(result(35));\nconsole.log(result(20));', expect: ["^Pass$", "^Pass$", "^Fail$"], lastLines: true } },
  { id: "js6", title: ["Repeating: for loops", "మళ్ళీ మళ్ళీ: for లూప్"],
    explain: ["A for loop repeats: for (let i = 1; i <= 10; i++) { … } runs the inside with i = 1, 2, … 10.",
      "for లూప్ పనిని పదే పదే చేస్తుంది: for (let i = 1; i <= 10; i++) { … } లోపలి పనిని i = 1, 2, … 10 తో చేస్తుంది."],
    example: 'for (let i = 1; i <= 3; i++) {\n  console.log("Round " + i);\n}',
    task: ["Print the 7 times table from 7 x 1 = 7 to 7 x 10 = 70 (one line each).", "7వ ఎక్కం ప్రింట్ చేయండి: 7 x 1 = 7 నుండి 7 x 10 = 70 వరకు (ఒక్కో లైన్)."],
    starter: 'for (let i = 1; i <= 10; i++) {\n  \n}\n',
    check: { add: "", expect: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(i => "^7\\s*[x×*X]\\s*" + i + "\\s*=\\s*" + 7 * i + "$"), exactLines: true } },
  { id: "js7", title: ["Lists: arrays", "జాబితాలు: అరేలు"],
    explain: ["An array keeps many values in order: let marks = [40, 75, 90]; marks.length is 3, marks[0] is the first. Loop over it with for (const m of marks) { … }.",
      "అరే అంటే చాలా విలువలను వరుసగా దాచేది: let marks = [40, 75, 90]; marks.length = 3, marks[0] మొదటిది. for (const m of marks) { … } తో ఒక్కొక్కటీ చూడవచ్చు."],
    example: 'let marks = [40, 75, 90];\nfor (const m of marks) {\n  console.log(m);\n}\nconsole.log("How many: " + marks.length);',
    task: ["Write total(list) that returns the sum of all numbers in the list (0 for an empty list).", "total(list) రాయండి: జాబితాలోని సంఖ్యలన్నీ కలిపిన మొత్తం తిరిగి ఇవ్వాలి (ఖాళీ జాబితాకు 0)."],
    starter: 'function total(list) {\n  let sum = 0;\n  \n  return sum;\n}\n',
    check: { add: 'console.log(total([10, 20, 30]));\nconsole.log(total([]));\nconsole.log(total([5]));', expect: ["^60$", "^0$", "^5$"], lastLines: true } },
  { id: "js8", title: ["Working with text: strings", "మాటలతో పని: స్ట్రింగ్స్"],
    explain: ["Text has tools: s.toUpperCase() makes capitals, s.split(\" \") breaks it into words, word[0] is its first letter.",
      "టెక్స్ట్‌కి పనిముట్లు ఉన్నాయి: s.toUpperCase() పెద్ద అక్షరాలు చేస్తుంది, s.split(\" \") పదాలుగా విడదీస్తుంది, word[0] మొదటి అక్షరం."],
    example: 'let s = "habit ai";\nconsole.log(s.toUpperCase());\nlet words = s.split(" ");\nconsole.log(words[0][0]);',
    task: ["Write initials(fullName): \"Ravi Kumar\" gives RK, \"sita devi rao\" gives SDR (capitals).", "initials(fullName) రాయండి: \"Ravi Kumar\" అంటే RK, \"sita devi rao\" అంటే SDR (పెద్ద అక్షరాలు)."],
    starter: 'function initials(fullName) {\n  \n}\n',
    check: { add: 'console.log(initials("Ravi Kumar"));\nconsole.log(initials("sita devi rao"));', expect: ["^RK$", "^SDR$"], lastLines: true, caseSensitive: true } },
  { id: "js9", title: ["Things with details: objects", "వివరాలున్న వస్తువులు: ఆబ్జెక్ట్స్"],
    explain: ["An object keeps details by name: let p = { name: \"Ravi\", town: \"Vizag\" }; then p.name is Ravi.",
      "ఆబ్జెక్ట్ వివరాలను పేర్లతో దాచుతుంది: let p = { name: \"Ravi\", town: \"Vizag\" }; అయితే p.name = Ravi."],
    example: 'let p = { name: "Ravi", town: "Vizag", age: 20 };\nconsole.log(p.name);\nconsole.log(p.town);',
    task: ["Write describe(p): describe({ name: \"Ravi\", town: \"Vizag\" }) gives Ravi lives in Vizag", "describe(p) రాయండి: describe({ name: \"Ravi\", town: \"Vizag\" }) అంటే Ravi lives in Vizag"],
    starter: 'function describe(p) {\n  \n}\n',
    check: { add: 'console.log(describe({ name: "Ravi", town: "Vizag" }));\nconsole.log(describe({ name: "Sita", town: "Pendurthi" }));', expect: ["^Ravi lives in Vizag\\.?$", "^Sita lives in Pendurthi\\.?$"], lastLines: true } },
  { id: "js10", title: ["Mini project: electricity bill", "చిన్న ప్రాజెక్ట్: కరెంట్ బిల్లు"],
    explain: ["Put it all together: a function, if/else and maths. Real bills use slabs: the first units cost less, the rest cost more.",
      "అన్నీ కలిపి: ఫంక్షన్, if/else, లెక్కలు. అసలు బిల్లుల్లో స్లాబులు ఉంటాయి: మొదటి యూనిట్లు తక్కువ ధర, మిగతావి ఎక్కువ ధర."],
    example: 'function slabDemo(units) {\n  if (units <= 50) return units * 1;\n  return 50 * 1 + (units - 50) * 3;\n}\nconsole.log(slabDemo(80));',
    task: ["Write bill(units): the first 100 units cost 2 rupees each, every unit above 100 costs 4 rupees. bill(150) is 400.", "bill(units) రాయండి: మొదటి 100 యూనిట్లు ఒక్కోటి 2 రూపాయలు, 100 పైన ప్రతి యూనిట్ 4 రూపాయలు. bill(150) = 400."],
    starter: 'function bill(units) {\n  \n}\n',
    check: { add: 'console.log(bill(50));\nconsole.log(bill(100));\nconsole.log(bill(150));', expect: ["^100$", "^200$", "^400$"], lastLines: true } },
];

const TRACKS = { js: { id: "js", title: ["JavaScript (runs on your phone)", "జావాస్క్రిప్ట్ (మీ ఫోన్‌లోనే నడుస్తుంది)"], lessons: JS } };

module.exports = function makeSchool({ learn, SMART_MODEL, h }) {
  /** The course for the app (checks included: the phone runs them). */
  function track(id) {
    const t = TRACKS[id] || TRACKS.js;
    return { id: t.id, title: t.title, lessons: t.lessons.map(l => ({ ...l, check: { ...l.check } })) };
  }
  /** 🙋 Ask the teacher: a hint for the learner's code, in their language (never the whole answer). */
  async function help(b) {
    const t = TRACKS[String(b.track || "js")] || TRACKS.js;
    const l = t.lessons.find(x => x.id === String(b.lesson || ""));
    if (!l) return { status: 400, error: "Unknown lesson." };
    const te = b.lang === "te";
    const system = "You are Habit, a kind, patient programming teacher for beginners in Andhra Pradesh. Explain in " + (te ? "simple Telugu (Telugu script; keep code words like console.log in English)" : "simple English") + ". " +
      "The learner is on this lesson: \"" + l.title[0] + "\". Task: " + l.task[0] + "\n" +
      "Look at their code and its output. Say what is right first (one line), then the ONE most important mistake and how to think about fixing it, with a tiny hint or a one-line example. " +
      "Do NOT write the full solution. Keep it under 120 words. If their code is already correct, praise it and say what to try next.";
    const user = "My code:\n```js\n" + String(b.code || "").slice(0, 4000) + "\n```\nOutput:\n" + String(b.output || "(nothing)").slice(0, 1500) + (b.error ? "\nError: " + String(b.error).slice(0, 400) : "") + (b.question ? "\nMy question: " + String(b.question).slice(0, 400) : "");
    const out = await learn.callClaude({ system, messages: [{ role: "user", content: user }], maxTokens: 900, model: SMART_MODEL });
    // (the phone shows plain text: no **bold** stars or headings)
    const text = String(out.text || "").replace(/\*\*(.+?)\*\*/g, "$1").replace(/^#{1,4}\s*/gm, "").replace(/[ \t]+\n/g, "\n").trim();
    return { ok: true, text: text.slice(0, 3000) };
  }
  /** /api/school/… for the app (no sign-in; the teacher is rate-limited). */
  async function handle(req, res, url, origin) {
    if (!url.pathname.startsWith("/api/school/")) return false;
    if (req.method === "GET" && url.pathname === "/api/school/track") { h.send(res, 200, track(url.searchParams.get("id") || "js"), origin); return true; }
    if (req.method === "POST" && url.pathname === "/api/school/help") {
      if (!h.allowed(h.clientIp(req))) { h.send(res, 429, { error: "The teacher is busy. Try again in a minute." }, origin); return true; }
      let b; try { b = await h.readBody(req, 16 * 1024); } catch (e) { h.send(res, 400, { error: "Bad request." }, origin); return true; }
      try { const r = await help(b || {}); h.send(res, r.status || 200, r, origin); }
      catch (e) { h.send(res, 503, { error: "The teacher couldn't answer now. Try again soon." }, origin); }
      return true;
    }
    return false;
  }
  return { track, help, handle, TRACKS };
};
