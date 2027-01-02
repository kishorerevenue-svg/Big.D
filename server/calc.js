// 🧮 HABIT'S EXACT CALCULATOR (the owner, 17 Dec: "yes, start with exact calculations").
// A language brain guesses numbers; this file works them out. It reads an everyday question in Telugu, Tenglish or English:
// sums, percent, interest (bank % and the village "2 రూపాయల వడ్డీ"), EMI, land (acres, cents, guntas, gajalu, sq.ft, hectares),
// adding extents (Ac.1.20 + Ac.0.85), the price of land, a plot's size from its sides, days between dates.
//   direct(q, lang) → a finished answer, only when EVERY word of the question was understood; else null
//   block(q)        → the worked-out result as a fact for whichever brain answers ("" when there is none)
//   tableProblems(content) → totals in a Word/Excel table that don't match their rows
// Careful by design: survey numbers (24/2), file numbers, phone numbers and dates are never taken as sums, and when the
// question can be read in two ways nothing is said here — the brain asks. Numbers are exact fractions, not floating point.

// ---------- exact numbers: [top, bottom] as BigInt ----------
const gcd = (a, b) => { a = a < 0n ? -a : a; while (b) [a, b] = [b, a % b]; return a || 1n; };
const F = (n, d = 1n) => { if (d < 0n) { n = -n; d = -d; } const g = gcd(n, d); return [n / g, d / g]; };
const dec = s => { const [a, b = ""] = String(s).split("."); return F(BigInt((a || "0") + b), 10n ** BigInt(b.length)); };
const add = (a, b) => F(a[0] * b[1] + b[0] * a[1], a[1] * b[1]), sub = (a, b) => add(a, [-b[0], b[1]]);
const mul = (a, b) => F(a[0] * b[0], a[1] * b[1]), div = (a, b) => F(a[0] * b[1], a[1] * b[0]);
const cmp = (a, b) => { const x = a[0] * b[1] - b[0] * a[1]; return x < 0n ? -1 : x > 0n ? 1 : 0; };
const ZERO = F(0n), ONE = F(1n), HUN = F(100n);
const num = f => Number(f[0]) / Number(f[1]);

/** A number the Indian way (12,34,567.5). { t, exact } */
function show(f, places = 4) {
  const neg = f[0] < 0n, n = neg ? -f[0] : f[0], p = 10n ** BigInt(places);
  const scaled = n * p, r = scaled / f[1], rest = scaled % f[1];
  const v = rest * 2n >= f[1] ? r + 1n : r;
  let w = (v / p).toString(), d = places ? (v % p).toString().padStart(places, "0").replace(/0+$/, "") : "";
  if (w.length > 3) w = w.slice(0, -3).replace(/\B(?=(\d\d)+$)/g, ",") + "," + w.slice(-3);
  return { t: (neg && v ? "-" : "") + w + (d ? "." + d : ""), exact: rest === 0n };
}
const S = (f, p) => show(f, p).t;
const money = f => { const m = show(f, 2); return "₹" + (/\.\d$/.test(m.t) ? m.t + "0" : m.t); };

// ---------- units ----------
const M2 = div(ONE, dec("0.09290304"));                  // one square metre in square feet
const LAND = {                                           // in square feet
  acre: { f: F(43560n), te: ["ఎకరం", "ఎకరాలు"], en: ["acre", "acres"] },
  cent: { f: dec("435.6"), te: ["సెంటు", "సెంట్లు"], en: ["cent", "cents"] },
  gunta: { f: F(1089n), te: ["గుంట", "గుంటలు"], en: ["gunta", "guntas"] },
  sqyd: { f: F(9n), te: ["చదరపు గజం", "చదరపు గజాలు"], en: ["sq. yard", "sq. yards"] },
  sqft: { f: ONE, te: ["చదరపు అడుగు", "చదరపు అడుగులు"], en: ["sq. foot", "sq. feet"] },
  sqm: { f: M2, te: ["చదరపు మీటరు", "చదరపు మీటర్లు"], en: ["sq. metre", "sq. metres"] },
  hectare: { f: mul(F(10000n), M2), te: ["హెక్టారు", "హెక్టార్లు"], en: ["hectare", "hectares"] },
  ankanam: { f: F(72n), te: ["అంకణం", "అంకణాలు"], en: ["ankanam", "ankanams"] },
};
const TIME = {                                           // in seconds (months and years only inside interest)
  second: { f: ONE, te: ["సెకను", "సెకన్లు"], en: ["second", "seconds"] }, minute: { f: F(60n), te: ["నిమిషం", "నిమిషాలు"], en: ["minute", "minutes"] },
  hour: { f: F(3600n), te: ["గంట", "గంటలు"], en: ["hour", "hours"] }, day: { f: F(86400n), te: ["రోజు", "రోజులు"], en: ["day", "days"] },
  week: { f: F(604800n), te: ["వారం", "వారాలు"], en: ["week", "weeks"] }, month: { te: ["నెల", "నెలలు"], en: ["month", "months"] }, year: { te: ["సంవత్సరం", "సంవత్సరాలు"], en: ["year", "years"] },
};
const DAYS_EN = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const DAYS_TE = ["ఆదివారం", "సోమవారం", "మంగళవారం", "బుధవారం", "గురువారం", "శుక్రవారం", "శనివారం"];

// ---------- words → tokens ----------
const NUMW = {};
const nw = (v, s) => s.split(" ").forEach(w => { NUMW[w] = v; });
nw("1", "ఒకటి ఒక oka okati okka one"); nw("2", "రెండు rendu two"); nw("3", "మూడు moodu mudu three"); nw("4", "నాలుగు nalugu naalugu four");
nw("5", "ఐదు అయిదు aidu ayidu five"); nw("6", "ఆరు aaru six"); nw("7", "ఏడు edu yedu seven"); nw("8", "ఎనిమిది enimidi eight"); nw("9", "తొమ్మిది tommidi thommidi nine");
nw("10", "పది padi ten"); nw("11", "పదకొండు eleven"); nw("12", "పన్నెండు twelve"); nw("13", "పదమూడు thirteen"); nw("14", "పద్నాలుగు fourteen"); nw("15", "పదిహేను padihenu fifteen");
nw("16", "పదహారు sixteen"); nw("17", "పదిహేడు seventeen"); nw("18", "పద్దెనిమిది eighteen"); nw("19", "పంతొమ్మిది nineteen"); nw("20", "ఇరవై iravai twenty"); nw("30", "ముప్పై muppai thirty");
nw("40", "నలభై nalabhai forty"); nw("50", "యాభై యాబై yabhai yabai fifty"); nw("60", "అరవై aravai sixty"); nw("70", "డెబ్బై డెబ్భై debbai seventy"); nw("80", "ఎనభై enabhai eighty"); nw("90", "తొంభై tombhai ninety");
nw("2", "ఇద్దరికి ఇద్దరు iddariki"); nw("3", "ముగ్గురికి ముగ్గురు muggurik muggurki mugguriki"); nw("4", "నలుగురికి నలుగురు naluguriki"); nw("5", "ఐదుగురికి అయిదుగురికి aiduguriki"); nw("6", "ఆరుగురికి aaruguriki");
nw("0.5", "అర ara half సగం"); nw("0.25", "పావు pavu quarter"); nw("0.75", "ముప్పావు muppavu"); nw("0", "సున్నా సున్న zero");
const SCALE = [[/^(hundreds?|వంద(ల|లు|లకు|లకి|కి|కు)?|నూట|vanda(la|lu|laki|laku)?)$/, 100n], [/^(thousands?|వెయ్యి|వెయ్యికి|వేలు?|వేల|వేలకు|వేలకి|veyyi|velu|vela|velaku|velaki)$/, 1000n],
  [/^(lakhs?|lacs?|laksha(lu|la|laku|laki|ki)?|లక్ష(లు|ల|లకు|లకి|కు|కి)?)$/, 100000n], [/^(crores?|koti|kotlu|kotla|kotlaku|కోటి|కోట్లు|కోట్ల|కోట్లకు|కోట్లకి|కోటికి)$/, 10000000n]];
const UNIT = [["acre", /^(acres?|ac|ekar\p{L}*|yakar\p{L}*|ఎకర\S*)$/u], ["cent", /^(cents?|cts?|sentu\p{L}*|sentl\p{L}*|సెంట\S*)$/u], ["gunta", /^(gunt(h)?as?|guntalu|kuntas?|గుంట\S*|కుంట\S*)$/u],
  ["sqyd", /^(sqyd|gaj(am|alu|ala|am|aniki|alaki|alalo|allo|aki)?|గజ\S*)$/u], ["yd", /^(yards?|yds?)$/], ["sqft", /^sqft$/], ["sqm", /^sqm$/], ["hectare", /^(hectares?|ha|హెక్టార\S*)$/u], ["ankanam", /^(ankanam\p{L}*|అంకణ\S*)$/u],
  ["ft", /^(feet|ft|foot|adugu\p{L}*|అడుగు\S*)$/u], ["m", /^(met(er|re)s?|mtrs?|మీటర\S*)$/u]];
const TUNIT = [["year", /^(years?|yrs?|సంవత్సర\S*|ఏళ్\S*|ఏడాది\S*|ఏండ్ల\S*|samvatsar\p{L}*|yella\p{L}*|yellu|yedadi\p{L}*)$/u], ["month", /^(months?|నెల(లు|ల|లకి|లకు|లలో|లకీ)?|nela(lu|la|laki|laku)?)$/u], ["week", /^(weeks?|వారాలు?|వారాల\S*|varalu)$/u],
  ["day", /^(days?|రోజు\S*|రోజుల\S*|roju\p{L}*)$/u], ["hour", /^(hours?|hrs?|గంట(లు|ల|లకు|లకి|కు|కి)?|ganta\p{L}*)$/u], ["minute", /^(minutes?|mins?|నిమిష\S*|nimish\p{L}*)$/u], ["second", /^(seconds?|secs?|సెకన\S*)$/u]];
// words that add nothing to the sum: the question is fully understood when only these are left
const FILL = new RegExp("^(" + ("what whats is are the a an of for at on in to into from how much many calculate compute find tell me please give only number numbers amount value answer convert converted equals equal equivalent rupees rupee rupayala rupayalu rupayalaku rupayalaki rupai rupai rs inr be will would if then do does make makes there this that my i we you it its come comes get and with per each rate cost price worth when have has " +
  "simple compound interest annual annum yearly rate loan emi principal out total sum add plus minus altogether together difference between after before ago date day which today plot site land area size extent long wide by " +
  "entha enta enni ennni enthaa avutundi avutayi avuthundi avtundi avthundi avutai cheppu cheppandi chepandi lekka lekkinchu lo ki ku ni kalipi mottam motham ante vaddi vaddiki dhara chakra chakravaddi naku oka ayithe aithe ayite choppuna sthalam bhumi isthe iste teesthe nunchi varaku nundi tarvata taruvata tarwatha ye tedi theedi ivala ivvala eeroju kavali cheyi chey okkokka appu ippudu maa naa mana na ma my our home house car bike gold personal salary jeetam nelaki nelaku monthly month kritam mundu sarigga exact exactly please ayyindi ayindi ayithe ayite pettadaniki ivvali  unte undi aa ee mari " +
  "ఎంత ఎంతో ఎన్ని అవుతుంది అవుతుందో అవుతాయి అవుతాయో అవుద్ది వస్తుంది వస్తాయి చెప్పు చెప్పండి చెప్పగలవా లెక్క లెక్కించు లెక్కించండి లెక్కపెట్టు చేసి చేయి చెయ్యి చేయండి లో కి కు ని ను కలిపి కలిపితే కూడితే కూడి మొత్తం అంటే అంతే వడ్డీ వడ్డీకి వడ్డీతో బారు సాధారణ చక్ర చక్రవడ్డీ ధర విలువ ఖరీదు రేటు నాకు అయితే ఐతే చొప్పున స్థలం స్థలానికి భూమి ప్లాట్ సైట్ ఇస్తే తీస్తే తీసేస్తే పోతే మిగిలేది మిగులుతుంది నుంచి నుండి వరకు మధ్య తర్వాత తరువాత ఏ తేదీ ఇవాళ ఈరోజు ఈ రోజు కావాలి సంఖ్య మాత్రమే మాత్రం అప్పు అప్పుకి అసలు ఇప్పుడు ఉంటే ఉంది ఉన్నాయి ఆ మరి ఒక్కో ఒక్కొక్క విస్తీర్ణం కొలత మార్చు మార్చి శాతమే ఈఎంఐ లోన్ రూపాయలు రూపాయల రూపాయలకు రూపాయలకి రూపాయి రూపాయలు్ సమానం ఏమిటి ఎంతమేర ప్రకారం ఏడాదికి సంవత్సరానికి మా నా మన మాకు జీతం జీతంలో నెలకు నెలకి నెలసరి క్రితం ముందు సరిగ్గా ఖచ్చితంగా అయ్యింది అయింది తీసుకుంటే తీసుకున్న తీసుకున్నాను తీసుకున్నాం హోమ్ ఇల్లు బంగారం దయచేసి కట్టాలి రావాలి అవ్వాలి").split(" ").filter(Boolean).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")$", "u");
const ASK = /ఎంత|ఎన్ని|లెక్క|మార్చు|how (much|many)|what|calculate|compute|convert|entha|enta\b|enni|lekka|\?|=\s*$/i;

function lex(text) {
  let t = " " + String(text || "").replace(/[\u200b-\u200d\ufeff]/g, "").replace(/[౦-౯]/g, d => d.charCodeAt(0) - 0x0c66).toLowerCase().replace(/[–—−]/g, "-") + " ";
  let ref = false;
  t = t.replace(/day of the week/g, "day").replace(/\b(?:in )?one word\b|ఒక (?:పదం|మాట)(?:లో)?/g, " ");
  // numbers that are names, not amounts: survey, file, case, door and G.O. numbers; phone numbers
  const cut = re => { t = t.replace(re, m => { ref = true; return " § "; }); };
  cut(/(?:(?<![a-z])(?:r\.?\s?s\.?\s?no|s\.?\s?y?\.?\s?no|survey\s*(?:number|no)?|lr\.?\s?no|rc\.?\s?no|d\.?\s?no|w\.?p\.?\s?(?:no)?|g\.?o\.?\s?(?:ms|rt)?\.?\s?(?:no)?|o\.?s\.?\s?no|case\s*no|file\s*no|plot\s*no|flat\s*no|khata\s*(?:no)?)|సర్వే\s*(?:నంబర్|నెంబర్|నెం|నం)?|ఖాతా\s*(?:నంబర్|నెం|నం)?|జీవో|డోర్\s*(?:నం|నెం|నంబర్))\S{0,3}[\s.:]*\d[\d\/\-a-z]*(?:\s*(?:,|&|and|మరియు)\s*\d[\d\/\-a-z]*)*/g);
  cut(/(?<!\d)(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}(?!\d)/g);
  const T = [];
  t = t.replace(/(\d{1,2})([\/.-])(\d{1,2})\2((?:19|20)\d\d)(?!\d)/g, (m, d, _, mo, y) => {
    const x = new Date(Date.UTC(+y, mo - 1, +d)); if (x.getUTCDate() !== +d || x.getUTCMonth() !== mo - 1) { ref = true; return " § "; }
    return " ⟦d" + x.getTime() / 86400e3 + "⟧ ";
  });
  // extents as the records write them: Ac.4.40, Ac. 0-85 cts, 2-35 acres (acres and cents)
  t = t.replace(/(?<![a-z])ac(?:res?|s)?\s*[.:]?\s*(\d+)\s*-\s*(\d{1,2})(?!\d)(?:\s*(?:cts?|cents?)\b\.?)?/g, (m, a, c) => ` ${a} ekaram ${+c} cent `)
    .replace(/(?<![a-z]|\d\s*)ac(?:res?|s)?\s*[.:]?\s*(\d+(?:\.\d+)?)(?!\d)(?:\s*(?:cts?|cents?)\b\.?)?/g, (m, a) => ` ${a} ekaram `)
    .replace(/(?<![\d.])(\d+)-(\d{1,2})\s*(?=acres?\b|ఎకర|ekar)/g, (m, a, c) => ` ${a} acre ${+c} cent § `);
  t = t.replace(/§ *(acres?\b|ఎకర\S*|ekar\w*)/g, " ");
  t = t.replace(/(\d),(?=\d\d\d?\b)/g, "$1").replace(/(\d),(?=\d\d\d?,|\d\d\d?\b)/g, "$1");
  t = t.replace(/sq(?:uare)?\.?\s*(?:yards?|yds?|yd)\b\.?|చదరపు\s*గజ\S*|చ\.\s*గ\S*/g, " sqyd ").replace(/sq(?:uare)?\.?\s*(?:feet|foot|ft|fts)\b\.?|\bsft\b|చదరపు\s*అడుగు\S*|చ\.\s*అ\S*/g, " sqft ")
    .replace(/sq(?:uare)?\.?\s*(?:met(?:er|re)s?|mtrs?|mts?|m)\b\.?|చదరపు\s*మీటర\S*|చ\.\s*మీ\S*/g, " sqm ");
  t = t.replace(/ఎకరన్నర/g, " 1.5 acre ").replace(/ఎకరంన్నర/g, " 1.5 acre ").replace(/అరెకరం/g, " 0.5 acre ");
  t = t.replace(/ఒకటిన్నర|ఒకటిన్నర|okatinnara/g, " 1.5 ").replace(/(రెండు?|మూడు?|నాలుగు?|ఐదు?|ఆరు?|ఏడు?)న్నర/g, (m, w) => " " + (+NUMW[w.endsWith("ు") ? w : w + "ు"] + 0.5) + " ").replace(/(\d+)\s*న్నర/g, "$1.5 ");
  t = t.replace(/₹|\brs\b\.?|\binr\b|రూ\.?(?=[\s\d])/g, " ₹ ").replace(/\/-/g, " ");
  t = t.replace(/%|\bper\s?cent(?:age)?\b|\bpercent(?:age)?\b|\bshatam\b|\bsatam\b|\bsathamu?\b|పర్సెంట్\S*|శాత\S*/g, " % ");
  t = t.replace(/(\d)\s*(?:x|×|✕|\*)\s*(?=\(?\d)/g, "$1 * ").replace(/\b(?:multiplied by|times|into)\b|ఇంటు|గుణకారం|×|✕/g, " * ").replace(/÷|\bdivided by\b|భాగించు\S*|భాగహారం/g, " / ");
  t = t.replace(/\bplus\b|ప్లస్/g, " + ").replace(/\bminus\b|మైనస్/g, " - ");
  // a "-" or "/" with no room around it, between bare numbers, may be a number's name (24/2, 10-12): remembered as "tight"
  const re = /⟦d(-?\d+)⟧|(\d+(?:\.\d+)?)|([+*\/()=%₹§])|(-)|([\p{L}\p{M}]+(?:'[a-z]+)?)|([?,.;:!&"“”‘’|])/gu;
  let m; while ((m = re.exec(t))) {
    if (m[1]) T.push({ k: "date", v: +m[1] });
    else if (m[2]) T.push({ k: "n", v: dec(m[2]), lit: true });
    else if (m[3] || m[4]) { const s = m[3] || m[4]; T.push({ k: s === "%" ? "%" : s === "₹" ? "₹" : s === "§" ? "ref" : s, tight: (s === "/" || s === "-") && /\d/.test(t[m.index - 1]) && /\d/.test(t[m.index + 1]) }); }
    else if (m[5]) {
      const w = m[5], plainW = w.replace(/'s$/, "");
      if (NUMW[plainW] !== undefined) { T.push({ k: "n", v: dec(NUMW[plainW]), word: plainW }); continue; }
      const sc = SCALE.find(([r]) => r.test(plainW)); if (sc) { T.push({ k: "s", v: sc[1], word: plainW }); continue; }
      const u = UNIT.find(([, r]) => r.test(plainW)); if (u) { T.push({ k: "u", u: u[0], word: w }); continue; }
      const tu = TUNIT.find(([, r]) => r.test(plainW)); if (tu) { T.push({ k: "t", u: tu[0], word: w }); continue; }
      const wd = DAYS_EN.indexOf(w) >= 0 ? DAYS_EN.indexOf(w) : DAYS_TE.findIndex(d => w.startsWith(d.slice(0, -1))); if (wd >= 0) { T.push({ k: "wd", v: wd }); continue; }
      T.push({ k: "w", w: plainW });
    } else T.push({ k: "," });
  }
  return { T: numbers(T), ref, text: t };
}

/** number words and lakhs/thousands put together: 5 లక్షల 50 వేలు → 550000, ఇరవై ఐదు → 25 */
function numbers(T) {
  const out = [];
  for (let i = 0; i < T.length;) {
    const a = T[i];
    if (a.k !== "n" && !(a.k === "s")) { out.push(a); i++; continue; }
    let total = ZERO, cur = null, scaled = false, word = true, lastScale = 10n ** 18n, words = [];
    while (i < T.length) {
      const x = T[i], nx = T[i + 1];
      if (x.k === "n") {
        if (cur !== null) { const c = num(cur), v = num(x.v); if (!(x.word && word && ((c >= 20 && c < 100 && c % 10 === 0 && v >= 1 && v < 10) || (c >= 100 && c % 100 === 0 && v >= 1 && v < 100)))) break; cur = add(cur, x.v); }
        else if (scaled) { const follows = nx && (nx.k === "s" || (nx.k === "n" && nx.word && T[i + 2] && T[i + 2].k === "s")); if (!(follows && (nx.k !== "s" || nx.v < lastScale)) && !(x.word && word && (!nx || !["u", "t", "%"].includes(nx.k)) && num(x.v) >= 1)) break; cur = x.v; }
        else cur = x.v;
        if (!x.word) word = false; words.push(x.word || ""); i++;
      } else if (x.k === "s") {
        if (x.v >= lastScale && scaled) break;
        cur = mul(cur === null ? ONE : cur, F(x.v)); if (x.v >= 1000n) { total = add(total, cur); cur = null; lastScale = x.v; }
        scaled = true; i++;
      } else break;
    }
    out.push({ k: "n", v: cur === null ? total : add(total, cur), scaled, word: words.length === 1 ? words[0] : "" });
  }
  return out;
}

// ---------- the sum itself ----------
function expr(list) {                                    // + - * / and brackets, the usual order
  let i = 0; const bad = () => { throw new Error("not a sum"); };
  const atom = () => { const x = list[i++]; if (!x) bad(); if (x.k === "n") return x.v; if (x.k === "-") { const v = atom(); return [-v[0], v[1]]; } if (x.k === "(") { const v = sum(); if (!list[i] || list[i++].k !== ")") bad(); return v; } return bad(); };
  const prod = () => { let v = atom(); while (list[i] && (list[i].k === "*" || list[i].k === "/")) { const op = list[i++].k, r = atom(); if (op === "/" && r[0] === 0n) throw Object.assign(new Error("zero"), { zero: true }); v = op === "*" ? mul(v, r) : div(v, r); } return v; };
  const sum = () => { let v = prod(); while (list[i] && (list[i].k === "+" || list[i].k === "-")) { const op = list[i++].k, r = prod(); v = op === "+" ? add(v, r) : sub(v, r); } return v; };
  const v = sum(); if (i !== list.length) bad(); return v;
}
const said = list => list.map(x => x.k === "n" ? S(x.v, 6) : x.k === "*" ? "×" : x.k === "/" ? "÷" : x.k).join(" ").replace(/\( /g, "(").replace(/ \)/g, ")");

const isTe = (q, lang) => /[\u0C00-\u0C7F]/.test(q) || /\b(entha|enta|enni|cheppu|cheppandi|avutundi|avtundi|avthundi|vaddi|ekar\w*|gajalu|sentlu|kalipi|mottam|motham|rojulu|lekka)\b/i.test(q) || (lang === "te" && !/[a-z]{3,}/i.test(q));
const U = (kind, f, u, te, places = 4) => { const x = kind[u], s = show(f, places); return (s.exact ? "" : te ? "సుమారు " : "about ") + s.t + " " + x[te ? "te" : "en"][cmp(f, ONE) === 0 ? 0 : 1]; };
/** an extent in the words of the records: 4 acres 40 cents */
function extent(sqft, te) {
  const cents = div(sqft, LAND.cent.f), ac = cents[0] / cents[1] / 100n, rest = sub(cents, F(ac * 100n));
  if (!ac) return U(LAND, rest, "cent", te);
  if (rest[0] === 0n) return U(LAND, F(ac), "acre", te);
  return (te ? `${S(F(ac))} ${ac === 1n ? "ఎకరం" : "ఎకరాల"} ` : `${S(F(ac))} acre${ac === 1n ? "" : "s"} `) + U(LAND, rest, "cent", te, 2);
}

/** Reads the question; { kind, sure, te, en } or null. sure = every word was understood. */
function solve(q, now = Date.now()) {
  const text = String(q || ""); if (!text.trim() || text.length > 400) return null;
  if (/\b24\s*[x\/*×]\s*7\b/i.test(text)) return null;       // "24x7" is a way of saying "always"
  const { T, ref, text: low } = lex(text);
  if (!T.some(x => ["n", "date", "u", "t"].includes(x.k))) return null;
  const left = T.filter(x => x.k === "w" && !FILL.test(x.w));
  const clean = !left.length && !ref;
  const ask = ASK.test(text) || /=\s*$/.test(text);
  const ok = (kind, te, en, sure = true) => ({ kind, sure: clean && sure, te, en });
  const N = T.filter(x => x.k === "n"), has = re => re.test(low);
  const marked = new Set();

  // ---- dates ----
  const D = T.filter(x => x.k === "date"), ymd = d => { const x = new Date(d * 86400e3); return [x.getUTCDate(), x.getUTCMonth() + 1].map(v => String(v).padStart(2, "0")).join("-") + "-" + x.getUTCFullYear(); };
  if (D.length === 2 && has(/days|రోజు|roju|gap|between|మధ్య|తేడా|difference/) && !N.length) {
    const n = Math.abs(D[1].v - D[0].v), s = S(F(BigInt(n))), s1 = S(F(BigInt(n + 1)));
    return ok("days", `${ymd(D[0].v)} నుంచి ${ymd(D[1].v)} వరకు ${s} రోజులు. రెండు తేదీలనూ కలిపి లెక్కిస్తే ${s1} రోజులు.`, `From ${ymd(D[0].v)} to ${ymd(D[1].v)} is ${s} days (${s1} days counting both dates).`);
  }
  const askDay = /what (day|date)|which (day|date)|ఏ ?(రోజు|వారం|తేదీ)|\bye (roju|varam|tedi|theedi)\b/.test(low);
  if (askDay && N.length === 1 && D.length <= 1) {
    const i = T.findIndex(x => x.k === "n"), u = T[i + 1];
    if (u && u.k === "t" && (u.u === "day" || u.u === "week") && N[0].v[1] === 1n && N[0].v[0] < 100000n) {
      const back = /\bago\b|before|క్రితం|ముందు|\bkritam\b|\bmundu\b/.test(low), n = Number(N[0].v[0]) * (u.u === "week" ? 7 : 1) * (back ? -1 : 1);
      const wd = T.find(x => x.k === "wd");
      if (wd && !D.length) { const r = ((wd.v + n) % 7 + 7) % 7; return ok("weekday", `${DAYS_TE[r]}.`, DAYS_EN[r][0].toUpperCase() + DAYS_EN[r].slice(1) + "."); }
      const from = D.length ? D[0].v : Math.floor((now + 5.5 * 3600e3) / 86400e3), to = from + n, w = (Math.floor(to) % 7 + 11) % 7;
      return ok("date", `${ymd(to)}, ${DAYS_TE[w]} (${ymd(from)} నుంచి ${Math.abs(n)} రోజులు ${back ? "వెనక్కి" : "తర్వాత"}).`, `${ymd(to)}, ${DAYS_EN[w][0].toUpperCase() + DAYS_EN[w].slice(1)} (${Math.abs(n)} days ${back ? "before" : "after"} ${ymd(from)}).`);
    }
  }
  if (D.length) return null;

  // ---- interest and EMI ----
  if (has(/interest|వడ్డీ|\bvaddi|\bemi\b|ఈఎంఐ/)) {
    const emi = has(/\bemi\b|ఈఎంఐ/), comp = has(/compound|చక్ర|chakra/);
    let rate = null, monthly = false, months = null, days = null, i;
    if ((i = T.findIndex((x, k) => x.k === "n" && T[k + 1] && T[k + 1].k === "%")) >= 0) { rate = T[i]; marked.add(rate); 
      // (31 Dec, Claude's exam: "9% a year … నెలకి EMI ఎంత?" was taken as 9% a MONTH → EMI ₹45,257 instead of ₹10,379) the rate is
      // monthly only when the month word sits right by the % and no "a year" word is there; "నెలకి EMI" is about the EMI
      const yearlyWord = /సంవత్సరానికి|సంవత్సరం|ఏడాదికి|ఏటా|per (?:year|annum)|p\.?\s?a\b|yearly|annual|a year|samvatsaraniki|edadiki/.test(low);
      monthly = !yearlyWord && /(?:నెలకు|నెలకి|నెలసరి|per month|monthly|a month|nelaki|nelaku)\s*\S{0,8}\s*\d+(?:\.\d+)?\s*%|\d+(?:\.\d+)?\s*%\s*(?:నెలకు|నెలకి|నెలసరి|per month|a month|monthly|nelaki|nelaku)/.test(low); }
    // the village way: "2 రూపాయల వడ్డీ" = ₹2 on every ₹100 for a month
    if (!rate && (i = T.findIndex((x, k) => x.k === "n" && !x.scaled && num(x.v) <= 10 && T[k + 1] && T[k + 1].k === "w" && /^(రూపాయ|rupa|rupee)/.test(T[k + 1].w) && T[k + 2] && T[k + 2].k === "w" && /^(వడ్డీ|vaddi|interest)/.test(T[k + 2].w))) >= 0) { rate = T[i]; marked.add(rate); monthly = true; }
    for (let k = 0; k < T.length - 1; k++) if (T[k].k === "n" && !marked.has(T[k]) && T[k + 1].k === "t") {
      const v = T[k].v, u = T[k + 1].u;
      if (u === "year") months = add(months || ZERO, mul(v, F(12n))); else if (u === "month") months = add(months || ZERO, v); else if (u === "day" || u === "week") days = add(days || ZERO, u === "week" ? mul(v, F(7n)) : v); else return null;
      marked.add(T[k]);
    }
    const P = N.filter(x => !marked.has(x));
    if (!rate || P.length !== 1 || (!months && !days) || cmp(P[0].v, HUN) < 0) return null;
    const p = P[0].v, yearly = monthly ? mul(rate.v, F(12n)) : rate.v, r = S(rate.v);
    const years = add(div(months || ZERO, F(12n)), div(days || ZERO, F(365n)));
    const span = te => [months && (cmp(months, F(12n)) >= 0 && div(months, F(12n))[1] === 1n ? U(TIME, div(months, F(12n)), "year", te) : U(TIME, months, "month", te)), days && U(TIME, days, "day", te)].filter(Boolean).join(" ");
    const how = te => monthly ? (te ? `నెలకు ₹100కి ₹${r} (ఏడాదికి ${S(yearly)}%)` : `₹${r} per ₹100 a month (${S(yearly)}% a year)`) : (te ? `ఏడాదికి ${r}%` : `${r}% a year`);
    if (emi) {
      if (days || !months || months[1] !== 1n) return null;
      const n = Number(months[0]), m = num(yearly) / 1200, e = m ? num(p) * m * (1 + m) ** n / ((1 + m) ** n - 1) : num(p) / n, E = F(BigInt(Math.round(e)));
      const all = mul(E, F(BigInt(n)));
      return ok("emi", `నెలకు EMI సుమారు ${money(E)}.\n${money(p)}, ${how(true)}, ${n} నెలలు. మొత్తం కట్టేది సుమారు ${money(all)}, అందులో వడ్డీ ${money(sub(all, p))}. బ్యాంక్ ఫీజులు వేరుగా ఉండవచ్చు.`,
        `The EMI is about ${money(E)} a month.\n${money(p)}, ${how(false)}, ${n} months. In all about ${money(all)}, of which interest ${money(sub(all, p))}. Bank fees may be extra.`);
    }
    if (comp) {
      if (monthly || days || years[1] !== 1n || years[0] > 60n) return null;
      let a = p; for (let k = 0n; k < years[0]; k++) a = mul(a, add(ONE, div(yearly, HUN)));
      return ok("compound", `చక్రవడ్డీ ${money(sub(a, p))}. అసలుతో కలిపి ${money(a)}.\n(${money(p)}, ${how(true)}, ${span(true)}, ఏడాదికోసారి వడ్డీ కలిపితే.)`, `Compound interest is ${money(sub(a, p))}; with the principal, ${money(a)}.\n(${money(p)}, ${how(false)}, ${span(false)}, added once a year.)`);
    }
    const I = div(mul(mul(p, yearly), years), HUN);
    return ok("interest", `వడ్డీ ${money(I)}. అసలుతో కలిపి ${money(add(p, I))}.\n(${money(p)}, ${how(true)}, ${span(true)}, సాధారణ వడ్డీ.)`, `The interest is ${money(I)}; with the principal, ${money(add(p, I))}.\n(${money(p)}, ${how(false)}, ${span(false)}, simple interest.)`);
  }

  // ---- percent ----
  const pc = T.findIndex(x => x.k === "%");
  if (pc >= 0 && !T.some(x => x.k === "u" || x.k === "t")) {
    const before = pc > 0 && T[pc - 1].k === "n" ? T[pc - 1] : null, others = N.filter(x => x !== before);
    if (before && others.length === 1 && T.filter(x => x.k === "%").length === 1) {
      const b = others[0].v, part = div(mul(before.v, b), HUN), P = S(before.v), B = S(b), cash = T.some(x => x.k === "₹") || has(/రూపాయ|rupee/), M = f => cash ? money(f) : S(f);
      if (has(/discount|\boff\b|less|తగ్గి|డిస్కౌంట్|thagg|tagg/) || T.some(x => x.k === "-")) return Object.assign(ok("percent-off", `${P}% తగ్గిస్తే ${M(sub(b, part))}. తగ్గింది ${M(part)}.`, `After taking off ${P}%: ${M(sub(b, part))}. Taken off: ${M(part)}.`), { sure: !ref && left.every(x => /discount|off|less|తగ్గి|డిస్కౌంట్|thagg|tagg/.test(x.w)) });
      if (has(/\bgst\b|జీఎస్టీ|increase|hike|పెంచ|పెరిగ|penchi|perig/) || T.some(x => x.k === "+")) return Object.assign(ok("percent-add", `${P}% కలిపితే ${M(add(b, part))}. కలిసింది ${M(part)}.`, `With ${P}% added: ${M(add(b, part))}. Added: ${M(part)}.`), { sure: !ref && left.every(x => /gst|జీఎస్టీ|increase|hike|పెంచ|పెరిగ|penchi|perig/.test(x.w)) });
      if (!T.some(x => ["*", "/"].includes(x.k))) return ok("percent", `${B}లో ${P}% = ${M(part)}.`, `${P}% of ${B} = ${M(part)}.`);
    }
    if (!before && N.length === 2 && ask) {
      const m = low.match(/(?:out of|\bof)\s+₹?\s*([\d.]+)|([\d.]+)\s*(?:లో|కి|కు|\blo\b|\bki\b)/), w = m ? dec(m[1] || m[2]) : null;
      let whole = w && N.find(x => cmp(x.v, w) === 0) || (cmp(N[0].v, N[1].v) >= 0 ? N[0] : N[1]); const part = N.find(x => x !== whole);
      if (whole.v[0] === 0n) return null;
      const r = show(div(mul(part.v, HUN), whole.v), 2);
      return ok("what-percent", `${S(whole.v)}లో ${S(part.v)} అంటే ${r.exact ? "" : "సుమారు "}${r.t}%.`, `${S(part.v)} out of ${S(whole.v)} is ${r.exact ? "" : "about "}${r.t}%.`, cmp(part.v, whole.v) <= 0);
    }
    return null;
  }

  // ---- a plot from its sides: 30 x 40 అడుగులు ----
  const star = T.findIndex((x, k) => (x.k === "*" || (x.k === "w" && x.w === "by")) && k && T[k + 1] && (T[k - 1].k === "n" || T[k - 1].k === "u") && T[k + 1].k === "n");
  if (star > 0) {
    const a = T[star - 1].k === "n" ? T[star - 1] : T[star - 2], b = T[star + 1], u = T[star + 2], lu = u && u.k === "u" && ["ft", "yd", "sqyd", "m"].includes(u.u) ? u.u : null;
    const site = has(/\bplot\b|\bsite\b|స్థల|ప్లాట్|సైట్|sthala/);
    if (a && a.k === "n" && N.length === 2 && (lu || site)) {
      const k = lu === "m" ? M2 : lu && lu !== "ft" ? F(9n) : ONE, area = mul(mul(a.v, b.v), k), L = te => lu === "m" ? (te ? "మీటర్లు" : "metres") : lu && lu !== "ft" ? (te ? "గజాలు" : "yards") : (te ? "అడుగులు" : "feet");
      const line = te => [["sqft"], ["sqyd"], ["cent"]].map(([x]) => U(LAND, div(area, LAND[x].f), x, te, 2)).join(" = ");
      return ok("plot", `${S(a.v)} × ${S(b.v)} ${L(true)} = ${line(true)}.`, `${S(a.v)} × ${S(b.v)} ${L(false)} = ${line(false)}.`);
    }
  }

  // ---- land ----
  if (T.some(x => x.k === "u" && (LAND[x.u] || x.u === "yd"))) {
    const Q = [], bare = [], rest = []; let open = null;
    for (let k = 0; k < T.length; k++) {
      const x = T[k], nx = T[k + 1], uu = y => y && y.k === "u" ? (y.u === "yd" ? "sqyd" : y.u) : "";
      if (x.k === "n" && LAND[uu(nx)]) {
        const f = LAND[uu(nx)].f, v = mul(x.v, f);
        if (open && cmp(f, open.small) < 0) { open.v = add(open.v, v); open.small = f; open.parts++; open.end = k + 1; } else { open = { v, small: f, at: k, end: k + 1, u: uu(nx), n: x.v, parts: 1 }; Q.push(open); }
        k++; continue;
      }
      if (x.k === "u" && LAND[uu(x)]) bare.push({ u: uu(x), at: k });
      else if (x.k === "n") rest.push({ v: x.v, at: k });
      else if (x.k === "u") return null;
      open = null;
    }
    const show1 = (x, te) => x.parts === 1 ? U(LAND, x.n, x.u, te) : extent(x.v, te);
    const ac = f => { const c = show(div(f, LAND.cent.f), 2), [w, d = ""] = c.t.replace(/,/g, "").split("."); return c.exact && !d ? ` (Ac.${BigInt(w) / 100n}.${String(BigInt(w) % 100n).padStart(2, "0")})` : ""; };
    const target = bare.length ? bare[bare.length - 1].u : null;
    // "ఎకరం అంటే ఎన్ని సెంట్లు" · "how many cents in an acre": one of the first unit, in the unit that was asked
    if (!Q.length && !rest.length && bare.length === 2 && bare[0].u !== bare[1].u) {
      const asked = bare.findIndex(b => b.at && T[b.at - 1].k === "w" && /^(many|enni|ఎన్ని)$/.test(T[b.at - 1].w)); if (asked < 0) return null;
      const a = bare[1 - asked].u, b = bare[asked].u, r = div(LAND[a].f, LAND[b].f);
      return ok("land", `${U(LAND, ONE, a, true)} = ${U(LAND, r, b, true)}.`, `${U(LAND, ONE, a, false)} = ${U(LAND, r, b, false)}.`);
    }
    if (Q.length === 1 && !rest.length && !has(/పంచ|\bshare|among|equally|panch/)) {
      const [x] = Q;
      if (target && target !== x.u) { const r = div(x.v, LAND[target].f), one = target === "ankanam" || x.u === "ankanam"; return ok("land", `${show1(x, true)} = ${U(LAND, r, target, true)}.${one ? " (1 అంకణం = 72 చదరపు అడుగులుగా; కొన్ని ఊళ్ళలో వేరుగా ఉంటుంది.)" : ""}`, `${show1(x, false)} = ${U(LAND, r, target, false)}.${one ? " (Taking 1 ankanam as 72 sq. feet; some places use another size.)" : ""}`, bare.length === 1); }
      if (!target && ask) { const to = ["cent", "sqyd", "sqft", "hectare"].filter(u => u !== x.u); if (x.u !== "acre" && cmp(x.v, LAND.acre.f) >= 0) to.unshift("acre"); const line = te => to.map(u => U(LAND, div(x.v, LAND[u].f), u, te, 3)).join(" = "); return ok("land", `${show1(x, true)} = ${line(true)}.`, `${show1(x, false)} = ${line(false)}.`); }
      return null;
    }
    // the price: "గజం 12000 చొప్పున 5 సెంట్లు" · "ఎకరం 50 లక్షలు అయితే 35 సెంట్లు"
    if (rest.length === 1 && cmp(rest[0].v, F(50n)) >= 0) {
      const M = rest[0]; let qx = null, per = null;
      if (Q.length === 1 && bare.length === 1) { qx = Q[0]; per = LAND[bare[0].u].f; var pu = bare[0].u; }
      else if (Q.length === 2 && !bare.length && M.at > Q[0].end && M.at < Q[1].at && Q[0].parts === 1 && cmp(Q[0].n, ONE) === 0) { qx = Q[1]; per = Q[0].v; pu = Q[0].u; }
      if (qx) { const units = div(qx.v, per), val = mul(units, M.v); return ok("land-price", `${show1(qx, true)} = ${money(val)}.\n(${U(LAND, units, pu, true)} × ${money(M.v)})`, `${show1(qx, false)} = ${money(val)}.\n(${U(LAND, units, pu, false)} × ${money(M.v)})`); }
    }
    // shared equally: "5 ఎకరాలు నలుగురికి" / "among 4"
    if (Q.length === 1 && rest.length === 1 && has(/పంచ|సమానంగా|\bshare|among|equally|divide|panch/) && rest[0].v[1] === 1n && rest[0].v[0] > 1n) {
      const e = div(Q[0].v, rest[0].v); return Object.assign(ok("share", `ఒక్కొక్కరికి ${extent(e, true)}${ac(e)}.`, `Each gets ${extent(e, false)}${ac(e)}.`), { sure: !ref && left.every(x => /పంచ|సమాన|share|among|equal|divide|panch|samana|people|persons|మంది/.test(x.w)) });
    }
    if (Q.length >= 2 && !rest.length) {                 // adding or taking away extents
      const ops = []; for (let k = 1; k < Q.length; k++) { const mid = T.slice(Q[k - 1].end + 1, Q[k].at).map(x => x.k); ops.push(mid.includes("-") ? "-" : mid.includes("+") ? "+" : ""); }
      const take = has(/తీసే|తీస్తే|పోతే|మిగ|అమ్మ|teese|teesthe|migil|remain|left|balance|subtract/), sumW = has(/మొత్తం|కలిపి|కలిపితే|కూడ|mottam|motham|kalipi|total|\bsum\b|\badd|altogether/);
      if (ops.every(o => !o) && !sumW && !(take && Q.length === 2)) return null;
      let v = Q[0].v; for (let k = 1; k < Q.length; k++) v = (ops[k - 1] === "-" || (!ops[k - 1] && take && !sumW)) ? sub(v, Q[k].v) : add(v, Q[k].v);
      if (v[0] < 0n) return null;
      const out = te => target ? U(LAND, div(v, LAND[target].f), target, te) : extent(v, te) + ac(v), neg = ops.includes("-") || (take && !sumW);
      const sureTake = left.every(x => /తీసే|తీస్తే|పోతే|మిగ|అమ్మ|teese|teesthe|migil|remain|left|balance|subtract/.test(x.w));
      return Object.assign(ok("land-sum", `${neg ? "మిగిలేది" : "మొత్తం"} ${out(true)}.`, `${neg ? "Remaining" : "Total"}: ${out(false)}.`), { sure: !ref && sureTake });
    }
    return null;
  }

  // ---- hours, minutes, days ----
  if (T.some(x => x.k === "t")) {
    const m = T.findIndex((x, k) => x.k === "t" && TIME[x.u].f && k && T[k - 1].k === "w" && /^(many|enni|ఎన్ని)$/.test(T[k - 1].w));
    const qs = T.map((x, k) => x.k === "n" && T[k + 1] && T[k + 1].k === "t" && TIME[T[k + 1].u].f ? { v: x.v, u: T[k + 1].u } : null).filter(Boolean);
    if (m >= 0 && qs.length && qs.length === N.length) { const x = qs[qs.length - 1], to = T[m].u; if (to === x.u) return null; const r = div(mul(x.v, TIME[x.u].f), TIME[to].f); return ok("time", `${U(TIME, x.v, x.u, true)} = ${U(TIME, r, to, true)}.`, `${U(TIME, x.v, x.u, false)} = ${U(TIME, r, to, false)}.`); }
    return null;
  }

  // ---- a plain sum ----
  const runs = []; let run = [];
  for (const x of T) { if (["n", "+", "-", "*", "/", "(", ")"].includes(x.k)) run.push(x); else if (x.k === "₹") continue; else { if (run.length) runs.push(run); run = []; } }
  if (run.length) runs.push(run);
  const sums = runs.filter(r => r.filter(x => x.k === "n").length >= 2 && r.some(x => "+-*/".includes(x.k)));
  if (sums.length === 1 && N.length === sums[0].filter(x => x.k === "n").length) {
    const r = sums[0], tight = r.some(x => x.tight) && r.filter(x => "+-*/".includes(x.k)).every(x => x.tight);
    if (tight && (!clean || !ask)) return null;          // "24/2", "10-12": a name or a range, unless they ask for it as a sum
    try { const v = expr(r), s = show(v), e = said(r); return ok("sum", `${e} = ${s.exact ? "" : "సుమారు "}${s.t}`, `${e} = ${s.exact ? "" : "about "}${s.t}`); }
    catch (e) { return e.zero ? ok("zero", "సున్నాతో భాగించలేం, దీనికి జవాబు ఉండదు.", "Nothing can be divided by zero, so this has no answer.") : null; }
  }
  if (!sums.length && N.length >= 2 && clean && T.every(x => ["n", "w", ",", "₹", "="].includes(x.k))) {       // "120, 340, 560 కలిపితే ఎంత"
    const cash = T.some(x => x.k === "₹") || has(/రూపాయ|rupee/), M = f => cash ? money(f) : S(f), list = N.map(x => S(x.v, 6)).join(" + ");
    if (has(/మొత్తం|కలిపి|కూడ|mottam|motham|kalipi|total|\bsum\b|\badd\b|altogether/)) { const v = N.reduce((a, x) => add(a, x.v), ZERO); return ok("sum", `${list} = ${M(v)}`, `${list} = ${M(v)}`); }
  }
  if (N.length >= 2 && has(/average|సగటు|sagatu/) && !ref && left.every(x => /average|సగటు|sagatu/.test(x.w)) && !sums.length) {
    const v = div(N.reduce((a, x) => add(a, x.v), ZERO), F(BigInt(N.length))), s = show(v, 2); return { kind: "average", sure: true, te: `సగటు ${s.exact ? "" : "సుమారు "}${s.t} (${N.length} అంకెలు).`, en: `The average is ${s.exact ? "" : "about "}${s.t} (of ${N.length} numbers).` };
  }
  return null;
}
const safe = (q, now) => { try { return solve(q, now); } catch (e) { return null; } };

/** The finished answer for a question that was understood word by word; null otherwise. */
function direct(q, lang, now) {
  const r = safe(q, now); if (!r || !r.sure) return null;
  return { reply: "🧮 " + r[isTe(String(q), lang) ? "te" : "en"], kind: r.kind };
}
/** A small brain may be handed the exact result and still say another number (the exam, 17 Dec: 521 for 17 × 23).
 *  The line to add under its reply when the worked-out figure isn't in it; "" when it is there or nothing was worked out. */
function missing(q, reply, lang, now) {
  const r = safe(q, now); if (!r) return "";
  const figs = t => new Set((String(t).replace(/[౦-౯]/g, d => d.charCodeAt(0) - 0x0c66).replace(/(\d),(?=\d)/g, "$1").match(/\d+(?:\.\d+)?/g) || []).map(Number));
  const asked = figs(q), said = figs(reply), fresh = [...figs(r.en.split("\n")[0])].filter(n => !asked.has(n));
  if (!fresh.length || fresh.some(n => said.has(n))) return "";
  const te = isTe(String(q), lang); return "\n\n🧮 " + (te ? "ఖచ్చితమైన లెక్క: " : "Exact figure: ") + r[te ? "te" : "en"];
}
/** The result as a fact for a brain ("" when nothing was worked out). */
function block(q, now) {
  const r = safe(q, now); if (!r) return "";
  return "🧮 Worked out exactly by Habit's calculator (not a guess). If this is what the person asked, give THIS figure and never another one; if they asked something else, leave it out:\n- " + r.en.replace(/\n/g, " ");
}

// ---------- totals inside a table ----------
const TOTAL = /^(grand\s*)?total\b|^మొత్తం|^మొ\.?\s*$|^sub\s*-?\s*total/i;
/** one cell as a number; an extent (Ac.1-05, 1.20) in a column of extents is read in cents */
function cell(v, land) {
  const s = String(v == null ? "" : v).replace(/[౦-౯]/g, d => d.charCodeAt(0) - 0x0c66).replace(/\*\*/g, "").replace(/₹|\brs\b\.?|\/-|రూ\.?/gi, "").replace(/,/g, "").trim();
  const m = land && s.match(/^(?:ac(?:res?)?\s*[.:]?\s*)?(\d+)\s*-\s*(\d{1,2})\s*(?:cts?|cents?|సెంట్లు)?\.?$/i);
  if (m) return dec(m[1] + "." + m[2].padStart(2, "0"));
  const x = s.match(/^(?:ac(?:res?)?\s*[.:]?\s*)?(\d+(?:\.\d+)?)\s*(?:cts?|cents?|acres?|ఎకరాలు|సెంట్లు)?\.?$/i);
  return x ? dec(x[1]) : null;
}
/** Totals that don't equal their rows: ["Total of “Extent” is written 5.10, but its 3 rows add up to 5.15"] */
function tableProblems(content, te) {
  const out = [], tables = [];
  for (const b of (content && content.blocks) || []) if (b && Array.isArray(b.table)) tables.push(b.table);
  for (const s of (content && content.sheets) || []) if (s && Array.isArray(s.rows)) tables.push([s.columns || []].concat(s.rows));
  for (const t of tables) {
    const at = t.map((r, i) => Array.isArray(r) && i && r.slice(0, 3).some(c => TOTAL.test(String(c == null ? "" : c).replace(/\*\*/g, "").trim())) ? i : -1).filter(i => i > 0);
    if (at.length !== 1 || at[0] < 3) continue;          // (one total row under two rows or more; sub-totals are left alone)
    const row = t[at[0]], rows = t.slice(1, at[0]), head = t[0] || [];
    if (row.length !== head.length || rows.some(r => !Array.isArray(r) || r.length !== head.length)) continue;
    for (let c = 1; c < head.length; c++) {
      const h = String(head[c] || "").replace(/\*\*/g, "");
      if (/no\b|నం|number|date|తేదీ|%|శాతం|percent|rate|average|year|ఫోన్|phone|khata/i.test(h)) continue;
      const land = /extent|ac\b|acre|cent|విస్తీర్ణ|ఎకర|సెంట్/i.test(h), w = cell(row[c], land); if (!w) continue;
      const vals = rows.map(r => String(r[c] == null ? "" : r[c]).trim()), got = vals.map(v => v === "" || v === "-" || /^nil$/i.test(v) ? ZERO : cell(v, land));
      if (got.some(v => !v)) continue;
      const sum = got.reduce((a, v) => add(a, v), ZERO);
      if (cmp(sum, w) !== 0) out.push(te ? `“${h.slice(0, 40)}” మొత్తం ${String(row[c]).slice(0, 20)} అని ఉంది, కానీ ${rows.length} వరుసలు కలిపితే ${land ? S(sum, 2) : S(sum)}` : `Total of “${h.slice(0, 40)}” is written ${String(row[c]).slice(0, 20)}, but its ${rows.length} rows add up to ${land ? S(sum, 2) : S(sum)}`);
    }
  }
  return out.slice(0, 6);
}

/** (1 Jan, the exam: "5 లక్షల లోన్ … 3 సంవత్సరాలకు EMI?" then "మరి 5 సంవత్సరాలకు అయితే?" — the follow-up has no loan amount,
 *  so the calculator never ran and a small brain guessed ₹21,921; the right EMI is ₹10,624.) A follow-up that changes
 *  only some numbers is put together with the earlier question: each number it gives replaces the earlier number of the
 *  SAME kind (years, months, %, lakhs, rupees), the rest of the earlier question stays. The merged question or null. */
const KINDS = [/(?:సంవత్సర|సంవత్సరా|ఏళ్ల|ఏళ్ళ|ఏడాది|years?|yrs?)/, /(?:నెలల|నెలలు|months?)/, /(?:%|శాతం|percent)/, /(?:లక్ష|lakhs?|lacs?)/, /(?:వేల|వేలు|thousand)/];
function mergeFollowUp(prev, q) {
  const P = String(prev || ""), Q = String(q || "");
  if (!P || Q.length > 160 || !/\d/.test(Q)) return null;
  let out = P, changed = 0;
  for (const k of KINDS) {
    const re = new RegExp("(\\d+(?:\\.\\d+)?)\\s*" + k.source, "i"), m = Q.match(re);
    if (!m) continue;
    const pr = new RegExp("\\d+(?:\\.\\d+)?(\\s*" + k.source + ")", "i");
    if (pr.test(out)) { out = out.replace(pr, (all, unit) => m[1] + unit); changed++; }
  }
  return changed ? out : null;
}
/** The answer for a follow-up of an earlier sum ("and for 5 years?"); null when it isn't one. */
function followUp(prevUser, q, lang, now) {
  if (safe(q, now)) return null;
  const merged = mergeFollowUp(prevUser, q); if (!merged || !safe(prevUser, now)) return null;
  const r = direct(merged, lang, now); if (!r) return null;
  // (2 Jan, Claude's exam: "ade loan 3 years ki teesukunte EMI entha? interest entha taggutundi?" — the new EMI came, the
  // "how much less" they also asked was dropped) a follow-up that asks how much less / more / the difference gets the
  // difference from the earlier sum too, worked out here
  if (/తగ్గు|ఆదా|తేడా|ఎక్కువ|పెరుగు|taggu|tagg|aadaa|aada|teda|tedaa|ekkuva|perugu|save|saving|less|more|differ|compare|extra/i.test(String(q))) {
    const a = safe(prevUser, now), b = safe(merged, now);
    const int = x => { const m = String((x && x.en) || "").match(/of which interest ₹([\d,]+(?:\.\d+)?)/); return m ? Number(m[1].replace(/,/g, "")) : null; };
    const emiOf = x => { const m = String((x && x.en) || "").match(/EMI is about ₹([\d,]+)/); return m ? Number(m[1].replace(/,/g, "")) : null; };
    const i1 = int(a), i2 = int(b), e1 = emiOf(a), e2 = emiOf(b);
    if (i1 !== null && i2 !== null && i1 !== i2) {
      const rs = v => "₹" + Math.round(Math.abs(v)).toLocaleString("en-IN"), te = isTe(String(q), lang), less = i2 < i1;
      r.reply += "\n" + (te ? `ముందు లెక్కతో పోలిస్తే వడ్డీ ${rs(i1 - i2)} ${less ? "తగ్గుతుంది" : "పెరుగుతుంది"} (${rs(i1)} → ${rs(i2)})` + (e1 && e2 ? `; నెల EMI ${rs(e1)} → ${rs(e2)}.` : ".")
        : `Compared with the earlier sum, the interest is ${rs(i1 - i2)} ${less ? "less" : "more"} (${rs(i1)} → ${rs(i2)})` + (e1 && e2 ? `; the EMI goes ${rs(e1)} → ${rs(e2)}.` : "."));
    }
  }
  return Object.assign(r, { merged });
}
module.exports = { direct, block, missing, solve: safe, tableProblems, followUp, mergeFollowUp };
