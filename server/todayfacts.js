// Today's facts for the pet (priority fix #2): free, keyless sources the pet reads before answering a "today" question.
//  - 📅 today: date, weekday and panchangam (tithi, nakshatram, rahukalam) - worked out on the server, no internet needed
//  - 🌦️ weather: Open-Meteo for the town in the question (Telugu or English name), or the owner's town when none is named
//  - 💰 prices, scores, results, exams, jobs: the latest Google News headlines for exactly what was asked
//  - 🏛 government: Press Information Bureau (pib.gov.in) releases + Google News for the scheme asked about
// Every look-up gives up after a few seconds and is kept for a short while, so the same question doesn't fetch twice.
const panchang = require("./panchang.js");

module.exports = function makeTodayFacts({ fetchImpl } = {}) {
  const fetch_ = fetchImpl || fetch;
  const get = (u, ms = 6000) => fetch_(u, { headers: { "user-agent": "Habit-AI/1.0 (today facts)" }, signal: AbortSignal.timeout(ms) });
  const decode = s => String(s).replace(/<!\[CDATA\[|\]\]>/g, "").replace(/&amp;/g, "&").replace(/&quot;/g, "\"").replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/<[^>]+>/g, "").trim();
  const istDate = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);

  // a small cache: url → { at, value }
  const cache = new Map();
  async function cached(key, minutes, fn) {
    const c = cache.get(key);
    if (c && Date.now() - c.at < minutes * 60e3) return c.value;
    const value = await fn();
    cache.set(key, { at: Date.now(), value });
    if (cache.size > 300) cache.delete(cache.keys().next().value);
    return value;
  }

  // ---------- 📅 today ----------
  const TODAY_Q = /\b(today'?s? date|what (is the )?date|which day|what day|tithi|thithi|panchang|panchangam|nakshatra|rahu ?kalam|rahukaal|yamagandam|muhurtham|auspicious)\b|తేదీ|తారీఖు|ఏ రోజు|ఏం వారం|ఏ వారం|తిథి|పంచాంగం|నక్షత్రం|రాహుకాలం|రాహు కాలం|యమగండం|ముహూర్తం|మంచి రోజు|వర్జ్యం/i;
  function today(q) {
    if (!TODAY_Q.test(q)) return "";
    try {
      const p = panchang.post(istDate());
      return `Today's date and panchangam (worked out by Habit, Vijayawada times):\n${p.title}\n${p.body}`.slice(0, 900);
    } catch (e) { return ""; }
  }

  // ---------- 🌦️ weather ----------
  const WEATHER_Q = /weather|rain|temperature|forecast|humid|cyclone|storm|hot today|cold today|వాతావరణం|వర్షం|వాన|ఎండ|వేడి|చలి|ఉష్ణోగ్రత|తుఫాను|గాలి వాన|ఉక్కపోత/i;
  // Telugu ↔ English names of the towns people ask about most (others work by their English name: "weather in Araku")
  const TOWNS = [["విశాఖపట్నం", "Visakhapatnam"], ["వైజాగ్", "Visakhapatnam"], ["విశాఖ", "Visakhapatnam"], ["పెందుర్తి", "Pendurti"], ["అనకాపల్లి", "Anakapalle"],
    ["శ్రీకాకుళం", "Srikakulam"], ["విజయనగరం", "Vizianagaram"], ["అరకు", "Araku Valley"], ["కాకినాడ", "Kakinada"], ["రాజమహేంద్రవరం", "Rajahmundry"],
    ["రాజమండ్రి", "Rajahmundry"], ["ఏలూరు", "Eluru"], ["మచిలీపట్నం", "Machilipatnam"], ["విజయవాడ", "Vijayawada"], ["గుంటూరు", "Guntur"],
    ["అమరావతి", "Amaravati"], ["ఒంగోలు", "Ongole"], ["నెల్లూరు", "Nellore"], ["తిరుపతి", "Tirupati"], ["తిరుమల", "Tirumala"], ["కడప", "Kadapa"],
    ["కర్నూలు", "Kurnool"], ["అనంతపురం", "Anantapur"], ["హైదరాబాద్", "Hyderabad"], ["వరంగల్", "Warangal"], ["కరీంనగర్", "Karimnagar"],
    ["నిజామాబాద్", "Nizamabad"], ["ఖమ్మం", "Khammam"], ["నల్గొండ", "Nalgonda"], ["మహబూబ్‌నగర్", "Mahbubnagar"], ["ఆదిలాబాద్", "Adilabad"],
    ["సంగారెడ్డి", "Sangareddy"], ["చెన్నై", "Chennai"], ["బెంగళూరు", "Bengaluru"], ["ఢిల్లీ", "Delhi"], ["ముంబై", "Mumbai"]];
  const HOME_TOWN = () => String(process.env.HOME_TOWN || "Visakhapatnam").trim();
  function placeOf(q) {
    for (const [te, en] of TOWNS) if (q.includes(te)) return en;
    const m = q.match(/\b(?:in|at|for|of)\s+([A-Za-z][A-Za-z .'-]{2,40})/i);
    if (m) {
      const p = m[1].replace(/\b(today|tomorrow|tonight|now|right now|this week|weather|please|bro)\b.*$/i, "").trim();
      if (p.length > 2 && !/^(the|my|our|this|here)$/i.test(p)) return p;
    }
    return "";
  }
  const WMO = { 0: "clear sky", 1: "mostly clear", 2: "partly cloudy", 3: "cloudy", 45: "fog", 48: "fog", 51: "light drizzle", 53: "drizzle", 55: "heavy drizzle",
    61: "light rain", 63: "rain", 65: "heavy rain", 80: "rain showers", 81: "rain showers", 82: "heavy rain showers", 95: "thunderstorm", 96: "thunderstorm with hail", 99: "thunderstorm with hail" };
  async function weather(q) {
    if (!WEATHER_Q.test(q)) return "";
    const asked = placeOf(q), place = asked || HOME_TOWN();
    return cached("w:" + place.toLowerCase(), 20, async () => {
      const g = await get(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(place)}&count=1&language=en&countryCode=IN`).then(r => r.json());
      const p = (g.results || [])[0];
      if (!p) return "";
      const w = await get(`https://api.open-meteo.com/v1/forecast?latitude=${p.latitude}&longitude=${p.longitude}&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,weather_code&timezone=Asia%2FKolkata&forecast_days=3`).then(r => r.json());
      const c = w.current || {}, d = w.daily || {};
      const day = i => `${WMO[(d.weather_code || [])[i]] || ""}, ${Math.round((d.temperature_2m_min || [])[i])}–${Math.round((d.temperature_2m_max || [])[i])}°C, rain chance ${(d.precipitation_probability_max || [])[i] ?? "?"}% (${Math.round((d.precipitation_sum || [])[i] || 0)} mm)`;
      return `Weather in ${p.name}${p.admin1 ? ", " + p.admin1 : ""} (Open-Meteo, live${asked ? "" : "; no town was named, so this is the owner's town - say which town it is"}): now ${Math.round(c.temperature_2m)}°C, ${WMO[c.weather_code] || ""}, humidity ${c.relative_humidity_2m ?? "?"}%, wind ${Math.round(c.wind_speed_10m || 0)} km/h. Today: ${day(0)}. Tomorrow: ${day(1)}. Day after: ${day(2)}.`;
    }).catch(() => "");
  }

  // ---------- 💰 prices, scores, results, exams, jobs (latest headlines for exactly what was asked) ----------
  const TIMELY_Q = /\b(price|prices|rate|rates|cost|gold|silver|petrol|diesel|lpg|gas cylinder|score|match|won|wins|result|results|exam|hall ticket|notification|recruitment|vacancy|holiday|release date|box office|collection|sensex|nifty|stock|share price|dollar|rupee|movie|movies|film|films|cinema|theatre|theater|show ?times?|shows)\b|సినిమా|సినిమాలు|థియేటర్|షో|షోలు|షోస్|ధర|ధరలు|రేటు|బంగారం|వెండి|పెట్రోల్|డీజిల్|గ్యాస్|స్కోర్|మ్యాచ్|గెలిచ|ఫలితం|ఫలితాలు|రిజల్ట్|పరీక్ష|హాల్ టికెట్|నోటిఫికేషన్|ఉద్యోగాలు|ఖాళీలు|సెలవు|కలెక్షన్|విడుదల/i;
  const FILLER = /\b(what|whats|what's|is|are|the|a|an|of|in|on|for|today|todays|today's|now|current|latest|tell|me|please|bro|habit|hey|how|much|any|about|give|show|can|you|will|did|does|do)\b|ఈరోజు|ఈ రోజు|ఇవాళ|ఇప్పుడు|ఎంత|ఎంతో|చెప్పు|చెప్పండి|ఏమిటి|ఏంటి|గురించి|తాజా|నాకు|హ్యాబిట్|హాబిట్|బ్రో|ఎప్పుడు|వచ్చిందా|వచ్చాయా/g;
  async function timely(q, te) { return TIMELY_Q.test(q) ? headlines(q, te) : ""; }
  async function headlines(q, te) {
    const topic = q.replace(FILLER, " ").replace(/[?.!,]/g, " ").replace(/\s+/g, " ").trim();
    if (topic.length < 3) return "";
    const hl = te ? "hl=te&gl=IN&ceid=IN:te" : "hl=en-IN&gl=IN&ceid=IN:en";
    return cached("t:" + topic + te, 15, async () => {
      const xml = await get(`https://news.google.com/rss/search?q=${encodeURIComponent(topic + " when:2d")}&${hl}`).then(r => r.text());
      const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, 5).map(m => {
        const t = decode((m[1].match(/<title>([\s\S]*?)<\/title>/) || [])[1] || "");
        const d = (m[1].match(/<pubDate>([\s\S]*?)<\/pubDate>/) || [])[1];
        const when = d ? new Date(d).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "";
        return t ? `- ${t}${when ? " (" + when + ")" : ""}` : "";
      }).filter(Boolean);
      return items.length ? `Latest headlines about "${topic}" (Google News, last 2 days; give numbers only if a headline states them, and say they are from the news):\n` + items.join("\n") : "";
    }).catch(() => "");
  }

  // ---------- 🏛 government (Press Information Bureau + news on the scheme asked about) ----------
  const GOVT_Q = /\b(scheme|yojana|government|govt|ministry|minister|pension|subsidy|ration|aadhaar|pm[- ]?kisan|ayushman|welfare|cabinet|gazette|go ms|g\.o\.)\b|పథకం|పథకాలు|ప్రభుత్వం|ప్రభుత్వ|మంత్రి|పింఛను|పెన్షన్|సబ్సిడీ|రేషన్|ఆధార్|సంక్షేమం|జీవో|రైతు భరోసా|అమ్మ ఒడి|తల్లికి వందనం|ఆరోగ్యశ్రీ/i;
  const WORDS = t => new Set(String(t).toLowerCase().split(/[^a-z0-9ఀ-౿]+/).filter(w => w.length > 3));
  async function pib() {
    return cached("pib", 60, async () => {
      const xml = await get("https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=3", 8000).then(r => r.text());
      return [...xml.matchAll(/<item>[\s\S]*?<title>([\s\S]*?)<\/title>/g)].slice(0, 40).map(m => decode(m[1])).filter(Boolean);
    }).catch(() => []);
  }
  async function govt(q, te) {
    if (!GOVT_Q.test(q)) return "";
    const qw = WORDS(q);
    const [rel, news] = await Promise.all([pib(), headlines(q, te).catch(() => "")]);
    const hits = rel.map(t => [[...WORDS(t)].filter(w => qw.has(w)).length, t]).filter(x => x[0] > 0).sort((a, b) => b[0] - a[0]).slice(0, 3).map(x => "- " + x[1]);
    const out = [];
    if (hits.length) out.push("Government of India press releases (pib.gov.in, recent):\n" + hits.join("\n"));
    if (news) out.push(news);
    return out.join("\n");
  }

  /** Everything today's sources know about this question, as one short block ("" when it isn't a today question). */
  async function forQuestion(q, te) {
    const s = String(q || "");
    const parts = await Promise.all([Promise.resolve(today(s)), weather(s), govt(s, te), GOVT_Q.test(s) ? "" : timely(s, te)].map(p => Promise.resolve(p).catch(() => "")));
    return parts.filter(Boolean).join("\n\n").slice(0, 1600);
  }
  const ASKS = q => TODAY_Q.test(q) || WEATHER_Q.test(q) || TIMELY_Q.test(q) || GOVT_Q.test(q);
  return { forQuestion, today, weather, timely, govt, placeOf, ASKS };
};
