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

// Track 2: HTML & CSS (web pages). The learner's page is shown live; the check adds a small script that looks at the page
// (is there a heading, a list, a blue title…) and prints what it found.
const BLUE = 'const cs=getComputedStyle(document.querySelector("h1")).color,m=cs.match(/\\d+/g);const c=m?m.map(Number):(/blue|navy/i.test(cs)?[0,0,255]:[0,0,0]);';
const HTML = [
  { id: "h1", kind: "html", title: ["Your first web page", "మీ మొదటి వెబ్ పేజీ"],
    explain: ["A web page is made of tags: <h1>…</h1> is a big heading, <p>…</p> is a paragraph. What you write between them shows on the page.",
      "వెబ్ పేజీ ట్యాగ్‌లతో తయారవుతుంది: <h1>…</h1> పెద్ద శీర్షిక, <p>…</p> ఒక పేరా. వాటి మధ్య రాసింది పేజీలో కనిపిస్తుంది."],
    example: "<h1>Habit AI</h1>\n<p>A friendly pet that helps everyone.</p>",
    task: ["Make a page with an <h1> heading with your name and a <p> paragraph about your town.", "మీ పేరుతో <h1> శీర్షిక, మీ ఊరి గురించి ఒక <p> పేరా ఉన్న పేజీ చేయండి."],
    starter: "<h1></h1>\n<p></p>\n",
    check: { add: 'const h=document.querySelector("h1"),p=document.querySelector("p");console.log(h&&h.textContent.trim()?"heading ok":"no heading");console.log(p&&p.textContent.trim()?"paragraph ok":"no paragraph");', expect: ["^heading ok$", "^paragraph ok$"], lastLines: true } },
  { id: "h2", kind: "html", title: ["Lists", "జాబితాలు"],
    explain: ["<ul> makes a bullet list and each item goes in <li>…</li>. <ol> makes a numbered list.",
      "<ul> బుల్లెట్ జాబితా చేస్తుంది, ప్రతి అంశం <li>…</li> లో రాయాలి. <ol> అంకెల జాబితా."],
    example: "<h2>Market list</h2>\n<ol>\n  <li>Rice</li>\n  <li>Dal</li>\n</ol>",
    task: ["Make a bullet list (<ul>) of at least 3 things you need from the market.", "మార్కెట్‌లో కావలసిన కనీసం 3 వస్తువుల బుల్లెట్ జాబితా (<ul>) చేయండి."],
    starter: "<ul>\n  <li></li>\n</ul>\n",
    check: { add: 'const n=[...document.querySelectorAll("ul li")].filter(x=>x.textContent.trim()).length;console.log(n>=3?"list ok":"only "+n+" items");', expect: ["^list ok$"], lastLines: true } },
  { id: "h3", kind: "html", title: ["Links", "లింక్‌లు"],
    explain: ["<a href=\"https://…\">text</a> makes a link: the text is what people tap, href is where it goes.",
      "<a href=\"https://…\">మాట</a> లింక్ చేస్తుంది: మాట మీద నొక్కితే href లో ఉన్న చోటికి వెళ్తుంది."],
    example: '<p>Check your land records on <a href="https://meebhoomi.ap.gov.in">Meebhoomi</a>.</p>',
    task: ["Add a link to any website (href starts with https://) with words people can tap.", "ఏదైనా వెబ్‌సైట్‌కి (https:// తో మొదలయ్యే href) లింక్ చేర్చండి, నొక్కే మాటలతో."],
    starter: '<p>\n  <a href=""></a>\n</p>\n',
    check: { add: 'const a=document.querySelector("a[href]");console.log(a&&/^https?:\\/\\/\\S+\\.\\S+/.test(a.getAttribute("href"))&&a.textContent.trim()?"link ok":"no proper link");', expect: ["^link ok$"], lastLines: true } },
  { id: "h4", kind: "html", title: ["Colours with CSS", "CSS తో రంగులు"],
    explain: ["CSS decides how things look. In <style> write: h1 { color: blue; } body { background: lightyellow; } — the thing, then { what: how; }.",
      "CSS పేజీ ఎలా కనిపించాలో చెబుతుంది. <style> లో: h1 { color: blue; } body { background: lightyellow; } — ముందు వస్తువు, తర్వాత { ఏమిటి: ఎలా; }."],
    example: "<style>\n  h1 { color: green; }\n</style>\n<h1>Green title</h1>",
    task: ["Make the <h1> blue and the page background a light colour (not white).", "<h1> ని నీలం రంగులో, పేజీ బ్యాక్‌గ్రౌండ్‌ని లేత రంగులో (తెలుపు కాదు) చేయండి."],
    starter: "<style>\n  h1 { }\n  body { }\n</style>\n<h1>My page</h1>\n",
    check: { add: BLUE + 'console.log(c[2]>120&&c[2]>c[0]+40&&c[2]>c[1]+20?"blue ok":"title not blue");const b=getComputedStyle(document.body).backgroundColor;console.log(b&&!/rgba\(0, 0, 0, 0\)|transparent|rgb\(255, 255, 255\)/.test(b)?"background ok":"background not set");', expect: ["^blue ok$", "^background ok$"], lastLines: true } },
  { id: "h5", kind: "html", title: ["Forms: boxes and buttons", "ఫారాలు: పెట్టెలు, బటన్లు"],
    explain: ["<input placeholder=\"Your name\"> is a box to type in; <button>Send</button> is a button. Forms are how pages ask people for details.",
      "<input placeholder=\"మీ పేరు\"> టైప్ చేసే పెట్టె; <button>పంపు</button> బటన్. పేజీలు వివరాలు అడిగేది ఫారాలతోనే."],
    example: '<input placeholder="Mobile number">\n<button>Check</button>',
    task: ["Make a small form: one input with a placeholder, and one button with words on it.", "చిన్న ఫారం చేయండి: placeholder ఉన్న ఒక input, మాటలున్న ఒక button."],
    starter: "<input>\n<button></button>\n",
    check: { add: 'const i=document.querySelector("input"),b=document.querySelector("button");console.log(i&&i.getAttribute("placeholder")?"input ok":"input needs a placeholder");console.log(b&&b.textContent.trim()?"button ok":"button needs words");', expect: ["^input ok$", "^button ok$"], lastLines: true } },
  { id: "h6", kind: "html", title: ["Make it work: a button with JavaScript", "పని చేయించడం: బటన్ + జావాస్క్రిప్ట్"],
    explain: ["HTML shows things, JavaScript makes them work. onclick=\"…\" runs code when the button is tapped; document.getElementById(\"msg\") finds the element with id=\"msg\".",
      "HTML చూపిస్తుంది, జావాస్క్రిప్ట్ పని చేయిస్తుంది. బటన్ నొక్కితే onclick=\"…\" లో కోడ్ నడుస్తుంది; document.getElementById(\"msg\") అంటే id=\"msg\" ఉన్న దాన్ని వెతకడం."],
    example: '<button onclick="document.getElementById(\'t\').textContent = \'Tapped!\'">Tap me</button>\n<p id="t">Not yet</p>',
    task: ["Make a button with id=\"hi\" that, when tapped, changes the text of <p id=\"msg\"> to Namaste", "id=\"hi\" ఉన్న బటన్ చేయండి: నొక్కితే <p id=\"msg\"> లోని మాట Namaste గా మారాలి."],
    starter: '<button id="hi">Say hello</button>\n<p id="msg">...</p>\n',
    check: { add: 'const b=document.getElementById("hi");if(b)b.click();const m=document.getElementById("msg");console.log(m?m.textContent.trim():"no msg");', expect: ["^Namaste!?$"], lastLines: true } },
  { id: "h7", kind: "html", title: ["Mini project: your visiting card", "చిన్న ప్రాజెక్ట్: మీ విజిటింగ్ కార్డ్"],
    explain: ["Put it together: a box (<div class=\"card\">) with your name, your work and a phone link (<a href=\"tel:…\">), styled with a border and some space (padding).",
      "అన్నీ కలిపి: <div class=\"card\"> పెట్టెలో మీ పేరు, పని, ఫోన్ లింక్ (<a href=\"tel:…\">), చుట్టూ బార్డర్, లోపల కొంత ఖాళీ (padding)."],
    example: '<style>\n  .card { border: 2px solid navy; padding: 12px; border-radius: 10px; }\n</style>\n<div class="card">\n  <h2>Name</h2>\n</div>',
    task: ["Make a <div class=\"card\"> with a border, an <h1> or <h2> name, a <p> about your work, and a phone link that starts with tel:", "<div class=\"card\"> చేయండి: బార్డర్‌తో, <h1> లేదా <h2> పేరు, మీ పని గురించి <p>, tel: తో మొదలయ్యే ఫోన్ లింక్."],
    starter: '<style>\n  .card { }\n</style>\n<div class="card">\n</div>\n',
    check: { add: 'const k=document.querySelector(".card");if(!k){console.log("no card");}else{const st=getComputedStyle(k);console.log(parseFloat(st.borderTopWidth)>0&&st.borderTopStyle!=="none"?"border ok":"card needs a border");console.log(k.querySelector("h1,h2")&&k.querySelector("h1,h2").textContent.trim()?"name ok":"card needs a name");console.log(k.querySelector("p")&&k.querySelector("p").textContent.trim()?"work ok":"card needs a paragraph");console.log([...k.querySelectorAll("a")].some(x=>(x.getAttribute("href")||"").startsWith("tel:"))?"phone ok":"card needs a tel: link");}', expect: ["^border ok$", "^name ok$", "^work ok$", "^phone ok$"], lastLines: true } },
];

// Track 3: Python (runs on the phone with Skulpt, a small Python engine inside the app; math and random work, no files or internet).
const PY = [
  { id: "py1", kind: "py", title: ["Hello, Python: print", "హలో పైథాన్: print"],
    explain: ["print(...) shows something on the screen. Text goes in quotes. Python is famous for being easy to read.", "print(...) తెరపై చూపిస్తుంది. మాటలు కొటేషన్లలో రాయాలి. పైథాన్ చదవడానికి చాలా సులభం."],
    example: 'print("Namaste!")\nprint("I am learning Python")',
    task: ["Print your name on the first line and your favourite food on the second.", "మొదటి లైన్‌లో మీ పేరు, రెండో లైన్‌లో మీకు ఇష్టమైన ఆహారం ప్రింట్ చేయండి."],
    starter: 'print("My name")\n', check: { add: "", expect: [".+", ".+"], exactLines: true } },
  { id: "py2", kind: "py", title: ["Variables and f-strings", "వేరియబుల్స్, f-స్ట్రింగ్స్"],
    explain: ["name = \"Ravi\" keeps a value. f\"{name} is {age}\" puts values inside text (the f before the quote matters).", "name = \"Ravi\" విలువను దాచుకుంటుంది. f\"{name} is {age}\" విలువలను మాటల్లో పెడుతుంది (కొటేషన్ ముందు f ముఖ్యం)."],
    example: 'name = "Ravi"\nage = 20\nprint(f"{name} is {age} years old")',
    task: ["Make variables village and houses, then print: Chinnamushidivada has 1200 houses (your own values) using an f-string.", "village, houses వేరియబుల్స్ చేసి f-స్ట్రింగ్‌తో ప్రింట్ చేయండి: Chinnamushidivada has 1200 houses (మీ విలువలతో)."],
    starter: 'village = ""\nhouses = 0\n', check: { add: "", expect: ["^\\S.* has \\d+ houses$"], exactLines: true } },
  { id: "py3", kind: "py", title: ["Maths", "లెక్కలు"],
    explain: ["+ - * / work as usual; // gives the whole part of a division, % the remainder, ** the power: 2 ** 3 is 8.", "+ - * / మామూలుగానే; // భాగహారంలో పూర్ణ భాగం, % శేషం, ** ఘాతం: 2 ** 3 = 8."],
    example: 'print(17 // 5)\nprint(17 % 5)\nprint(2 ** 10)',
    task: ["A field is 120 m long and 85 m wide. Print its area in square metres (one number).", "ఒక పొలం 120 మీ. పొడవు, 85 మీ. వెడల్పు. దాని వైశాల్యం చదరపు మీటర్లలో ప్రింట్ చేయండి (ఒక సంఖ్య)."],
    starter: 'length = 120\nwidth = 85\n', check: { add: "", expect: ["(^|\\D)10200(\\D|$)"], exactLines: true } },
  { id: "py4", kind: "py", title: ["Functions", "ఫంక్షన్లు"],
    explain: ["def makes a function: def double(n):, then the next lines are indented (4 spaces) and return gives the answer.", "def తో ఫంక్షన్: def double(n): తర్వాతి లైన్లు లోపలికి (4 స్పేసులు) రాయాలి, return జవాబు ఇస్తుంది."],
    example: 'def double(n):\n    return n * 2\n\nprint(double(21))',
    task: ["Write acres_to_cents(acres): 1 acre is 100 cents. acres_to_cents(2.5) gives 250.", "acres_to_cents(acres) రాయండి: 1 ఎకరం = 100 సెంట్లు. acres_to_cents(2.5) = 250."],
    starter: 'def acres_to_cents(acres):\n    \n', check: { add: "print(acres_to_cents(2.5))\nprint(acres_to_cents(1))\nprint(acres_to_cents(0.4))", expect: ["^250(\\.0)?$", "^100(\\.0)?$", "^40(\\.0)?$"], lastLines: true } },
  { id: "py5", kind: "py", title: ["Decisions: if / elif / else", "నిర్ణయాలు: if / elif / else"],
    explain: ["if, elif (else if) and else choose what to do. Each ends with : and its lines are indented.", "if, elif (లేకపోతే ఇది), else ఏం చేయాలో ఎంచుకుంటాయి. ప్రతిదాని చివర : పెట్టి, లోపలి లైన్లు ఇండెంట్ చేయాలి."],
    example: 'def size(n):\n    if n > 100:\n        return "big"\n    elif n > 10:\n        return "medium"\n    else:\n        return "small"\n\nprint(size(50))',
    task: ["Write grade(marks): 75 or more gives A, 50 or more gives B, 35 or more gives C, below 35 gives Fail.", "grade(marks) రాయండి: 75 లేదా ఎక్కువ A, 50 లేదా ఎక్కువ B, 35 లేదా ఎక్కువ C, 35 కంటే తక్కువ Fail."],
    starter: 'def grade(marks):\n    \n', check: { add: "for m in [90, 75, 60, 50, 40, 35, 10]:\n    print(grade(m))", expect: ["^A$", "^A$", "^B$", "^B$", "^C$", "^C$", "^Fail$"], lastLines: true } },
  { id: "py6", kind: "py", title: ["Loops and lists", "లూప్‌లు, లిస్ట్‌లు"],
    explain: ["A list keeps values in order: marks = [40, 75, 90]. for m in marks: goes through each one. len(marks) is how many.", "లిస్ట్ విలువలను వరుసగా దాచుతుంది: marks = [40, 75, 90]. for m in marks: ఒక్కొక్కటీ చూస్తుంది. len(marks) ఎన్ని ఉన్నాయో."],
    example: 'marks = [40, 75, 90]\nfor m in marks:\n    print(m)\nprint(len(marks))',
    task: ["Write average(nums) that returns the average of the numbers (sum divided by how many).", "average(nums) రాయండి: సంఖ్యల సగటు (మొత్తం ÷ ఎన్ని ఉన్నాయో) తిరిగి ఇవ్వాలి."],
    starter: 'def average(nums):\n    \n', check: { add: "print(average([10, 20, 30]))\nprint(average([5]))\nprint(average([1, 2]))", expect: ["^20(\\.0)?$", "^5(\\.0)?$", "^1\\.5$"], lastLines: true } },
  { id: "py7", kind: "py", title: ["Dictionaries", "డిక్షనరీలు"],
    explain: ["A dictionary keeps values by name: p = {\"name\": \"Ravi\", \"age\": 20}; p[\"name\"] is Ravi. Loop with for k, v in p.items():.", "డిక్షనరీ విలువలను పేర్లతో దాచుతుంది: p = {\"name\": \"Ravi\", \"age\": 20}; p[\"name\"] = Ravi. for k, v in p.items(): తో అన్నీ చూడవచ్చు."],
    example: 'crops = {"paddy": 3, "sugarcane": 2}\nfor crop, acres in crops.items():\n    print(crop, acres)',
    task: ["Write total_acres(crops) that adds up all the acres in a dictionary like {\"paddy\": 3, \"cotton\": 1.5}.", "total_acres(crops) రాయండి: {\"paddy\": 3, \"cotton\": 1.5} లాంటి డిక్షనరీలోని ఎకరాలన్నీ కలపాలి."],
    starter: 'def total_acres(crops):\n    \n', check: { add: "print(total_acres({\"paddy\": 3, \"cotton\": 1.5}))\nprint(total_acres({}))", expect: ["^4\\.5$", "^0(\\.0)?$"], lastLines: true } },
  { id: "py8", kind: "py", title: ["Mini project: land record summary", "చిన్న ప్రాజెక్ట్: భూమి రికార్డు సారాంశం"],
    explain: ["Put it together: a list of dictionaries, a loop, if and maths. This is how real programs read records.", "అన్నీ కలిపి: డిక్షనరీల లిస్ట్, లూప్, if, లెక్కలు. అసలు ప్రోగ్రాములు రికార్డులను ఇలానే చదువుతాయి."],
    example: 'records = [{"sy": "12/1", "acres": 2}, {"sy": "15", "acres": 0.5}]\nfor r in records:\n    print(r["sy"], r["acres"])',
    task: ["Write summary(records, owner): count the records of that owner and add their acres; return \"<owner>: <count> survey numbers, <acres> acres\".", "summary(records, owner) రాయండి: ఆ యజమాని రికార్డులు ఎన్నో, ఎకరాలు ఎంతో లెక్కించి \"<owner>: <count> survey numbers, <acres> acres\" తిరిగి ఇవ్వాలి."],
    starter: 'def summary(records, owner):\n    count = 0\n    acres = 0\n    \n    return f"{owner}: {count} survey numbers, {acres} acres"\n',
    check: { add: 'rs = [{"sy": "12/1", "owner": "Ravi", "acres": 2}, {"sy": "15", "owner": "Sita", "acres": 1}, {"sy": "20/3", "owner": "Ravi", "acres": 0.5}]\nprint(summary(rs, "Ravi"))\nprint(summary(rs, "Sita"))\nprint(summary(rs, "Rama"))',
      expect: ["^Ravi: 2 survey numbers, 2\\.5 acres$", "^Sita: 1 survey numbers, 1(\\.0)? acres$", "^Rama: 0 survey numbers, 0(\\.0)? acres$"], lastLines: true } },
];

const TRACKS = {
  js: { id: "js", kind: "js", title: ["JavaScript (runs on your phone)", "జావాస్క్రిప్ట్ (మీ ఫోన్‌లోనే నడుస్తుంది)"], lessons: JS },
  html: { id: "html", kind: "html", title: ["Web pages: HTML & CSS", "వెబ్ పేజీలు: HTML & CSS"], lessons: HTML },
  py: { id: "py", kind: "py", title: ["Python", "పైథాన్"], lessons: PY },
};

module.exports = function makeSchool({ learn, SMART_MODEL, h }) {
  /** The course for the app (checks included: the phone runs them). */
  function track(id) {
    const t = TRACKS[id] || TRACKS.js;
    return { id: t.id, kind: t.kind, title: t.title, lessons: t.lessons.map(l => ({ kind: t.kind, ...l, check: { ...l.check } })) };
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
    const user = "My code:\n```" + ({ py: "python" }[t.kind] || t.kind || "js") + "\n" + String(b.code || "").slice(0, 4000) + "\n```\nOutput:\n" + String(b.output || "(nothing)").slice(0, 1500) + (b.error ? "\nError: " + String(b.error).slice(0, 400) : "") + (b.question ? "\nMy question: " + String(b.question).slice(0, 400) : "");
    const out = await learn.callClaude({ system, messages: [{ role: "user", content: user }], maxTokens: 900, model: SMART_MODEL });
    // (the phone shows plain text: no **bold** stars or headings)
    const text = String(out.text || "").replace(/\*\*(.+?)\*\*/g, "$1").replace(/^#{1,4}\s*/gm, "").replace(/[ \t]+\n/g, "\n").trim();
    return { ok: true, text: text.slice(0, 3000) };
  }
  /** /api/school/… for the app (no sign-in; the teacher is rate-limited). */
  async function handle(req, res, url, origin) {
    if (!url.pathname.startsWith("/api/school/")) return false;
    if (req.method === "GET" && url.pathname === "/api/school/tracks") { h.send(res, 200, { tracks: Object.values(TRACKS).map(t => ({ id: t.id, kind: t.kind, title: t.title, lessons: t.lessons.length })) }, origin); return true; }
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
