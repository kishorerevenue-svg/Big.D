// 🖼 node server/poster.test.js — posters, banners and cards (made-up words only; needs the server's node_modules; pictures only where Python's playwright is)
const fs = require("fs"), os = require("os"), path = require("path"), { execFileSync } = require("child_process");
const P = require("./poster.js"), M = require("./postermaker.js"), PDF = require("./pdf.js"), F = require("./files.js"), A = require("./posterart.js");
let n = 0, bad = 0; const ok = (name, v, got) => { n++; if (!v) { bad++; console.log("❌", name, got === undefined ? "" : JSON.stringify(got).slice(0, 500)); } };
const eq = (name, a, b) => ok(name, JSON.stringify(a) === JSON.stringify(b), a);

// ---- asked for, or only talked about
for (const [q, kind, shape, colour] of [["దీపావళి శుభాకాంక్షల పోస్టర్ చెయ్యి", "poster"], ["రవికి పుట్టినరోజు కార్డు చెయ్యి", "greet"], ["పెళ్లి కార్డు ఎరుపు రంగులో చెయ్యి", "invite", "", "red"], ["రక్తదాన శిబిరం పోస్టర్ కావాలి, జనవరి 5 ఉదయం 9 గంటలకు", "poster"], ["6x3 అడుగుల ఫ్లెక్సీ చెయ్యి, సంక్రాంతి శుభాకాంక్షలు", "banner", "6:3"],
  ["10 by 4 feet banner kavali for gram sabha", "banner", "10:4"], ["ఉగాది శుభాకాంక్షలు వాట్సాప్ స్టేటస్ ఫోటో చెయ్యి", "greet", "story"], ["create a poster about saving water", "poster"], ["visiting card kavali: Sample Rao, electrician", "card", "card"], ["గుడ్ మార్నింగ్ ఇమేజ్ ఇవ్వు", "greet"], ["నోటీస్ బోర్డుకి A4 పోస్టర్ చెయ్యి: నీటి పొదుపు", "poster", "a4"],
  ["క్రిస్మస్ కార్డు చేసివ్వు", "greet"], ["greeting card for diwali from Rao family", "greet"], ["గృహప్రవేశం ఆహ్వాన పత్రిక చెయ్యి", "invite"], ["యూట్యూబ్ థంబ్‌నెయిల్ చెయ్యి: 10 నిమిషాల్లో పుల్కా", "poster", "thumb"], ["design a pamphlet for my tuition centre", "poster"], ["మా షాపు బోర్డు డిజైన్ చెయ్యి", "banner", "banner"]]) {
  const w = M.wish(q); ok("asked: " + q, w && w.kind === kind && (shape === undefined || w.shape === shape) && (colour === undefined || w.colour === colour), w);
}
for (const q of ["ఈ పోస్టర్ లో ఏముంది", "పోస్టర్ అంటే ఏమిటి", "బ్యానర్ పెట్టడానికి అనుమతి లెటర్ రాయి", "banner kattadaniki permission letter rayi", "రేషన్ కార్డు కావాలి", "ఆధార్ కార్డు డౌన్‌లోడ్ చెయ్యి", "sim card kavali", "how to make a poster", "పోస్టర్ ఎలా తయారు చేయాలి", "పోస్టర్లు కట్టారు ఊర్లో", "సినిమా పోస్టర్ చూపించు", "write a letter about the banner", "పుట్టినరోజు శుభాకాంక్షలు రాయి", "దీపావళి ఎప్పుడు", "invitation letter raayi", "ఒక ఫోటో తియ్యి", "బ్యానర్ ప్రింట్ చేయడానికి ఎంత ఖర్చు", "పెళ్లి ఆహ్వాన మెసేజ్ రాయి", "credit card apply చెయ్యి", "ఈ నెల ఖర్చుల చార్ట్ చెయ్యి", "నీటి మీద PPT చెయ్యి", "ఫోటో పంపు", "గ్రామ సభకు బ్యానర్ ఏర్పాటు చేయాలి అని పంచాయతీ కార్యదర్శికి మెమో రాయి", "అనుమతి లేని ఫ్లెక్సీలు తొలగించడానికి చర్యలు తీసుకోవాలి", "మా గోడ మీద పోస్టర్లు అతికించారు, ఫిర్యాదు లేఖ రాయండి"]) ok("not asked: " + q, !M.wish(q), M.wish(q));
eq("a PDF of it", M.wish("దీపావళి పోస్టర్ PDF చెయ్యి").format, "pdf");

// ---- wishes by code
const g = (q, te = true) => { const w = M.wish(q); return w && M.greeting(q, w, te); };
let x = g("రాము గారికి జన్మదిన శుభాకాంక్షల కార్డు కొత్తూరు మిత్ర బృందం తరఫున చెయ్యి"); ok("for and from", x && x.sure && x.poster.kicker === "రాము గారికి" && x.poster.from === "కొత్తూరు మిత్ర బృందం" && x.poster.art === "birthday", x);
x = g("make a birthday card for my friend Ravi from Suresh", false); ok("in English", x && x.sure && x.poster.kicker === "Dear Ravi" && x.poster.from === "Suresh" && x.poster.title === "Happy Birthday", x);
x = g("నూతన సంవత్సర శుభాకాంక్షల పోస్టర్ చెయ్యి"); ok("the new year has its number", x && x.sure && /^20\d\d$/.test(x.poster.kicker), x);
ok("more than a wish goes to a brain", !g("దీపావళి పోస్టర్ చెయ్యి, మా షాపులో అన్ని స్వీట్లు ఉన్నాయి అని రాయి").sure && !g("దీపావళి సేల్ పోస్టర్ చెయ్యి") && !g("పుట్టినరోజు ఆహ్వాన కార్డు చెయ్యి"));
for (const w of M.WISHES) { const c = P.clean({ kind: "greet", title: w.te, art: w.art, sub: w.lte[0] }); ok("wish " + w.id, c && c.art === w.art && w.en && w.len[0] && w.re.test(w.te) , c); }

// ---- changes by code
eq("only the look", ["ఎరుపు రంగులో చెయ్యి", "వేరే డిజైన్ చెయ్యి", "స్టేటస్ సైజులో ఇవ్వు", "make it blue", "A4 size", "దీన్ని బ్యానర్ గా మార్చు", "ఫోటో తీసెయ్యి", "8x4 అడుగుల సైజులో"].map(q => { const r = P.restyle(q); return r && r.only ? r.set : null; }), [{ colour: "red" }, { next: true }, { shape: "story" }, { colour: "sky" }, { shape: "a4" }, { shape: "banner" }, { photo: "" }, { shape: "8:4" }]);
ok("words too", P.restyle("ఎరుపు రంగులో చేసి తేదీ 5 అని పెట్టు").only === false && !P.restyle("తేదీ మార్చు"));

// ---- the words are made safe
const s = P.clean({ title: "🎉 రక్తదాన శిబిరం <script>", points: ["• ఒకటి", "2) రెండు", "", null], facts: [{ i: "x", t: "05-01-2027" }, "00000 00000", { t: "ఉదయం 9 గంటలకు" }, { t: "పంచాయతీ కార్యాలయం" }], colour: "zzz", shape: "../x", photo: "../../etc" });
ok("cleaned", s.title === "రక్తదాన శిబిరం <script>" && s.points.join() === "ఒకటి,రెండు" && s.facts.map(f => f.i).join() === "date,phone,time,place" && !s.colour && s.shape === "portrait" && !s.photo && s.sign === "blood", s);
ok("no code gets into the page", !/<script/i.test(P.page({ poster: s }).html)); ok("nothing to write: no poster", P.clean({}) === null);
const o = P.clean({ title: "శిబిరం", points: ["10 మంది వైద్యులు", "అందరూ రండి"], facts: [{ i: "phone", t: "9876543210" }, { i: "phone", t: "108" }, { i: "date", t: "5 జనవరి" }], big: { n: "50%" } }), out = M.onlyGiven(o, "శిబిరం పోస్టర్ జనవరి 5");
ok("made-up numbers never stay", out.length === 3 && o.facts.length === 2 && o.points.length === 1 && !o.big, [o, out]);
eq("big words nobody said", [M.plainWords({ title: "మహా రక్తదాన శిబిరం" }, "రక్తదాన శిబిరం").title, M.plainWords({ title: "Mega Sale" }, "sale").title, M.plainWords({ title: "ఉచిత కంటి పరీక్షలు" }, "ఉచిత కంటి పరీక్షలు పోస్టర్").title, M.plainWords({ title: "మహాశివరాత్రి" }, "x").title], ["రక్తదాన శిబిరం", "Sale", "ఉచిత కంటి పరీక్షలు", "మహాశివరాత్రి"]);
ok("a phone given with spaces stays", !M.onlyGiven(P.clean({ title: "x", facts: [{ i: "phone", t: "98765 43210" }] }), "ఫోన్ 9876543210").length);
const pl = M.plain("పోస్టర్ చెయ్యి: ఉచిత కంటి పరీక్షలు\nతేదీ: 05-01-2027\nస్థలం: పంచాయతీ ఆఫీసు\nఅందరూ రావాలి", M.wish("పోస్టర్ చెయ్యి"), true); ok("without a brain: their own words", pl && pl.poster.title === "ఉచిత కంటి పరీక్షలు" && pl.poster.facts.length === 2 && pl.poster.points[0] === "అందరూ రావాలి", pl);

(async () => {
  // ---- a talk with the pet (a make-believe brain)
  const brain = async r => { const t = String(r.messages[0].content); return { text: /THE CHANGE/.test(t) ? '{"title":"x","say":"ok","poster":{"kind":"notice","title":"రక్తదాన శిబిరం","facts":[{"i":"phone","t":"00000 11111"}]}}' : '```json\n{"title":"రక్తదానం","say":"స్థలం చెప్తే పెడతాను","poster":{"kind":"notice","title":"రక్తదాన శిబిరం","points":["అందరూ రండి"],"facts":[{"i":"date","t":"5 జనవరి"},{"i":"phone","t":"9999988888"}],"sign":"blood"}}\n```' }; };
  const talk = [], say = async (q, more = {}) => { talk.push({ role: "user", content: q }); const r = await M.pet(Object.assign({ q, messages: talk, te: true, last, photo: "", call: brain, canCall: true }, more)); talk.push({ role: "assistant", content: r ? r.reply : "…" }); if (r && r.file) last = { title: r.file.title, content: r.file.content }; return r; };
  let last = null, r = await say("పోస్టర్ చెయ్యి"); ok("asks what it is about", r && !r.file && /దేని గురించి/.test(r.reply), r);
  r = await say("రక్తదాన శిబిరం, జనవరి 5"); ok("then makes it", r && r.file && r.file.format === "png" && r.file.content.poster.title === "రక్తదాన శిబిరం" && r.file.content.poster.facts.length === 1 && /తీసేశాను/.test(r.reply) && /స్థలం చెప్తే/.test(r.reply), r);
  r = await say("ఎరుపు రంగులో చెయ్యి"); ok("a colour by code", r && r.file.content.poster.colour === "red" && r.file.content.poster.points.length === 1, r);
  r = await say("స్టేటస్ సైజులో ఇవ్వు"); ok("a shape by code, the colour stays", r && r.file.content.poster.shape === "story" && r.file.content.poster.colour === "red", r);
  r = await say("ఫోన్ 00000 11111 పెట్టు"); ok("words by the brain, the look stays", r && r.file.content.poster.facts[0].t === "00000 11111" && r.file.content.poster.shape === "story" && r.file.content.poster.colour === "red", r);
  r = await say("ఫోన్ నంబర్ 00000 11111 కూడా పెట్టు, బ్యానర్ సైజులో చెయ్యి"); ok("words and shape together are one change", r && r.file.content.poster.title === "రక్తదాన శిబిరం" && r.file.content.poster.shape === "banner" && r.file.content.poster.colour === "red", r);
  r = await say("వేరే డిజైన్"); ok("another design", r && r.file.content.poster.look === 1 && !r.file.content.poster.colour, r);
  for (const q of ["రేపు వర్షం పడుతుందా", "అమ్మకి ఫోన్ చెయ్యి", "థాంక్యూ", "దీన్ని PDF చెయ్యి"]) { r = await M.pet({ q, messages: talk.concat({ role: "user", content: q }), te: true, last, call: brain, canCall: true }); ok("not about it (or left to the file part): " + q, !r || /PDF/.test(q) && r.file && r.file.format === "pdf", r); }
  r = await M.pet({ q: "దసరా కార్డు చెయ్యి", photo: "0123456789abcdef01234567", messages: talk.concat({ role: "user", content: "x" }), te: true, last, call: brain, canCall: true }); ok("another wish is a new one, not a change", r && r.file.content.poster.art === "dasara" && r.file.content.poster.photo && !r.file.content.poster.look, r);
  r = await M.pet({ q: "ఎరుపు రంగులో ఉగాది పోస్టర్ చెయ్యి", messages: talk.concat({ role: "user", content: "x" }), te: true, last, call: brain, canCall: true }); ok("also with a colour", r && r.file.content.poster.art === "ugadi" && r.file.content.poster.colour === "red", r);
  r = await M.pet({ q: "సంక్రాంతి పోస్టర్ చెయ్యి", messages: [{ role: "user", content: "x" }], te: true, last: null, call: () => { throw new Error("must not be asked"); }, canCall: true }); ok("a wish needs no brain", r && r.file.content.poster.art === "sankranti", r);
  r = await M.pet({ q: "రక్తదాన శిబిరం పోస్టర్ చెయ్యి, జనవరి 5", messages: [{ role: "user", content: "x" }], te: true, last: null, call: async () => { throw new Error("busy"); }, canCall: true }); ok("no brain: still a poster", r && r.file && /రక్తదాన/.test(r.file.content.poster.title), r);
  // ---- the letter page
  r = await M.letter({ draft: true, request: "ఉగాది శుభాకాంక్షల పోస్టర్ చెయ్యి", te: true, papers: "", call: brain, canCall: false }); ok("letter page: made", r && r.format === "png" && r.content.poster.art === "ugadi" && P.lines(r.content).length > 2, r);
  r = await M.letter({ draft: false, change: "దీన్ని PDF చెయ్యి", body: { content: r.content, title: "t", format: "png" }, te: true, canCall: false }); ok("letter page: PDF", r && r.format === "pdf", r);
  r = await M.letter({ draft: false, change: "ఆకుపచ్చ రంగులో చెయ్యి", body: { content: r.content, title: "t", format: "pdf" }, te: true, canCall: false }); ok("letter page: colour, still a PDF", r && r.format === "pdf" && r.content.poster.colour === "green", r);
  ok("letter page: a letter is left alone", await M.letter({ draft: true, request: "తహశీల్దార్ గారికి రేషన్ కార్డు కోసం అర్జీ రాయి", te: true }) === null);

  // ---- pictures (only where the server's browser is)
  let can = true; try { execFileSync("python3", ["-c", "import playwright"], { stdio: "ignore" }); } catch (e) { can = false; console.log("(no playwright here: pictures not tried)"); }
  if (can) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "poster-test-")), files = F({ DATA_DIR: dir }), size = b => [b.readUInt32BE(16), b.readUInt32BE(20)];
    const long = { kind: "notice", title: "సైబర్ మోసాల నుంచి జాగ్రత్త, మీ ఓటీపీ ఎవరికీ చెప్పవద్దు", sub: "బ్యాంకు వాళ్ళు ఎప్పుడూ ఫోన్‌లో ఓటీపీ అడగరు", points: Array.from({ length: 6 }, (_, i) => "ఇది పోస్టర్‌లో సరిపోతుందో లేదో చూడడానికి రాసిన కొంచెం పొడవైన లైన్ " + (i + 1)), facts: [{ t: "1930" }, { t: "05-01-2027" }, { t: "నమూనా కమ్యూనిటీ హాల్" }], call: "ఆలోచించి నొక్కండి", from: "ప్రజా ప్రయోజనార్థం" };
    for (const shape of ["portrait", "square", "story", "a4", "banner", "landscape"]) try { const b = await PDF.poster({ poster: Object.assign({ shape }, long) }, "png"); ok("many words fit: " + shape, size(b.buf).join() === P.sizeOf(shape).map(v => v * 2).join(), size(b.buf)); } catch (e) { ok("many words fit: " + shape, false, e.message); }
    for (const art of A.SCENES) try { await PDF.poster({ poster: { kind: art === "lamp" ? "remember" : "greet", art, title: "నమూనా శుభాకాంక్షలు", sub: "ఒక చిన్న వాక్యం", shape: "10:3" } }, "png"); ok("scene " + art, true); } catch (e) { ok("scene " + art, false, e.message); }
    const png = execFileSync("python3", ["-c", "import sys,zlib,struct\nw=h=60\nraw=b''.join(b'\\0'+bytes([(x*4)%256 if c==0 else (y*4)%256 if c==1 else (x*y*7)%256 for x in range(w) for c in range(3)]) for y in range(h))\nk=lambda t,d: struct.pack('>I',len(d))+t+d+struct.pack('>I',zlib.crc32(t+d))\nsys.stdout.buffer.write(b'\\x89PNG\\r\\n\\x1a\\n'+k(b'IHDR',struct.pack('>IIBBBBB',w,h,8,2,0,0,0))+k(b'IDAT',zlib.compress(raw))+k(b'IEND',b''))"]);
    const id = files.keepPhoto("image/png", png.toString("base64")); ok("their photo is kept, and only by its number", /^[a-f0-9]{24}$/.test(id) && /^data:image\/png/.test(files.photoOf(id)) && files.photoOf("../x") === "" && files.keepPhoto("text/html", "aaaa") === "");
    const c = { poster: { kind: "greet", art: "birthday", title: "పుట్టినరోజు శుభాకాంక్షలు", photo: id } };
    for (const [f, sign] of [["png", "\x89PNG"], ["pdf", "%PDF"], ["docx", "PK"], ["pptx", "PK"]]) { const z = await files.create({ title: "నమూనా పోస్టర్", format: f, content: c }, { who: "w", strict: true }), b = fs.readFileSync(path.join(dir, "files", z.path.split("/")[2], z.name)); ok("file: " + f, z.format === f && b.toString("latin1", 0, 4).startsWith(sign) && b.length > 5000, [z, b.length]); }
    ok("one page for the printing shop", execFileSync("python3", ["-c", "import re,sys;print(len(re.findall(rb'/Type\\s*/Page(?![a-zA-Z])',open(sys.argv[1],'rb').read())))", (() => { const d = path.join(dir, "files"); for (const i of fs.readdirSync(d)) for (const q of fs.readdirSync(path.join(d, i))) if (/\.pdf$/.test(q)) return path.join(d, i, q); })()]).toString().trim() === "1");
    eq("a poster asked as Excel is a picture", [F.kindFor(c, "xlsx"), F.kindFor(c, ""), F.kindFor(c, "pdf")], ["png", "png", "pdf"]);
    fs.rmSync(dir, { recursive: true, force: true });
  }
  console.log(bad ? `${bad} of ${n} FAILED` : `all ${n} ok`); process.exit(bad ? 1 : 0);
})();
