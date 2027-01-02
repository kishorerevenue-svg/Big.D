// Habit AI's own brain: a free, open AI model (Google's Gemma, Apache 2.0) that runs on THIS server with Ollama.
// It answers when Claude (and Gemini) can't: Claude is down, there is no Claude key, or today's budget is used up.
// So the app never depends on one company. Before answering it reads the internet (news, Wikipedia, weather),
// the owner's knowledge library and the answers learned from common questions. Nothing leaves this server
// except those look-ups. Installed by brain-setup.sh (from the Teach page, or by hand).
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");

module.exports = function makeOwnBrain({ DATA_DIR, SERVER_DIR, learn, answers }) {
  const BASE = process.env.OWN_BRAIN_URL || "http://127.0.0.1:11434";
  const CONF = path.join(DATA_DIR, "ownbrain.json");          // { model, vision, installed } written by brain-setup.sh
  const LOG = path.join(DATA_DIR, "ownbrain-setup.log");
  const off = () => /^(off|no|false|0)$/i.test(process.env.OWN_BRAIN || "");
  const conf = () => { try { return JSON.parse(fs.readFileSync(CONF, "utf8")); } catch (e) { return null; } };
  const model = () => process.env.OWN_BRAIN_MODEL || (conf() || {}).model || "";
  const stats = { answered: 0, failed: 0, skippedClaude: 0, lastProblem: "", lastMs: 0 };

  // ---------- the home brain: the owner's own computer (optional) ----------
  // A PC at home with more memory runs a bigger model (Ollama) and is reached over a private link (Tailscale), never
  // the open internet. It does the writing jobs (Media posts, letters) that the small model here can't do well, and
  // answers chats when the brain here isn't there. When the PC is off, everything goes on as before.
  const HOME_ENV = String(process.env.HOME_BRAIN_URL || "").trim().replace(/\/+$/, "");
  // the PC brain: through the PC helper when it is connected (homerelay.js), else the older SSH pipe address, if set
  let relay = null;
  const setRelay = r => { relay = r; };
  const homeUrl = () => (relay && relay.alive()) ? relay.url : HOME_ENV;
  // the PC's big brain (gemma3:4b), and its small brain (gemma3:1b) as a backup: the small one is used when the PC has no big
  // one, or for 30 minutes after the big one was too slow (over 70 s) or failed (a PC that is busy or struggling)
  // Habit's own trained brain (habit-gemma: exam 83% vs plain Gemma 57%, 6 Dec) is used whenever the home machine has it
  // (20 Dec, tested on the PC: the old habit-gemma wrote 661 tokens in 57 s; the new 88% Q4 copy hung the PC helper for
  // over 3 minutes — the same "broke off" seen 30+ times a day) the PC uses the old one for everything until a new
  // copy passes the long-answer test (then HOME_BRAIN_MODEL=habit-gemma, or PC_TRUST_NEW=1, brings the new one back)
  const bigModel = () => String(process.env.HOME_BRAIN_MODEL || (pcHas.some(n => /^habit-gemma-old(:latest)?$/.test(n)) && process.env.PC_TRUST_NEW !== "1" ? "habit-gemma-old"
    : pcHas.some(n => /^habit-gemma(:latest)?$/.test(n)) ? "habit-gemma" : "gemma3:4b")).trim();
  const smallModel = () => String(process.env.HOME_BRAIN_SMALL || "gemma3:1b").trim();
  let pcHas = [], lightUntil = 0, lightWhy = "";
  const has = m => pcHas.includes(m) || pcHas.includes(m + ":latest");
  // (16 Dec, tested on the PC: the old habit-gemma wrote a 620-word Telugu answer in 113 s; the new 88% Q4 copy didn't finish
  // in 5 minutes, and it broke off Feeds' posts again and again) long writing goes to the brain that finishes; chat stays on the new one
  const longModel = () => String(process.env.PC_LONG_MODEL || (has("habit-gemma-old") ? "habit-gemma-old" : homeModel())).trim();
  // (18 Dec: the PC has no gemma3:1b, so when the new habit-gemma broke off nothing took over and a tiny phone brain
  // answered) the stand-in is the old habit-gemma (proven on the PC: it finishes long Telugu answers), else the small one
  const spare = () => has("habit-gemma-old") && bigModel() !== "habit-gemma-old" ? "habit-gemma-old" : has(smallModel()) ? smallModel() : "";
  const homeModel = () => {
    if (!has(bigModel()) && spare()) return spare();
    if (Date.now() < lightUntil && spare()) return spare();
    return bigModel();
  };
  const bigStruggled = why => { if (spare()) { lightUntil = Date.now() + 30 * 60e3; lightWhy = why; console.log("Home PC: the big brain " + why + "; " + spare() + " answers for 30 minutes"); } };
  let home = { at: 0, ok: false, writeFails: 0, writeRest: 0 };
  async function homeReady() {
    if (!homeUrl() || off()) return false;
    if (Date.now() - home.at < (home.ok ? 30000 : 10000)) return home.ok;   // (off: looked at again sooner)
    let ok = false;
    try {
      // (a home PC over the private link can be slow to answer the first time: 10 seconds)
      const j = await fetch(homeUrl() + "/api/tags", { signal: AbortSignal.timeout(10000) }).then(r => r.json());
      const names = (j.models || []).map(m => String(m.name || m.model || ""));
      pcHas = names;
      ok = has(homeModel());
      home.why = ok ? (homeModel() === smallModel() && has(bigModel()) ? "small brain for now (" + lightWhy + ")" : "") : "the PC answered, but it has no " + bigModel() + " or " + smallModel() + " (it has: " + (names.join(", ") || "nothing") + ")";
    } catch (e) { ok = false; home.why = "the PC didn't answer (" + String(e.message || e).slice(0, 60) + ")"; }
    home = { at: Date.now(), ok, why: home.why, writeFails: home.writeFails || 0, writeRest: home.writeRest || 0 };
    return ok;
  }

  // ---------- is it there? ----------
  let seen = { at: 0, ok: false, vision: false };
  /** The own brain here or the home brain can answer. */
  async function ready() { const [l, h] = await Promise.all([localReady(), homeReady()]); return l || h; }
  async function localReady() {
    if (off() || !model()) return false;
    if (Date.now() - seen.at < 30000) return seen.ok;
    let ok = false, vision = false;
    try {
      const r = await fetch(BASE + "/api/tags", { signal: AbortSignal.timeout(2000) });
      const j = await r.json();
      const names = (j.models || []).map(m => String(m.name || m.model || ""));
      ok = names.includes(model()) || names.includes(model() + ":latest");
      if (ok) {
        const s = await fetch(BASE + "/api/show", { method: "POST", body: JSON.stringify({ model: model() }), signal: AbortSignal.timeout(3000) }).then(x => x.json()).catch(() => ({}));
        vision = Array.isArray(s.capabilities) ? s.capabilities.includes("vision") : !!(conf() || {}).vision;
      }
    } catch (e) { ok = false; }
    seen = { at: Date.now(), ok, vision };
    return ok;
  }

  // ---------- Claude down? then don't make people wait for it every time ----------
  // When Claude (with all its retries and backups) couldn't answer, the own brain answers straight away for a minute;
  // then Claude is tried again (if it is still down: 2, 4… up to 10 minutes), and is used again as soon as it answers.
  // Only real outages count (busy, no connection, a wrong or expired key, no credit), not one bad request.
  const claude = { fails: 0, skipUntil: 0 };
  const outage = e => !e || !e.status || !!e.resting || [401, 403, 408, 409, 425, 429, 500, 502, 503, 504, 529].includes(e.status) ||
    (e.status === 400 && /credit|billing|balance|quota|disabled|usage limit|spend limit|regain access/i.test(e.message || ""));
  function claudeFailed(e) {
    if (!outage(e)) return;
    claude.fails++;
    claude.skipUntil = Date.now() + Math.min(60000 * Math.pow(2, claude.fails - 1), 600000);
    warm();
  }
  function claudeWorked() { claude.fails = 0; claude.skipUntil = 0; }
  /** When someone last asked the own brain (the exam waits while people are using it). */
  let lastAsked = 0;
  const busyNow = () => Date.now() - lastAsked < 45000 || Date.now() < claude.skipUntil;
  function skipClaude() { const s = Date.now() < claude.skipUntil; if (s) stats.skippedClaude++; return s; }

  // load the model into memory before it is needed (the first answer is then quicker)
  let warming = 0;
  function warm() {
    if (Date.now() - warming < 120000) return;
    warming = Date.now();
    ready().then(ok => { if (ok) fetch(BASE + "/api/generate", { method: "POST", body: JSON.stringify({ model: model(), prompt: "", keep_alive: "30m" }), signal: AbortSignal.timeout(120000) }).catch(() => {}); });
  }

  // ---------- reading the internet (free, no keys) ----------
  const get = (u, ms = 6000) => fetch(u, { headers: { "user-agent": "Habit-AI/1.0 (own brain)" }, signal: AbortSignal.timeout(ms) });
  const isTe = s => /[ఀ-౿]/.test(s);
  const decode = s => String(s).replace(/<!\[CDATA\[|\]\]>/g, "").replace(/&amp;/g, "&").replace(/&quot;/g, "\"").replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim();

  async function news(q, te) {
    const topic = q.replace(/\b(latest|today'?s?|news|headlines?|tell me|the|about|on|what'?s|what is|in|of|any|top|please|updates?|give|show|me|some|now|current|recent|breaking|habit|hey)\b/gi, " ")
      .replace(/వార్తలు|వార్త|న్యూస్|ఈరోజు|ఈ రోజు|ఇవాళ|తాజా|చెప్పండి|చెప్పు|గురించి|అప్\u200c?డేట్(?:స్)?|అప్\u200c?డేటు|ఇవ్వు|ఇవ్వండి|చూపించు|ఇప్పుడు|ఇప్పటి|నాకు|ఏమైనా|ఏవైనా|హ్యాబిట్|హాబిట్|బ్రేకింగ్|ముఖ్య/g, " ").replace(/[?.!,]/g, " ").replace(/\s+/g, " ").trim();
    const hl = te ? "hl=te&gl=IN&ceid=IN:te" : "hl=en-IN&gl=IN&ceid=IN:en";
    const u = topic.length > 2 ? `https://news.google.com/rss/search?q=${encodeURIComponent(topic)}&${hl}` : `https://news.google.com/rss?${hl}`;
    const xml = await get(u).then(r => r.text());
    const titles = [...xml.matchAll(/<item>[\s\S]*?<title>([\s\S]*?)<\/title>/g)].slice(0, 6).map(m => decode(m[1]));
    return titles.length ? `News headlines from Google News (${topic.length > 2 ? "about " + topic : "top stories"}), just now:\n` + titles.map((t, i) => `${i + 1}. ${t}`).join("\n") : "";
  }

  const WMO = { 0: "clear sky", 1: "mostly clear", 2: "partly cloudy", 3: "cloudy", 45: "fog", 48: "fog", 51: "light drizzle", 53: "drizzle", 55: "heavy drizzle",
    61: "light rain", 63: "rain", 65: "heavy rain", 80: "rain showers", 81: "rain showers", 82: "heavy rain showers", 95: "thunderstorm", 96: "thunderstorm with hail", 99: "thunderstorm with hail" };
  async function weather(q) {
    const m = q.match(/\b(?:in|at|for)\s+([A-Za-z][A-Za-z .'-]{2,40})/i) || q.match(/([ఀ-౿]{2,20})\s*(?:లో|లొ)\s/);
    if (!m) return "";
    const place = m[1].replace(/\b(today|tomorrow|now|right now|this week)\b.*$/i, "").trim();
    const g = await get(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(place)}&count=1&language=en`).then(r => r.json());
    const p = (g.results || [])[0];
    if (!p) return "";
    const w = await get(`https://api.open-meteo.com/v1/forecast?latitude=${p.latitude}&longitude=${p.longitude}&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&timezone=auto&forecast_days=2`).then(r => r.json());
    const c = w.current || {}, d = w.daily || {};
    const day = i => `${(WMO[(d.weather_code || [])[i]] || "")}, ${Math.round((d.temperature_2m_min || [])[i])}–${Math.round((d.temperature_2m_max || [])[i])}°C, rain chance ${(d.precipitation_probability_max || [])[i] ?? "?"}%`;
    return `Weather in ${p.name}${p.admin1 ? ", " + p.admin1 : ""} (Open-Meteo, now): ${Math.round(c.temperature_2m)}°C, ${WMO[c.weather_code] || ""}. Today: ${day(0)}. Tomorrow: ${day(1)}.`;
  }

  const todayFacts = require("./todayfacts.js")({});

  async function wiki(q, te) {
    const term = q.replace(/\b(who|what|is|are|was|were|tell me|about|explain|the|a|an|meaning of|define|history of)\b/gi, " ")
      .replace(/ఎవరు|ఏమిటి|ఏంటి|అంటే|గురించి|చెప్పు|చెప్పండి|వివరించు|ఎవరో|ఏమిటో/g, " ").replace(/[?.!,]/g, " ").replace(/\s+/g, " ").trim();
    if (term.length < 3) return "";
    for (const host of te ? ["te", "en"] : ["en"]) {
      try {
        const s = await get(`https://${host}.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(term)}&srlimit=1&format=json`).then(r => r.json());
        const title = (((s.query || {}).search || [])[0] || {}).title;
        if (!title) continue;
        const sum = await get(`https://${host}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`).then(r => r.json());
        if (sum && sum.extract) return `From Wikipedia ("${title}"): ${String(sum.extract).slice(0, 700)}`;
      } catch (e) { }
    }
    return "";
  }

  // ---------- the owner's own lessons (Teach page › 🎓 Teach Gemma › 2): read before answering, straight away ----------
  // They are the owner's words, people's corrections the owner approved, or Gemma's own clean answers: never Claude's.
  const LESSONS = path.join(DATA_DIR, "gemma-lessons.json");
  let lessonCache = { mtime: -1, items: [] };
  const SMALL = new Set(("the a an is are was were be to of in on at for and or but my me i you your it its this that these those what how why when where who " +
    "which do does did can could will would should shall may please tell about with from by as have has had get got any some much many there here " +
    "ఏమిటి ఏంటి ఎలా ఎందుకు ఎప్పుడు ఎక్కడ ఎవరు నేను నా నాకు మీరు మీ మీకు ఇది అది ఒక కూడా చెప్పండి చెప్పు గురించి ఉంది ఉన్నాయి ఏం").split(" "));
  const wordsOf = s => [...new Set((String(s).toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || []).filter(w => w.length > 1 && !SMALL.has(w)))];
  // the same word, or one with an ending added (card / cards, కార్డు / కార్డుకు)
  const sameWord = (a, b) => a === b || (Math.min(a.length, b.length) >= 4 && (a.startsWith(b) || b.startsWith(a)));
  function ownerLessons() {
    try {
      const st = fs.statSync(LESSONS);
      if (st.mtimeMs !== lessonCache.mtime) {
        const list = JSON.parse(fs.readFileSync(LESSONS, "utf8"));
        lessonCache = { mtime: st.mtimeMs, items: (Array.isArray(list) ? list : []).map(l => ({ q: String(l.q || ""), a: String(l.a || ""), w: wordsOf(l.q) })).filter(l => l.q && l.a && l.w.length) };
      }
    } catch (e) { lessonCache = { mtime: -1, items: [] }; }
    return lessonCache.items;
  }
  /** The owner's lesson that asks the same thing as [q]: most of the lesson question's words are in it (at least 2), and
   *  they are a fair part of [q]. null when none is close enough. */
  function ownerLesson(q) {
    const w = wordsOf(q);
    if (w.length < 2) return null;
    let best = null, bestScore = 0;
    for (const l of ownerLessons()) {
      const both = l.w.filter(x => w.some(y => sameWord(x, y))).length;
      if (both < 2 || both / l.w.length < 0.6 || both / w.length < 0.25) continue;
      const score = both / l.w.length + both / 100;
      if (score > bestScore) { best = l; bestScore = score; }
    }
    return best;
  }

  /** Facts for the question: the owner's lessons, what was learned, the owner's library, and the internet. Each look-up gives
   *  up after a few seconds. [used] (optional) gets claude: true when a fact came from Claude (an answer learned from Claude,
   *  or a document Claude read): then this answer is never used to teach Habit's own model. */
  let extraFacts = null;
  /** The server gives this after the channels are made: (question, te) → a short facts block or "". */
  function setExtraFacts(fn) { extraFacts = fn; }
  async function facts(q, lang, used, uid = "") {
    const te = lang === "te" || isTe(q);
    const out = [];
    const mine = ownerLesson(q);
    if (mine) out.push(`Habit's own answer to this question, written by the app owner (give this answer in your own friendly words; no need to say where it came from):\nQ: ${mine.q.slice(0, 300)}\nA: ${mine.a.slice(0, 900)}`);
    try { const lf = require("./localfacts.js")({}).block(q); if (lf) out.push(lf); } catch (e) { }   // 📍 local facts
    const learned = answers ? answers.lookup(q) : null;
    if (learned) out.push(`A prepared answer to this common question (checked earlier with the internet):\n${learned.answer.slice(0, 1000)}`);
    const info = {};
    const k = learn.knowledgeBlock(q, info, false, uid);
    if (k) out.push(k.trim().slice(0, 900));
    if (used && (learned || (k && info.claude))) used.claude = true;
    // today's Habit channel posts and Trending (news, schemes, farming, tips): what Habit itself published
    if (extraFacts) { try { const x = extraFacts(q, te); if (x) out.push(x); } catch (e) { } }
    const jobs = [];
    if (/news|headline|వార్త|న్యూస్|samachar|varthalu/i.test(q)) jobs.push(news(q, te));
    // today's facts (date and panchangam, live weather with the owner's town when none is named, prices/scores/results/exams, govt schemes)
    if (todayFacts.ASKS(q)) jobs.push(todayFacts.forQuestion(q, te));
    if (/\b(who|what|which|where|when|why|how|tell me about|explain|meaning|define|history)\b|ఎవరు|ఏమిటి|ఏంటి|అంటే|గురించి|ఎక్కడ|ఎప్పుడు|ఎందుకు|ఎలా/i.test(q) && !/news|weather|వార్త|వాతావరణం/i.test(q) && !todayFacts.ASKS(q)) jobs.push(wiki(q, te));
    const got = await Promise.all(jobs.map(j => j.catch(() => "")));
    for (const g of got) if (g) out.push(g);
    // a small server reads slowly: keep all facts together short
    let total = 0;
    return out.filter(f => (total += f.length) <= 2200 || f === out[0]);
  }

  // ---------- answering as the pet ----------
  const LANG = {
    auto: "Reply in the language the person uses: Telugu script if they write Telugu (or Telugu in English letters), English if they write English.",
    te: "Always reply in simple spoken Telugu, in Telugu script.",
    en: "Always reply in simple, clear English."
  };
  const SCHEMA = {
    type: "object",
    properties: {
      emotion: { type: "string", enum: ["happy", "excited", "thinking", "sad", "surprised", "love", "confused", "laughing", "calm", "wink", "proud", "shy"] },
      reply: { type: "string" },
      sound: { type: "string", enum: ["", "tada", "laugh", "wow", "oops", "sad", "applause", "drumroll", "boing", "ding", "whoosh"] }
    },
    required: ["emotion", "reply"]
  };

  const imagine = require("./imagine.js");   // 🌈 a story may be imagined; a letter, news or advice may not

  /** The words the own brain is told before each answer (also the exam's, brain/exam.json, with no facts). */
  function prompt(lang, ctx, pet, found, photo) {
    const free = imagine.free(ctx.world);
    const memories = (ctx.memories || []).slice(-8).filter(Boolean).map(m => String(m).slice(0, 160));
    return `You are ${pet.name}, ${pet.like}, a kind friend who lives on the person's phone in the Habit AI app. Answer by yourself. Never talk about brains, AI, models, servers, Claude or anything being "away", "resting" or "not working": the person only meets ${pet.name}. If you can't do something, just say kindly that you can't do it right now.
${LANG[lang] || LANG.auto}
Your reply is read aloud: talk like a warm human friend. Chat: 1 to 3 short sentences. Questions: a clear answer in up to 6 short sentences.${ctx.world && ctx.world !== "sample" ? " A story: 10 to 16 short sentences, with a beginning, a trouble and an end; finish it." : ""}
MORE THAN ONE PERSON: when their message has lines starting "Person 1:", "Person 2:"…, several people are talking near the phone. Answer the group naturally, speak to each one where it matters, and never mix up who said what.
NOTICE WHAT CHANGED (always, quietly): compare how they talk now with how they usually talk (the talk so far and what you remember). If something could matter — words suddenly jumbled or confused, repeating the same question, weakness or numbness on one side, chest pain, fainting, very low mood or goodbye-like talk, a stranger asking for money, an OTP or secrecy — say gently what you noticed and urge the right help now (doctor / 108 / 112 / 1930 for cyber fraud / 14416 Tele-MANAS / a trusted family member). Never diagnose, never frighten, never ignore it; on an ordinary tired or busy day, no false alarms.
A BIG OR HARD REQUEST (several parts, steps, a comparison, a letter, a plan): first list the parts for yourself, answer each, check each, then check the whole against what they asked. Small questions stay short.
A WRONG WORD FROM VOICE TYPING OR A TYPO: the phone sometimes writes a word that only SOUNDS like what they said ("పూరి" for "స్టోరీ"). When a word doesn't fit, read the whole conversation, take the word they meant and answer that; if it changes the meaning, say it in a few words first.
WHEN THEY JUDGE YOUR ANSWER ("good, but make it better"): take it happily ("సరే! ఇంకా బాగా చెప్తాను 😊"), never sound hurt or surprised, and give a clearly better version.
${ctx.skill ? ctx.skill + "\n" : ""}Only when THEY joke, laugh, ask for a joke or are bored (never otherwise): one short, kind joke made for them (something from their life or what they just said, put in a funny different world, with a small true-to-life twist). Never joke when they are sad, ill, in trouble or doing serious work, and never laugh at anyone.
Use the FACTS when they help and say where they came from ("the news says…", "Wikipedia says…"). If the facts don't cover it and you are not sure, say honestly that you are not sure and they can ask again in a little while. ${free ? "News, prices, rules and advice are never made up; the story itself is yours to imagine." : "Never make up names, numbers, prices, dates or news."}
Health, money and legal questions: general, safe guidance only, and suggest a doctor, the bank or an officer for decisions. Never ask for passwords, OTPs, PINs or card numbers. Refuse anything harmful, kindly.
Answer only with JSON: {"emotion": "...", "reply": "...", "sound": ""}. Leave "sound" empty unless a fun sound really fits.
${photo ? "A photo is attached (from their camera or gallery): look at it carefully and answer what they ask. Read any writing exactly as written, then explain or translate it if needed. If it is blurry, dark or not in view, say so and ask them to hold the phone steady and closer and say \"look again\". If the person themselves is in it, add one short, warm, honest compliment about something you really see (never about body, weight or skin).\n" : ""}Now: ${ctx.now || new Date().toISOString()} ${ctx.tz || ""}.
${memories.length ? "Things they told you before (use them kindly when they fit):\n- " + memories.join("\n- ") + "\n" + (ctx.speaker ? "" : "Family members may share this phone: don't call the person by a name from these unless they tell you who they are.\n") : ""}${ctx.speaker ? `The person talking to you now: ${String(ctx.speaker).slice(0, 40)}. If you use a name, use this one.\n` : ""}FACTS:
${found.length ? found.join("\n\n") : "(none)"}`;
  }

  /** The answer's text (JSON: {emotion, reply, sound}) and clean: false when Claude's words were among its facts. Throws if it can't. */
  async function pet(messages, lang, ctx, petInfo) {
    const last = messages[messages.length - 1];
    const photo = Array.isArray(last.content) ? last.content.find(c => c.type === "image") : null;
    // the home PC's bigger brain first (it thinks better); a photo goes to the brain here when it can see
    const [localOk, homeOk] = await Promise.all([localReady(), homeReady()]);
    const here = localOk && (!homeOk || !!(photo && seen.vision));
    const atHome = !here && homeOk;
    if (!here && !atHome) throw Object.assign(new Error("Our own brain isn't installed or running yet."), { status: 503, user: true });
    const t0 = Date.now();
    lastAsked = t0;
    const lastText = Array.isArray(last.content) ? String((last.content.find(c => c.type === "text") || {}).text || "") : String(last.content || "");
    const question = lastText.replace(/^\[Your eyes:[^\]]*\]\s*(\(looking again\)\s*)?/, "");
    // (13 Dec: with every cloud brain resting, the server's tiny brain answered "section 2A of the Inam Act" with ENO tablets.)
    // The tiny brain here doesn't answer law, medicine or money rules: an honest "ask me again shortly" is better than a wrong answer.
    if (here && !photo && /\b(section|sec\.?|act|g\.?\s?o\.?|rule|rules|regulation|tablet|medicine|dose|mg|loan|interest|tax)\b|సెక్షన్|చట్టం|జీవో|నిబంధన|మందు|మాత్ర|డోస్|పన్ను|వడ్డీ/i.test(question)) {
      // (2 Jan, Claude's exam: "…EMI entha? motham interest entha kadatham?" — Telugu in English letters — got an English line
      // above the Telugu sum) Telugu typed in English letters is Telugu
      const te = /[\u0C00-\u0C7F]/.test(question) || lang === "te" || /\b(entha|enta|enthaa|nelaki|nelakii|kadatham|kattali|kattalsindi|teeskunte|teesukunte|tisukunte|motham|mottam|vaddi|rupayalu|cheppu|kavali|undi|ledu|enti|emi|ayithe|aite|antha)\b/i.test(question);
      // (31 Dec, Claude's exam: an EMI question got "I must read the Act" — the exact sum is worked out by the calculator below it)
      if (/\b(loan|interest|emi)\b|లోన్|రుణం|వడ్డీ|ఈఎంఐ/i.test(question) && !/\b(section|act|g\.?\s?o|rule)\b|సెక్షన్|చట్టం|జీవో|నిబంధన/i.test(question))
        return { text: JSON.stringify({ reply: te ? "లెక్క కింద ఖచ్చితంగా ఇచ్చాను. వడ్డీ రేటు, ఫీజులు మీ బ్యాంక్ ఇచ్చిన పత్రంలో ఒకసారి సరిచూసుకోండి." : "The exact sum is below. Please check the rate and fees on your bank's own paper.", emotion: "thinking" }), sources: [], clean: true };
      return { text: JSON.stringify({ reply: te ? "ఇది సరిగ్గా చెప్పాలంటే అసలు చట్టం / నియమం చదివి చెప్పాలి. ఇప్పుడు నేను పూర్తిగా సరిచూసి చెప్పలేను — తప్పు చెప్పడం ఇష్టం లేదు. 5–10 నిమిషాల్లో మళ్ళీ అడగండి, చదివి చెప్తాను. 🙏" : "To answer this correctly I need to read the actual Act or rule, and I can't check it properly right now — I don't want to tell you something wrong. Please ask me again in 5–10 minutes. 🙏", emotion: "thinking" }), sources: [], clean: true };
    }
    const used = {};
    const world = (ctx && ctx.world) || "", free = imagine.free(world);
    const found = photo || free ? [] : await facts(question, lang, used, (ctx && ctx.uid) || "");
    if (!photo && !free && !found.length && answers && answers.missed) answers.missed(question, (ctx && ctx.device) || "?");   // (it will study this)
    const msgs = messages.slice(-4).map((m, i, all) => {
      const text = Array.isArray(m.content) ? String((m.content.find(c => c.type === "text") || {}).text || "") : String(m.content || "");
      let content = text.slice(0, i === all.length - 1 ? 1200 : 400);
      // (1 Jan, the exam: with every big brain resting, our brain answered a question about the person's "Revenue Checkslips"
      // file without ever seeing it) what Habit's own methods put on the table — the whole-file / table search and the
      // earlier talk — comes in with the question, cut to what our brain's room holds
      if (i === all.length - 1 && ctx && (ctx.tableHits || ctx.pastTalk)) content = [ctx.tableHits ? String(ctx.tableHits).slice(0, 3600) : "", ctx.pastTalk ? String(ctx.pastTalk).slice(0, 1200) : ""].filter(Boolean).join("\n\n") + "\n\nTHE QUESTION NOW: " + content;
      const o = { role: m.role === "assistant" ? "assistant" : "user", content };
      if (i === all.length - 1 && photo && here && seen.vision && photo.source && photo.source.data) o.images = [photo.source.data];
      return o;
    });
    const body = {
      model: here ? model() : homeModel(), stream: false, keep_alive: "30m", format: SCHEMA,
      messages: [{ role: "system", content: prompt(lang, ctx, petInfo, found, !!(photo && here && seen.vision)) }, ...msgs],
      options: Object.assign({ num_ctx: ctx && (ctx.tableHits || ctx.pastTalk) ? 6144 : 4096, num_predict: 260, temperature: 0.6 }, world && world !== "sample" ? { num_predict: here ? 420 : 700, temperature: free ? 0.95 : 0.6 } : {}, here ? { num_thread: Math.max(1, os.cpus().length - 1) } : {})
    };
    const chatOnce = async b => {
      const r = await fetch((here ? BASE : homeUrl()) + "/api/chat", { method: "POST", headers: { "x-habit-priority": "pet" }, body: JSON.stringify(b), signal: AbortSignal.timeout(here ? 80000 : 120000) });
      const j = await r.json();
      if (!r.ok) throw Object.assign(new Error(j.error || "own brain error " + r.status), { status: 502 });
      const t = String((j.message || {}).content || "").trim();
      if (!t) throw Object.assign(new Error("own brain gave no answer"), { status: 502 });
      return t;
    };
    try {
      let text;
      // (18 Dec: the PC's new habit-gemma broke off with "an error was encountered while running the model" and the
      // phone's tiny brain answered instead) the PC tries once more with its steady brain (habit-gemma-old) first
      try { text = await chatOnce(body); }
      catch (e1) {
        if (!atHome || longModel() === body.model || Date.now() - t0 > 60000) throw e1;
        console.error("Own brain: " + body.model + " broke off (" + String(e1.message || e1).slice(0, 60) + "); the PC's " + longModel() + " answers");
        body.model = longModel();
        try { text = await chatOnce(body); }
        catch (e2) {   // (20 Dec) the PC's old graphics card breaks off: once more on its processor alone (num_gpu 0)
          if (Date.now() - t0 > 90000) throw e2;
          body.options = Object.assign({}, body.options, { num_gpu: 0 }); text = await chatOnce(body); stats.cpuRetry = (stats.cpuRetry || 0) + 1;
          console.log("Own brain: the PC answered on its processor alone (its graphics card broke off)");
        }
        stats.steadyRetry = (stats.steadyRetry || 0) + 1;
      }
      // asked in Telugu, answered in English (the brain-switch drill found this, 9 Dec): ask once more, plainly, in Telugu;
      // still English → the self brain answers instead (it always answers in the asked language)
      const replyOf = t => { try { return String(JSON.parse(t).reply || ""); } catch (e) { return t; } };
      if (/[\u0C00-\u0C7F]/.test(question) && !/[\u0C00-\u0C7F]/.test(replyOf(text)) && !photo) {
        if (Date.now() - t0 < 45000) {
          try {
            const again = Object.assign({}, body, { messages: body.messages.concat([{ role: "assistant", content: text }, { role: "user", content: "తెలుగు లిపిలో మాత్రమే మళ్ళీ చెప్పు. (Say the same again, only in Telugu script, same JSON.)" }]) });
            const r2 = await fetch((here ? BASE : homeUrl()) + "/api/chat", { method: "POST", headers: { "x-habit-priority": "pet" }, body: JSON.stringify(again), signal: AbortSignal.timeout(here ? 80000 : 120000) });
            const t2 = String(((await r2.json()).message || {}).content || "").trim();
            if (/[\u0C00-\u0C7F]/.test(replyOf(t2))) { text = t2; stats.relanged = (stats.relanged || 0) + 1; }
          } catch (e) { }
        }
        if (!/[\u0C00-\u0C7F]/.test(replyOf(text))) throw Object.assign(new Error("own brain answered a Telugu question in English"), { status: 502 });
      }
      // think twice (the home PC only; the brain here is too slow for two passes): a hard question's first answer is
      // checked for mistakes and made better, like a person reading their answer again before saying it
      if (atHome && !photo && !free && HARD.test(question)) {                // (its checker removes what is "made up": never from a story)
        try { text = await thinkTwice(question, text, lang, found) || text; stats.thoughtTwice = (stats.thoughtTwice || 0) + 1; } catch (e) { }
      }
      if (atHome && homeModel() === bigModel() && Date.now() - t0 > 70000) bigStruggled("was slow (" + Math.round((Date.now() - t0) / 1000) + " s)");
      stats.answered++; stats.lastMs = Date.now() - t0; lastAsked = Date.now();
      stats.lastWhere = here ? "server" : "home"; stats.lastModel = here ? model() : homeModel();
      return { text, sources: [], clean: !used.claude };
    } catch (e) {
      stats.failed++; stats.lastProblem = new Date().toISOString() + " " + String(e.message || e).slice(0, 120);
      if (here) seen.at = 0; else { home.at = 0; if (homeModel() === bigModel()) bigStruggled("failed (" + String(e.message || e).slice(0, 40) + ")"); }   // check again next time
      throw Object.assign(e, { status: e.status || 502 });
    }
  }

  // ---------- think twice (hard questions on the home PC) ----------
  const HARD = /\b(why|how (to|do|does|can|should|much|many)|explain|compare|difference|plan|steps?|calculate|letter|application|advice|should i|which is better|pros and cons)\b|ఎందుకు|ఎలా|వివరించు|తేడా|ప్రణాళిక|లెక్క|లేఖ|దరఖాస్తు|సలహా|ఏది మంచిది|ఏం చేయాలి/i;
  async function thinkTwice(question, draft, lang, found) {
    const sys = "You are Habit's careful checker. You get a question, some facts, and Habit's first answer (JSON). Read it again like a careful teacher: " +
      "1) Is anything wrong, made up, or not in the facts when it should be? Fix it, or say you're not sure. 2) Does it really answer what was asked? " +
      "3) Is it clear and simple, in the same language as the question" + (lang === "te" ? " (Telugu script)" : "") + "? Keep it short and friendly. " +
      "Return the improved answer as the SAME JSON shape (same keys). If the first answer is already good, return it unchanged.";
    const facts = (found || []).join("\n").slice(0, 1500);
    const r = await fetch(homeUrl() + "/api/chat", { method: "POST", signal: AbortSignal.timeout(90000), body: JSON.stringify({
      model: homeModel(), stream: false, keep_alive: "30m", format: SCHEMA,
      messages: [{ role: "system", content: sys }, { role: "user", content: "Question: " + question.slice(0, 1200) + (facts ? "\n\nFacts:\n" + facts : "") + "\n\nFirst answer (JSON):\n" + draft.slice(0, 2500) }],
      options: { num_ctx: fitCtx(sys + question.slice(0, 1200) + facts + draft.slice(0, 2500), 320), num_predict: 320, temperature: 0.3 } }) });
    const j = await r.json();
    if (!r.ok) return "";
    const t = String((j.message || {}).content || "").trim();
    try { const o = JSON.parse(t); return o && String(o.reply || "").trim().length > 5 ? t : ""; } catch (e) { return ""; }
  }

  /** (16 Dec) The memory window must hold the question AND the whole answer: when the answer runs past the window, the
   *  PC's Ollama "shifts" it and, with Gemma 4, breaks off ("connection forcibly closed") — short answers worked, long ones
   *  broke. So the window grows with the work (Telugu ≈ 1 token per 2 letters), 4k to 12k. */
  const fitCtx = (text, predict) => Math.min(12288, Math.max(4096, Math.ceil((String(text || "").length / 2 + (Number(predict) || 700) + 400) / 1024) * 1024));
  // ---------- writing in the background (Media posts): no one is waiting, so it may take its time ----------
  /** True when the installed model is big enough to write good Telugu posts (the 1B model answers chats, but writes poorly). */
  const localWrites = () => !/(?:^|[:\-_])(?:270m|0\.5b|1b|1\.5b)\b/i.test(model()) || /^(1|true|yes)$/i.test(process.env.OWN_BRAIN_WRITES || "");
  /** (the home brain, when it is on, writes; else the model here, if it is big enough) */
  const canWrite = () => (home.ok && !!homeUrl()) || localWrites();
  /** Writes JSON that fits [schema]. Throws (status 503, with a reason) if the own brain isn't there or can't write well
   *  ("not_ready", "too_small"), or if Claude is down ("busy": then people need the own brain for chat). */
  async function writeJson({ system, prompt, schema, maxTokens = 700, timeoutMs = 240000 }) {
    // the home PC first: it has the bigger model, and people chatting here don't wait for it
    // (16 Dec: the PC's brain broke off 15 posts in a row and Feeds kept asking: after 2 breaks it rests 45 minutes)
    if (Date.now() >= (home.writeRest || 0) && await homeReady()) {
      try {
        const r = await fetch(homeUrl() + "/api/chat", { method: "POST", signal: AbortSignal.timeout(Math.max(timeoutMs, 300000)), body: JSON.stringify({
          model: longModel(), stream: false, keep_alive: "30m", format: schema,
          messages: [{ role: "system", content: system }, { role: "user", content: prompt }],
          options: { num_ctx: fitCtx(system + prompt, maxTokens), num_predict: maxTokens, temperature: 0.5 } }) });
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || "home brain error " + r.status);
        const out = JSON.parse(String((j.message || {}).content || ""));
        stats.wrote = (stats.wrote || 0) + 1; stats.homeWrote = (stats.homeWrote || 0) + 1; home.writeFails = 0;
        return out;
      } catch (e) {
        if (++home.writeFails >= 2) { home.writeFails = 0; home.writeRest = Date.now() + 45 * 60e3; console.log("Own brain: the home PC broke off twice — it rests 45 minutes from writing"); }
        home.at = 0; stats.lastProblem = new Date().toISOString() + " home: " + String(e.message || e).slice(0, 120);
        if (!localWrites()) throw Object.assign(new Error("home brain couldn't write: " + (e.message || e)), { status: 502 });
      }
    }
    if (!(await localReady())) throw Object.assign(new Error("own brain not ready"), { status: 503, reason: "not_ready" });
    if (!localWrites()) throw Object.assign(new Error("own brain model is too small to write posts"), { status: 503, reason: "too_small" });
    if (Date.now() < claude.skipUntil) throw Object.assign(new Error("own brain is busy answering people"), { status: 503, reason: "busy" });
    const r = await fetch(BASE + "/api/chat", { method: "POST", signal: AbortSignal.timeout(timeoutMs), body: JSON.stringify({
      model: model(), stream: false, keep_alive: "10m", format: schema,
      messages: [{ role: "system", content: system }, { role: "user", content: prompt }],
      options: { num_ctx: 4096, num_predict: maxTokens, temperature: 0.5, num_thread: Math.max(1, os.cpus().length - 1) } }) });
    const j = await r.json();
    if (!r.ok) throw Object.assign(new Error(j.error || "own brain error " + r.status), { status: 502 });
    const text = String((j.message || {}).content || "");
    try { stats.wrote = (stats.wrote || 0) + 1; return JSON.parse(text); } catch (e) { throw Object.assign(new Error("own brain wrote something that isn't JSON"), { status: 502 }); }
  }

  // ---------- installing (Teach page button, or brain-setup.sh by hand) ----------
  // the installer runs on its own (gently, so the app stays quick), and keeps going if the server restarts
  const RUNNING = path.join(DATA_DIR, "ownbrain-setup.pid");
  function installing() {
    try { const pid = Number(fs.readFileSync(RUNNING, "utf8")); if (pid) { process.kill(pid, 0); return true; } } catch (e) { }
    return false;
  }
  function install() {
    if (installing()) return { started: false, running: true };
    const script = path.join(SERVER_DIR, "brain-setup.sh");
    fs.writeFileSync(LOG, "== " + new Date().toISOString() + " ==\n");
    const q = s => "'" + String(s).replace(/'/g, "'\\''") + "'";
    spawn("bash", ["-c", `nohup setsid nice -n 15 bash ${q(script)} >> ${q(LOG)} 2>&1 < /dev/null & echo $! > ${q(RUNNING)}`], { cwd: SERVER_DIR, stdio: "ignore" }).unref();
    seen.at = 0;
    return { started: true, running: true };
  }
  // After an update the server installs its own brain by itself, once (it tries again the next day if it couldn't).
  const TRIED = path.join(DATA_DIR, "ownbrain-tried");
  function autoInstall() {
    if (off() || model() || /^(off|no|false|0)$/i.test(process.env.OWN_BRAIN_AUTO || "")) return;
    try { if (Date.now() - fs.statSync(TRIED).mtimeMs < 20 * 3600000) return; } catch (e) { }
    try { fs.writeFileSync(TRIED, new Date().toISOString()); } catch (e) { }
    console.log("Own brain: not installed yet, installing it in the background (see the Teach page)");
    install();
  }
  setTimeout(autoInstall, 5 * 60000).unref();

  async function status() {
    const ok = await ready();
    let log = "";
    try { log = fs.readFileSync(LOG, "utf8").split("\n").slice(-12).join("\n"); } catch (e) { }
    return { on: !off(), installed: !!model(), model: model(), ready: ok, vision: ok && seen.vision, installing: installing(), writes: ok && canWrite(),
      answered: stats.answered, wrote: stats.wrote || 0, failed: stats.failed, skippedClaude: stats.skippedClaude, lastSeconds: Math.round(stats.lastMs / 1000), lastProblem: stats.lastProblem,
      claudeResting: Date.now() < claude.skipUntil, log,
      home: { set: !!homeUrl(), model: homeUrl() ? homeModel() : "", ready: homeUrl() ? await homeReady() : false, wrote: stats.homeWrote || 0, why: home.why || "" } };
  }

  /** For /health: what we know right now, without waiting (it checks again in the background). */
  function quick() { ready().catch(() => {}); return { installed: !!model(), model: model() || "none", ready: seen.ok || home.ok, vision: seen.ok && seen.vision, answered: stats.answered, home: home.ok }; }

  const homeWhy = () => !homeUrl() ? "PC helper not connected" : (off() ? "own brain is off" : (home.why || ""));
  /** A plain short answer from one of our own brains ("here" = the server, "home" = the PC): for the daily exam. */
  // (2 Jan: the exam's PC answers came back empty (500) while the same brain answered people through pcbig: pcbig falls
  // back to the PC's processor when the old graphics card breaks off, askPlain did not) — the same fallback here
  let plainCpuUntil = 0;
  async function askPlain(question, where, ms = 90000, system = "Answer briefly and correctly.") {
    if (where !== "home") return askPlain1(question, where, ms, system, false);
    if (Date.now() < plainCpuUntil) return askPlain1(question, where, ms, system, true);
    try { return await askPlain1(question, where, ms, system, false); }
    catch (e) { const out = await askPlain1(question, where, ms, system, true); plainCpuUntil = Date.now() + 6 * 3600e3; console.log("Own brain: the PC's graphics card broke off on a short answer; the processor answered (6 h on the processor)"); return out; }
  }
  async function askPlain1(question, where, ms, system, cpu) {
    const url = where === "home" ? homeUrl() : BASE;
    if (!url) throw Object.assign(new Error("not set"), { status: 503 });
    const r = await fetch(url + "/api/chat", { method: "POST", signal: AbortSignal.timeout(ms), body: JSON.stringify({
      model: where === "home" ? homeModel() : model(), stream: false, keep_alive: "10m",
      messages: [{ role: "system", content: system }, { role: "user", content: question }], options: Object.assign({ num_predict: 120, temperature: 0.2 }, cpu ? { num_gpu: 0 } : {}) }) });
    // (2 Jan) an empty reply (the PC helper stopped a long job, or the relay broke) said plainly, not "Unexpected end of JSON input"
    const raw = await r.text(); let j = {}; try { j = raw ? JSON.parse(raw) : {}; } catch (e) { throw Object.assign(new Error("the PC sent a broken answer (" + raw.length + " bytes)"), { status: 502 }); }
    if (!raw) throw Object.assign(new Error("the PC sent an empty answer (" + r.status + ")"), { status: 502 });
    if (!r.ok) throw Object.assign(new Error(String(j.error || r.status)), { status: r.status });
    return String((j.message || {}).content || "").trim();
  }
  return { setRelay, askPlain, todayFacts, setExtraFacts, ready, homeReady, homeWhy, localReady, homeModel, pet, writeJson, canWrite, facts, ownerLesson, status, quick, install, warm, claudeFailed, claudeWorked, skipClaude, stats, prompt, SCHEMA, busyNow, BASE, model };
};
