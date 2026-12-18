// ✈️ LIVE FLIGHT FARES (the owner, 18 Dec: "flight tickets from Visakhapatnam to Bangalore: look at the dates, when are they cheap,
// how much?" — the pet opened its camera instead of answering). Habit now looks the fares up itself, live, and tells the cheap
// dates. Source: Kiwi.com's open flight search for assistants (https://mcp.kiwi.com: free, no key, read only). Nothing about the
// person is sent: only the two towns and the dates. No brain writes the numbers, so no fare is ever guessed.
const MONTHS = [["january", "jan", "జనవరి"], ["february", "feb", "ఫిబ్రవరి"], ["march", "mar", "మార్చి"], ["april", "apr", "ఏప్రిల్"], ["may", "మే"], ["june", "jun", "జూన్"],
  ["july", "jul", "జూలై", "జులై"], ["august", "aug", "ఆగస్టు", "ఆగస్ట్"], ["september", "sept", "sep", "సెప్టెంబర్", "సెప్టెంబరు"], ["october", "oct", "అక్టోబర్", "అక్టోబరు"], ["november", "nov", "నవంబర్", "నవంబరు"], ["december", "dec", "డిసెంబర్", "డిసెంబరు"]];
const DAY_TE = ["ఆదివారం", "సోమవారం", "మంగళవారం", "బుధవారం", "గురువారం", "శుక్రవారం", "శనివారం"], DAY_EN = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
// [English name for the search, Telugu name to say, every way people say or the ear writes it]. Towns not here are looked up by name.
const CITIES = [
  ["Visakhapatnam", "విశాఖపట్నం", "visakhapatnam|vishakhapatnam|vizag|vskp|విశాఖపట్నం|విశాఖపట్టణం|విశాఖ|వైజాగ్|వైజాక్|వైజాగు"],
  ["Bangalore", "బెంగళూరు", "bangalore|bengaluru|bangaluru|banglore|బెం?గు?ళూరు?్?|బెం?గు?ళూర్|బ్యాంగ్‌?లోర్|బెంగులూరు|బెంగలూరు|బెంగళూర్"],
  ["Hyderabad", "హైదరాబాద్", "hyderabad|hyd|హైదరాబాద్|హైదరాబాదు|హైద్రాబాద్"], ["Chennai", "చెన్నై", "chennai|madras|చెన్నై|చెన్నయ్|మద్రాసు|మద్రాస్"],
  ["Delhi", "ఢిల్లీ", "new delhi|delhi|ఢిల్లీ|ఢిల్లి|డిల్లీ|డిల్లి"], ["Mumbai", "ముంబై", "mumbai|bombay|ముంబై|ముంబయి|బొంబాయి"], ["Kolkata", "కోల్‌కతా", "kolkata|calcutta|కోల్‌?కతా|కోల్‌?కత్తా|కలకత్తా"],
  ["Vijayawada", "విజయవాడ", "vijayawada|bezawada|విజయవాడ|బెజవాడ|గన్నవరం"], ["Tirupati", "తిరుపతి", "tirupati|tirupathi|తిరుపతి"], ["Rajahmundry", "రాజమండ్రి", "rajahmundry|rajamundry|రాజమండ్రి|రాజమహేంద్రవరం"],
  ["Goa", "గోవా", "goa|గోవా"], ["Pune", "పుణె", "pune|పుణె|పూణే|పూణె|పూనే"], ["Kochi", "కొచ్చి", "kochi|cochin|కొచ్చి|కొచ్చిన్"], ["Ahmedabad", "అహ్మదాబాద్", "ahmedabad|అహ్మదాబాద్"],
  ["Bhubaneswar", "భువనేశ్వర్", "bhubaneswar|bhubaneshwar|భువనేశ్వర్"], ["Varanasi", "వారణాసి", "varanasi|kashi|banaras|వారణాసి|కాశీ|కాశి"], ["Port Blair", "పోర్ట్ బ్లెయిర్", "port blair|andaman|అండమాన్|పోర్ట్ ?బ్లెయిర్"],
  ["Shirdi", "షిర్డీ", "shirdi|షిర్డీ|షిరిడి|షిర్డి"], ["Kadapa", "కడప", "kadapa|cuddapah|కడప"], ["Kurnool", "కర్నూలు", "kurnool|కర్నూలు|కర్నూల్"], ["Coimbatore", "కోయంబత్తూరు", "coimbatore|కోయంబత్తూరు|కోయంబత్తూర్"],
  ["Jaipur", "జైపూర్", "jaipur|జైపూర్"], ["Lucknow", "లక్నో", "lucknow|లక్నో"], ["Srinagar", "శ్రీనగర్", "srinagar|kashmir|శ్రీనగర్|కాశ్మీర్"], ["Dubai", "దుబాయ్", "dubai|దుబాయ్|దుబాయి"], ["Singapore", "సింగపూర్", "singapore|సింగపూర్"],
  ["Bangkok", "బ్యాంకాక్", "bangkok|బ్యాంకాక్"], ["Kuala Lumpur", "కౌలాలంపూర్", "kuala lumpur|కౌలాలంపూర్|కౌలాలంపుర్"], ["London", "లండన్", "london|లండన్"], ["New York", "న్యూయార్క్", "new york|న్యూయార్క్"]];
const strip = t => String(t || "").replace(/[\u200b-\u200d]/g, "").replace(/\s+/g, " ").trim();
const FLY = /\b(flights?|air ?tickets?|airfares?|air ?fares?|plane tickets?|fly(ing)? (to|from)|vimanam)\b|ఫ్లైట్|ఫ్లయిట్|ఫ్లైట|విమాన/i;
// the fare, the dates or the timings are wanted (not "why do planes fly", not "flight mode", not a booking that exists)
const WANT = /\b(tickets?|fares?|rates?|price|prices|cost|cheap|cheapest|low|lowest|how much|when|dates?|time|timings?|available|book|entha|takkuva|eppudu|rate)\b|టికెట్|టిక్కెట్|టిక్కెట్లు|రేట|ధర|ఛార్జ|చార్జ|ఎంత|తక్కువ|చీప్|ఎప్పుడు|తేదీ|డేట్|టైమ్|టైం|ఉన్నాయా|ఉందా|బుక్/i;
const NOT = /flight mode|airplane mode|aeroplane mode|ఫ్లైట్ మోడ్|paper plane|\b(my flight|pnr|web check ?in|boarding|status|cancel|refund|delayed|landed)\b|నా ఫ్లైట్|లేట్ అయ్యిందా|క్యాన్సిల్|రద్దు|క్రాష్|crash|ప్రమాద/i;

const TE_FROM = "(?:లో)? ?(?:నుంచి|నుండి|నించి|నుంచీ|నుండీ|నుంచే)", TE_TO = "(?:కి|కు|కీ|కూ|వరకు| కి| కు| వరకు| వెళ్)";
/** Towns in the words, each with its place and whether it is the start or the end. */
function towns(q) {
  const t = strip(q), out = [];
  for (const [en, te, words] of CITIES) {
    const m = t.match(new RegExp("(?:" + strip(words).split("|").sort((a, b) => b.length - a.length).map(w => /^[a-z ]+$/i.test(w) ? "\\b" + w + "\\b" : w).join("|") + ")", "i"));
    if (!m) continue;
    const before = t.slice(0, m.index), after = t.slice(m.index + m[0].length);
    out.push({ en, te, at: m.index, from: new RegExp("^" + TE_FROM).test(after) || /\bfrom $/i.test(before) || /^ (nunchi|nundi|nunchee|to )\b/i.test(after), to: new RegExp("^" + TE_TO).test(after) || /\b(to|for|reach) $/i.test(before) || /^ ?(ki|ku|varaku)\b/i.test(after) });
  }
  return out.sort((a, b) => a.at - b.at);
}
/** Names of other places, as said: "జైసల్మేర్ నుంచి", "to Madurai". */
function others(q, known) {
  const t = strip(q), bad = /^(ఇక్కడ|అక్కడ|ఎక్కడ|ఎప్పటి|రేపటి|ఈరోజు|నాకు|మా|the|a|there|here|my|me|know|book|fly|go|be|see|check|find|tomorrow|today)/i, ok = w => w && w.length > 2 && !bad.test(w) && !known.some(k => strip(k.te).startsWith(w.slice(0, 4)) || k.en.toLowerCase().startsWith(w.toLowerCase().slice(0, 5))) && !FLY.test(w) && !WANT.test(w) && !MONTHS.flat().some(m => m.length > 2 && w.toLowerCase().startsWith(m));
  const a = t.match(/([\u0C00-\u0C7F]+?)(?:లో)? ?(?:నుంచి|నుండి|నించి)/), b = [...t.matchAll(/([\u0C00-\u0C7F]{2,}?)(?:కి|కు)(?![\u0C00-\u0C7F])/g)].map(x => x[1]).find(ok);
  const c = t.match(/\bfrom ([A-Za-z]{3,}(?: [A-Z][a-z]+)?)/), d = [...t.matchAll(/\bto ([A-Za-z]{3,}(?: [A-Z][a-z]+)?)/g)].map(x => x[1]).find(ok);
  return { from: a && ok(a[1]) ? a[1] : c && ok(c[1]) ? c[1] : "", to: b || d || "" };
}

const iso = d => d.toISOString().slice(0, 10), plus = (s, n) => iso(new Date(Date.parse(s + "T00:00:00Z") + n * 864e5)), dmy = s => s.split("-").reverse().join("/");
/** The dates meant: { a, b, one } (one = a certain day). Nothing said: the next 6 weeks. */
function dates(q, today) {
  const t = strip(q).toLowerCase(), Y = +today.slice(0, 4), wd = new Date(today + "T00:00:00Z").getUTCDay(), one = d => ({ a: d, b: d, one: true });
  const on = (y, m, d) => { const s = `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`; if (isNaN(Date.parse(s)) || iso(new Date(s + "T00:00:00Z")) !== s) return null; return s < today && y === Y ? on(Y + 1, m, d) : s; };
  let mon = -1; for (let i = 0; i < 12; i++) if (MONTHS[i].some(w => /^[a-z]+$/.test(w) ? new RegExp("\\b" + w + "\\b").test(t) && w !== "may" || w === "may" && /\b(in|on|of) may\b|\bmay \d|\d(st|nd|rd|th)? may\b/.test(t) : w === "మే" ? /(^| )మే( నెల|లో| \d)|\d+ మే( |$|న)/.test(t) : t.includes(w))) { mon = i; break; }
  const num = t.match(/\b(\d{1,2})[\/.-](\d{1,2})(?:[\/.-](\d{2,4}))?\b/); if (num && +num[2] >= 1 && +num[2] <= 12) { const s = on(num[3] ? (+num[3] < 100 ? 2000 + +num[3] : +num[3]) : Y, +num[2] - 1, +num[1]); if (s) return one(s); }
  if (mon >= 0) {
    const names = MONTHS[mon].join("|"), d = t.match(new RegExp("(\\d{1,2})(?:st|nd|rd|th|వ)? ?(?:తేదీ |తారీఖు )?(?:of )?(?:" + names + ")")) || t.match(new RegExp("(?:" + names + ")(?:లో)? (\\d{1,2})(?!\\d)"));
    if (d) { const s = on(Y, mon, +d[1]); if (s) return one(s); }
    const y = mon < +today.slice(5, 7) - 1 ? Y + 1 : Y, a = iso(new Date(Date.UTC(y, mon, 1))), b = iso(new Date(Date.UTC(y, mon + 1, 0))); return { a: a < today ? plus(today, 1) : a, b: b <= today ? plus(today, 1) : b };
  }
  if (/day after tomorrow|ఎల్లుండి|ellundi/.test(t)) return one(plus(today, 2)); if (/tomorrow|రేపు|రేపటి|\brepu\b/.test(t)) return one(plus(today, 1)); if (/\btoday\b|ఈరోజు|ఈ రోజు|ఇవాళ|ivala|eeroju/.test(t)) return one(today);
  const dn = t.match(/(\d{1,2})(?:st|nd|rd|th)\b|(\d{1,2}) ?(?:వ తేదీ|వ తారీఖు|తేదీ|తారీఖు|న\b|న(?= |$))/); if (dn) { const d = +(dn[1] || dn[2]), m = +today.slice(5, 7) - 1, s = `${Y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`; const r = d <= 31 && (s >= today ? on(Y, m, d) : m === 11 ? on(Y + 1, 0, d) : on(Y, m + 1, d)); if (r) return one(r); }
  for (let i = 0; i < 7; i++) if (t.includes(DAY_TE[i]) || new RegExp("\\b" + DAY_EN[i].toLowerCase() + "\\b").test(t)) return one(plus(today, (i - wd + 7) % 7 || 7));
  if (/next week|వచ్చే వారం|నెక్స్ట్ వీక్/.test(t)) { const m = plus(today, (8 - wd) % 7 || 7); return { a: m, b: plus(m, 6) }; } if (/this week|ఈ వారం/.test(t)) return { a: plus(today, 1), b: plus(today, 7) };
  if (/next month|వచ్చే నెల|నెక్స్ట్ మంత్/.test(t)) { const m = +today.slice(5, 7); return { a: iso(new Date(Date.UTC(Y, m, 1))), b: iso(new Date(Date.UTC(Y, m + 1, 0))) }; } if (/this month|ఈ నెల/.test(t)) { const b = iso(new Date(Date.UTC(Y, +today.slice(5, 7), 0))); return { a: b <= today ? today : plus(today, 1), b: b <= today ? today : b }; }
  return { a: plus(today, 1), b: plus(today, 45), any: true };
}

module.exports = function makeFlights({ fetchImpl, home } = {}) {
  const fetch_ = fetchImpl || fetch, URL_ = () => process.env.FLIGHTS_URL || "https://mcp.kiwi.com", HOME = () => String(home || process.env.HOME_TOWN || "Visakhapatnam");
  const cache = new Map();
  const asks = q => { const t = strip(q); return t.length < 400 && FLY.test(t) && WANT.test(t) && !NOT.test(t); };
  /** The flight question in this talk: this message, or a short follow-up ("and on the 15th?", "returning?") to the one before. */
  function question(messages) {
    const u = messages.filter(m => m.role === "user" && typeof m.content === "string").map(m => m.content.replace(/^\[[^\]]{0,600}\]\s*/, "")), last = u[u.length - 1] || "";
    if (asks(last)) return { q: last, back: "" };
    const t = strip(last), prev = u.slice(-4, -1).reverse().find(asks);
    if (!prev || t.length > 70 || !(/\d|జనవరి|ఫిబ్రవరి|మార్చి|ఏప్రిల్|జూన్|జూలై|ఆగస్ట|సెప్టెంబ|అక్టోబ|నవంబ|డిసెంబ|రేపు|ఎల్లుండి|వారం|నెల|తిరుగు|రిటర్న్|tomorrow|week|month|return|january|february|march|april|june|july|august|september|october|november|december/i.test(t)) || /అలారం|గుర్తు|alarm|remind|timer|వాతావరణ|weather/i.test(t)) return null;
    return { q: t, back: prev };
  }
  async function named(w) {                        // a town that isn't in the list: its English name
    if (/^[A-Za-z ]+$/.test(w)) return { en: w, te: w };
    const r = await fetch_(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(w)}&count=1&language=te`, { signal: AbortSignal.timeout(4000) }).then(x => x.json()).catch(() => ({}));
    const p = (r.results || [])[0]; if (!p) return null;
    const e = await fetch_(`https://geocoding-api.open-meteo.com/v1/get?id=${p.id}&language=en`, { signal: AbortSignal.timeout(4000) }).then(x => x.json()).catch(() => ({}));
    return e.name ? { en: e.name, te: w } : null;
  }
  /** { from, to } (either may be missing) */
  async function route(q, back) {
    const read = async s => {
      const c = towns(s); let from = c.find(x => x.from), to = c.find(x => x.to && x !== from); const o = others(s, c);
      if (!from && o.from) from = await named(o.from); if (!to && o.to && c.length < 2) to = await named(o.to);
      for (const x of c) if (x !== from && x !== to) { if (!from && (to || x.from)) from = x; else if (!to) to = x; }
      return { from, to };
    };
    let r = await read(q); if (back) { const p = await read(back); r = { from: r.from || p.from, to: r.to || p.to }; }
    if (!r.from && r.to && r.to.en !== HOME()) { const h = CITIES.find(x => x[0] === HOME()); r.from = { en: HOME(), te: h ? h[1] : HOME(), home: true }; }
    if (back && /తిరుగు|రిటర్న్|\breturn/i.test(q)) r = { from: r.to, to: r.from };
    return r;
  }
  async function window_(from, to, a, b, until) {
    const key = [from, to, a, b].join("|"), c = cache.get(key); if (c && Date.now() - c.at < 20 * 60e3) return c.v;
    const r = await fetch_(URL_(), { method: "POST", headers: { accept: "application/json, text/event-stream", "content-type": "application/json", "user-agent": "Habit-AI/1.0" }, signal: AbortSignal.timeout(Math.max(3000, until - Date.now())),
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "search-flight", arguments: Object.assign({ flyFrom: from, flyTo: to, departureDate: dmy(a), currency: "INR", sort: "price", adults: 1 }, a !== b ? { departureDateTo: dmy(b) } : {}) } }) });
    const raw = Buffer.from(await r.arrayBuffer()).toString("utf8"); if (!r.ok) throw new Error("flights " + r.status);
    const line = raw.split(/\r?\n/).filter(l => l.startsWith("data:")).pop(), j = JSON.parse(line ? line.slice(5) : raw), x = j.result || {};
    if (j.error || x.isError) throw new Error(String((j.error && j.error.message) || ((x.content || [])[0] || {}).text || "flights").slice(0, 120));
    const d = x.structuredContent && x.structuredContent.itineraries ? x.structuredContent : JSON.parse(((x.content || [])[0] || {}).text || "{}");
    const v = (d.itineraries || []).filter(i => i.currency === undefined || i.currency === "INR").map(i => { const o = i.outbound || {}; return { price: Math.round(+i.price), date: String(o.departureTime || "").slice(0, 10), dep: String(o.departureTime || "").slice(11, 16), arr: String(o.arrivalTime || "").slice(11, 16), stops: +o.stops || 0, air: [...new Set((o.segments || []).map(s => String(s.carrierName || s.carrier || "").replace(/IndiGo Airlines/i, "IndiGo")))].join(" + "), url: i.bookingUrl || "" }; })
      .filter(i => i.price > 0 && i.date >= a && i.date <= b);
    cache.set(key, { at: Date.now(), v }); if (cache.size > 200) cache.delete(cache.keys().next().value);
    return v;
  }
  async function search(from, to, D, ms = 20000) {
    const until = Date.now() + ms, n = (Date.parse(D.b) - Date.parse(D.a)) / 864e5 + 1, parts = [];
    if (n <= 8) parts.push([D.a, D.b]); else { const step = Math.ceil(n / Math.min(6, Math.ceil(n / 8))); for (let i = 0; i < n; i += step) parts.push([plus(D.a, i), plus(D.a, Math.min(n - 1, i + step - 1))]); }
    const got = await Promise.all(parts.map(([a, b]) => window_(from, to, a, b, until).then(v => ({ v }), e => ({ e }))));
    if (got.every(g => g.e)) throw got[0].e;
    return { list: got.flatMap(g => g.v || []).sort((x, y) => x.price - y.price || x.stops - y.stops), part: got.some(g => g.e) };
  }

  const rs = n => "₹" + n.toLocaleString("en-IN");
  const day = (s, te) => { const d = new Date(s + "T00:00:00Z"), m = d.getUTCMonth(); return te ? `${MONTHS[m].find(w => /[\u0C00-\u0C7F]/.test(w))} ${d.getUTCDate()} ${DAY_TE[d.getUTCDay()]}` : `${DAY_EN[d.getUTCDay()]}, ${d.getUTCDate()} ${MONTHS[m][0][0].toUpperCase() + MONTHS[m][0].slice(1)}`; };
  const clock = (t, te) => { const h = +t.slice(0, 2), m = t.slice(3), h12 = h % 12 || 12; return te ? `${h < 4 ? "రాత్రి" : h < 12 ? "ఉదయం" : h < 16 ? "మధ్యాహ్నం" : h < 19 ? "సాయంత్రం" : "రాత్రి"} ${h12}:${m}` : `${h12}:${m} ${h < 12 ? "am" : "pm"}`; };
  const about = (f, te) => `${f.air}, ${clock(f.dep, te)}${f.stops ? (te ? `, ${f.stops} చోట ఆగుతుంది` : `, ${f.stops} stop${f.stops > 1 ? "s" : ""}`) : (te ? ", నేరుగా వెళ్తుంది" : ", non-stop")}`;

  /** The whole answer, or null when this isn't a flight fare question. */
  async function answer(messages, lang, { today } = {}) {
    const Q = question(messages); if (!Q) return null;
    const te = lang === "te" || (lang !== "en" && /[\u0C00-\u0C7F]/.test(Q.q + Q.back)), R = (reply, more) => Object.assign({ emotion: "happy", reply, actions: [], sources: [], brain: "flights", own: false }, more);
    const r = await route(Q.q, Q.back);
    if (!r.from || !r.to) return R(te ? "ఫ్లైట్ రేట్లు చూస్తాను! ఏ ఊరి నుంచి ఏ ఊరికి వెళ్ళాలి?" : "I'll look up the flight fares! From which city to which city?", { emotion: "curious" });
    const now = today || new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10), D = dates(Q.q, now), name = te ? `${r.from.te} నుంచి ${r.to.te}కి` : `${r.from.en} to ${r.to.en}`;
    let S; try { S = await search(r.from.en, r.to.en, D); } catch (e) {
      console.error("Flights: " + String(e.message || e).slice(0, 100));
      return R(te ? `${name} ఫ్లైట్ రేట్లు చూడబోయాను, కానీ రేట్లు ఇచ్చే సైట్ ఇప్పుడు జవాబు ఇవ్వలేదు. ఊహించి తప్పు రేటు చెప్పను; కాసేపాగి మళ్ళీ అడగండి.` : `I tried to look up ${name} fares, but the fare site didn't answer just now. I won't guess a price; please ask again in a little while.`, { emotion: "sad" }); }
    const src = [{ title: "Kiwi.com", url: (S.list[0] && S.list[0].url) || "https://www.kiwi.com" }];
    const tail = te ? " ఇవి ఒకరికి, ఒకవైపు టికెట్‌కి, ఇప్పుడే Kiwi.com లో చూసిన రేట్లు; ఎయిర్‌లైన్ సైట్‌లో కొంచెం తేడా ఉండొచ్చు, గంటగంటకీ మారతాయి." : " These are for one person, one way, seen on Kiwi.com just now; the airline's own site may differ a little, and fares keep changing.";
    if (!S.list.length) return R(te ? `${name} ${D.one ? day(D.a, te) + " రోజు" : "ఆ తేదీల్లో"} ఫ్లైట్లు ఏవీ కనిపించలేదు. వేరే తేదీ చెప్తే చూస్తాను.` : `I found no flights from ${name} ${D.one ? "on " + day(D.a, te) : "in those dates"}. Tell me another date and I'll look.`, { emotion: "sad", sources: src });
    if (D.one) {
      const a = S.list[0], d = S.list.find(x => !x.stops), o = S.list.find(x => x !== a && x !== d && x.air !== a.air);
      return R((te ? `${name} ${day(D.a, te)} రోజు అన్నిటికంటే తక్కువ ${rs(a.price)} (${about(a, te)}).` + (d && d !== a ? ` నేరుగా వెళ్ళేది కావాలంటే ${rs(d.price)} (${d.air}, ${clock(d.dep, te)}).` : "") + (o ? ` ఇంకొకటి ${rs(o.price)} (${about(o, te)}).` : "")
        : `${name} on ${day(D.a, te)}: the cheapest is ${rs(a.price)} (${about(a, te)}).` + (d && d !== a ? ` Non-stop: ${rs(d.price)} (${d.air}, ${clock(d.dep, te)}).` : "") + (o ? ` Another: ${rs(o.price)} (${about(o, te)}).` : "")) + tail, { sources: src });
    }
    const best = []; for (const f of S.list) if (!best.some(b => b.date === f.date)) best.push(f);
    const top = best.slice(0, 4), direct = S.list.find(x => !x.stops), a = top[0];
    const span = D.any ? (te ? "వచ్చే ఆరు వారాల్లో" : "In the next six weeks") : te ? `${day(D.a, te)} నుంచి ${day(D.b, te)} లోపు` : `Between ${day(D.a, te)} and ${day(D.b, te)}`;
    return R((te ? `${name} ${span} అన్నిటికంటే తక్కువ ${day(a.date, te)}: ${rs(a.price)} (${about(a, te)}).` + (top.length > 1 ? " తర్వాత తక్కువ ఉన్న రోజులు: " + top.slice(1).map(f => `${day(f.date, te)} ${rs(f.price)}`).join(", ") + "." : "") + (a.stops && direct ? ` నేరుగా వెళ్ళేది కావాలంటే ${day(direct.date, te)} ${rs(direct.price)} (${direct.air}).` : "")
      : `${span}, the cheapest ${name} flight is on ${day(a.date, te)}: ${rs(a.price)} (${about(a, te)}).` + (top.length > 1 ? " Next cheapest days: " + top.slice(1).map(f => `${day(f.date, te)} ${rs(f.price)}`).join(", ") + "." : "") + (a.stops && direct ? ` Cheapest non-stop: ${day(direct.date, te)}, ${rs(direct.price)} (${direct.air}).` : ""))
      + tail + (te ? " ఒక తేదీ చెప్తే ఆ రోజు రేట్లు చూస్తాను." : " Tell me a date and I'll check that day."), { sources: src });
  }
  return { answer, asks, question, route, search };
};
Object.assign(module.exports, { towns, dates });

// 👀 "చూసి చెప్పు" ("check and tell me") about rates, dates, tickets, news… means LOOK IT UP, not open the camera.
const INFO = /\b(flights?|trains?|bus(es)?|tickets?|fares?|rates?|prices?|dates?|timings?|schedule|weather|news|score|results?|google|internet|online|net lo)\b|ఫ్లైట్|విమాన|ట్రైన్|రైలు|టికెట్లు|టిక్కెట్లు|టికెట్ (రేట|ధర)|రేట్లు|రేట్ల|ధరలు|డేట్లు|డేట్స్|తేదీలు|తేదీల|టైమింగ్స్|వాతావరణ|వార్తలు|న్యూస్|స్కోర్|ఫలితాలు|గూగుల్|ఇంటర్నెట్|ఆన్‌?లైన్‌?లో చూ|నెట్‌?లో/i;
const POINTS = /\b(camera|this (board|paper|bill|ticket|menu|notice|card|photo|thing|label)|look at (this|that|me)|read this|what is this|in my hand)\b|కెమెరా|నా చేతిలో|నన్ను చూడు|ఇది ఏంటి|ఇదేంటి|(^| )ఈ ?(బోర్డు|బోర్డ్|కాగితం|పేపర్|బిల్లు|టికెట్(?!్?ల)|మెనూ|నోటీసు|కార్డు|వస్తువు|షర్ట్|చీర|మందు|మొక్క|డ్రెస్)/i;
module.exports.lookItUp = q => { const t = strip(q); return INFO.test(t) && !POINTS.test(t); };
