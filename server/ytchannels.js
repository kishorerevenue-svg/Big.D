// 📺 HABIT'S YOUTUBE CHANNELS (26 Dec, the owner: "a separate channel for each — news, facts, Bhagavad Gita, funny
// characters, stories… each one's process for itself"; "give our small Habit a big job too").
// One machine, one setting per channel: what it posts, when (India time slots), and its own Google sign-in
// (ytupload.js, one key per channel). Every Short passes Habit's own check before it goes (length, voice, a title,
// sources) — nothing goes up that fails it; a channel that fails 3 times in a row rests 6 hours and says why.
// The small brain (habit-gemma on the home PC) writes the titles; how often its title was used is counted.
// Channels are an open list (data/ytchannels.json can add more); a channel without a maker yet just waits.
"use strict";
const fs = require("fs");
const path = require("path");
const { execFile } = require("child_process");

const DEFAULTS = [
  { key: "news", name: "Vennela News", kind: "feed", cats: ["news", "sports", "tech", "cars", "movies"], slots: [8, 13, 19], on: true, tags: ["TeluguNews", "తెలుగువార్తలు", "Shorts"],
    about: "తెలుగు ట్రెండింగ్ వార్తలు, తటస్థంగా, మూలంతో" },
  { key: "facts", name: "నిజాలు", kind: "script", maker: "facts", slots: [9, 18], on: true, tags: ["TeluguFacts", "నిజాలు", "మీకుతెలుసా", "Shorts"], about: "కొత్త నిజాలు, అరుదైన నిజాలు, ఎవరూ చెప్పని నిజాలు — ప్రతిదానికీ మూలం" },
  { key: "gita", name: "గీతా సారం", kind: "script", slots: [6], on: true, about: "రోజుకో భగవద్గీత శ్లోకం, సులభ అర్థం, నేటి జీవితంలో ఉదాహరణ" },
  { key: "beware", name: "జాగ్రత్త!", kind: "script", slots: [11, 20], on: true, about: "స్కామ్ హెచ్చరికలు, 30 సెకన్లలో ప్రభుత్వ పథకాలు" },
  { key: "stories", name: "కథల లోకం", kind: "script", maker: "story", slots: [17], on: true, about: "మహాభారతం, రామాయణం, పంచతంత్రం, నీతి కథలు — సిరీస్‌లుగా" },
  { key: "comedy", name: "హాస్య పాత్రలు", kind: "script", slots: [14, 21], on: true, about: "మన సొంత పాత్రల వెటకారం: కోతి స్వామి, చిలక జ్యోతిష్యుడు, దున్నపోతు ప్రొఫెసర్, బామ్మ జ్ఞానం" },
  { key: "bujji", name: "బుజ్జి బొమ్మలు", kind: "serial", slots: [], on: false, about: "మన పెద్ద కథ, భాగాలుగా (owner + Claude write it)" },
];

module.exports = function makeYtChannels({ DATA_DIR, yt, media, reels, ownBrain, learn, stories = null }) {
  const FFPROBE = process.env.FFPROBE_PATH || "ffprobe";
  const F = path.join(DATA_DIR, "ytchannels.json");
  let st = { extra: [], used: [], done: {}, fails: {}, rest: {}, log: [], own: { tried: 0, used: 0, failed: 0 } };
  try { st = Object.assign(st, JSON.parse(fs.readFileSync(F, "utf8"))); } catch (e) { }
  const save = () => { try { fs.writeFileSync(F, JSON.stringify(st, null, 1)); } catch (e) { } };
  const channels = () => DEFAULTS.map(d => Object.assign({}, d, (st.extra || []).find(x => x.key === d.key) || {}))
    .concat((st.extra || []).filter(x => !DEFAULTS.some(d => d.key === x.key)));
  const ist = () => new Date(Date.now() + 5.5 * 3600e3);
  const note = (key, t) => { st.log = [{ at: new Date().toISOString(), key, t: String(t).slice(0, 240) }].concat(st.log || []).slice(0, 60); save(); console.log("YouTube channels (" + key + "): " + t); };

  const probe = f => new Promise(res => execFile(FFPROBE, ["-v", "error", "-show_entries", "format=duration:stream=codec_type", "-of", "json", f], { timeout: 20000 },
    (e, out) => { try { const j = JSON.parse(out); res({ sec: Number(j.format.duration) || 0, audio: (j.streams || []).some(s => s.codec_type === "audio") }); } catch (x) { res({ sec: 0, audio: false }); } }));

  /** 🔍 Habit's own check before anything goes up */
  // 🖼 (29 Dec) four stills of each Short, kept for Claude's daily review (habit_yt_review shows them)
  const REV = path.join(DATA_DIR, "ytreview"); try { fs.mkdirSync(REV, { recursive: true }); } catch (e) { }
  const sheet = (file, videoId) => new Promise(res => {
    const out = path.join(REV, String(videoId).replace(/[^\w-]/g, "") + ".jpg");
    execFile(process.env.FFMPEG || "ffmpeg", ["-y", "-v", "error", "-i", file, "-vf", "fps=1/6,scale=270:-1,tile=4x1", "-frames:v", "1", "-q:v", "5", out], { timeout: 60000 }, () => {
      try { const all = fs.readdirSync(REV).map(f => ({ f, t: fs.statSync(path.join(REV, f)).mtimeMs })).sort((a, b) => b.t - a.t); for (const x of all.slice(80)) fs.unlinkSync(path.join(REV, x.f)); } catch (e) { }
      res(fs.existsSync(out) ? out : "");
    });
  });
  const sheetOf = videoId => { const f = path.join(REV, String(videoId).replace(/[^\w-]/g, "") + ".jpg"); try { return fs.readFileSync(f).toString("base64"); } catch (e) { return ""; } };
  async function check(file, meta, item) {
    const p = await probe(file), why = [];
    if (p.sec < 8 || p.sec > 175) why.push("length " + Math.round(p.sec) + " s (8–175 s)");
    if (!p.audio) why.push("no sound");
    if (item && item.reelVoice !== true) why.push("no voice");
    if (!meta.title || meta.title.length < 8) why.push("no title");
    if (meta.needSource && !meta.source) why.push("no source");
    return { ok: !why.length, why: why.join(", "), sec: p.sec };
  }

  /** 🧠 the small brain writes the title (counted); the post's own title when it can't */
  async function ownTitle(item, ch) {
    if (!ownBrain || !ownBrain.writeJson) return "";
    st.own.tried++;
    try {
      const j = await ownBrain.writeJson({
        system: "You write YouTube Shorts titles in Telugu for the channel \"" + ch.name + "\" (" + ch.about + "). Rules: true to the news, no exaggeration, no clickbait lies, under 70 characters, Telugu script (English names may stay), no hashtags, no emoji.",
        prompt: "News: " + item.title + "\n" + String(item.body || "").slice(0, 600) + "\n\nWrite one title.",
        schema: { type: "object", properties: { title: { type: "string" } }, required: ["title"] }, maxTokens: 120, timeoutMs: 120000 });
      const t = String((j && j.title) || "").replace(/#\S+/g, "").replace(/\s+/g, " ").trim();
      if (t.length >= 10 && t.length <= 90 && /[\u0C00-\u0C7F]/.test(t)) { st.own.used++; save(); return t; }
    } catch (e) { }
    st.own.failed++; save(); return "";
  }

  // ---------------- 🔍 the Facts maker: a true fact from Wikipedia's page of the day, told in Telugu ----------------
  // (the brain may use ONLY the Wikipedia text it is given, so nothing is made up; the page is the source)
  // (29 Dec, the owner: "wars are better — everyone watches them with excitement; tell them in more detail") war and
  // military history are welcome; cruelty to people, self-harm, terror and disasters with victims still stay out
  const SAD = /\b(murder|massacre|terror\w*|suicide|rape|genocide|shooting|riot|earthquake|tsunami|flood|cyclone|hurricane|famine|epidemic)\b/i;
  // (29 Dec: "F-16 జెట్లతో దాడి.. 34 మంది మృతి!" slipped through) the written Short is checked too, in Telugu
  const SAD_TE = /హత్య|ఉగ్రవాద|ఆత్మహత్య|అత్యాచార|ఊచకోత|భూకంప|సునామీ|వరద/;
  const NOPOL = /\b(election|party|minister|president|parliament|politic|protest)\b/i;
  async function wikiTopics() {
    const d = new Date(), y = d.getUTCFullYear(), m = String(d.getUTCMonth() + 1).padStart(2, "0"), dd = String(d.getUTCDate()).padStart(2, "0");
    const r = await fetch(`https://en.wikipedia.org/api/rest_v1/feed/featured/${y}/${m}/${dd}`, { headers: { "User-Agent": "HabitAI/1.0 (bigdai.tech)" }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error("Wikipedia said " + r.status);
    const j = await r.json(), out = [];
    for (const e of j.onthisday || []) for (const p of e.pages || []) out.push({ kind: "onthisday", year: e.year, event: e.text, p });
    for (const p of ((j.mostread || {}).articles || [])) out.push({ kind: "mostread", p });
    if (j.tfa) out.push({ kind: "featured", p: j.tfa });
    const used = new Set(st.factsUsed || []);
    // 🇮🇳 (2 Jan, the owner: "Indian history is watched with interest — history is not party politics") Indian history is
    // asked for on its own: a page from India's history categories (and their sub-categories, so the list grows by itself)
    try { out.push(...(await indiaHistory(used))); } catch (e) { }
    const ok = out.filter(t => t.p && t.p.extract && t.p.extract.length > 250 && (t.p.originalimage || t.p.thumbnail) && !used.has(t.p.title)
      && !SAD.test(t.p.extract + " " + (t.event || "")) && !politicsNow(t) && !/\b(person|people|singer|actor|actress|footballer|cricketer)\b/i.test(t.p.description || ""));
    // India's own history first, then the rest
    return ok.sort((x, y) => INDIA_RX.test(y.p.extract + " " + (y.p.description || "")) - INDIA_RX.test(x.p.extract + " " + (x.p.description || "")));
  }
  // (2 Jan) the old rule threw out every page with the word "party", "minister" or "president" — so the freedom struggle,
  // the Constitution, kings and their ministers, the whole of Indian history, never reached the channel. What the
  // government employee's rules keep out is TODAY's party politics: a page about a politician or an election, or a
  // present-day party, or politics after 1980. History stays.
  const INDIA_RX = /\b(India|Indian|Andhra|Telangana|Telugu|Hyderabad|Visakhapatnam|Vijayanagara|Mughal|Maratha|Chola|Maurya|Gupta|Satavahana|Kakatiya|Rashtrakuta|Chalukya|Pallava|Delhi Sultanate|Hampi|Golconda|Bengal|Madras|Bombay|Mysore|Travancore|Rajput|Sikh)\b/;
  function politicsNow(t) {
    const d = String(t.p.description || ""), x = String(t.p.extract || "") + " " + String(t.event || ""), yr = Number(t.year) || 0;
    if (/politician|political party|election|political leader|\bMLA\b|\bMP\b|member of (?:parliament|the legislative)/i.test(d)) return true;
    if (/\b(BJP|Bharatiya Janata|TDP|Telugu Desam|YSRCP|YSR Congress|Janasena|Jana Sena|BRS|Bharat Rashtra Samithi|TRS|Aam Aadmi|Shiv Sena|Trinamool)\b/i.test(x)) return true;
    if (yr >= 1980 && NOPOL.test(x)) return true;
    if (!yr && NOPOL.test(x) && /\b(19[89]\d|20\d\d)\b/.test(x) && /\b(election|elected|sworn in|campaign|protest)\w*/i.test(x)) return true;
    return false;
  }
  const HIST_SEEDS = ["History of India", "History of Andhra Pradesh", "Indian independence movement", "Empires and kingdoms of India", "Battles involving India", "Archaeological sites in India", "Forts in India", "Ancient India", "Medieval India", "Indian inventions", "History of science and technology in India", "Dynasties of India"];
  async function indiaHistory(used) {
    const H = { "User-Agent": "HabitAI/1.0 (bigdai.tech)" }, api = "https://en.wikipedia.org/w/api.php?format=json&origin=*&";
    let cat = HIST_SEEDS[Math.floor(Math.random() * HIST_SEEDS.length)], pages = [];
    for (let depth = 0; depth < 3; depth++) {
      const j = await fetch(api + "action=query&list=categorymembers&cmlimit=200&cmtitle=" + encodeURIComponent("Category:" + cat), { headers: H, signal: AbortSignal.timeout(15000) }).then(r => r.json());
      const m = (j.query || {}).categorymembers || [], subs = m.filter(x => x.ns === 14), pg = m.filter(x => x.ns === 0 && !/^(List|Timeline|Outline|Index) of/i.test(x.title) && !used.has(x.title));
      pages = pg; if (pg.length >= 5 && (Math.random() < 0.5 || !subs.length)) break;
      if (!subs.length) break; cat = subs[Math.floor(Math.random() * subs.length)].title.replace(/^Category:/, "");
    }
    const pick = pages.sort(() => Math.random() - 0.5).slice(0, 4), out = [];
    for (const x of pick) { try { const p = await fetch("https://en.wikipedia.org/api/rest_v1/page/summary/" + encodeURIComponent(x.title.replace(/ /g, "_")), { headers: H, signal: AbortSignal.timeout(15000) }).then(r => r.json()); if (p && p.extract) out.push({ kind: "india-history", p }); } catch (e) { } }
    return out;
  }
  const FACTS_SYS = "You write Telugu YouTube Shorts for the channel \"నిజాలు\" (true, surprising facts — history, wars and battles, machines, space, nature, records). Use ONLY the facts in the Wikipedia text given — never add a number, date or claim that is not in it. Simple spoken Telugu (English names may stay). Tell it like an exciting story, with some detail: who, when, what happened, why it was amazing. Answer JSON: {\"title\": \"a hook title in Telugu, under 60 characters, true, no clickbait lies\", \"script\": \"what the voice says, in Telugu, 350-600 characters: a gripping first line, then the story with 3-4 real details from the text, end with a wow line or a question for the viewer\", \"ok\": true}. No gory details. If the text has nothing surprising, answer {\"ok\": false}.";
  const parse = t => { try { const a = String(t || ""), i = a.indexOf("{"), k = a.lastIndexOf("}"); return JSON.parse(a.slice(i, k + 1)); } catch (e) { return null; } };
  const goodScript = (j) => j && j.ok !== false && /[\u0C00-\u0C7F]/.test(j.script || "") && String(j.script).length >= 200 && String(j.script).length <= 750 && String(j.title || "").length >= 8;
  async function makeFacts(ch) {
    if (!learn) return { wait: "no brain connected" };
    const topics = await wikiTopics();
    if (!topics.length) return { wait: "no fresh, pleasant fact page today" };
    const t = topics[Math.floor(Math.random() * Math.min(6, topics.length))], p = t.p;
    const text = (t.kind === "onthisday" ? "On this day in " + t.year + ": " + t.event + "\n\n" : "") + p.title + ": " + p.extract.slice(0, 1800);
    const out = await learn.callClaude({ bulk: true, low: true, search: false, maxTokens: 700, system: FACTS_SYS, messages: [{ role: "user", content: text }] });
    const big = parse(out && out.text);
    // 🧠 the small brain writes the same Short too (its own try, compared and counted; used when the big one fails)
    let small = null;
    if (ownBrain && ownBrain.writeJson) {
      st.own.scriptsTried = (st.own.scriptsTried || 0) + 1;
      try { small = await ownBrain.writeJson({ system: FACTS_SYS, prompt: text, schema: { type: "object", properties: { title: { type: "string" }, script: { type: "string" }, ok: { type: "boolean" } }, required: ["title", "script"] }, maxTokens: 500, timeoutMs: 150000 }); } catch (e) { small = null; }
      if (goodScript(small)) st.own.scriptsGood = (st.own.scriptsGood || 0) + 1;
      st.shadow = [{ at: new Date().toISOString(), ch: ch.key, topic: p.title, big: goodScript(big) ? big.script.slice(0, 300) : "", small: small && small.script ? String(small.script).slice(0, 300) : "", smallOk: goodScript(small) }].concat(st.shadow || []).slice(0, 30);
    }
    const calm = j => j && !SAD_TE.test(String(j.title || "") + " " + String(j.script || "")) && !SAD.test(String(j.title || "") + " " + String(j.script || ""));
    const use = goodScript(big) && calm(big) ? big : goodScript(small) && calm(small) ? (st.own.scriptsUsed = (st.own.scriptsUsed || 0) + 1, small) : null;
    st.factsUsed = (st.factsUsed || []).concat(p.title).slice(-1500); save();
    if (!use) return { fail: "no good script for “" + p.title + "”" };
    const src = (p.content_urls && p.content_urls.desktop && p.content_urls.desktop.page) || ("https://en.wikipedia.org/wiki/" + encodeURIComponent(p.title));
    const item = { id: 900000000 + Math.floor(Math.random() * 99999999), title: String(use.title).slice(0, 90), body: String(use.script).trim(), cat: "facts",
      img: (p.originalimage || p.thumbnail).source, url: src, at: Date.now(), layout: "short", brand: ch.name };
    await reels.make(item);
    const meta = { title: item.title, source: src, needSource: true,
      description: item.body + "\n\nమూలం (Source): " + src + "\nWikipedia text and image under their own free licences.\n\nAI సహాయంతో తయారైన వీడియో · " + ch.name + "\n" + (ch.tags || []).map(x => "#" + x).join(" "),
      tags: (ch.tags || []).concat(["Telugu", "Shorts", "Facts"]) };
    const c = await check(reels.file(item.id), meta, item);
    if (!c.ok) { try { fs.unlinkSync(reels.file(item.id)); } catch (e) { } return { fail: "Habit's check stopped “" + item.title.slice(0, 60) + "”: " + c.why }; }
    if (!yt.ready(ch.key)) return { test: reels.file(item.id), title: item.title, sec: Math.round(c.sec) };
    const y = await yt.upload(reels.file(item.id), meta, ch.key);
    await sheet(reels.file(item.id), y.id);
    try { fs.unlinkSync(reels.file(item.id)); } catch (e) { }
    return { ok: true, link: y.link, title: meta.title, sec: Math.round(c.sec) };
  }
  // 📖 the Story maker: a story painted on Kaggle and edited here (storyshorts.js) — posted when one is ready
  async function makeStory(ch) {
    if (!stories) return { wait: "the story maker is off" };
    const j = stories.ready()[0];
    if (!j) return { wait: "no painted story ready yet (Kaggle paints them)" };
    const meta = { title: j.title.slice(0, 95), source: "", needSource: false,
      description: (j.scenes.map(s => s.say).join(" ") + "\n\n" + j.moral + (j.source ? "\n\nమూలం (నిజమైన కథ): " + j.source : "") + "\n\n🤖 AI సహాయంతో తయారైన బొమ్మలు · " + ch.name + "\n#TeluguStories #కథలు #Shorts").slice(0, 4900), tags: ["Telugu", "Stories", "కథలు", "Shorts"] };
    const c = await check(j.video, meta, { title: j.title });
    if (!c.ok) return { fail: "Habit's check stopped “" + j.title + "”: " + c.why };
    if (!yt.ready(ch.key)) return { test: j.video, title: j.title, sec: Math.round(c.sec) };
    const y = await yt.upload(j.video, meta, ch.key);
    await sheet(j.video, y.id);
    stories.markPosted(j.id, y.link);
    return { ok: true, link: y.link, title: meta.title, sec: Math.round(c.sec) };
  }
  const MAKERS = { facts: makeFacts, story: makeStory };

  // 🔥 (29 Dec, the owner: "what excites people — sports, new cars, technology, movies, big news") the most exciting
  // story goes first: lively sections, record / win / launch words, and fresh (score per hour of age)
  const HOT = /రికార్డు|సంచలన|అద్భుత|విజయం|గెలు|సెంచరీ|ఫైనల్|ప్రపంచ|తొలి|కొత్త|లాంచ్|విడుదల|బ్లాక్‌బస్టర్|ట్రైలర్|\b(record|wins?|won|century|final|launch\w*|unveil\w*|first|world|fastest|biggest|new|trailer|blockbuster|ai|isro|ipl)\b/gi;
  const LIVELY = { sports: 3, movies: 2.5, tech: 2.5, cars: 2.5, news: 1 };
  // 🔎 (30 Dec, from a reel the owner sent: "Researcher finds viral topics · Competitor watches rivals") every 3 hours Habit
  // looks at what India is watching on YouTube right now (the most popular videos: news, sports, cars, tech, films) and
  // at the most-watched Telugu Shorts of the last day; their words make matching stories go first
  const STOP = new Set("the and for with from this that what your you are was new video videos full official live shorts short telugu news latest today".split(" "));
  const wordsOf = t => (String(t || "").toLowerCase().match(/[\p{L}\p{M}\d]{3,}/gu) || []).filter(w => !STOP.has(w));
  async function research() {
    if (!yt || !yt.ready("news") || Date.now() - ((st.trend || {}).at || 0) < 3 * 3600e3) return;
    const found = [], rivals = [];
    for (const cat of ["25", "17", "2", "28", "24"]) {      // news, sports, cars, science & tech, entertainment
      try { const j = await yt.api("GET", `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&chart=mostPopular&regionCode=IN&videoCategoryId=${cat}&maxResults=25`);
        for (const v of j.items || []) found.push({ t: v.snippet.title, views: Number((v.statistics || {}).viewCount || 0), cat }); } catch (e) { }
    }
    try {
      const after = new Date(Date.now() - 36 * 3600e3).toISOString();
      for (const q of ["తెలుగు వార్తలు", "తెలుగు న్యూస్ shorts", "క్రికెట్ తెలుగు", "కొత్త కారు తెలుగు", "టెక్నాలజీ తెలుగు"]) {
        const j = await yt.api("GET", `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoDuration=short&order=viewCount&regionCode=IN&relevanceLanguage=te&maxResults=15&publishedAfter=${encodeURIComponent(after)}&q=${encodeURIComponent(q)}`);
        for (const v of j.items || []) rivals.push({ t: v.snippet.title, ch: v.snippet.channelTitle, id: v.id.videoId, q });
      }
    } catch (e) { }
    const count = {}, chWords = new Set(rivals.flatMap(x => wordsOf(x.ch)).concat(["shorts", "viral", "trending", "live", "headlines", "fyp"]));   // channel names are not topics
    for (const x of found.concat(rivals)) for (const w of new Set(wordsOf(x.t))) if (!chWords.has(w)) count[w] = (count[w] || 0) + 1;
    const hot = Object.entries(count).filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 150).map(([w, n]) => [w, n]);
    st.trend = { at: Date.now(), hot, top: found.sort((a, b) => b.views - a.views).slice(0, 12).map(x => x.t.slice(0, 90)), rivals: rivals.slice(0, 20).map(x => x.ch + ": " + x.t.slice(0, 90)) };
    save();
    console.log("YouTube research: " + found.length + " popular videos, " + rivals.length + " Telugu Shorts by others · " + hot.length + " hot words");
  }
  const hotScore = i => { const hot = new Map(((st.trend || {}).hot) || []); if (!hot.size) return 0; let n = 0; for (const w of new Set(wordsOf(String(i.title || "") + " " + String(i.body || "").slice(0, 300)))) if (hot.has(w)) n += Math.min(3, hot.get(w)); return Math.min(8, n); };
  const excite = i => Math.round((LIVELY[i.cat] || 1) * 2 + ((String(i.title || "") + " " + String(i.body || "").slice(0, 300)).match(HOT) || []).length + hotScore(i) - (Date.now() - i.at) / 3600e3 / 6);
  // (31 Dec: the "most exciting" story was a T-Series YouTube song playlist, in English) a channel Short is OUR telling of a
  // news story: never someone's YouTube video, song or playlist re-posted, and in Telugu
  const ownStory = i => { const u = String(i.url || "") + " " + String(i.img || ""); const t = String(i.title || "");
    return !/youtube\.com|youtu\.be|ytimg\.com|instagram\.com|facebook\.com|jiosaavn|spotify|gaana/i.test(u) && !/playlist|jukebox|non ?stop|full songs?|video songs?|lyrical|\bsongs?\b/i.test(t) && /[ఀ-౿]/.test(t); };
  // 👤 (31 Dec, the owner: "about Sachin → Sachin's photos; the situation itself first, then things fully related") the brain
  // names, in English, who and where the story is about and the event; other papers' pages on the same event give more real photos
  async function entitiesOf(item) {
    try {
      const out = await learn.callClaude({ bulk: true, patient: true, search: false, maxTokens: 260,
        system: "Answer JSON only: {\"people\": [full English names of the real people the news is about, most important first], \"places\": [English names of the specific places], \"event\": \"a short English news search phrase for this exact event\"}",
        messages: [{ role: "user", content: String(item.title || "") + "\n" + String(item.body || "").slice(0, 900) }] });
      const t = String((out && out.text) || ""); const j = JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1));
      return { people: (j.people || []).slice(0, 3).map(String), places: (j.places || []).slice(0, 2).map(String), event: String(j.event || "").slice(0, 90) };
    } catch (e) { return {}; }
  }
  async function sameStoryPhotos(event, skip) {
    if (!event) return [];
    try {
      const P = require("./preview.js");
      const x = await fetch("https://news.google.com/rss/search?q=" + encodeURIComponent(event + " when:3d") + "&hl=en-IN&gl=IN&ceid=IN:en", { signal: AbortSignal.timeout(15000) }).then(r => r.text());
      const links = [...x.matchAll(/<link>([^<]+)<\/link>/g)].map(m => m[1]).filter(u => /news\.google\.com\/rss\/articles/.test(u)).slice(0, 6);
      const imgs = [];
      for (const l of links) { if (imgs.length >= 3) break; try { const pv = await P.preview(await P.realNewsUrl(l)); if (pv && pv.image && !imgs.includes(pv.image) && pv.image !== skip && !/logo|placeholder|default|favicon/i.test(pv.image)) imgs.push(pv.image); } catch (e) { } }
      return imgs;
    } catch (e) { return []; }
  }
  async function enrich(sv) { sv.entities = await entitiesOf(sv); sv.moreImgs = await sameStoryPhotos(sv.entities.event, sv.img); return sv; }

  async function postFeed(ch) {
    const since = Date.now() - 36 * 3600e3, used = new Set(st.used || []);
    const items = media.allItems().filter(i => !i.hidden && (ch.cats || []).includes(i.cat) && i.at > since && !used.has(String(i.id)) && reels.has(i.id) && ownStory(i))
      .sort((a, b) => (b.reelVoice === true) - (a.reelVoice === true) || excite(b) - excite(a) || b.at - a.at);
    // (26 Dec: the owner is a government employee — the conduct rules ask for neutrality) no party politics, elections or
    // criticism of the government on our channels; such news is simply skipped
    // (1 Jan, the principal's check) government officers' postings, transfers and promotions (IPS/IAS) are service matters of
    // the owner's own employer — kept off the channel too (and nobody watches them)
    // (2 Jan, the principal's check: "New Year wishes of Telangana leaders" with a poster of officials went out — "నాయకులు" (plural)
    //  slipped past "నాయకుడు") the stem is matched, and governors, collectors, and secretaries too
    const POL = ch.noPolitics === false ? null : /వైసీపీ|వైఎస్సార్సీపీ|టీడీపీ|తెలుగుదేశం|జనసేన|బీజేపీ|కాంగ్రెస్|బీఆర్ఎస్|ఎన్నిక|ఓట్ల|ప్రతిపక్ష|ముఖ్యమంత్రి|మంత్రి|ఎమ్మెల్యే|ఎంపీ|ప్రధాని|సీఎం|నాయకు|నేత|గవర్నర్|కలెక్టర్|కార్యదర్శి|పర్యటన|విమర్శ|ఆరోపణ|నిరసన|ధర్నా|ఐపీఎస్|ఐఏఎస్|పదోన్నతి|బదిలీ|\bips officers?|\bias officers?|\b(ysrcp|ycp|tdp|janasena|bjp|congress|brs|election|opposition|protest|alleg|chief minister|minister|mla|mp|cm|prime minister|leader|governor|collector|secretary)/i;
    const item = items.find(i => i.reelVoice === true && !(POL && POL.test(i.title + " " + (i.body || ""))));
    if (!item) return { wait: items.length ? "the newest videos have no voice yet (new ones get our free voice)" : "no new video yet" };
    // the paper's own address (not Google's long link) in the description
    let srcUrl = item.url || "";
    try { if (/news\.google/.test(srcUrl)) srcUrl = await require("./preview.js").realNewsUrl(srcUrl); } catch (e) { }
    const title = (await ownTitle(item, ch)) || String(item.title || "").slice(0, 90);
    const meta = { title: title.slice(0, 95), source: srcUrl, needSource: ch.key === "news",
      description: (String(item.body || "").slice(0, 1500) + (srcUrl ? "\n\nమూలం: " + srcUrl : "") + "\n\nAI సహాయంతో తయారైన వీడియో · " + ch.name + "\n" + (ch.tags || []).map(t => "#" + t).join(" ")).slice(0, 4900),
      tags: (ch.tags || []).concat(["Telugu", "Shorts"]) };
    // (29 Dec) its own Short version: the words where YouTube's buttons don't cover them; the story's REAL photo first (the owner:
    // "news without the real photos — who will watch?"), then free photos/clips after it
    // the real photo of THIS story (found now if the post had none: Google News links are opened to the paper's own page)
    if (!item.img && item.url) { try { const pv = await require("./preview.js").preview(item.url); if (pv && pv.image) { item.img = pv.image; if (pv.site && /news\.google/.test(item.source || "")) item.source = pv.site; } } catch (e) { } }
    const sv = Object.assign({}, item, { id: 940000000 + (Number(item.id) % 9999999), layout: "short", title, brand: ch.name });
    try { await enrich(sv); } catch (e) { }
    try { await reels.make(sv); } catch (e) { }
    const vf = fs.existsSync(reels.file(sv.id)) ? reels.file(sv.id) : reels.file(item.id);
    const c = await check(vf, meta, item);
    if (!c.ok) { st.used.push(String(item.id)); save(); try { if (vf !== reels.file(item.id)) fs.unlinkSync(vf); } catch (e) { } return { fail: "Habit's check stopped “" + item.title.slice(0, 60) + "”: " + c.why }; }
    const y = await yt.upload(vf, meta, ch.key);
    await sheet(vf, y.id);
    st.used = st.used.concat(String(item.id)).slice(-2000); save();
    try { if (vf !== reels.file(item.id)) fs.unlinkSync(vf); } catch (e) { }
    return { ok: true, link: y.link, title: meta.title, sec: Math.round(c.sec) };
  }

  let busy = false;
  async function tick() {
    if (busy || !yt) return;
    busy = true;
    try {
      try { await research(); } catch (e) { }
      const now = ist(), day = now.toISOString().slice(0, 10), h = now.getUTCHours();
      for (const ch of channels()) {
        if (!ch.on || !yt.ready(ch.key)) continue;
        if ((st.rest[ch.key] || 0) > Date.now()) continue;
        const slot = (ch.slots || []).filter(s => s <= h && h < s + 3).pop();
        if (slot === undefined) continue;
        const k = ch.key + "|" + day + "|" + slot;
        if (st.done[k]) continue;
        const maker = ch.kind === "feed" ? postFeed : MAKERS[ch.maker || ""];
        if (!maker) { if (!st.done[k + "|w"]) { st.done[k + "|w"] = 1; save(); note(ch.key, "connected, but its Short maker is still being built"); } continue; }
        let r;
        try { r = await maker(ch); } catch (e) { r = { fail: String(e.message || e) }; }
        if (r.wait) { if (!st.done[k + "|w"]) { st.done[k + "|w"] = 1; save(); note(ch.key, "waiting: " + r.wait); } continue; }
        if (r.ok) { st.done[k] = r.link; st.fails[ch.key] = 0; save(); note(ch.key, "✅ " + r.title + " (" + r.sec + " s) " + r.link); break; }
        st.fails[ch.key] = (st.fails[ch.key] || 0) + 1; note(ch.key, "❌ " + r.fail);
        if (st.fails[ch.key] >= 3) { st.rest[ch.key] = Date.now() + 6 * 3600e3; st.fails[ch.key] = 0; note(ch.key, "⏸ 3 problems in a row — resting 6 hours"); }
        save(); break;
      }
      // old slot marks go
      for (const k of Object.keys(st.done)) if (!k.includes("|" + day + "|") && Date.now() - Date.parse(k.split("|")[1]) > 3 * 864e5) delete st.done[k];
    } finally { busy = false; }
  }
  setInterval(() => tick().catch(e => console.error("YouTube channels:", e.message)), 10 * 60e3).unref();
  setTimeout(() => tick().catch(() => {}), 120e3).unref();

  /** make one Short of a channel now (a test when the channel isn't connected: the video stays on the server) */
  async function makeNow(key) {
    const ch = channels().find(c => c.key === key); if (!ch) return "no channel " + key;
    const maker = ch.kind === "feed" ? postFeed : MAKERS[ch.maker || ""]; if (!maker) return "no maker yet for " + key;
    if (ch.kind === "feed" && !yt.ready(key)) return "not connected";
    const r = await maker(ch).catch(e => ({ fail: e.message }));
    note(key, r.ok ? "✅ (asked) " + r.title + " " + r.link : r.test ? "🧪 test video made: " + r.title + " (" + r.sec + " s) — not connected, so not uploaded" : "❌/⏳ " + (r.fail || r.wait));
    return JSON.stringify(r);
  }
  function status() {
    const out = ["📺 Habit's YouTube channels (India time slots) · small brain: titles " + st.own.used + "/" + st.own.tried + " used · scripts good " + (st.own.scriptsGood || 0) + "/" + (st.own.scriptsTried || 0) + ", used " + (st.own.scriptsUsed || 0)];
    if (st.trend && st.trend.at) out.push("🔎 Researcher (" + new Date(st.trend.at + 5.5 * 3600e3).toISOString().slice(5, 16).replace("T", " ") + "): hot words " + (st.trend.hot || []).slice(0, 15).map(h => h[0]).join(", ") +
      "\n   India watches: " + (st.trend.top || []).slice(0, 4).join(" | ") + "\n   👀 Rivals' top Telugu Shorts: " + (st.trend.rivals || []).slice(0, 4).join(" | "));
    for (const ch of channels()) {
      const ups = ((yt && yt.uploadsFor) ? yt.uploadsFor(ch.key) : []).slice(0, 3);
      out.push("• " + ch.name + " [" + ch.key + "] — " + (yt && yt.ready(ch.key) ? "connected ✓" : "not connected") + (ch.on ? "" : " · off") + " · " + ch.kind +
        " · slots " + ((ch.slots || []).join(", ") || "—") + ((st.rest[ch.key] || 0) > Date.now() ? " · ⏸ resting" : "") +
        (ups.length ? " · last: " + ups.map(u => u.title.slice(0, 40) + (u.stats ? " ▶" + (u.stats.viewCount || 0) : "")).join(" | ") : ""));
      // 📈 (28 Dec, promised) the channel's numbers and how far it is from YouTube's money programme (for the new owner later)
      const cs = yt && yt.channelStats ? yt.channelStats(ch.key) : null;
      if (cs) { const v90 = ((yt.uploadsFor ? yt.uploadsFor(ch.key) : []).filter(u => Date.now() - Date.parse(u.at) < 90 * 86400e3)).reduce((a, u) => a + Number((u.stats || {}).viewCount || 0), 0);
        out.push("   👥 " + (cs.hidden ? "subscribers hidden" : cs.subs + " subscribers") + " · ▶ " + cs.views + " views · 🎬 " + cs.videos + " videos · YPP: subs " + cs.subs + "/1000, Shorts views in 90 days ≈" + v90 + "/10,000,000 (new channels from 1 Feb 2027: 20M)"); }
    }
    try { out.push(require("./look.js").shared(DATA_DIR).status()); } catch (e) { }
    try { if (stories) out.push(stories.status()); } catch (e) { }
    try { const r = reels.stats ? reels.stats() : null; if (r) out.push("🎞 Video maker: scenes from " + r.scenes + " · voice " + (r.voice ? "on" : "OFF") + (r.lastError ? " · last problem: " + String(r.lastError).slice(0, 160) : "")); } catch (e) { }
    out.push("Recent:"); for (const l of (st.log || []).slice(0, 10)) out.push("  " + l.at.slice(5, 16).replace("T", " ") + " " + l.key + ": " + l.t);
    return out.join("\n");
  }
  // 🧪 (29 Dec) a test Short of the most exciting feed story, NOT uploaded: its stills, for Claude's review of the look
  async function testShort() {
    const ch = channels().find(c => c.key === "news");
    const since = Date.now() - 48 * 3600e3;
    const it = media.allItems().filter(i => !i.hidden && (ch.cats || []).includes(i.cat) && i.at > since && ownStory(i)).sort((a, b) => excite(b) - excite(a))[0];
    if (!it) return { fail: "no story in the last 2 days" };
    let realPic = false;
    let why = "";
    if (!it.img && it.url) { try { const P = require("./preview.js"); const real = await P.realNewsUrl(it.url); why = "link " + P.hostOf(it.url) + " → " + P.hostOf(real); const pv = await P.preview(real); if (pv && pv.image) { it.img = pv.image; realPic = true; } else why += " (no picture on the page)"; } catch (e) { why += " " + e.message; } }
    const sv = Object.assign({}, it, { id: 930000000 + (Number(it.id) % 9999999), layout: "short", brand: ch.name });
    try { await enrich(sv); } catch (e) { }
    await reels.make(sv);
    const f = reels.file(sv.id);
    if (!fs.existsSync(f)) return { fail: "the video wasn't made" };
    const p = await probe(f);
    const shot = await sheet(f, "test-" + sv.id);
    let r = {}; try { r = reels.stats(); } catch (e) { }
    return { title: it.title, cat: it.cat, entities: sv.entities, samePhotos: (sv.moreImgs || []).length, realPhoto: !!it.img, foundNow: realPic, photoWhy: why, sec: Math.round(p.sec), voice: sv.reelVoice === true, voiceBy: sv.voiceBy || "", maker: r, image: shot ? fs.readFileSync(shot).toString("base64") : "" };
  }
  return { tick, status, channels, makeNow, shadow: () => st.shadow || [], sheetOf, testShort };
};
