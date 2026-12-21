// 🖼 POSTERS, BANNERS AND CARDS (21 Dec, night 3 of the owner's list). A brain (or, for a festival wish, plain code) gives
// only the WORDS; this file designs the page around them — the drawing, the colours, the big headline — and the server's own
// browser (pdf.js, topdf.py) makes it a picture, or a PDF for the printing shop. The letters grow or shrink until everything
// fits: measured on the real page, never guessed.
//   clean(content) → safe words · lines(content) → as lines · page(content) → { html, w, h } · restyle(words) → a new colour,
//   shape or design, by code · HOW → what a brain is told
// Free parts only: Anek Telugu, Baloo Tammudu 2, Sree Krushnadevaraya and Hind Guntur (all SIL Open Font Licence).
const fs = require("fs"), path = require("path"), A = require("./posterart.js");
const str = (v, n = 200) => String(v == null || typeof v === "object" ? "" : v).replace(/[\u0000-\u001f\u200b\ufeff]+/g, " ").replace(/\*\*/g, "")
  .replace(/[\p{Extended_Pictographic}\u{1f1e6}-\u{1f1ff}\u{fe0f}\u{20e3}\u{1f3fb}-\u{1f3ff}]/gu, "").replace(/\s+/g, " ").trim().slice(0, n);      // (the server's letters have no emoji: the drawings do that work)
const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const isTe = t => /[\u0c00-\u0c7f]/.test(t);

// ---------- shapes (page pixels; the picture has twice as many) ----------
const SHAPES = { portrait: [720, 900], square: [800, 800], story: [675, 1200], a4: [794, 1123], banner: [1200, 600], landscape: [1120, 700], thumb: [1120, 630], card: [735, 420] };
/** "portrait", "banner", … or "3:1" (a flex of 6×2 feet). */
function sizeOf(shape) {
  if (SHAPES[shape]) return SHAPES[shape];
  const m = /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/.exec(String(shape || "")); if (!m) return SHAPES.portrait;
  const k = Math.max(0.3, Math.min(5, Number(m[1]) / Number(m[2]))), h = Math.sqrt(700000 / k); return [Math.round(h * k), Math.round(h)];
}

// ---------- colours: bg (top, middle, bottom) · ink · acc (strong) · gold (second) · soft (panels) ----------
const T = {
  night: { bg: ["#1a1147", "#3b1561", "#6d1b52"], ink: "#fff8e6", on: "#ffe9b8", acc: "#f59e0b", gold: "#ffd166", soft: "#ffffff1f", dark: 1 },
  maroon: { bg: ["#5c0f1e", "#8c1c2b", "#a83a1f"], ink: "#fff7e8", on: "#ffe9c7", acc: "#f6a821", gold: "#ffd36b", soft: "#ffffff1f", dark: 1 },
  marigold: { bg: ["#fff6da", "#ffe4a3", "#ffc65c"], ink: "#6b1a12", on: "#a8331c", acc: "#c2410c", gold: "#f97316", soft: "#ffffff99" },
  green: { bg: ["#0c3b2e", "#14603f", "#2d7a3f"], ink: "#f7fff0", on: "#eaffd6", acc: "#a3d55d", gold: "#ffd95a", soft: "#ffffff1f", dark: 1 },
  leaf: { bg: ["#f3fbe9", "#dff3cd", "#c1e5a5"], ink: "#17402b", on: "#1f6b45", acc: "#1f7a4d", gold: "#e08a00", soft: "#ffffffa8" },
  sky: { bg: ["#e8f6ff", "#c4e6ff", "#94cdf8"], ink: "#0d2f57", on: "#1d5fa8", acc: "#1764c0", gold: "#e0660f", soft: "#ffffffa8" },
  navy: { bg: ["#0b1c3f", "#12306b", "#1b4693"], ink: "#ffffff", on: "#dbe7ff", acc: "#ffb62e", gold: "#ffd978", soft: "#ffffff1c", dark: 1 },
  red: { bg: ["#7f0d1d", "#b3142b", "#d3323a"], ink: "#ffffff", on: "#ffe3e3", acc: "#ffd34d", gold: "#ffe08a", soft: "#ffffff22", dark: 1 },
  blush: { bg: ["#fff1f4", "#ffdce5", "#ffc2d2"], ink: "#6d1233", on: "#a11d4d", acc: "#d1245f", gold: "#c77700", soft: "#ffffffa8" },
  party: { bg: ["#4527a0", "#7b1fa2", "#d81b78"], ink: "#ffffff", on: "#ffe6f5", acc: "#ffd23f", gold: "#ffe27a", soft: "#ffffff24", dark: 1 },
  teal: { bg: ["#06363d", "#0b5a60", "#11807d"], ink: "#f2fffd", on: "#cffaf1", acc: "#ffc94d", gold: "#ffe08a", soft: "#ffffff1f", dark: 1 },
  ivory: { bg: ["#fffdf6", "#fdf3da", "#f8e5b8"], ink: "#5a1420", on: "#8c1c2b", acc: "#a3222f", gold: "#b7791f", soft: "#ffffffa0" },
  orange: { bg: ["#c23a0b", "#e65f12", "#f58a1f"], ink: "#ffffff", on: "#fff0d9", acc: "#ffe04d", gold: "#fff0a8", soft: "#ffffff26", dark: 1 },
  white: { bg: ["#ffffff", "#ffffff", "#f3f6fb"], ink: "#14213d", on: "#1b4693", acc: "#1d56c9", gold: "#d9730d", soft: "#eef3fc" },
  flag: { bg: ["#fffdf8", "#ffffff", "#f8fff6"], ink: "#12235c", on: "#12235c", acc: "#0f3d91", gold: "#c2560a", soft: "#ffffffb0" },
  mute: { bg: ["#f5f3ee", "#e4e0d6", "#c9c3b5"], ink: "#2c2a26", on: "#57534a", acc: "#6b6455", gold: "#8a6d3b", soft: "#ffffff80" },
  black: { bg: ["#0c0c0f", "#17171d", "#26232b"], ink: "#fdf6e3", on: "#f3dfa8", acc: "#e0b04a", gold: "#f0cd78", soft: "#ffffff18", dark: 1 },
};
const COLOURS = [["red", "red|ఎరుపు|ఎర్ర|yerupu|erupu|erra"], ["navy", "dark blue|navy|ముదురు నీలం"], ["sky", "blue|నీలం|నీలి|neelam|neeli|బ్లూ|light blue|లేత నీలం"], ["green", "green|ఆకుపచ్చ|పచ్చ రంగు|గ్రీన్|aakupacha|akupacha"], ["marigold", "yellow|పసుపు|ఎల్లో|pasupu"], ["orange", "orange|నారింజ|కాషాయ|ఆరెంజ్|saffron|kashaya"], ["blush", "pink|గులాబీ|పింక్|gulabi"],
  ["party", "violet|purple|ఊదా|వంగపండు|పర్పుల్|ooda"], ["maroon", "maroon|మెరూన్"], ["white", "white|తెలుపు|తెల్ల|వైట్|telupu|tella"], ["black", "black|నలుపు|నల్ల|బ్లాక్|nalupu|nalla"], ["ivory", "gold|golden|బంగారు|గోల్డ్|bangaru|cream|క్రీమ్"], ["teal", "teal"]];
// what each drawing looks best in; "వేరే డిజైన్" takes the next one
const LOOKS = { diwali: ["night", "maroon", "party", "black"], ugadi: ["marigold", "green", "maroon"], dasara: ["maroon", "marigold", "orange"], bonalu: ["marigold", "maroon", "party"], puja: ["maroon", "ivory", "orange"], wedding: ["ivory", "maroon", "blush"], ganesh: ["orange", "marigold", "maroon"], sankranti: ["sky", "marigold", "blush"], eid: ["teal", "night", "green"], christmas: ["red", "green", "navy"],
  newyear: ["night", "black", "party"], holi: ["white", "ivory", "blush"], flag: ["flag"], birthday: ["party", "sky", "blush", "orange"], love: ["blush", "red", "ivory"], baby: ["sky", "blush", "leaf"], house: ["marigold", "leaf", "maroon"], lamp: ["mute", "white", "black"], sunrise: ["marigold", "sky", "blush"], night: ["navy", "night", "black"], flowers: ["blush", "ivory", "maroon", "leaf"], sale: ["red", "orange", "party", "navy"], plain: ["navy", "white", "teal", "maroon"] };
const SIGN_LOOK = { blood: ["red", "white", "blush"], health: ["teal", "white", "red"], drop: ["sky", "teal", "navy"], water: ["sky", "teal", "navy"], tree: ["green", "leaf", "teal"], farm: ["green", "marigold", "leaf"], clean: ["leaf", "teal", "sky"], vote: ["navy", "white", "orange"], food: ["orange", "marigold", "maroon"], shield: ["navy", "teal", "red"], phone: ["navy", "party", "teal"], road: ["marigold", "black", "navy"], cup: ["maroon", "navy", "black"], music: ["party", "night", "orange"], kid: ["sky", "blush", "party"], sun: ["marigold", "orange", "sky"], pray: ["maroon", "ivory", "orange"], shop: ["orange", "red", "party"], tag: ["red", "orange", "party"], law: ["maroon", "navy", "ivory"], book: ["navy", "sky", "leaf"], money: ["green", "navy", "ivory"] };

const KINDS = ["greet", "invite", "notice", "sale", "remember", "card"], ICONS = ["date", "time", "place", "phone", "price", "web", "person", "info", "mail"];
// ---------- the drawing from the words, when a brain named none (or a wrong one) ----------
const ART = [["diwali", "దీపావళి|దివాలీ|diwali|deepavali|deepawali"], ["ugadi", "ఉగాది|ugadi"], ["sankranti", "సంక్రాంతి|భోగి|కనుమ|sankranthi?|bhogi|kanuma|pongal"], ["dasara", "దసరా|విజయదశమి|నవరాత్రి|dasara|dussehra|navratri"], ["bonalu", "బోనాల|బతుకమ్మ|bonalu|bathukamma"], ["ganesh", "వినాయక|గణేశ|గణపతి|ganesh|vinayaka"], ["eid", "రంజాన్|బక్రీద్|ఈద్|మొహర్రం|\\beid\\b|ramzan|ramadan|bakrid"], ["christmas", "క్రిస్మస్|christmas|xmas"], ["newyear", "నూతన సంవత్సర|కొత్త సంవత్సర|న్యూ ఇయర్|new year"], ["holi", "హోలీ|హోళీ|\\bholi\\b"],
  ["flag", "స్వాతంత్ర్య|స్వతంత్ర|గణతంత్ర|రిపబ్లిక్ డే|independence|republic day|జెండా"], ["wedding", "వివాహ|పెళ్ళి|పెళ్లి|కళ్యాణ|నిశ్చితార్థ|wedding|marriage|engagement"], ["house", "గృహప్రవేశ|గృహ ప్రవేశ|house ?warming|gruhapravesam"], ["baby", "నామకరణ|బారసాల|ఊయల|అన్నప్రాశన|శ్రీమంత|సీమంత|baby shower|naming ceremony|cradle"], ["birthday", "పుట్టినరోజు|పుట్టిన రోజు|జన్మదిన|బర్త్ ?డే|birthday"],
  ["lamp", "శ్రద్ధాంజలి|వర్ధంతి|దశదిన|కర్మ|సంతాప|నివాళి|condolence|tribute|rest in peace|in memory"], ["puja", "పూజ|వ్రతం|జాతర|ఉత్సవ|బ్రహ్మోత్సవ|శివరాత్రి|శ్రీరామనవమి|శ్రీరామ నవమి|కృష్ణాష్టమి|వరలక్ష్మ|భజన|యజ్ఞ|హోమం|puja|pooja|jatara|temple|shivaratri|rama navami|janmashtami"], ["sunrise", "శుభోదయ|good morning"], ["night", "శుభరాత్రి|good night"], ["love", "పెళ్లిరోజు|పెళ్లి రోజు|anniversary|valentine"], ["sale", "ఆఫర్|డిస్కౌంట్|తగ్గింపు|సేల్|\\bsale\\b|offer|discount"]];
const SIGN = [["blood", "రక్తదాన|రక్త|blood"], ["vote", "ఓటు|ఓటర్|ఎన్నిక|\\bvote|election"], ["phone", "సైబర్|ఓటిపి|ఓటీపీ|otp|cyber|online fraud|ఆన్‌?లైన్ మోస|ఫోన్"], ["water", "నీటి|నీరు|నీళ్ళ|నీళ్ల|water"], ["tree", "మొక్క|చెట్ల|చెట్టు|పర్యావరణ|వనమహోత్సవ|tree|plant|environment"], ["farm", "రైతు|వ్యవసాయ|పంట|ఎరువు|విత్తన|farmer|crop|agri"], ["clean", "పరిశుభ్ర|స్వచ్ఛ|చెత్త|ప్లాస్టిక్|clean|garbage|plastic|swachh"], ["health", "ఆరోగ్య|వైద్య|టీకా|పోలియో|డెంగ్యూ|జ్వరం|క్యాన్సర్|యోగా|health|medical|vaccin|polio|dengue|cancer|yoga"], ["road", "రోడ్డు|ట్రాఫిక్|హెల్మెట్|road|traffic|helmet"], ["book", "చదువు|పాఠశాల|బడి|స్కూల్|కాలేజీ|ట్యూషన్|కోచింగ్|పుస్తక|విద్య|school|college|tuition|coaching|education|exam|library"], ["money", "బ్యాంక్|లోన్|రుణ|పొదుపు|పన్ను|bank|loan|saving|\\btax"], ["law", "చట్ట|న్యాయ|హక్కు|లోక్ అదాలత్|legal|law|court|rights"], ["cup", "పోటీ|టోర్నమెంట్|విజేత|బహుమతి|competition|tournament|winner|championship"], ["ball", "క్రికెట్|కబడ్డీ|వాలీబాల్|క్రీడ|cricket|kabaddi|volleyball|sports"], ["food", "అన్నదాన|భోజన|టిఫిన్|హోటల్|బిర్యానీ|ఫుడ్|food|meals|restaurant|catering|tiffin"], ["music", "సంగీత|పాటల|నృత్య|డాన్స్|music|dance|concert"], ["kid", "పిల్లల|బాలల|అంగన్‌?వాడీ|children|\\bkids"], ["work", "ఉద్యోగ|జాబ్|నియామక|\\bjobs?\\b|vacancy|hiring|recruit"], ["paper", "రేషన్|పెన్షన్|సర్టిఫికెట్|పట్టా|రీ ?సర్వే|దరఖాస్తు|application|certificate|pension|survey|census|జనగణన|జనాభా"], ["shop", "షాపు|దుకాణ|స్టోర్|shop|store|showroom"], ["pray", "ప్రార్థన|prayer|church"], ["people", "సమావేశ|సభ|గ్రామసభ|మీటింగ్|సదస్సు|శిబిర|meeting|gram ?sabha|camp|conference"], ["shield", "భద్రత|జాగ్రత్త|రక్షణ|safety|safe|alert|beware"], ["house", "ఇల్లు|ఇళ్ల|ఫ్లాట్|స్థలం అమ్మ|house|flat|plot|real estate"]];
const find = (list, words) => { const t = String(words || "").replace(/[\u200b-\u200d]/g, "").toLowerCase(); let best = "", n = 1e9; for (const [k, re] of list) { const m = new RegExp(re, "iu").exec(t); if (m && m.index < n) { n = m.index; best = k; } } return best; };
const artOf = words => find(ART, words), signOf = words => find(SIGN, words);

/** What a brain wrote (or code), made safe. null: no words for a poster. */
function clean(content) {
  const s = content && typeof content === "object" ? (content.poster && typeof content.poster === "object" ? content.poster : content) : {};
  const o = { kind: KINDS.includes(s.kind) ? s.kind : "", title: str(s.title, 120) };
  for (const [k, n] of [["kicker", 90], ["sub", 220], ["call", 110], ["from", 120]]) { const v = str(s[k], n); if (v) o[k] = v; }
  const pts = (Array.isArray(s.points) ? s.points : typeof s.points === "string" ? s.points.split(/\n+/) : []).map(x => str(x && typeof x === "object" ? x.t || x.text : x, 170).replace(/^(?:[•●▪*-]|\d{1,2}[.)])\s+/, "")).filter(Boolean).slice(0, 8); if (pts.length) o.points = pts;
  if (s.big && typeof s.big === "object" && str(s.big.n)) o.big = { n: str(s.big.n, 24), t: str(s.big.t, 60) }; else if (str(s.big)) o.big = { n: str(s.big, 24), t: "" };
  const facts = (Array.isArray(s.facts) ? s.facts : []).map(x => typeof x === "string" ? { i: "", t: str(x, 140) } : { i: ICONS.includes(x && x.i) ? x.i : "", t: str(x && x.t, 140) }).filter(x => x.t).slice(0, 7).map(x => ({ i: x.i || factIcon(x.t), t: x.t })); if (facts.length) o.facts = facts;
  if (!o.title) { if (o.kicker) { o.title = o.kicker; delete o.kicker; } else if (pts.length) { o.title = pts.shift(); if (!pts.length) delete o.points; } else return null; }
  const same = (a, b) => a && b && a.replace(/[\s.!]+/g, "") === b.replace(/[\s.!]+/g, ""); for (const k of ["kicker", "sub", "call", "from"]) if (same(o[k], o.title)) delete o[k];
  if (o.kicker && o.from && (same(o.kicker, o.from) || o.from.includes(o.kicker))) delete o.kicker; else if (o.kicker && o.from && o.kicker.includes(o.from)) delete o.from;
  const words = [o.title, o.kicker, o.sub, ...(o.points || []), s.about].filter(Boolean).join(" ");
  o.art = A.SCENES.includes(s.art) ? s.art : A.SIGNS.includes(s.art) ? "" : artOf(words); if (!o.kind) o.kind = o.art === "lamp" ? "remember" : o.art === "sale" ? "sale" : o.art && !o.points ? "greet" : "notice";
  if (o.kind === "remember") o.art = "lamp"; if (o.kind === "notice" && !A.SCENES.includes(s.art) && o.art !== "flag") o.art = "plain"; if (o.kind === "sale" && !["diwali", "ugadi", "sankranti", "dasara", "christmas", "newyear", "eid"].includes(o.art)) o.art = "sale"; if (o.kind === "card") o.art = "plain"; if (!o.art) o.art = o.kind === "greet" || o.kind === "invite" ? "flowers" : "plain";
  o.sign = A.SIGNS.includes(s.sign) ? s.sign : A.SIGNS.includes(s.art) ? s.art : signOf(words) || signOf(s.about) || (o.kind === "sale" ? "tag" : o.kind === "card" ? "" : "mega"); if (!o.sign) delete o.sign;
  o.shape = SHAPES[s.shape] || /^\d+(?:\.\d+)?:\d+(?:\.\d+)?$/.test(String(s.shape || "")) ? s.shape : o.kind === "card" ? "card" : "portrait";
  if (T[s.colour]) o.colour = s.colour; const n = Math.floor(Number(s.look)); if (n > 0 && n < 1000) o.look = n;
  if (/^[a-f0-9]{24}$/.test(String(s.photo || ""))) o.photo = s.photo;
  if (str(s.about, 300)) o.about = str(s.about, 300);
  return o;
}
const factIcon = t => /^\D{0,20}\d{1,2}[-./]\d{1,2}[-./]\d{2,4}(?!\d)/.test(t) ? "date" : /\+?\d[\d -]{8,}\d|ఫోన్|సెల్|phone|call/i.test(t) ? "phone" : /@/.test(t) ? "mail" : /www\.|https?:|\.(?:com|in|org|tech|gov)\b/i.test(t) ? "web" : /₹|రూ\.|\bRs\b/i.test(t) ? "price" : /\d ?(?:గం|am|pm|a\.m|p\.m)|ఉదయం|సాయంత్రం|మధ్యాహ్నం|రాత్రి|గంటల/i.test(t) && !/తేదీ|\d{1,2}[-./]\d{1,2}[-./]\d{2,4}/.test(t) ? "time" : /తేదీ|\d{1,2}[-./]\d{1,2}[-./]\d{2,4}|జనవరి|ఫిబ్రవరి|మార్చి|ఏప్రిల్|\bమే\b|జూన్|జూలై|ఆగస్టు|సెప్టెంబర్|అక్టోబర్|నవంబర్|డిసెంబర్|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b|వారం\b/i.test(t) ? "date" : /వద్ద|హాలు|హాల్|కార్యాలయ|గ్రామం|స్థలం|వేదిక|రోడ్|వీధి|\b(?:at|hall|office|venue|road|street|village)\b/i.test(t) ? "place" : "info";
const NAMES = { te: { greet: "శుభాకాంక్షల కార్డు", invite: "ఆహ్వాన పత్రిక", notice: "పోస్టర్", sale: "ఆఫర్ పోస్టర్", remember: "శ్రద్ధాంజలి పోస్టర్", card: "విజిటింగ్ కార్డు", banner: "బ్యానర్" }, en: { greet: "greeting card", invite: "invitation", notice: "poster", sale: "offer poster", remember: "tribute poster", card: "visiting card", banner: "banner" } };
const nameOf = (s, te) => { const [w, h] = sizeOf(s.shape), n = NAMES[te ? "te" : "en"]; return w / h > 1.7 && s.kind !== "card" && s.shape !== "thumb" ? n.banner : n[s.kind] || n.notice; };
/** The words as numbered lines, for the letter page. */
function lines(content) {
  const s = clean(content); if (!s) return []; const out = [`🖼 ${s.title}`]; const [w, h] = sizeOf(s.shape);
  if (s.kicker) out.unshift(s.kicker); if (s.sub) out.push(s.sub); if (s.big) out.push(`★ ${s.big.n}${s.big.t ? " " + s.big.t : ""}`); (s.points || []).forEach(x => out.push("• " + x));
  const E = { date: "📅", time: "🕘", place: "📍", phone: "📞", price: "💰", web: "🌐", person: "👤", mail: "✉️", info: "ℹ️" }; (s.facts || []).forEach(x => out.push(`${E[x.i]} ${x.t}`)); if (s.call) out.push("👉 " + s.call); if (s.from) out.push("— " + s.from);
  out.push(`[🖼 ${isTe(s.title) ? "ఫోటో" : "Picture"} ${w * 2}×${h * 2}${s.photo ? (isTe(s.title) ? ", మీ ఫోటోతో" : ", with your photo") : ""}]`); return out;
}

// ---------- "ఎరుపు రంగులో చెయ్యి", "స్టేటస్ సైజులో", "6x3 అడుగుల ఫ్లెక్సీ", "వేరే డిజైన్": by code ----------
const SHAPE_WORDS = [["story", "(?:whats ?app |వాట్సాప్ |watsap )?(?:status|స్టేటస్|స్టేటస్కి|statuski|story|స్టోరీ)(?: ?(?:size|సైజు|సైజ్|కి|కోసం|కు|ki|kosam))*"], ["square", "square|చదరం(?:గా)?|స్క్వేర్|(?:dp|డీపీ|డిపి)(?: ?(?:size|సైజు))?|instagram(?: post)?|ఇన్స్టాగ్రామ్(?: పోస్ట్)?"], ["a4", "a ?4|ఏ ?4|ఏ ?ఫోర్|notice ?board|నోటీసు? ?బోర్డు?(?: ?(?:కి|లో))?"], ["thumb", "thumb ?nail|థంబ్ ?నెయిల్|థమ్ ?నెయిల్"], ["banner", "banner|బ్యానర్|flexi|flexy|\\bflex\\b|ఫ్లెక్సీ|ఫ్లెక్స్|hoarding|హోర్డింగ్|name ?board|sign ?board|నేమ్ ?బోర్డు?|సైన్ ?బోర్డు?|(?:షాపు|షాప్|దుకాణం) ?బోర్డు?|shop ?board"], ["landscape", "landscape|అడ్డంగా|adda(?:m|n)ga|horizontal"], ["portrait", "portrait|నిలువుగా|niluvuga|vertical"], ["card", "(?:visiting|business|విజిటింగ్|బిజినెస్) ?(?:card|కార్డ్|కార్డు)"]];
const bare = t => String(t || "").replace(/[\u200b-\u200d\ufeff]/g, "").replace(/\s+/g, " ").trim();
const FEET = /(\d+(?:\.\d+)?) ?(?:feet|foot|ft|అడుగులు?|అడుగుల|adugulu?)? ?(?:x|×|\*|by|బై|ఇంటూ) ?(\d+(?:\.\d+)?) ?(feet|foot|ft|inch(?:es)?|in\b|cm|అడుగులు?|అడుగుల|అంగుళాలు?|అంగుళాల|adugulu?|size|సైజు)/iu;
const B = "(?<![\\p{L}\\p{M}])", END = "(?:గా|లో|ga|lo)?(?![\\p{L}\\p{M}])";
function shapeIn(q) { const t = bare(q), m = FEET.exec(t); if (m && Number(m[1]) > 0 && Number(m[2]) > 0) return { shape: `${m[1]}:${m[2]}`, said: m[0] }; for (const [s, re] of SHAPE_WORDS) { const x = new RegExp(B + "(?:" + re + ")" + END, "iu").exec(t); if (x) return { shape: s, said: x[0] }; } return null; }
function colourIn(q) { const t = bare(q); for (const [k, re] of COLOURS) { const x = new RegExp(B + "(?:" + re + ")(?:(?: ?(?:రంగు|కలర్|colou?r|rangu|background|బ్యాక్ ?గ్రౌండ్))+(?:లో|లోకి|గా|కి|lo|ga)?|గా|లో|ga|lo)?(?![\\p{L}\\p{M}])", "iu").exec(t); if (x) return { colour: k, said: x[0] }; } return null; }
const LOOK = /(?:వేరే|ఇంకో|ఇంకొక|మరో|మరొక|కొత్త|another|different|new|vere|inko) ?(?:రకం|రకంగా|type)? ?(?:డిజైన్|మోడల్|స్టైల్|లుక్|design|model|style|look)(?:లో|గా|లోకి|lo|ga)?|(?:డిజైన్|మోడల్|స్టైల్|design|style)(?:ని|ను|ni)? ?(?:మార్చు|మార్చండి|marchu|మార్చి)|change (?:the )?(?:design|style|look)/iu;
const NOPHOTO = /(?:ఫోటో|photo)(?:ని|ను|ni)? ?(?:తీసెయ్యి|తీసేయి|తీసివెయ్యి|వద్దు|teesey\w*|theesey\w*|vaddu)|(?:remove|without) (?:the |my )?photo/iu;
const FILL = new RegExp("^(?:the|a|an|it|this|that|in|to|as|into|for|make|change|give|me|please|size|colou?r|background|with|and|same|now|poster|card|banner|picture|photo|image|పోస్టర్(?:ని|ను)?|కార్డు?(?:ని|ను)?|బ్యానర్(?:ని|ను)?|ఫ్లెక్సీ(?:ని|ను)?|ఫోటో|బొమ్మ|ఇమేజ్|దీన్ని|దాన్ని|ఇది|అది|ఇదే|అదే|దీనిని|ఈ|ఆ|నాకు|ఒక|ఇప్పుడు|రంగు|రంగులో|కలర్|సైజు|సైజ్|సైజులో|కి|కోసం|లో|గా|ని|కూడా|చెయ్యి|చేయి|చెయ్|చేయండి|చెయ్యండి|మార్చు|మార్చండి|మార్చి|ఇవ్వు|ఇవ్వండి|ఇయ్యి|కావాలి|పెట్టు|చేసి|చేసివ్వు|బాగాలేదు|dini|dinni|danni|deenni|idi|adi|ide|cheyyi|cheyi|chey|marchu|marchi|ivvu|kavali|pettu|chesi|rangu|rangulo|lo|ga|ki|kosam|naku|oka)$", "iu");
/** null, or { set: { shape, colour, look+, photo }, only } (only: nothing but the look is to change). */
function restyle(q) {
  let t = bare(q); const set = {}, cut = x => { t = t.replace(x, " "); };
  const l = LOOK.exec(t); if (l) { set.next = true; cut(l[0]); } const n = NOPHOTO.exec(t); if (n) { set.photo = ""; cut(n[0]); }
  const s = shapeIn(t); if (s) { set.shape = s.shape; cut(s.said); } const k = colourIn(t); if (k) { set.colour = k.colour; cut(k.said); }
  if (!Object.keys(set).length) return null;
  return { set, only: t.replace(/[.,!?;:"'()“”‘’\-–—]/g, " ").split(/\s+/).filter(Boolean).every(w => FILL.test(w)) };
}
function apply(content, set) { const s = clean(content); if (!s) return null; if (set.next) { s.look = (s.look || 0) + 1; delete s.colour; } if (set.shape) s.shape = set.shape; if (set.colour) s.colour = set.colour; if (set.photo === "") delete s.photo; else if (set.photo) s.photo = set.photo; return { poster: s }; }

// ---------- the page ----------
let FONTS = null;
function fontCss() {
  if (FONTS != null) return FONTS;
  const b64 = n => fs.readFileSync(path.join(__dirname, "fonts", n)).toString("base64"), TE = "U+0C00-0C7F,U+200C-200D,U+25CC,U+0951-0952,U+0964-0965", LA = "U+0000-00FF,U+0131,U+0152-0153,U+2000-200B,U+2010-206F,U+20B9,U+2122", one = (fam, file, w, range, kind = "woff2") => { try { return `@font-face{font-family:"${fam}";font-weight:${w};src:url(data:font/${kind};base64,${b64(file)})${range ? ";unicode-range:" + range : ""}}`; } catch (e) { return ""; } };
  return FONTS = [["Anek", "AnekTelugu-Bold"], ["Baloo", "BalooTammudu-Bold"], ["Krishna", "SreeKrushnadevaraya"]].flatMap(([f, n]) => [one(f, n + "-telugu.woff2", 800, TE), one(f, n + "-latin.woff2", 800, LA)]).concat(one("Habit", "HindGuntur-Regular.ttf", 400, "", "ttf"), one("Habit", "HindGuntur-Bold.ttf", 700, "", "ttf")).join("\n");
}
const HEAD = { greet: "Baloo", invite: "Krishna", notice: "Anek", sale: "Baloo", remember: "Krishna", card: "Anek" };
const CSS = `*{box-sizing:border-box;margin:0;padding:0}html,body{width:var(--w);height:var(--h);overflow:hidden}body{font:400 16px/1.42 "Habit","Noto Sans Telugu",sans-serif;color:var(--ink);-webkit-print-color-adjust:exact;--t:1;--b:1}
.pg{position:relative;width:var(--w);height:var(--h);overflow:hidden;background:linear-gradient(170deg,var(--g1),var(--g2) 55%,var(--g3))}.art{position:absolute;inset:0}.in{position:absolute;display:flex;flex-direction:column;justify-content:center;align-items:stretch;text-align:center}
.col{display:flex;flex-direction:column;gap:calc(var(--u)*2.1*var(--b))}h1{font:800 calc(var(--u)*var(--ts)*var(--t))/1.24 var(--hf),"Habit",sans-serif;color:var(--hc);text-wrap:balance;letter-spacing:-.005em}.te h1{line-height:1.36}
.k{font-weight:700;font-size:calc(var(--u)*3.3*var(--b));line-height:1.4;color:var(--gold);text-wrap:balance}.s{font-size:calc(var(--u)*3.2*var(--b));text-wrap:balance}.sm .s{font-weight:700}
.pts{display:flex;flex-direction:column;gap:calc(var(--u)*1.2*var(--b));text-align:left;list-style:none}.pts li{display:flex;gap:calc(var(--u)*1.4*var(--b));align-items:center;background:var(--soft);border-radius:calc(var(--u)*1.4);padding:calc(var(--u)*1.05*var(--b)) calc(var(--u)*1.8*var(--b));font-size:calc(var(--u)*2.75*var(--b));line-height:1.36}
.pts i{flex:0 0 auto;width:calc(var(--u)*3.9*var(--b));height:calc(var(--u)*3.9*var(--b));border-radius:50%;background:var(--acc);display:grid;place-items:center;padding:calc(var(--u)*.75*var(--b))}.pts svg{width:100%;height:100%}
.fx{display:flex;flex-wrap:wrap;justify-content:center;gap:calc(var(--u)*1*var(--b)) calc(var(--u)*2.6*var(--b))}.fx div{display:flex;align-items:center;gap:calc(var(--u)*1*var(--b));font-weight:700;font-size:calc(var(--u)*2.75*var(--b));line-height:1.35;text-align:left}.fx svg{flex:0 0 auto;width:calc(var(--u)*3.3*var(--b));height:calc(var(--u)*3.3*var(--b))}
.fc div{font-size:calc(var(--u)*3.2*var(--b))}
.call{align-self:center;background:var(--acc);color:var(--onacc);font-weight:700;font-size:calc(var(--u)*2.9*var(--b));line-height:1.35;border-radius:calc(var(--u)*3.4);padding:calc(var(--u)*1*var(--b)) calc(var(--u)*3.4*var(--b));text-wrap:balance}
.from{font-weight:700;font-size:calc(var(--u)*3.1*var(--b));color:var(--on);text-wrap:balance}.ph{align-self:center;width:var(--ph);height:var(--ph);border-radius:50%;object-fit:cover;border:calc(var(--u)*.8) solid var(--gold);box-shadow:0 0 0 calc(var(--u)*.35) var(--g2);flex:0 0 auto}
.big{align-self:center;display:flex;flex-direction:column;align-items:center;background:var(--acc);color:var(--onacc);border-radius:calc(var(--u)*2.4);padding:calc(var(--u)*.8*var(--b)) calc(var(--u)*4*var(--b));transform:rotate(-2.5deg)}.big b{font:800 calc(var(--u)*9*var(--b))/.92 "Baloo","Habit";padding-top:.16em;white-space:nowrap}.big span{font-weight:700;font-size:calc(var(--u)*2.8*var(--b))}
.sg{align-self:center;flex:0 0 auto;width:calc(var(--u)*17*var(--m,1));height:calc(var(--u)*17*var(--m,1));border-radius:50%;background:var(--sgb);display:grid;place-items:center;padding:calc(var(--u)*2.8*var(--m,1))}.sg svg{width:100%;height:100%}
.strip{background:var(--sb);color:var(--si);border-radius:calc(var(--u)*1.8);padding:calc(var(--u)*1.7*var(--b)) calc(var(--u)*2.2*var(--b))}.rule{align-self:center;display:flex;align-items:center;gap:calc(var(--u)*1.2);color:var(--gold)}.rule:before,.rule:after{content:"";width:calc(var(--u)*11);height:calc(var(--u)*.25);background:currentColor}.rule i{width:calc(var(--u)*1.3);height:calc(var(--u)*1.3);background:currentColor;transform:rotate(45deg)}
.frame{position:absolute;border:calc(var(--u)*.42) solid var(--gold);border-radius:calc(var(--u)*1.4)}.frame:after{content:"";position:absolute;inset:calc(var(--u)*.7);border:calc(var(--u)*.14) solid var(--gold);border-radius:calc(var(--u)*.9)}
.two{display:grid;grid-template-columns:var(--cols,1.05fr 1fr);gap:calc(var(--u)*5);align-items:center}.two .col{min-width:0}.left{text-align:left}.left .k,.left h1,.left .s{text-align:left}.left .call,.left .sg,.left .big{align-self:flex-start}.fl{flex-direction:column;align-items:flex-start;justify-content:flex-start}.fc{flex-direction:column;align-items:center}
.bar{position:absolute;left:0;top:0;bottom:0;background:var(--acc)}`;
const lum = hex => { const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const onColour = hex => lum(hex) > 0.32 ? "#2a1408" : "#ffffff";

/** photos: id → a data: picture (files.js keeps them). → { html, w, h, spec } */
function page(content, photos) {
  const s = clean(content); if (!s) throw new Error("no words for a poster");
  const [w, h] = sizeOf(s.shape), wide = w > h * 1.25, u = Math.sqrt(w * h) / 100 * (w / h > 2.4 || h / w > 2.4 ? 0.9 : 1), te = isTe([s.title, s.sub].join(" "));
  const looks = s.art === "plain" ? SIGN_LOOK[s.sign] || LOOKS.plain : LOOKS[s.art] || LOOKS.plain, k = s.look || 0, tn = s.colour || (s.kind === "card" && !s.look ? "white" : looks[k % looks.length]), t = T[tn], alt = k % 2;
  const seed = s.title, photo = s.photo && photos ? photos(s.photo) : "", sc = A.scene(s.art, w, h, t, seed, { photo: !!photo }), body = (s.points || []).length + (s.facts || []).length + (s.big ? 1 : 0) + (s.call ? 1 : 0);
  const H1 = `<h1>${esc(s.title)}</h1>`, K = s.kicker ? `<div class="k">${esc(s.kicker)}</div>` : "", S = s.sub ? `<div class="s">${esc(s.sub)}</div>` : "", F = s.from ? `<div class="from">${esc(s.from)}</div>` : "", C = s.call ? `<div class="call">${esc(s.call)}</div>` : "", BIG = s.big ? `<div class="big"><b>${esc(s.big.n)}</b>${s.big.t ? `<span>${esc(s.big.t)}</span>` : ""}</div>` : "";
  const onacc = onColour(t.acc), PTS = s.points ? `<ul class="pts">${s.points.map(x => `<li><i>${A.line("tick", onacc, 3.4)}</i><span>${esc(x)}</span></li>`).join("")}</ul>` : "", fact = (colour, cls = "") => s.facts ? `<div class="fx ${cls}">${s.facts.map(x => `<div>${A.line(x.i, colour)}<span>${esc(x.t)}</span></div>`).join("")}</div>` : "";
  const PH = photo ? `<img class="ph" src="${photo}">` : "", RULE = `<div class="rule"><i></i></div>`, sgb = t.dark ? "#ffffff" : t.acc, SG = s.sign ? `<div class="sg">${A.motif(s.sign, t.dark ? t.bg[1] : "#ffffff", t.dark ? "#ffffff" : t.acc)}</div>` : "";
  const strip = t.dark ? ["#ffffff", t.bg[1]] : [t.bg[0] === "#ffffff" || t.bg[0] === "#fffdf8" ? t.acc : t.ink, "#ffffff"], STRIP = s.facts ? `<div class="strip">${fact(strip[1], wide && s.facts.length > 1 ? "fl" : "")}</div>` : "";
  let inner, extra = "", pad = sc.pad.slice(), ts = 9, cls = "", ph = 24, hc = t.dark ? t.gold : t.on, extraVars = "";
  if (s.kind === "greet") { ts = 10.5; cls = "sm"; if (wide && photo) inner = `<div class="two" style="--cols:auto 1fr"><div class="col">${PH}</div><div class="col">${K}${H1}${S}${PTS}${fact(t.gold)}${C}${F}</div></div>`; else inner = `<div class="col">${PH}${K}${H1}${S}${PTS}${BIG}${fact(t.gold)}${C}${F}</div>`; ph = wide ? 38 : 32; if (photo && wide) pad = [Math.min(pad[0], h * 0.13), pad[1] * 0.6, Math.min(pad[2], h * 0.16), pad[3] * 0.6]; }
  else if (s.kind === "invite") {
    ts = 7.6; const m = u * 2.6; if (!["wedding", "ugadi", "house", "puja", "dasara", "ganesh", "bonalu"].includes(s.art)) extra = `<div class="frame" style="inset:${m}px"></div>`; else if (!wide) pad = pad.map((x, i) => i % 2 ? Math.max(x, w * 0.1) : x);
    inner = wide && body > 1 ? `<div class="two"><div class="col">${PH}${K}${H1}${S}</div><div class="col">${fact(t.gold, "fc")}${PTS}${C}${F}</div></div>` : `<div class="col">${PH}${K}${H1}${RULE}${S}${PTS}${fact(t.gold, "fc")}${C}${F}</div>`; if (wide && body > 1) pad = pad.map((x, i) => i % 2 ? Math.min(x, w * 0.09) : x); }
  else if (s.kind === "remember") { ts = 7.6; ph = wide ? 34 : 27; if (photo && !wide) pad[2] *= 0.85; hc = t.on; extra = `<div class="frame" style="inset:${u * 2.4}px"></div>`; inner = wide && photo ? `<div class="two" style="--cols:auto 1fr"><div class="col">${PH}</div><div class="col">${K}${H1}${S}${PTS}${fact(t.gold, "fc")}${C}${F}</div></div>` : `<div class="col">${K}${PH}${H1}${RULE}${S}${PTS}${fact(t.gold, "fc")}${C}${F}</div>`; if (wide && photo) pad[3] = pad[1]; }
  else if (s.kind === "card") { ts = 9; hc = t.dark ? t.gold : t.on; pad = [h * 0.1, w * 0.06, h * 0.1, w * 0.1]; extra = `<div class="bar" style="width:${w * 0.045}px"></div>`; inner = `<div class="col left">${wide && (photo || s.sign) ? `<div class="two" style="--cols:1fr auto"><div class="col" style="gap:${u * 0.6}px">${K}${H1}${S}</div>${photo ? PH : SG}</div>` : K + PH + H1 + S}${PTS}${fact(t.dark ? t.gold : t.acc, "fl")}${C}${F}</div>`; ph = 24; }
  else if (s.kind === "sale") { ts = 10; ph = 26; const top = PH || (s.big ? "" : SG); inner = wide ? `<div class="two"><div class="col">${K}${H1}${S}${BIG}</div><div class="col">${top}${PTS}${C}${STRIP}${F}</div></div>` : `<div class="col">${top}${K}${H1}${S}${BIG}${PTS}${C}${STRIP}${F}</div>`; if (wide && !top && !PTS && !C && !STRIP) inner = `<div class="col">${K}${H1}${S}${BIG}${F}</div>`; if (!wide && s.art === "sale") pad = pad.map((x, i) => i % 2 ? w * 0.07 : x); }
  else {                                                            // notice: awareness, meetings, camps, announcements
    ts = 8.4; ph = 24; const top = PH || SG; const flag = s.art === "flag"; if (!wide) pad = pad.map((x, i) => i % 2 ? w * 0.07 : x);
    if (wide) { inner = PTS || STRIP || C ? `<div class="two"><div class="col left">${body > 5 || STRIP && !PTS ? "" : top}${K}${H1}${S}${body > 5 ? "" : F}</div><div class="col">${STRIP && !PTS ? top : ""}${PTS}${STRIP}${C}${body > 5 ? F : ""}</div></div>` : `<div class="two" style="--cols:auto 1fr"><div class="col">${top}</div><div class="col left">${K}${H1}${S}${F}</div></div>`; if (!PTS && !STRIP && !C) extraVars = "--m:1.5;"; }
    else if (alt && !flag) { extra = `<div class="bar" style="width:${w * 0.03}px"></div>`; pad[3] = w * 0.1; inner = `<div class="col left">${top}${K}${H1}${S}${PTS}${STRIP}${C}${F}</div>`; }
    else inner = `<div class="col">${top}${K}${H1}${S}${PTS}${STRIP}${C}${F}</div>`; }
  pad = pad.map((x, i) => Math.max(x, (i % 2 ? w : h) * 0.045, u * 4));
  // a headline of many words begins smaller; one of a word or two may be huge
  const n = [...s.title.replace(/[\u0c3e-\u0c4d]/g, "")].length; ts *= n < 9 ? 1.35 : n < 16 ? 1.15 : n < 30 ? 1 : n < 50 ? 0.82 : 0.68; if (s.kind === "card") ts = Math.min(ts, 10);
  const vars = `--w:${w}px;--h:${h}px;--u:${u.toFixed(3)}px;--ts:${ts.toFixed(2)};--ph:${(u * ph).toFixed(1)}px;--ink:${t.ink};--on:${t.on};--acc:${t.acc};--gold:${t.gold};--soft:${t.soft};--onacc:${onacc};--hc:${hc};--hf:"${HEAD[s.kind]}";--g1:${t.bg[0]};--g2:${t.bg[1]};--g3:${t.bg[2]};--sgb:${sgb};--sb:${strip[0]};--si:${strip[1]};--tm:${wide ? 1.8 : 1.3};--bm:${wide ? 1.7 : 1.35};${extraVars}`;
  return { w, h, spec: s, theme: tn, html: `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(s.title)}</title><style>${fontCss()}\n:root{${vars}}\n${CSS}\n@page{size:${w}px ${h}px;margin:0}</style></head><body><div class="pg ${te ? "te" : ""}">${sc.svg}${extra}<div class="in ${cls}" id="in" style="top:${pad[0]}px;right:${pad[1]}px;bottom:${pad[2]}px;left:${pad[3]}px">${inner}</div></div></body></html>` };
}
const HOW = `{"kind":"greet" (a wish) | "invite" (an invitation) | "notice" (awareness, meeting, camp, announcement) | "sale" (shop, offer) | "remember" (a tribute to one who died) | "card" (visiting card: title = the person's name, sub = their work),
 "title":"<the headline: 2 to 7 words, the biggest letters>","kicker":"<a few words above the headline: who, or for whom>","sub":"<one sentence under it>","big":{"n":"<one big offer or figure THEY gave, e.g. 50%>","t":"<what it is>"},
 "points":["<short line, at most 9 words>"] (0 to 6),"facts":[{"i":"date"|"time"|"place"|"phone"|"price"|"web"|"person"|"info","t":"<the fact as they gave it>"}],"call":"<what to do, 2 to 6 words>","from":"<who gives it>",
 "art":"<one of: ${A.SCENES.join(", ")}>","sign":"<for a notice or sale, one of: ${A.SIGNS.join(", ")}>"}`;
module.exports = { clean, lines, page, sizeOf, shapeIn, colourIn, restyle, apply, nameOf, artOf, signOf, factIcon, bare, isTe, HOW, THEMES: Object.keys(T) };
