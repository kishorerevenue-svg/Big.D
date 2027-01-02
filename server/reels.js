// News videos to share (WhatsApp status and so on): a short vertical MP4 for new Media posts.
// Scenes: the post's own picture slowly zooming, then (with PEXELS_API_KEY, free) 2 or 3 moving video clips that fit
// the story from Pexels, softly fading into each other, with credit to the people who filmed them; without the key,
// the picture alone (or a moving colour background). The headline and the news come as text (drawn with the
// subtitles engine and "complex shaping", so Telugu letters join correctly), music made for Habit AI that fits the
// post's mood (serious, happy, inspiring, devotional, kids), and the news read aloud when the natural voice
// (GOOGLE_TTS_KEY) is set up. One video at a time in the background, at most REELS_DAILY a day; videos are deleted
// after 10 days.
const fs = require("fs");
const path = require("path");
const dns = require("dns").promises;
const { execFile } = require("child_process");
const { privateIp } = require("./preview.js");

module.exports = function makeReels({ DATA_DIR, media, voice, freeVoice = null }) {
  let gtts = null; try { gtts = require("./gtts.js")({ DATA_DIR }); } catch (e) { }
  const DIR = path.join(DATA_DIR, "reels");
  const TMP = path.join(DIR, "tmp");
  fs.mkdirSync(TMP, { recursive: true });
  const FONTS = path.join(__dirname, "fonts");
  const MUSIC = path.join(__dirname, "assets", "reel-music.m4a");
  const FFMPEG = process.env.FFMPEG_PATH || "ffmpeg";
  const FFPROBE = process.env.FFPROBE_PATH || "ffprobe";
  const DAILY = Number(process.env.REELS_DAILY || 16);
  const PEXELS = () => process.env.PEXELS_API_KEY || "";
  const PEXELS_API = process.env.PEXELS_API_BASE || "https://api.pexels.com";
  const CLIPS = path.join(DIR, "clips");
  fs.mkdirSync(CLIPS, { recursive: true });
  const XF = 0.6;     // seconds of soft fade between two scenes
  const CATS = String(process.env.REELS_CATS || "news,sports,tech,cars,jobs,farming,health,devotional,movies,kids,realestate,facts").split(",").map(s => s.trim());
  const KEEP_MS = 10 * 86400e3;
  const look = require("./look.js").shared(DATA_DIR);   // 🎨 (29 Dec) the cinema colour grade on every reel (and so on our YouTube Shorts)
  const W = 720, H = 1280, FPS = 30;
  const COLOR = { news: "#3B82F6", movies: "#F97316", jobs: "#6366F1", devotional: "#FB923C", kids: "#F472B6", health: "#14B8A6",
    farming: "#65A30D", realestate: "#10B981", crypto: "#F59E0B", sports: "#16A34A", cars: "#DC2626", tech: "#7C3AED" };
  const STATE = path.join(DIR, "state.json");
  const today = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
  let st = { day: "", made: 0, tries: {}, px: {}, used: [] };
  try { st = Object.assign(st, JSON.parse(fs.readFileSync(STATE, "utf8"))); } catch (e) { }
  const saveSt = () => { try { fs.writeFileSync(STATE, JSON.stringify(st)); } catch (e) { } };
  let ok = null, busy = false, lastError = "";

  function run(bin, args, ms) {
    return new Promise((resolve, reject) => execFile(bin, args, { timeout: ms, maxBuffer: 8 << 20 }, (err, so, se) =>
      err ? reject(Object.assign(err, { stderr: String(se || "").slice(-800) })) : resolve(String(so))));
  }

  /** True when this server's ffmpeg can draw the text (libass) and zoom pictures. */
  async function available() {
    if (ok !== null) return ok;
    try {
      const f = await run(FFMPEG, ["-hide_banner", "-filters"], 15000);
      ok = /\sass\s/.test(f) && /\szoompan\s/.test(f) && /\sgradients\s/.test(f) && fs.existsSync(path.join(FONTS, "HindGuntur-Regular.ttf")) && fs.existsSync(MUSIC);
    } catch (e) { ok = false; }
    setTimeout(() => { ok = null; }, 30 * 60e3).unref();
    return ok;
  }

  // ---------- music that fits the post ----------
  const MOOD_MUSIC = { serious: "music-serious.m4a", happy: "music-happy.m4a", inspiring: "music-inspiring.m4a", devotional: "music-devotional.m4a",
    calm: "music-devotional.m4a", sad: "music-devotional.m4a", funny: "music-kids.m4a", useful: "reel-music.m4a" };
  function musicFor(item) {
    const f = item.cat === "kids" ? "music-kids.m4a" : MOOD_MUSIC[item.mood] || (item.cat === "devotional" ? "music-devotional.m4a" : item.cat === "news" ? "music-serious.m4a" : "reel-music.m4a");
    const p = path.join(__dirname, "assets", f);
    return fs.existsSync(p) ? p : MUSIC;
  }

  // ---------- moving scenes from Pexels (free stock videos; their licence allows this, and we credit the makers) ----------
  const SCENES = {
    issue: { farming: ["farmer field", "paddy field", "tractor farm"], water: ["river water", "water tap"], prices: ["vegetable market", "market stall"], jobs: ["office work", "students exam"],
      education: ["students classroom", "books study"], health: ["healthy food", "doctor hospital", "yoga"], women: ["women working", "women smiling"], children: ["children playing", "school children"],
      safety: ["police lights", "traffic road"], roads: ["highway traffic", "road construction"], power: ["power lines", "electricity"], schemes: ["village india", "government building"],
      weather: ["rain clouds", "storm clouds", "sunny sky"], festivals: ["diya lamp", "temple", "festival lights"], cinema: ["cinema theatre", "film camera", "movie set"],
      technology: ["smartphone", "technology"], sports: ["cricket match", "sports stadium crowd"], money: ["money coins", "bank"], environment: ["forest", "nature"], politics: ["parliament building", "city skyline"], other: ["india city", "people walking"] },
    cat: { news: ["india city", "newspaper"], movies: ["cinema theatre", "film camera"], kids: ["children playing", "colorful balloons"], crypto: ["bitcoin", "stock chart"],
      realestate: ["apartment buildings", "house construction"], jobs: ["office work", "students exam"], devotional: ["temple", "diya lamp", "prayer"], farming: ["farmer field", "paddy field"], health: ["healthy food", "doctor"],
      // (29 Dec: the new sections had no scenes, so their Shorts were a plain colour — "who will watch that?")
      sports: ["cricket match", "cricket batsman", "cricket stadium", "cricket ball"], cars: ["sports car driving", "car showroom", "motorbike riding", "electric car charging"],
      tech: ["smartphone closeup", "technology circuit", "futuristic technology", "laptop coding"], facts: ["space galaxy", "nature timelapse", "world map"], fun: ["people laughing", "funny dog", "colorful confetti"] }
  };
  // words in the title/body that point to a better scene than the section's
  const HINTS = [[/మెర్సిడెస్|mercedes|బెంజ్/i, "Mercedes-Benz car"], [/టాటా|tata motors|tata nexon|నెక్సాన్/i, "Tata Motors car"], [/మహీంద్రా|mahindra/i, "Mahindra SUV"], [/మారుతి|maruti|suzuki/i, "Maruti Suzuki car"],
    [/హ్యుందాయ్|hyundai/i, "Hyundai car"], [/టయోటా|toyota/i, "Toyota car"], [/కియా|\bkia\b/i, "Kia car"], [/రాయల్ ఎన్‌ఫీల్డ్|royal enfield|బుల్లెట్/i, "Royal Enfield motorcycle"], [/టెస్లా|tesla/i, "Tesla car"],
    [/ఐఫోన్|iphone|ఆపిల్|apple/i, "iPhone"], [/శాంసంగ్|samsung/i, "Samsung smartphone"], [/వన్‌ప్లస్|oneplus/i, "OnePlus smartphone"], [/నథింగ్|nothing phone/i, "Nothing Phone"], [/వివో|\bvivo\b/i, "Vivo smartphone"], [/ఒప్పో|\boppo\b/i, "Oppo smartphone"], [/రియల్‌మీ|realme/i, "Realme smartphone"], [/షియోమీ|రెడ్‌మీ|xiaomi|redmi|\bpoco\b/i, "Xiaomi smartphone"], [/మోటరోలా|motorola/i, "Motorola smartphone"],
    [/టీమిండియా|భారత క్రికెట్|team india/i, "India national cricket team"], [/ఐపీఎల్|\bipl\b/i, "Indian Premier League match"], [/phone|ఫోన్|mobile|మొబైల్/i, "smartphone closeup"], [/bike|బైక్|motorcycle/i, "motorbike riding"], [/\bcar\b|కారు|కార్ల|suv|ev\b|ఎలక్ట్రిక్/i, "sports car driving"],
    [/team ?india|టీమిండియా|టీమ్ ఇండియా|భారత క్రికెట్|india cricket/i, "cricket stadium crowd"], [/cricket|క్రికెట్|ipl|t20|టీ20|odi|test match|పరుగులు|వికెట్/i, "cricket match stadium"], [/kabaddi|కబడ్డీ/i, "sports competition"], [/football|ఫుట్‌బాల్/i, "football stadium"],
    [/space|isro|ఇస్రో|nasa|rocket|రాకెట్|ఉపగ్రహ|satellite/i, "rocket launch"], [/\bai\b|కృత్రిమ మేధ|robot|రోబో/i, "robot technology"], [/movie|సినిమా|film|trailer|ట్రైలర్/i, "cinema theatre"],
    [/train|రైలు/i, "train journey"], [/plane|flight|విమాన/i, "airplane flying"], [/jet|f-16|fighter|యుద్ధ విమాన/i, "fighter jet"], [/war|యుద్ధ|army|సైన్య/i, "military parade"],
    // (1 Jan, the principal's check: a Tirumala hundi Short — "కాసుల వర్షం", a rain of coins — showed lightning storms) rain
    // only for real weather words, never the money idiom; temples by their Telugu words (దేవాలయ/దేవస్థానం hide "ఆలయ" in a vowel sign)
    [/(?<!కాసుల )(?<!కాసుల\s)(వర్షాలు|భారీ వర్ష|వర్షం పడ|వర్షం కుర|వాన)|\brain(fall|s)?\b/i, "rain clouds"],
    [/తిరుమల|తిరుపతి|టీటీడీ|\bttd\b|tirumala|tirupati|శ్రీవారి|వెంకటేశ్వర/i, "Tirumala Venkateswara Temple"], [/హుండీ|\bhundi\b/i, "temple hundi"],
    [/దేవాలయ|దేవస్థాన|ఆలయ|గుడి|\btemple\b/i, "hindu temple india"],
    // (1 Jan: an IPS-promotion Short showed a night-time Earth, a world map and Ramoji Film City) police news shows police
    [/పోలీసు|పోలీస్|ఐపీఎస్|\b(police|ips)\b/i, "india police"],
    // (31 Dec, the principal's check: a ration-shop dal Short showed bitter gourds and a Rajasthan vegetable market) food and
    // ration news shows that very food
    [/కందిపప్పు|కంది పప్పు|పప్పు|\b(dal|lentils?|pulses|toor)\b/i, "lentils dal"], [/బియ్యం|\brice\b/i, "rice grains"], [/పామాయిల్|వంట ?నూనె|palm oil|cooking oil/i, "cooking oil"],
    [/గోధుమ|wheat|atta/i, "wheat flour"], [/చక్కెర|పంచదార|\bsugar\b/i, "sugar"], [/టమోటా|టమాట|tomato/i, "tomatoes"], [/ఉల్లి|onion/i, "onions"], [/గుడ్లు|\beggs?\b/i, "eggs"],
    [/gold|బంగారం/i, "gold jewellery"], [/farmer|రైతు|పంట/i, "farmer field"], [/school|పాఠశాల|students|విద్యార్థ/i, "students classroom"]];
  const queries = item => { const txt = String(item.title || "") + " " + String(item.body || "").slice(0, 300);
    // (31 Dec) the post writer's own scene words gave fireworks, a Christmas fireplace and the Statue of Liberty for cricket
    // news: when the story's words already name what to show, those come first and the writer's guess is left out
    const hinted = HINTS.filter(([re]) => re.test(txt)).map(h => h[1]);
    return [...new Set([...(hinted.length ? [] : [item.scene]), ...hinted, ...(hinted.length ? [] : SCENES.issue[item.issue] || []), ...(SCENES.cat[item.cat] || []), ...(item._noGeneric ? [] : ["india city", "people walking"])].filter(Boolean).map(x => String(x).toLowerCase().trim().slice(0, 60)))]; };
  /** A landscape MP4 of about 1280x720 (not 4K: smaller to download, and the band is 720 wide). */
  function pickFile(files) {
    const mp4 = (files || []).filter(f => /mp4/.test(f.file_type || "") && f.width && f.height && f.width >= f.height && f.width <= 1920 && /^https?:\/\//.test(f.link || ""));
    return mp4.sort((a, b) => Math.abs(a.width - 1280) - Math.abs(b.width - 1280))[0] || null;
  }
  async function pexels(q) {
    const c = st.px[q];
    if (c && Date.now() - c.at < 3 * 86400e3) return c.list;
    const r = await fetch(`${PEXELS_API}/videos/search?query=${encodeURIComponent(q)}&orientation=landscape&size=medium&per_page=15`,
      { headers: { Authorization: PEXELS() }, signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error("Pexels said " + r.status);
    const j = await r.json();
    const list = (j.videos || []).filter(v => (v.duration || 0) >= 4).map(v => { const f = pickFile(v.video_files); return f && { id: v.id, user: String((v.user || {}).name || "").slice(0, 40), link: f.link }; }).filter(Boolean);
    st.px[q] = { at: Date.now(), list };
    for (const k of Object.keys(st.px)) if (Date.now() - st.px[k].at > 7 * 86400e3) delete st.px[k];
    saveSt();
    return list;
  }
  // 🎥 (31 Dec: Pexels stopped giving new keys) Pixabay's free videos: free for any use, no credit needed; free key
  const PIXABAY = () => process.env.PIXABAY_API_KEY || "";
  async function pixabay(q) {
    delete st.pb; if (st.pb2 && !st.pb2._v3) st.pb2 = { _v3: { at: Date.now(), list: [] } };   // (the old, looser lists)
    st.pb2 = st.pb2 || {};
    const c = st.pb2[q];
    if (c && Date.now() - c.at < 3 * 86400e3) return c.list;
    const r = await fetch(`https://pixabay.com/api/videos/?key=${encodeURIComponent(PIXABAY())}&q=${encodeURIComponent(q.slice(0, 90))}&per_page=20&safesearch=true&video_type=film`, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error("Pixabay said " + r.status);
    const j = await r.json();
    // (31 Dec, the owner: a cricket news Short showed a cricket INSECT and a music stand) a clip must really be about the
    // query: its tags share a real word with it, and animals/insects/music things only when the query asks for them
    const qw = String(q).toLowerCase().split(/\s+/).filter(w => w.length >= 4 && !/^(with|from|india|indian|people|closeup|night|lights?)$/.test(w));
    const BAN = /\b(insect|bug|grasshopper|cricket insect|beetle|spider|ant|cockroach|locust|music|musical|instrument|stand)\b/;
    const fits = v => { const tags = String(v.tags || "").toLowerCase(); return (!qw.length || tags.includes(qw[0])) && (!BAN.test(tags) || BAN.test(String(q).toLowerCase())) && !(/cricket/.test(q) && /insect|bug|grasshopper|animal|macro|nature/.test(tags)); };
    const list = (j.hits || []).filter(v => (v.duration || 0) >= 4 && fits(v)).map(v => { const f = (v.videos || {}).medium || (v.videos || {}).small || (v.videos || {}).large; return f && f.url && { id: 7e9 + Number(v.id), user: String(v.user || "").slice(0, 40) + " · Pixabay", link: f.url, pb: true }; }).filter(Boolean);
    st.pb2[q] = { at: Date.now(), list };
    for (const k of Object.keys(st.pb2)) if (Date.now() - st.pb2[k].at > 7 * 86400e3) delete st.pb2[k];
    saveSt();
    return list;
  }
  /** Downloads a clip once (kept 10 days for other videos). */
  async function clip(v) {
    const f = path.join(CLIPS, `${Number(v.id)}.mp4`);
    if (fs.existsSync(f)) return f;
    let url = v.link;
    for (let hop = 0; hop < 4 && url; hop++) {
      if (!(await publicUrl(url))) throw new Error("not a public address");
      const r = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(60000) });
      if (r.status >= 300 && r.status < 400 && r.headers.get("location")) { url = new URL(r.headers.get("location"), url).toString(); continue; }
      if (!r.ok) throw new Error("clip download said " + r.status);
      if (Number(r.headers.get("content-length") || 0) > 45e6) throw new Error("clip too big");
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length < 20000 || buf.length > 45e6) throw new Error("clip size");
      fs.writeFileSync(f + ".part", buf); fs.renameSync(f + ".part", f);
      return f;
    }
    throw new Error("too many redirects");
  }
  /** Up to [want] clips that fit the post, not the same ones as the last videos. */
  async function scenes(item, want) {
    if ((!PEXELS() && !PIXABAY()) || want < 1) return [];
    const out = [], seen = [];
    for (const q of queries(item).slice(0, 5)) {
      let list = [];
      try { list = PEXELS() ? await pexels(q) : await pixabay(q); } catch (e) { lastError = (PEXELS() ? "Pexels: " : "Pixabay: ") + e.message; break; }
      for (const v of list) {
        if (!seen.some(x => x.id === v.id)) seen.push(v);
        if (out.length >= want) break;
        if (st.used.includes(v.id) || out.some(o => o.id === v.id)) continue;
        try { out.push({ ...v, file: await clip(v) }); } catch (e) { }
      }
      if (out.length >= want) break;
    }
    // not enough new ones: the ones used longest ago are fine again
    for (const v of seen.filter(x => !out.some(o => o.id === x.id)).sort((a, b) => st.used.indexOf(a.id) - st.used.indexOf(b.id))) {
      if (out.length >= want) break;
      try { out.push({ ...v, file: await clip(v) }); } catch (e) { }
    }
    if (out.length) { st.used = [...st.used, ...out.map(o => o.id)].slice(-80); saveSt(); }
    return out;
  }

  // ---------- 📷 free photos (29 Dec: no Pexels key, so the Shorts were a plain colour — "photos, visuals, videos, or who will watch?")
  // Openverse: openly licensed photos (CC0 / CC BY / CC BY-SA, commercial use allowed), no key needed; the maker is credited on the picture
  const PHOTO_SEEN = [];
  const POLITICAL = /\b(politic\w*|party|labour|labor|congress|bjp|tdp|ysrcp|brs|minister|mla|mp|td|senator|parliament\w*|election\w*|campaign\w*|candidate|government|govt|president|governor|mayor|council\w*|protest\w*|rally|cabinet|leader|democrat\w*|republican\w*|conservative\w*|liberal\w*|socialist\w*|fianna|fine gael|sinn)\b/;
  async function openverse(q, strict) {
    const c = st.ov && st.ov[q + (strict ? "|s" : "")];
    if (c && c.v === 5 && Date.now() - c.at < 3 * 86400e3) return c.list;
    const r = await fetch(`https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}&license_type=commercial&mature=false&page_size=20`,
      { headers: { "User-Agent": "Habit-AI/1.0 (+https://bigdai.tech)" }, signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error("Openverse said " + r.status);
    const j = await r.json();
    // (29 Dec: "sports celebration" gave a boxing team, "cricket stadium" an IPL club photo — keep only photos whose title/tags name the search words)
    const words = q.toLowerCase().split(/\s+/).filter(w => w.length >= 4);
    // (30 Dec: "Wobble Speed 5G" phone Short showed a party politician from "The Labour Party" photo stream — one common word like "speed" is no match:
    //  a name from the story (strict) must be named in full, and no politics, party or government photos at all)
    // (30 Dec: "smartphone closeup" gave a wallet with credit cards and a knife — only "closeup" matched) a manner word like closeup/driving
    //  is no subject: at least one SUBJECT word must be named
    const STYLE = /^(closeup|close|driving|riding|flying|journey|timelapse|playing|smiling|working|walking|laughing|charging|launch|match|field|building|lights|view)$/;
    const subj = strict ? words : (words.filter(w => !STYLE.test(w)).length ? words.filter(w => !STYLE.test(w)) : words);
    const need = strict ? words.length : 1;
    const fits = x => { const t = (String(x.title || "") + " " + (x.tags || []).map(g => g && g.name || "").join(" ") + " " + String(x.creator || "")).toLowerCase();
      return !words.length || subj.filter(w => t.includes(w)).length >= need && !/\b(ipl|boxing|wwe|logo|poster|banner|screenshot|meme|wallet|credit card|driving licen[cs]e)\b/.test(t) && !POLITICAL.test(t) || false; };
    const list = (j.results || []).filter(x => x.url && (!x.width || (x.width >= 700 && x.width >= (x.height || 0))) && fits(x)).map(x => ({ id: x.id, url: x.url, title: String(x.title || "") + " " + (x.tags || []).map(g => g && g.name || "").join(" "),
      credit: "📷 " + String(x.creator || "").slice(0, 30) + " · CC " + String(x.license || "").toUpperCase() + (x.license_version ? " " + x.license_version : "") }));
    st.ov = st.ov || {}; st.ov[q + (strict ? "|s" : "")] = { at: Date.now(), v: 5, list };
    for (const k of Object.keys(st.ov)) if (Date.now() - st.ov[k].at > 7 * 86400e3) delete st.ov[k];
    saveSt();
    return list;
  }
  // Wikimedia Commons: every file there is free to use (CC BY / BY-SA / public domain); no key, generous limits
  async function commons(q) {
    const c = st.wc && st.wc[q];
    if (c && c.v === 4 && Date.now() - c.at < 3 * 86400e3) return c.list;
    const u = "https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=20&gsrsearch=" + encodeURIComponent("filetype:bitmap " + q) +
      "&prop=imageinfo&iiprop=url|size|extmetadata&iiurlwidth=1280";   // (2 Jan) a standard thumbnail step: Wikimedia refuses many odd widths
    const r = await fetch(u, { headers: { "User-Agent": "Habit-AI/1.0 (https://bigdai.tech; videos)" }, signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error("Commons said " + r.status);
    const j = await r.json();
    const strip = x => String(x || "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
    const list = Object.values((j.query || {}).pages || {}).map(p => (p.imageinfo || [])[0] && { p, i: p.imageinfo[0] }).filter(Boolean)
      .filter(({ i }) => i.width >= 700 && i.width >= i.height * 0.9 && (i.thumburl || i.url))
      .filter(({ p, i }) => { const m = i.extmetadata || {}; return !POLITICAL.test((String(p.title || "") + " " + strip((m.ImageDescription || {}).value) + " " + strip((m.Categories || {}).value) + " " + strip((m.Artist || {}).value)).toLowerCase()); })
      .map(({ p, i }) => { const m = i.extmetadata || {}; return { id: "wc" + p.pageid, url: i.thumburl || i.url, title: String(p.title || ""),
        credit: "📷 " + strip((m.Artist || {}).value).slice(0, 26) + " · " + strip((m.LicenseShortName || {}).value || "Wikimedia Commons").slice(0, 20) }; });
    st.wc = st.wc || {}; st.wc[q] = { at: Date.now(), v: 4, list };
    for (const k of Object.keys(st.wc)) if (Date.now() - st.wc[k].at > 7 * 86400e3) delete st.wc[k];
    saveSt();
    return list;
  }
  async function freePhotos(item, want, base) {
    if (want < 1 || item.layout !== "short") return [];     // (the free photo services' limits are kept for the YouTube Shorts)
    const latin = (String(item.title || "") + " " + String(item.body || "").slice(0, 200)).match(/[A-Za-z][A-Za-z0-9+&.-]*(?:\s+[A-Za-z0-9(][A-Za-z0-9()+&.-]*){0,3}/g) || [];
    // (31 Dec, the owner: an old Mercedes for news of NEW Mercedes cars) free archives only have old models: for a launch,
    // no maker/model photos — only general scenes (show lights, roads, city); the story's own photo shows the new one
    const launch = /లాంచ్|విడుదల|కొత్త|రానున్న|త్వరలో|\b(launch|new|upcoming|unveil|2026|2027)\b/i.test(String(item.title || ""));
    const BRANDY = /car$|smartphone$|motorcycle$|suv$|iphone|nothing phone|^tesla|^kia/i;
    // (31 Dec, the owner: "news about Sachin must show SACHIN — the situation itself first") the people and places the story
    // is about (named by the brain in English, ytchannels.js) are searched first, by name, and a photo must carry the name
    const ent = item.entities || {};
    const named = [...(ent.people || []), ...(ent.places || [])].map(x => String(x).trim()).filter(x => x.length >= 4).slice(0, 4);
    const names = [...new Set([...named, ...(launch ? [] : latin.filter(w => w.length >= 4 && !/^(the|and|with|from|this|that)$/i.test(w)).slice(0, 2))])];
    let qs = [...new Set([...names, ...(ent.event ? [String(ent.event)] : []), ...queries(item)])];
    // no device or vehicle at all in the free photos of a launch (every archive phone/car is an old one)
    // (31 Dec, the principal's test: a new-Mercedes Short filled with old American highway traffic) with the story's own photo,
    // a launch gets no general fillers at all: its real photo repeats (closer, moving another way) instead
    if (launch) qs = qs.filter(q => !BRANDY.test(q) && !/phone|mobile|smartphone|car\b|cars\b|bike|motor|suv|scooter|laptop|gadget|iphone|robot/i.test(q)).concat(item._noGeneric ? [] : item.cat === "cars" ? ["auto show lights", "car headlights night"] : []);   // (2 Jan, the owner: a "2027 top phones" Short showed NASA / DRDO photos — "technology lights abstract" on the archives is space and defence pictures) a tech launch gets no archive fillers: the story's own photos and the drawn spec cards
    qs = [...new Set(qs)].slice(0, 6);
    // (31 Dec, the principal's check: an India cricket Short showed the CAMBODIA cricket team) a photo naming a country or
    // national team the story doesn't speak of is someone else's — dropped
    const storyText = (String(item.title || "") + " " + String(item.body || "") + " " + named.join(" ")).toLowerCase();
    const LANDS = [["pakistan", "పాకిస్తాన్|పాక్"], ["australia", "ఆస్ట్రేలియా"], ["england", "ఇంగ్లాండ్|ఇంగ్లండ్"], ["south africa", "దక్షిణాఫ్రికా|సౌతాఫ్రికా"],
      ["new zealand", "న్యూజిలాండ్|కివీస్"], ["sri lanka", "శ్రీలంక"], ["bangladesh", "బంగ్లాదేశ్|బంగ్లా"], ["afghanistan", "ఆఫ్ఘనిస్తాన్|అఫ్గా"],
      ["west indies", "వెస్టిండీస్|విండీస్"], ["zimbabwe", "జింబాబ్వే"], ["ireland", "ఐర్లాండ్"], ["scotland", "స్కాట్లాండ్"], ["netherlands", "నెదర్లాండ్స్"],
      ["nepal", "నేపాల్"], ["cambodia", "కంబోడియా"], ["oman", "ఒమన్"], ["kenya", "కెన్యా"], ["namibia", "నమీబియా"], ["uganda", "ఉగాండా"],
      ["canada", "కెనడా"], ["hong kong", "హాంకాంగ్"], ["malaysia", "మలేషియా"], ["thailand", "థాయ్"], ["singapore", "సింగపూర్"], ["china", "చైనా"],
      ["japan", "జపాన్"], ["germany", "జర్మనీ"], ["france", "ఫ్రాన్స్"], ["italy", "ఇటలీ"], ["spain", "స్పెయిన్"], ["brazil", "బ్రెజిల్"],
      ["argentina", "అర్జెంటీనా"], ["russia", "రష్యా"], ["ukraine", "ఉక్రెయిన్"], ["papua", "పాపువా"], ["uae", "యూఏఈ|దుబాయ్"], ["usa", "అమెరికా|యూఎస్"]];
    // (2 Jan, the owner: NASA and DRDO photos in a phones Short) a photo from ANOTHER FIELD — space, rockets, defence, the
    // military, a laboratory, a government body — that the story does not speak of is someone else's story: dropped
    const FIELDS = [[/\b(nasa|isro|esa|spacex|rocket|satellite|launch vehicle|space ?craft|space station|astronaut|orbit\w*|mars|lunar|moon)\b/, /నాసా|ఇస్రో|రాకెట్|ఉపగ్రహ|అంతరిక్ష|చంద్ర|space|rocket|satellite|isro|nasa/i],
      [/\b(drdo|missile|army|navy|air force|military|defen[cs]e|soldier|tank|warship|fighter jet|weapon)\b/, /డీఆర్డీఓ|క్షిపణి|సైన్య|ఆర్మీ|నేవీ|రక్షణ|defen[cs]e|military|army|missile|drdo/i],
      [/\b(laboratory|lab|scientist|research (?:centre|center|institute)|university)\b/, /ల్యాబ్|శాస్త్రవేత్త|పరిశోధన|lab|scientist|research|university/i]];
    const otherField = t => { t = String(t || "").toLowerCase(); return FIELDS.some(([en, st]) => en.test(t) && !st.test(storyText)); };
    const foreign = t => { t = String(t || "").toLowerCase(); return otherField(t) || LANDS.some(([en, te]) => new RegExp("\\b" + en + "\\b").test(t) && !storyText.includes(en) && !new RegExp(te).test(storyText)); };
    // (31 Dec, the next test: an Irish batsman at Lord's for India's cricket year) an India cricket story with no names found
    // (the free brains were busy) shows only photos that name India
    const indiaCricket = /భారత|టీమిండియా|టీమ్ ఇండియా|ఇండియా|\bindia/.test(storyText) && /క్రికెట్|\bcricket/.test(storyText);
    const wrongTeam = t => indiaCricket && !/\b(india|indian|bcci|team india)\b/i.test(String(t || ""));
    const out = [];
    // first: photos of THIS news event from other papers' pages (found by ytchannels.js), in order
    for (const u of (item.moreImgs || []).slice(0, 3)) {
      if (out.length >= want) break;
      const f = base + ".ph" + out.length + ".img";
      if (await picture(u, f)) out.push({ id: "ev" + out.length, file: f, credit: "" });
    }
    for (const q of qs) {
      let list = []; try { list = await openverse(q, names.includes(q)); } catch (e) { lastError = "Openverse: " + e.message; }
      if (list.filter(x => !PHOTO_SEEN.includes(x.id)).length < 2) { try { list = list.concat((await commons(q)).filter(x => { const t = String(x.title || "").toLowerCase(), qw = q.toLowerCase().split(/\s+/).filter(w => w.length >= 4);
        // (2 Jan, the principal's check: a top-phones Short got NASA robots and a DRDO aircraft from Commons' full-text search for a
        //  general scene) Commons searches the whole page text, so a general query's photo must name a subject word in its own title too
        if (names.includes(q)) return qw.every(w => t.includes(w));
        const sw = qw.filter(w => !/^(closeup|close|lights?|abstract|macro|night|view|india|indian|people|technology|driving|riding|walking|playing)$/.test(w));
        return !qw.length || (sw.length ? sw : qw).some(w => t.includes(w)); })); } catch (e) { lastError = "Commons: " + e.message; } }
      for (const x of list) {
        if (out.length >= want) break;
        if (PHOTO_SEEN.includes(x.id) || out.some(o => o.id === x.id) || foreign(x.title) || wrongTeam(x.title)) continue;
        const f = base + ".ph" + out.length + ".img";
        if (await picture(x.url, f)) { out.push({ id: x.id, file: f, credit: x.credit }); PHOTO_SEEN.push(x.id); if (PHOTO_SEEN.length > 300) PHOTO_SEEN.shift(); }
      }
      if (out.length >= want) break;
    }
    console.log("Reels: free photos for “" + String(item.title || "").slice(0, 40) + "”: " + out.length + " of " + want + (lastError ? " (" + lastError.slice(0, 80) + ")" : ""));
    return out;
  }

  const file = id => path.join(DIR, `${Number(id)}.mp4`);
  const has = id => fs.existsSync(file(id));

  // ---------- the picture (only from public internet addresses, at most 8 MB) ----------
  async function publicUrl(u) {
    try {
      const url = new URL(u); if (!/^https?:$/.test(url.protocol)) return false;
      if (process.env.PREVIEW_ALLOW_LOCAL === "1") return true;   // tests only
      const ips = await dns.lookup(url.hostname, { all: true });
      return ips.length > 0 && ips.every(a => !privateIp(a.address));
    } catch (e) { return false; }
  }
  async function picture(u, out) {
    let url = u;
    for (let hop = 0; hop < 4 && url; hop++) {
      const why = k => { const ps = global.__phStat = global.__phStat || {}; ps["why_" + k] = (ps["why_" + k] || 0) + 1; return false; };
      // (2 Jan: 81 downloads in a row got "429 too many" from pixabay.com) a host that says "too many" rests 10 minutes
      const host = (() => { try { return new URL(url).host; } catch (e) { return ""; } })(); global.__hostRest = global.__hostRest || {};
      if (global.__hostRest[host] > Date.now()) return why("resting");
      if (!(await publicUrl(url))) return why("notPublic");
      let r;
      try { r = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(15000), headers: { "User-Agent": "Mozilla/5.0 (compatible; Habit-AI/1.0; +https://bigdai.tech)" } }); }
      catch (e) { if (Date.now() - (global.__picSaid2 || 0) > 3600e3) { global.__picSaid2 = Date.now(); console.error("Reels: a photo would not come: " + String(e.message).slice(0, 80) + " from " + new URL(url).host); } return why("error"); }
      if (r.status >= 300 && r.status < 400 && r.headers.get("location")) { url = new URL(r.headers.get("location"), url).toString(); continue; }
      // (2 Jan: 54 of 60 photo downloads failed and nobody knew why) say once an hour why a photo would not come
      if (!r.ok || !/^image\//i.test(r.headers.get("content-type") || "")) { if (Date.now() - (global.__picSaid || 0) > 3600e3) { global.__picSaid = Date.now(); console.error("Reels: a photo would not come: HTTP " + r.status + " " + (r.headers.get("content-type") || "") + " from " + new URL(url).host); } if (r.status === 429 || r.status === 403) global.__hostRest[host] = Date.now() + 600e3; return why("http" + r.status); }
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length < 3000 || buf.length > 8 * 1024 * 1024) return why("size" + (buf.length < 3000 ? "Small" : "Big"));
      fs.writeFileSync(out, buf); return true;
    }
    return false;
  }

  // ---------- the text, as an ASS subtitle file ----------
  const esc = s => String(s || "").replace(/\\/g, "/").replace(/\{/g, "(").replace(/\}/g, ")").replace(/\s+/g, " ").trim();
  const ts = s => { s = Math.max(0, s); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = (s % 60).toFixed(2).padStart(5, "0"); return `${h}:${String(m).padStart(2, "0")}:${x}`; };
  const bgr = hex => { const h = String(hex || "#19A39A").replace("#", ""); return "&H00" + h.slice(4, 6) + h.slice(2, 4) + h.slice(0, 2); };

  /** Sentences grouped into pieces of at most [max] letters. */
  function pieces(text, max) {
    const parts = String(text || "").replace(/\s+/g, " ").trim().split(/(?<=[.!?।])\s+/).filter(Boolean);
    const out = []; let cur = "";
    for (const p of parts) {
      // (29 Dec: "వచ్చాయ" — a long sentence was cut inside a word) a long sentence is split between words
      if (p.length > max) { if (cur) { out.push(cur); cur = ""; } let line = ""; for (const w of p.split(" ")) { if (line && line.length + 1 + w.length > max) { out.push(line); line = w; } else line = line ? line + " " + w : w; } if (line) out.push(line); continue; }
      if (cur && cur.length + 1 + p.length > max) { out.push(cur); cur = p; } else cur = cur ? cur + " " + p : p;
    }
    if (cur) out.push(cur);
    return out;
  }

  /** Builds the subtitle file; returns the video length in seconds. [credits]: one per scene ("" for none). */
  function writeAss(item, assFile, hasPic, voiceSec, credits = []) {
    const te = /[ఀ-౿]/.test(item.title + item.body);
    const cat = (media.CATS[item.cat] || {});
    const label = "Habit AI · " + (te ? (cat.te || "వార్తలు") : (cat.en || "News"));
    // 📱 (29 Dec, the owner's YouTube screenshots) on a YouTube Short the app's own buttons cover the lower ~40% and the right
    // edge: the "short" layout keeps every word in the free middle — picture band higher, title + one caption under it,
    // nothing at the bottom (the link and the source are in the description; the source also sits small under the picture)
    const short = item.layout === "short";
    const bandY = short ? 90 : 150;
    const t0 = esc(item.title);
    const tMax = short ? 64 : 110;
    const title = t0.length > tMax ? t0.slice(0, tMax - 2).replace(/\s+\S*$/, "") + "…" : t0;
    const segs = pieces(esc(item.body).slice(0, 1400), short ? 50 : 90).slice(0, short ? 18 : 8);
    // how long each piece stays: by its length (about 13 letters a second), or spread over the voice
    let lens = segs.map(s => Math.max(3.5, s.length / 12));
    const start = 1.6;
    if (voiceSec > 0) { const sum = lens.reduce((a, b) => a + b, 0) || 1; lens = lens.map(l => l / sum * Math.max(3.5 * segs.length, voiceSec - 0.8)); }
    let total = start + lens.reduce((a, b) => a + b, 0) + 3;
    if (voiceSec > 0) total = Math.max(total, voiceSec + 2.5);
    total = Math.min(Math.max(total, 10), short ? 90 : 50);
    const titleLines = Math.min(4, Math.ceil(title.length / (te ? (short ? 30 : 18) : (short ? 26 : 22))) || 1);
    const titleTop = short ? bandY + 404 + 44 : hasPic ? 600 : 300;
    const bodyTop = short ? titleTop + titleLines * 84 + 26 : titleTop + titleLines * 84 + 40;
    const fT = short ? 64 : 60, fB = short ? 56 : 48, mR = short ? 130 : 44, mRb = short ? 130 : 50;
    const head = `[Script Info]
ScriptType: v4.00+
PlayResX: ${W}
PlayResY: ${H}
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Badge,Hind Guntur,40,&H00FFFFFF,&H00FFFFFF,${bgr(COLOR[item.cat])},${bgr(COLOR[item.cat])},-1,0,0,0,100,100,0,0,3,12,0,8,40,40,62,1
Style: Title,Hind Guntur,${fT},&H00FFFFFF,&H00FFFFFF,&H40000000,&H80000000,-1,0,0,0,100,100,0,0,1,3,2,8,44,${mR},${titleTop},1
Style: Body,Hind Guntur,${fB},&H00F4F7F6,&H00FFFFFF,&H50000000,&H80000000,0,0,0,0,100,100,0,0,1,2.4,1.2,8,50,${mRb},${bodyTop},1
Style: Source,Hind Guntur,32,&H20E6EFEE,&H00FFFFFF,&H50000000,&H80000000,0,0,0,0,100,100,0,0,1,1.6,0,2,40,40,150,1
Style: Foot,Hind Guntur,36,&H00FFFFFF,&H00FFFFFF,${bgr("#E8336D")},${bgr("#E8336D")},-1,0,0,0,100,100,0,0,3,11,0,2,40,40,64,1
Style: End,Hind Guntur,96,&H00FFFFFF,&H00FFFFFF,&H40000000,&H80000000,-1,0,0,0,100,100,0,0,1,4,3,5,40,40,0,1
Style: EndSub,Hind Guntur,44,&H00F4F7F6,&H00FFFFFF,&H40000000,&H80000000,0,0,0,0,100,100,0,0,1,2.4,1.2,5,40,40,0,1
Style: Credit,Hind Guntur,24,&H30FFFFFF,&H00FFFFFF,&H60000000,&H80000000,0,0,0,0,100,100,0,0,1,1.4,0,3,20,20,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;
    const ev = [];
    const endAt = total - 2.8;
    if (!short) ev.push(`Dialogue: 1,${ts(0.2)},${ts(endAt)},Badge,,0,0,0,,{\\fad(300,200)}${esc(label)}`);
    ev.push(`Dialogue: 1,${ts(0.4)},${ts(endAt)},Title,,0,0,0,,{\\fad(400,200)}${title}`);
    let t = start;
    segs.forEach((s, i) => {
      const a = t, b = Math.min(endAt, t + lens[i]);
      if (b > a + 0.5) ev.push(`Dialogue: 1,${ts(a)},${ts(b)},Body,,0,0,0,,{\\fad(300,250)}${s}`);
      t += lens[i];
    });
    if (item.source && !/news\.google/i.test(item.source)) ev.push(`Dialogue: 1,${ts(0.4)},${ts(endAt)},Source,,0,0,0,,${short ? `{\\an7\\fs26\\pos(40,${bandY + 404 + 6})}` : ""}${esc((te ? "మూలం · Source: " : "Source: ") + item.source).slice(0, 80)}`);
    // who filmed each scene (bottom right of the picture band)
    const seg = total / Math.max(1, credits.length);
    credits.forEach((c, i) => { if (c) ev.push(`Dialogue: 1,${ts(i * seg + 0.3)},${ts(Math.min(endAt, (i + 1) * seg))},Credit,,0,0,0,,{\\pos(${W - 20},${bandY + 404 - 10})}${esc(c).slice(0, 60)}`); });
    if (!short) ev.push(`Dialogue: 1,${ts(0.2)},${ts(endAt)},Foot,,0,0,0,,${te ? "Habit AI యాప్‌లో మరిన్ని · bigdai.tech" : "More on the Habit AI app · bigdai.tech"}`);
    ev.push(`Dialogue: 1,${ts(endAt)},${ts(total)},Body,,0,0,0,,{\\fad(300,0)\\an7\\pos(0,0)\\bord0\\shad0\\1c&H2A1F0A&\\1a&H30&\\p1}m 0 0 l ${W} 0 ${W} ${H} 0 ${H}{\\p0}`);
    ev.push(`Dialogue: 2,${ts(endAt)},${ts(total)},End,,0,0,0,,{\\fad(300,0)\\pos(${W / 2},${H / 2 - 60})}Habit AI`);
    ev.push(`Dialogue: 2,${ts(endAt + 0.2)},${ts(total)},EndSub,,0,0,0,,{\\fad(300,0)\\pos(${W / 2},${H / 2 + 50})}${te ? "వార్తలు · వీడియోలు · సహాయం" : "News · videos · help"}`);
    ev.push(`Dialogue: 2,${ts(endAt + 0.2)},${ts(total)},EndSub,,0,0,0,,{\\fad(300,0)\\pos(${W / 2},${H / 2 + 120})}bigdai.tech`);
    fs.writeFileSync(assFile, head + ev.join("\n") + "\n");
    return total;
  }

  // 🎬 (30 Dec, the owner: "you already make Shorts for so many people — why not that quality for me?") the way good Shorts
  // look: the pictures fill the whole screen and move, a big hook title first, then BIG captions a few words at a time in
  // time with the voice (every other one yellow, popping in), all in the free middle of the screen, and a subscribe card
  function writeShortAss(item, assFile, voiceSec, credits = []) {
    const te = /[ఀ-౿]/.test(item.title + item.body);
    const said = String(item._said || (item.title + ". " + item.body)).replace(/\s+/g, " ").trim();
    const t0 = esc(item.title), title = t0.length > 70 ? t0.slice(0, 68).replace(/\s+\S*$/, "") + "…" : t0;
    const v0 = 0.9;                                                     // the voice starts after 0.9 s (adelay)
    const total = Math.min(item.story ? 170 : 90, Math.max(10, voiceSec > 0 ? v0 + voiceSec + 2.6 : said.length / 13 + 4));
    // captions: up to 3 words / 20 letters, timed by their length (+ a little for a full stop), over the voice
    const words = esc(said).split(" ").filter(Boolean), chunks = [];
    let cur = "";
    for (const w of words) { if (cur && ((cur + " " + w).length > 20 || cur.split(" ").length >= 3 || /[.!?।,]$/.test(cur))) { chunks.push(cur); cur = w; } else cur = cur ? cur + " " + w : w; }
    if (cur) chunks.push(cur);
    // (30 Dec, from a pro reel the owner sent) numbers and big words light up yellow and a little bigger, the rest stays white
    const KEY = /\d|రికార్డు|కోట్ల|లక్ష|కొత్త|తొలి|అద్భుత|సంచలన|విజయ|గెలు|ఫైనల్|ప్రపంచ|లాంచ్|రహస్య|నిజం|షాక్|\b(record|new|first|world|launch|win|won|final|secret|crore|lakh)\b/i;
    const hl = c => c.split(" ").map(w => KEY.test(w) ? `{\\1c&H00E0FF&\\fscx112\\fscy112}${w}{\\1c&HFFFFFF&\\fscx100\\fscy100}` : w).join(" ");
    const weight = c => c.length + (/[.!?।]$/.test(c) ? 6 : /,$/.test(c) ? 3 : 0) + 2;
    const span = voiceSec > 0 ? voiceSec : total - 3.5, sum = chunks.reduce((a, c) => a + weight(c), 0) || 1;
    const head = `[Script Info]
ScriptType: v4.00+
PlayResX: ${W}
PlayResY: ${H}
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Hook,Hind Guntur,74,&H00FFFFFF,&H00FFFFFF,&H00000000,&H90000000,-1,0,0,0,100,100,0,0,1,5,3,5,50,50,0,1
Style: Top,Hind Guntur,38,&H00FFFFFF,&H00FFFFFF,&H00000000,&H90000000,-1,0,0,0,100,100,0,0,3,10,0,8,40,40,150,1
Style: Cap,Hind Guntur,80,&H00FFFFFF,&H00FFFFFF,&H00000000,&HA0000000,-1,0,0,0,100,100,0,0,1,6,3,5,60,110,0,1
Style: Small,Hind Guntur,24,&H20FFFFFF,&H00FFFFFF,&H70000000,&H80000000,0,0,0,0,100,100,0,0,1,1.6,0,7,30,30,0,1
Style: End,Hind Guntur,64,&H00FFFFFF,&H00FFFFFF,&H00000000,&H80000000,-1,0,0,0,100,100,0,0,1,5,3,5,40,40,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;
    const ev = [], endAt = total - 2.4;
    const yC = Math.round(H * 0.47);                                    // the free middle (YouTube's buttons cover the lower ~40% and the right edge)
    // the hook: the title big in the middle for the first seconds, then small on top for the rest
    // the time of each chunk: on the voice's real spoken stretches (item._spans) when measured, else by letters
    const spans = (item._spans || []).filter(x => x[1] > x[0]);
    const times = []; let hookEnd = 2.6, skipTo = -1;
    if (voiceSec > 0 && spans.length) {
      // sentences of what was said, each with its chunks; when the number of spoken stretches is close to the number of
      // sentences, sentence k is laid on stretch k (the longer pauses), else all chunks on the speech time by letters
      const sentOf = []; let k = 0; chunks.forEach(c => { sentOf.push(k); if (/[.!?।]$/.test(c)) k++; });
      const nSent = (sentOf[sentOf.length - 1] || 0) + 1;
      let sp = spans.slice();
      // merge the shortest gaps until the stretches are no more than the sentences
      while (sp.length > nSent) { let bi = 0, bg = 1e9; for (let i = 0; i < sp.length - 1; i++) { const g = sp[i + 1][0] - sp[i][1]; if (g < bg) { bg = g; bi = i; } } sp.splice(bi, 2, [sp[bi][0], sp[bi + 1][1]]); }
      const onSpeech = (list, idx) => {   // lay the chunks list[] (indexes into chunks) over the stretches sp2 by letters
        const w = idx.map(i => weight(chunks[i])), W8 = w.reduce((a, b) => a + b, 0) || 1, tot = list.reduce((a, x) => a + (x[1] - x[0]), 0);
        let acc = 0; const at = f => { let left = f * tot; for (const x of list) { const L = x[1] - x[0]; if (left <= L) return x[0] + left; left -= L; } return list[list.length - 1][1]; };
        idx.forEach((i, j) => { times[i] = [at(acc / W8), at((acc + w[j]) / W8)]; acc += w[j]; }); };
      if (sp.length === nSent) { for (let s2 = 0; s2 < nSent; s2++) onSpeech([sp[s2]], chunks.map((c, i) => i).filter(i => sentOf[i] === s2)); }
      else onSpeech(sp, chunks.map((c, i) => i));
      // the first sentence is the title, read aloud: the big title stays exactly while it is said, and its words are not
      // shown a second time as captions
      const firstLast = sentOf.lastIndexOf(0);
      if (firstLast >= 0 && times[firstLast] && nSent > 1) { hookEnd = Math.min(8, v0 + times[firstLast][1]); skipTo = firstLast; }
    }
    let t = v0;
    chunks.forEach((c, i) => {
      let a, b;
      if (i <= skipTo) return;
      if (times[i]) { a = Math.max(v0 + times[i][0], hookEnd); b = v0 + times[i][1]; }
      else { const len = weight(c) / sum * span; a = Math.max(t, i === 0 ? 2.6 : 0); b = t + len; }
      // (2 Jan) the words are on the screen exactly while they are said; the title's big hook gives way to the first words
      if (b > a + 0.15 && a < endAt) ev.push(`Dialogue: 4,${ts(a)},${ts(Math.min(b, endAt))},Cap,,0,0,0,,{\\pos(${W / 2 - 25},${yC})\\fscx85\\fscy85\\t(0,110,\\fscx100\\fscy100)}${hl(c)}`);
      t = b;
    });
    ev.push(`Dialogue: 3,${ts(0)},${ts(hookEnd)},Hook,,0,0,0,,{\\pos(${W / 2},${yC})\\fscx70\\fscy70\\t(0,180,\\fscx100\\fscy100)\\fad(0,250)}${title}`);
    const cc = String(COLOR[item.cat] || "#E8336D");
    ev.push(`Dialogue: 2,${ts(hookEnd)},${ts(endAt)},Top,,0,0,0,,{\\fad(250,200)\\3c${bgr(cc)}\\4c${bgr(cc)}}${title.length > 44 ? title.slice(0, 42).replace(/\s+\S*$/, "") + "…" : title}`);
    const src = item.source && !/news\.google/i.test(item.source) ? (te ? "మూలం: " : "Source: ") + item.source : "";
    const segT = total / Math.max(1, credits.length);
    credits.forEach((c, i) => { const line = [c, i === 0 ? src : ""].filter(Boolean).join(" · "); if (line) ev.push(`Dialogue: 1,${ts(i * segT + 0.3)},${ts(Math.min(endAt, (i + 1) * segT))},Small,,0,0,0,,{\\pos(30,${Math.round(H * 0.17)})}${esc(line).slice(0, 80)}`); });
    if (!credits.length && src) ev.push(`Dialogue: 1,${ts(0.3)},${ts(endAt)},Small,,0,0,0,,{\\pos(30,${Math.round(H * 0.17)})}${esc(src).slice(0, 80)}`);
    // the end card: subscribe
    ev.push(`Dialogue: 2,${ts(endAt)},${ts(total)},Hook,,0,0,0,,{\\fad(200,0)\\an7\\pos(0,0)\\bord0\\shad0\\1c&H000000&\\1a&H60&\\p1}m 0 0 l ${W} 0 ${W} ${H} 0 ${H}{\\p0}`);
    ev.push(`Dialogue: 3,${ts(endAt)},${ts(total)},End,,0,0,0,,{\\pos(${W / 2},${yC - 50})\\fscx60\\fscy60\\t(0,200,\\fscx100\\fscy100)}${te ? "సబ్‌స్క్రైబ్ చేయండి" : "Subscribe"}`);
    if (item.brand) ev.push(`Dialogue: 3,${ts(endAt + 0.15)},${ts(total)},End,,0,0,0,,{\\pos(${W / 2},${yC + 50})\\fs44\\1c&H00E0FF&}${esc(item.brand)}`);
    fs.writeFileSync(assFile, head + ev.join("\n") + "\n");
    return total;
  }

  async function seconds(f) {
    try { return Number((await run(FFPROBE, ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", f], 20000)).trim()) || 0; } catch (e) { return 0; }
  }
  // 🎙 (2 Jan, the owner: "the anchor is still saying her first line while the news text has already gone by — the words on
  // the screen must come WITH the voice") the voice's real pauses are measured from the sound itself (ffmpeg silencedetect):
  // the spoken stretches [start, end] in seconds. The captions are then laid on the speech only, each sentence on its own
  // stretch when the counts agree — never guessed from the letters across the whole length.
  async function speechSpans(wav, dur) {
    try {
      const out = await new Promise(res => execFile(FFMPEG, ["-v", "info", "-i", wav, "-af", "silencedetect=noise=-32dB:d=0.28", "-f", "null", "-"], { timeout: 60000, maxBuffer: 8e6 }, (e, so, se) => res(String(se || ""))));
      const sil = []; let st = null;
      for (const m of out.matchAll(/silence_(start|end): (-?[\d.]+)/g)) { if (m[1] === "start") st = Math.max(0, Number(m[2])); else if (st != null) { sil.push([st, Number(m[2])]); st = null; } }
      if (st != null) sil.push([st, dur]);
      const spans = []; let t = 0;
      for (const [a, b] of sil) { if (a - t > 0.12) spans.push([t, a]); t = b; }
      if (dur - t > 0.12) spans.push([t, dur]);
      return spans;
    } catch (e) { return []; }
  }

  /** Makes the video for one Media post. */
  async function make(item) {
    const base = path.join(TMP, String(item.id));
    const pic = base + ".img", ass = base + ".ass", out = file(item.id), part = out + ".part.mp4";
    // (29 Dec) a news site's photo is theirs (and was once only a logo, or a dead body's hand): YouTube Shorts use free Pexels scenes instead
    let hasPic = !!item.img && !item.noPic && !/logo|placeholder|default[-_.]|favicon|sprite|icon[-_.]/i.test(item.img) && await picture(item.img, pic);
    // a site's logo or a tiny picture is no news photo (29 Dec: "ThePrint" logo filled a Short)
    if (hasPic) { try { const wh = (await run(FFPROBE, ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", pic], 20000)).trim().split(",").map(Number);
      if (!(wh[0] >= 480 && wh[1] >= 270 && wh[0] / wh[1] < 3.2)) hasPic = false; } catch (e) { } }
    if (item.layout === "short" && hasPic) item._noGeneric = true;     // with the story's own photo, no "any city / any people" fillers
    const wantScenes = item.layout === "short" ? (hasPic ? 5 : 6) : hasPic ? 2 : 3;   // (Shorts: a new picture every ~6 s, like the good reels)   // (Shorts: more free scenes, livelier)
    // (31 Dec) for a Short, the photos of the situation itself (this event, these people, this place) come FIRST; moving
    // clips only fill what is left
    let photos = [];
    if (Array.isArray(item.images) && item.images.length) {     // 📖 a painted story: its own scenes, in order (copied: the cleanup removes photos)
      photos = item.images.map((f, i) => { const c = base + ".st" + i + ".img"; try { fs.copyFileSync(f, c); return { id: "st" + i, file: c, credit: i === 0 ? "🤖 AI-made" : "" }; } catch (e) { return null; } }).filter(Boolean);
    } else if (item.layout === "short") { try { photos = await freePhotos(item, Math.max(0, wantScenes - 1), base); } catch (e) { photos = []; } }
    // a launch Short with its own photo: no stock clips either (stock cars/phones are old models)
    // (2 Jan, the principal's test: a Tollywood posters Short was 3/4 popcorn clips) film news with its own poster: stock "cinema"
    // clips are no part of that film — the poster (and photos naming its people) carry it
    const ownOnly = item.layout === "short" && hasPic && (item.cat === "movies" || /^(cars|tech)$/.test(item.cat) && /లాంచ్|విడుదల|కొత్త|రానున్న|త్వరలో|\b(launch|new|upcoming|unveil)\b/i.test(String(item.title || "")));
    const clips = item.images && item.images.length || ownOnly ? [] : await scenes(item, Math.max(item.layout === "short" ? 1 : 0, wantScenes - photos.length));
    if (!(item.layout === "short") && !(item.images && item.images.length)) { try { photos = await freePhotos(item, wantScenes - clips.length, base); } catch (e) { photos = []; } }
    // nothing free found at all: the paper's own picture after all (better than a plain colour)
    if (!hasPic && !clips.length && !photos.length && item.img && item.noPic) hasPic = await picture(item.img, pic);
    const MUSIC_FILE = musicFor(item);
    let voiceFile = "", voiceSec = 0;
    if (voice && voice.enabled) {
      try { voiceFile = (await voice.speak(item.title + ". " + item.body, "panda", "calm")).file; voiceSec = await seconds(voiceFile); } catch (e) { voiceFile = ""; }
    }
    // 🎙 (31 Dec) YouTube Shorts: a lively presenter's voice (Gemini speech) first
    if (!voiceFile && item.layout === "short" && gtts && gtts.ready()) {
      try {
        const say = (item.title + ". " + String(item.body || "")).replace(/\s+/g, " ").trim();
        const capG = item.story ? 1500 : 700;
        let t = ""; for (const part of say.split(/(?<=[.!?।])\s+/)) { if ((t + " " + part).length > capG) break; t = (t + " " + part).trim(); }
        t = t || say.slice(0, capG);
        const wav = base + ".voice.wav";
        await gtts.speak(t, wav, { voice: item.voice || "Puck", style: item.story ? "Tell this Telugu story aloud like a warm, expressive storyteller for families: gentle pauses, feeling in the voice, excitement at the turns. Read only the text:" : "" });
        if (fs.existsSync(wav)) { voiceFile = wav; voiceSec = await seconds(wav); item._said = t; item.voiceBy = "gemini"; }
      } catch (e) { lastError = "Gemini voice: " + e.message; }
    }
    // (26 Dec, the owner: Habit's own YouTube channels) without the Google voice, our own free Telugu voice reads it
    if (!voiceFile && freeVoice && freeVoice.ok()) {
      try {
        const say = (item.title + ". " + String(item.body || "")).replace(/\s+/g, " ").trim();
        const cap = item.layout === "short" ? 700 : 290;
        let t = ""; for (const part of say.split(/(?<=[.!?।])\s+/)) { if ((t + " " + part).length > cap) break; t = (t + " " + part).trim(); }
        const wav = base + ".voice.wav";
        item._said = t || say.slice(0, cap);
        await freeVoice.speak(t || say.slice(0, cap), "teacher", wav);
        if (fs.existsSync(wav)) { voiceFile = wav; voiceSec = await seconds(wav); item.voiceBy = "piper"; }
      } catch (e) { voiceFile = ""; }
    }
    item.reelVoice = !!voiceFile;
    if (voiceFile && voiceSec > 0) item._spans = await speechSpans(voiceFile, voiceSec);
    // scenes: [the picture] + clips; with none, a moving colour background
    await look.ready();
    let tone = look.grade(item.cat === "news" ? "news" : "story");
    const go = async (withPic, withClips) => {
      const sc = [...(withPic ? [{ kind: "pic", file: pic, credit: "" }] : []), ...photos.map(p => ({ kind: "pic", file: p.file, credit: p.credit })),
        ...withClips.map(c => ({ kind: "clip", file: c.file, credit: c.pb ? `🎥 ${c.user}` : c.user ? `🎥 ${c.user} · Pexels` : "🎥 Pexels" }))];
      // (31 Dec, the owner: "one picture doesn't match") better the story's own photo again, closer and moving another way,
      // than a picture of something else: the real photo fills the empty places, spread between the others
      if (item.layout === "short" && withPic && !item.images) { const want = item.story ? 0 : 5; let k = 2; while (sc.length < want) { sc.splice(Math.min(k, sc.length), 0, { kind: "pic", file: pic, credit: "" }); k += 2; } }
      const full = item.layout === "short" && sc.length > 0;
      const dur = full ? writeShortAss(item, ass, voiceSec, sc.map(x => x.credit)) : writeAss(item, ass, sc.length > 0, voiceSec, sc.map(x => x.credit));
      const assArg = `ass=${ass.replace(/[:\\']/g, m => "\\" + m)}:fontsdir=${FONTS.replace(/[:\\']/g, m => "\\" + m)}:shaping=complex`;
      const args = ["-y", "-v", "error"];
      const seg = dur / Math.max(1, sc.length);
      const lens = sc.map((x, i) => seg + (i < sc.length - 1 ? XF : 0));
      sc.forEach((x, i) => {
        if (x.kind === "pic") args.push("-f", "image2pipe", "-framerate", String(FPS), "-i", x.file);   // (28 Dec: a GIF news picture saved as .img failed with "Option framerate not found"; image2pipe reads jpg/png/webp/gif alike)
        else args.push("-stream_loop", "-1", "-t", lens[i].toFixed(2), "-i", x.file);
      });
      if (!sc.length) args.push("-f", "lavfi", "-i", `gradients=s=${W}x${H}:c0=0x0A4F50:c1=0x${String(COLOR[item.cat] || "#19A39A").slice(1)}:x0=0:y0=0:x1=${W}:y1=${H}:d=${dur.toFixed(2)}:speed=0.01:r=${FPS}`);
      args.push("-stream_loop", "-1", "-i", MUSIC_FILE);
      if (voiceFile) args.push("-i", voiceFile);
      const music = Math.max(1, sc.length), vo = music + 1;
      let fc = "";
      if (full) {
        // the whole 9:16 screen: each picture fills it and moves (zoom in / zoom out / pan, by turns), clips fill it too;
        // quick "slide" changes between scenes; a soft darkening behind the words in the middle
        const moves = [`z='min(zoom+0.0011,1.22)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'`, `z='if(eq(on,0),1.22,max(zoom-0.0011,1.0))':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'`,
          `z='1.18':x='(iw-iw/zoom)*on/LEN':y='ih/2-(ih/zoom/2)'`, `z='min(zoom+0.0009,1.2)':x='iw/2-(iw/zoom/2)':y='(ih-ih/zoom)*on/LEN'`];
        sc.forEach((x, i) => {
          const n = Math.ceil(lens[i] * FPS);
          fc += x.kind === "pic"
            ? `[${i}:v]scale=${W * 2}:${H * 2}:force_original_aspect_ratio=increase,crop=${W * 2}:${H * 2},zoompan=${moves[i % moves.length].replace(/LEN/g, n)}:d=${n}:s=${W}x${H}:fps=${FPS},setsar=1,format=yuv420p,settb=AVTB,setpts=PTS-STARTPTS[s${i}];`
            : `[${i}:v]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},fps=${FPS},setsar=1,format=yuv420p,trim=duration=${lens[i].toFixed(2)},settb=AVTB,setpts=PTS-STARTPTS[s${i}];`;
        });
        const tr = item.story ? ["hblur", "zoomin", "smoothleft", "radial", "hblur", "smoothup", "circleopen"] : ["slideleft", "smoothup", "circleopen", "slideright", "fade"];   // stories: fast "whip" changes
        let last = "s0";
        for (let i = 1; i < sc.length; i++) { fc += `[${last}][s${i}]xfade=transition=${tr[(i - 1) % tr.length]}:duration=${XF}:offset=${(i * seg).toFixed(2)}[x${i}];`; last = "x" + i; }
        fc += `[${last}]eq=brightness=-0.06:saturation=1.12,vignette=PI/5${tone ? "," + tone : ""}[v1];[v1]${assArg},format=yuv420p[v];`;
      } else if (sc.length) {
        // each scene as a 16:9 band (the picture slowly zooms; clips play), softly fading into the next
        sc.forEach((x, i) => {
          fc += x.kind === "pic"
            ? `[${i}:v]scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,zoompan=z='min(zoom+${i % 2 ? "0.0012" : "0.0008"},1.25)':d=${Math.ceil(lens[i] * FPS)}:x='${i % 3 === 2 ? "(iw-iw/zoom)*on/" + Math.ceil(lens[i] * FPS) : "iw/2-(iw/zoom/2)"}':y='ih/2-(ih/zoom/2)':s=${W}x404:fps=${FPS},setsar=1,format=yuv420p,settb=AVTB,setpts=PTS-STARTPTS[s${i}];`
            : `[${i}:v]scale=${W}:404:force_original_aspect_ratio=increase,crop=${W}:404,fps=${FPS},setsar=1,format=yuv420p,trim=duration=${lens[i].toFixed(2)},settb=AVTB,setpts=PTS-STARTPTS[s${i}];`;
        });
        let last = "s0";
        for (let i = 1; i < sc.length; i++) { fc += `[${last}][s${i}]xfade=transition=fade:duration=${XF}:offset=${(i * seg).toFixed(2)}[x${i}];`; last = "x" + i; }
        // the same scenes, blurred, fill the screen behind the band
        fc += `[${last}]split[b1][b2];[b1]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},boxblur=22:2,eq=brightness=-0.2:saturation=1.15,format=yuv420p[bg];` +
          `[bg][b2]overlay=0:${item.layout === "short" ? 90 : 150}:shortest=1${tone ? "," + tone : ""}[v1];[v1]${assArg},format=yuv420p[v];`;      // (the grade before the words, so the text stays clean)
      } else fc = `[0:v]format=yuv420p,${assArg},format=yuv420p[v];`;
      fc += voiceFile
        ? `[${music}:a]atrim=0:${dur.toFixed(2)},volume=0.22,afade=t=in:d=1,afade=t=out:st=${(dur - 2).toFixed(2)}:d=2[m];[${vo}:a]adelay=delays=900:all=1,volume=1.8[vo];[m][vo]amix=inputs=2:duration=first:dropout_transition=0[a]`
        : `[${music}:a]atrim=0:${dur.toFixed(2)},volume=0.7,afade=t=in:d=1,afade=t=out:st=${(dur - 2).toFixed(2)}:d=2[a]`;
      args.push("-filter_complex", fc, "-map", "[v]", "-map", "[a]", "-t", dur.toFixed(2), "-r", String(FPS),
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "25", "-pix_fmt", "yuv420p", "-profile:v", "main",
        "-c:a", "aac", "-b:a", "96k", "-ac", "2", "-movflags", "+faststart", part);
      if (process.env.REELS_DEBUG) console.log("ffmpeg " + args.map(a => /[ ;\[\]()=,:]/.test(a) ? JSON.stringify(a) : a).join(" "));
      await run("nice", ["-n", "10", FFMPEG, ...args], 6 * 60e3);
    };
    try {
      try {
        try { await go(hasPic, clips); }
        catch (e0) {
          if (!tone || !e0.stderr) throw e0;      // (only an ffmpeg problem; anything else goes on as before)
          console.error("Reels: the colour grade didn't work, making it without:", String(e0.stderr || e0.message).slice(-200));
          look.failed(); tone = ""; await go(hasPic, clips);
        }
      } catch (e) {
        if (!hasPic && !clips.length && !photos.length) throw e;
        console.error("Reels: scenes didn't work, trying simpler:", String(e.stderr || e.message).slice(-200));
        try { await go(hasPic, []); }                    // without the clips
        catch (e2) { if (!hasPic && !photos.length) throw e2; hasPic = false; photos = []; await go(false, []); }   // a picture ffmpeg can't read: the colour background instead
      }
      if (await seconds(part) < 5) throw new Error("video too short");
      fs.renameSync(part, out);
      return true;
    } finally {
      for (const f of [pic, ass, part, base + ".voice.wav", ...photos.map(p => p.file), base + ".ph0.img", base + ".ph1.img", base + ".ph2.img", base + ".ph3.img"]) { try { fs.unlinkSync(f); } catch (e) { } }
    }
  }

  // ---------- making them in the background ----------
  async function tick() {
    if (busy) return;
    if (st.day !== today()) { st.day = today(); st.made = 0; st.tries = {}; saveSt(); }
    if (st.made >= DAILY || !(await available())) return;
    const since = Date.now() - 2 * 86400e3;
    // (a post with a source page waits until its picture was looked for)
    // (YouTube posts are videos already)
    const next = media.allItems().filter(i => !i.hidden && !i.yt && !i.video && CATS.includes(i.cat) && i.at > since && (i.img !== undefined || !i.url) && !i.reel && (st.tries[i.id] || 0) < 2 && !has(i.id))
      .sort((a, b) => b.at - a.at)[0];
    if (!next) return;
    busy = true; st.tries[next.id] = (st.tries[next.id] || 0) + 1; saveSt();
    const t0 = Date.now();
    try {
      await make(next);
      next.reel = true; media.changed(); st.made++; saveSt(); lastError = "";
      console.log(`Reels: video for post ${next.id} made in ${Math.round((Date.now() - t0) / 1000)} s`);
    } catch (e) { lastError = String(e.stderr || e.message || e).slice(-300); console.error("Reels error:", lastError); }
    busy = false;
  }
  available().catch(() => { });
  setTimeout(tick, 90_000).unref();
  setInterval(tick, 4 * 60_000).unref();

  // old videos and the ones whose post was removed are deleted
  setInterval(() => {
    const live = new Set(media.allItems().filter(i => !i.hidden).map(i => String(i.id)));
    for (const f of fs.readdirSync(DIR)) {
      if (!/^\d+\.mp4$/.test(f)) continue;
      const p = path.join(DIR, f);
      // (27 Dec) the YouTube channels' own test videos (ids from 900000000) stay 3 days so the owner can watch them
      const own = Number(f.replace(".mp4", "")) >= 900000000;
      try { const age = Date.now() - fs.statSync(p).mtimeMs; if (own ? age > 3 * 86400e3 : (!live.has(f.replace(".mp4", "")) || age > KEEP_MS)) fs.unlinkSync(p); } catch (e) { }
    }
    for (const i of media.allItems()) if (i.reel && !has(i.id)) { i.reel = false; media.changed(); }
    for (const f of fs.readdirSync(CLIPS)) { const p = path.join(CLIPS, f); try { if (Date.now() - fs.statSync(p).mtimeMs > KEEP_MS) fs.unlinkSync(p); } catch (e) { } }
  }, 6 * 3600e3).unref();

  /** GET /media/reel/<id>.mp4 (with Range support, for players and downloads). */
  function handle(req, res, url) {
    const m = url.pathname.match(/^\/media\/reel\/(\d+)\.mp4$/);
    if (!m || (req.method !== "GET" && req.method !== "HEAD")) return false;
    const f = file(m[1]);
    let s; try { s = fs.statSync(f); } catch (e) { res.writeHead(404); res.end(); return true; }
    const size = s.size, head = { "Content-Type": "video/mp4", "Cache-Control": "public, max-age=86400", "Accept-Ranges": "bytes",
      "Content-Disposition": `inline; filename="Habit-news-${m[1]}.mp4"` };
    const r = String(req.headers.range || "").match(/^bytes=(\d*)-(\d*)$/);
    if (r && (r[1] || r[2])) {
      const start = r[1] ? Number(r[1]) : Math.max(0, size - Number(r[2]));
      const end = r[1] && r[2] ? Math.min(Number(r[2]), size - 1) : size - 1;
      if (start >= size || start > end) { res.writeHead(416, { "Content-Range": `bytes */${size}` }); res.end(); return true; }
      res.writeHead(206, Object.assign(head, { "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": end - start + 1 }));
      if (req.method === "HEAD") { res.end(); return true; }
      fs.createReadStream(f, { start, end }).pipe(res); return true;
    }
    res.writeHead(200, Object.assign(head, { "Content-Length": size }));
    if (req.method === "HEAD") { res.end(); return true; }
    fs.createReadStream(f).pipe(res); return true;
  }

  function stats() { return { on: ok === true, today: st.day === today() ? st.made : 0, daily: DAILY, voice: !!(voice && voice.enabled) || !!(freeVoice && freeVoice.ok()), voiceGemini: gtts ? gtts.status() : null, scenes: (PEXELS() ? "pexels + " : PIXABAY() ? "pixabay videos + " : "") + "free photos (Openverse, Wikimedia Commons)", lastError }; }

  // 🎬 for the explainer maker: one real, free photo for a search (Wikimedia Commons first, then Openverse), whose title
  // names the search words; the same photo is not used twice in one video
  const usedPh = new Map();
  async function photoFor(q, base, opt = {}) {
    q = String(q || "").trim(); if (q.length < 3) return "";
    const words = q.toLowerCase().split(/\s+/).filter(w => w.length >= 4);
    const lists = [];
    // (2 Jan, the Vizag reel: "Simhachalam temple" brought a Chinese temple wall, "Dolphin's Nose Visakhapatnam" a waterfall
    // hill — any ONE word was enough, so "temple" or "Visakhapatnam" alone matched) when the search names a place or a thing
    // (a capitalised word that is not the subject added by the explainer), the photo's title must carry THAT name
    const GENERIC = /^(the|and|with|from|india|indian|andhra|pradesh|telangana|visakhapatnam|vizag|city|beach|temple|road|museum|park|hill|river|lake|district|village|state|new)$/i;
    const proper = q.split(/\s+/).map(w => w.replace(/['’]s$/i, "").replace(/[^A-Za-z]/g, "")).filter(w => w.length >= 4 && /^[A-Z]/.test(w) && !GENERIC.test(w)).map(w => w.toLowerCase());
    // (2 Jan, the lightning reel: "village farmers India" brought the "Farmers Arms, Wallasey Village" pub in England, "concrete
    // house rain" an English gothic house) a search that says INDIA wants an Indian photo: an archive photo (Commons /
    // Openverse, whose titles name their place) must name India or an Indian state or big city; a stock photo is of
    // everyday life and is not asked this
    const INDIA = /\b(india|indian|andhra|telangana|visakhapatnam|vizag|hyderabad|vijayawada|tirupati|guntur|kerala|tamil|chennai|karnataka|bengaluru|bangalore|mumbai|maharashtra|delhi|kolkata|bengal|odisha|orissa|gujarat|rajasthan|punjab|bihar|uttar|madhya|assam|goa|kashmir|himachal|uttarakhand|jharkhand|chhattisgarh|haryana|mysore|pune|godavari|krishna|telugu|hindu|bharat)\b/;
    const wantsIndia = /\b(india|indian|andhra|telangana|visakhapatnam|vizag)\b/i.test(q);
    const named = x => { const t = String(x.title || "").toLowerCase().replace(/[^a-z0-9 ]/g, " ");
      if (proper.length && !proper.some(w => t.includes(w))) return false;
      if (wantsIndia && !x.stock && !INDIA.test(t)) return false;
      // (2 Jan) a space / defence / laboratory photo for a search that is not about that field is another story's picture
      if (!x.stock && /\b(nasa|isro|drdo|rocket|missile|satellite|spacecraft|astronaut|army|navy|military|warship|weapon|laboratory|powerhouse|arrester)\b/.test(t) && !/\b(nasa|isro|drdo|rocket|missile|satellite|space|astronaut|army|navy|military|defen[cs]e|lab|laboratory|power|arrester)\b/i.test(q + " " + (opt.topic || ""))) return false;
      // (2 Jan, Habit's heat reel: 4 of 8 scenes bare with the stock key set) the stock sites search by meaning and their
      // photo words ("man wiping sweat") seldom repeat the search's words: their top photos for an everyday idea are kept
      // (2 Jan, the heat reel: "buttermilk glass" brought a burning light BULB of glass, "cotton clothes" baby shoes) one
      // word of a two-word search is not enough: at least two of its words must be in the title (the subject's photo is better)
      // (2 Jan, the dengue reel: "government hospital India" brought the German Reichstag — "government" and "India"
      // matched) place and filler words don't count: two of the search's OWN words must be in the photo's words
      const own = words.filter(w => !/^(the|and|with|from|india|indian|andhra|pradesh|telangana|visakhapatnam|vizag|state|district|new)$/.test(w.replace(/[^a-z]/g, "")) && !/^(keep|always|every|your|their|when|with|from|into|onto|make|take|give|close|open|empty|drink|avoid|wear|call|after|before|during)$/.test(w));
      const hit = own.filter(w => t.includes(w.replace(/[^a-z0-9]/g, ""))).length;
      return !own.length || (opt.all ? hit === own.length : hit >= (opt.loose ? 1 : Math.min(2, own.length))); };
    // (2 Jan, the re-runs: every photo that matched was "used in the last hour", so nothing was shown AND the stock sites were
    // never asked — they are asked while no UNUSED matching photo is in hand)
    const fresh = () => lists.filter(x => named(x) && (opt.reuse || !usedPh.has(x.url)));
    // (2 Jan, the kids-phone reel: Commons gave 1997 Japanese phones and a 1918 family lunch for everyday ideas) a search with
    // no place or name is asked of the stock sites FIRST — their photos are of today's everyday life; Commons for the rest
    let askedPx = false, askedPb = false;
    const askPexels = async () => { if (!PEXELS() || askedPx || ((global.__hostRest || {})["images.pexels.com"] || 0) > Date.now()) return; askedPx = true; try { const r = await fetch(PEXELS_API + "/v1/search?per_page=12&orientation=landscape&query=" + encodeURIComponent(q.slice(0, 80)), { headers: { authorization: PEXELS() }, signal: AbortSignal.timeout(12000) }); const j = await r.json().catch(() => ({}));
      // (2 Jan) the stock key is set but scenes stayed bare: say once an hour what the stock site answered
      if ((!r.ok || !(j.photos || []).length) && Date.now() - (global.__pxSaid || 0) > 3600e3) { global.__pxSaid = Date.now(); console.error("Reels: Pexels gave " + (r.ok ? "no photos" : "HTTP " + r.status) + " for “" + q.slice(0, 40) + "”"); }
      for (const p of (j.photos || [])) lists.push({ stock: true, id: "px" + p.id, url: (p.src || {}).large2x || (p.src || {}).large, title: String(p.alt || "") + " " + String(p.url || "").replace(/.*\/photo\//, "").replace(/-\d+\/?$/, "").replace(/-/g, " ") }); } catch (e) { } };
    const resting = h => ((global.__hostRest || {})[h] || 0) > Date.now();
    const askPixabay = async () => { if (!PIXABAY() || askedPb || resting("pixabay.com")) return; askedPb = true; try { const r = await fetch(`https://pixabay.com/api/?key=${encodeURIComponent(PIXABAY())}&q=${encodeURIComponent(q.slice(0, 90))}&per_page=12&safesearch=true&image_type=photo&orientation=horizontal`, { signal: AbortSignal.timeout(12000) }); const j = await r.json().catch(() => ({}));
      if ((!r.ok || !(j.hits || []).length) && Date.now() - (global.__pbSaid || 0) > 3600e3) { global.__pbSaid = Date.now(); console.error("Reels: Pixabay gave " + (r.ok ? "no photos" : "HTTP " + r.status) + " for “" + q.slice(0, 40) + "”"); }
      for (const h of (j.hits || [])) lists.push({ stock: true, id: "pb" + h.id, url: h.webformatURL ? String(h.webformatURL).replace(/_640(\.\w+)$/, "_960$1") : h.largeImageURL, title: String(h.tags || "") }); } catch (e) { } };
 const stockFirst = async () => { await askPixabay(); if (!fresh().length) await askPexels(); };
    const everyday = !proper.length && (PIXABAY() || PEXELS());
    try { if (!everyday) lists.push(...(await commons(q))); } catch (e) { }
    if (everyday) { await stockFirst(); if (!fresh().length) { try { lists.push(...(await commons(q))); } catch (e) { } } }
    // (1 Jan) Commons needs EVERY word of a search in a file: a long search ("rushikonda beach water sports Visakhapatnam")
    // often finds none — it is shortened to its first 3, then 2 words before giving up
    for (const n of [3, 2]) { if (fresh().length) break; const qq = q.split(/\s+/).slice(0, n).join(" "); if (qq !== q && qq.length >= 4) { try { lists.push(...(await commons(qq))); } catch (e) { } } }
    // (1 Jan) Openverse is asked too when Commons has fewer than 2 photos whose title NAMES the search (not just any 2)
    if (fresh().length < 2) { try { lists.push(...(await openverse(q, false))); } catch (e) { } }
    // (2 Jan, the hand-written cyber reel: Commons and Openverse have almost no photos of ideas like "OTP message" or
    // "drinking water bottle" — half the scenes were a bare screen) free stock photos (Pexels, then Pixabay) when a key is
    // set: their photos are of everyday things, and each carries the words that describe it
    if (!fresh().length) await askPexels();
    if (!fresh().length) await askPixabay();
    const now = Date.now(); for (const [k, t] of usedPh) if (now - t > 3600e3) usedPh.delete(k);
    // (2 Jan) the first 8 matches were tried even when all were used ones — the fresh stock photos after them never came:
    // the unused ones go first (the subject pool may repeat a photo of an earlier video: better than an empty screen)
    const order = [...lists.filter(x => named(x) && !usedPh.has(x.url)), ...(opt.reuse ? lists.filter(x => named(x) && usedPh.has(x.url)) : [])];
    const ps = global.__phStat = global.__phStat || {};
    for (const x of order.slice(0, 8)) {
      const out = base + ".img";
      if (await picture(x.url, out)) { usedPh.set(x.url, now); (global.__phTitle = global.__phTitle || new Map()).set(out, { q, title: String(x.title || "").replace(/\s+/g, " ").slice(0, 80) }); if (global.__phTitle.size > 500) global.__phTitle.delete(global.__phTitle.keys().next().value); const k = String(x.id || "").startsWith("px") ? "pexels" : String(x.id || "").startsWith("pb") ? "pixabay" : /openverse/i.test(String(x.url)) || x.ov ? "openverse" : "commons/other"; ps[k] = (ps[k] || 0) + 1; return out; }
      ps.failedDownload = (ps.failedDownload || 0) + 1;
    }
    // (2 Jan: every Pixabay download was refused "429", and Commons was never asked because stock photos were "in hand") the
    // stock photos all failed: Commons and Openverse are asked now, once
    if (everyday && !opt._second) { const more = []; try { more.push(...(await commons(q))); } catch (e) { } try { if (more.filter(named).length < 2) more.push(...(await openverse(q, false))); } catch (e) { }
      for (const x of more.filter(x => named(x) && (opt.reuse || !usedPh.has(x.url))).slice(0, 6)) { const out = base + ".img"; if (await picture(x.url, out)) { usedPh.set(x.url, now); (global.__phTitle = global.__phTitle || new Map()).set(out, { q, title: String(x.title || "").replace(/\s+/g, " ").slice(0, 80) }); ps["commons/other"] = (ps["commons/other"] || 0) + 1; return out; } } }
    ps.none = (ps.none || 0) + 1;
    return "";
  }
  return { handle, stats, has, make, tick, file, photoFor, gtts, musicFile: cat => musicFor({ cat }) };
};
