// 🎬 Explainer videos (31 Dec, the owner sent an example: a Telugu explainer where EVERY sentence has its own picture —
// the real photo of the person or place named, a map with the route drawn dot by dot, a number that counts up, chapter
// cards "01 / 02 / 03", two or three photos side by side, a calendar for a date — and a short key phrase on screen in an
// orange box, all in one branded look. "Why can't Habit make this?")
// The way it is made (the same way a careful editor works, now Habit's own method):
//   1. the brain writes the SCRIPT as scenes — for each sentence: what is said, the 1-3 key words for the screen, and
//      WHICH KIND of picture explains it best (photo / split / counter / chapter / map / calendar / statement);
//   2. code finds the real photos (by the names), draws the maps, counters, chapters and calendars itself;
//   3. one voice reads the script, each scene lasts as long as its words;
//   4. the scenes are joined with quick moves, music under the voice.
const fs = require("fs"), path = require("path");
const { execFile } = require("child_process");
module.exports = function makeExplainer({ DATA_DIR, learn, reels, freeVoice = null }) {
  const DIR = path.join(DATA_DIR, "explainer"); try { fs.mkdirSync(DIR, { recursive: true }); } catch (e) { }
  const FONTS = path.join(__dirname, "fonts"), FFMPEG = "ffmpeg", FPS = 30;
  const run = (cmd, args, ms = 600000) => new Promise((res, rej) => execFile(cmd, args, { timeout: ms, maxBuffer: 1 << 26 }, (e, out, err) => e ? rej(new Error(String(err || e.message).slice(-400))) : res(String(out))));
  const KINDS = ["photo", "split", "counter", "chapter", "map", "calendar", "statement", "compare"];
  const SYS = `You write the SCRIPT of a Telugu explainer video, scene by scene, like the best Telugu explainer channels: a hook question first, then the story in chapters, numbers that matter, and a clear ending. Use ONLY the facts given (never invent a number, date or name). Spoken Telugu, simple and lively; each "say" is 1-2 short sentences (8-30 words).
For EVERY scene choose the picture that explains that sentence best:
- "photo": a real photo of the person / place / thing named — give "q": 2-4 English words to search it (the name itself, e.g. "Jordan Aqaba port");
- "split": two or three things compared or listed — "qs": 2-3 English searches;
- "counter": a number that matters — "n" (digits only), "unit" (Telugu, e.g. "కి.మీ.", "శాతం", "కోట్ల రూపాయలు"), "q" for a photo beside it;
- "chapter": the start of a part — "no" (1, 2, 3…), "title" (Telugu, 1-3 words), "q";
- "map": a route or places in order — "places": [{"en": "English name", "te": "Telugu name"}…] (2-6);
- "calendar": a date or month — "date" (Telugu, e.g. "ఫిబ్రవరి 2018"), "q";
- "statement": a strong line or a question with no picture of its own — "q" for a background photo;
- "compare": a BEFORE / AFTER (or this vs that) — "qs": [before search, after search], "a": Telugu word for the left (e.g. "ముందు"), "b": for the right (e.g. "తర్వాత").
"label": the 1-3 Telugu words for the screen (the key words of that sentence, like "ఒకే దారి!", "మూడు చోట్ల ఎందుకు?", "1,700 కి.మీ."), never a whole sentence.
"key": the 1-2 words OF THE "say" itself to light up in the subtitle (copied exactly from "say").
"en": the same sentence in short plain English (at most 12 words) — a small second subtitle line.
"sound" (optional): 1-4 English words for the real sound under that scene, only where it helps the feeling (e.g. "heavy rain", "auto engine", "water splash", "sea waves", "crowd", "wind", "whoosh", "clock ticking", "heartbeat", "birds"); leave it out for plain talk.
When the video is a LIST of steps / ways / reasons / tips, give each of those scenes "step": {"no": 1, "of": total, "title": "2-4 word name of the step", "tag": "a tiny 'from → to' or key phrase, e.g. 'పొడి → వాన'"} — the screen shows a step tracker and the last screen ticks them all.
"subject": the video's main place or thing in 1-3 plain ENGLISH words, the way a photo site would name it (e.g. "Visakhapatnam", "Jordan", "monsoon flood") — every photo search carries it.
Every scene must say something a viewer can USE or CHECK: what exactly to do (e.g. "no phone at the dinner table", "drink water before you feel thirsty"), or a name, number, time, place or helpline (108 ambulance, 100 / 112 police, 1930 cyber crime, 14416 Tele-MANAS) where it fits — never an empty line like "be careful" or "it is special". A number or a year goes in ONLY when the facts give it FOR THIS TOPIC: never tie in unrelated history, people or years from the facts (a tip about children's phones has no "park opened in 1968"). In a list video each step is ONE scene with its own concrete fact (what to do, where, when), and the "q" of a step names the real thing a photographer would photograph ("buttermilk glass", "RK Beach Visakhapatnam"), never an idea ("safety", "trip").
Health: give only the standard advice of India's health authorities (prevention, hygiene, when to see a doctor, helplines 108 / 104); never tell people to take a vaccine, medicine, tablet or dose unless the topic itself is about it and the facts say it is approved and given in India.
No brand, company or product names (phones, apps, shops) unless the topic itself names one — a video of advice never advertises.
The viewers are Telugu people in India: use facts about India / Andhra Pradesh / Telangana; leave out another country's numbers unless the video is about that country.
The last scene asks the viewer to share it with family or to follow (the channel's call).
About the number of scenes asked (a reel is short: no extra filler scenes). Answer JSON only: {"title": "Telugu title", "subject": "English", "scenes": [{"say": "", "label": "", "visual": {"type": "", …}}]}`;

  // a script is THIN when it is short or every scene is the plain "statement" with no photo search (1 Jan: a weak backup
  // brain answered with 7 bare statements — a blue screen for the whole video)
  let thinMin = 10;
  // (2 Jan, the dengue reel: "5 precautions" came with no steps at all — a talk about the CDC) a list topic needs its steps
  let listK = 0;
  const ORDW = /^\s*(first|second|third|fourth|fifth|sixth|seventh|మొదట|ఒకటో|రెండ|మూడ|నాలుగ|నాల్గ|ఐద|ఆర[ోవ]|ఏడ|\d+[.)])/i;
  const fewSteps = j => listK > 0 && j.scenes.filter(s => s && (s.step || ORDW.test(String(s.label || "")) || ORDW.test(String(s.say || "")))).length < listK - 1;
  // (2 Jan, Habit's own dengue reel: the "5 precautions" were "4 strains", "DENV-3", "symptoms like COVID" — facts, not things
  // to DO) a tips / precautions / ways list needs steps a viewer can do: each says what to do ("…ండి", "do / avoid / use …")
  let howTo = false;
  const IMPER = /(ండి|ండీ|కండి|వద్దు|కూడదు|చేయాలి|వాడాలి|ఉంచాలి|తాగాలి|తినాలి|పెట్టాలి)[.!,\s]|(ండి|వద్దు|కూడదు|ాలి)$|\b(do|don't|avoid|use|keep|wear|drink|eat|call|check|wash|cover|empty|put|get|go|see|visit|take|stop|turn|share|never|always)\b/i;
  const notDoable = j => howTo && j.scenes.filter(s => s && (s.step || ORDW.test(String(s.say || ""))) && (IMPER.test(String(s.say || "").trim()) || IMPER.test(String(s.en || "")))).length < listK - 1;
  // (2 Jan, Habit's kids-phone reel became an iPhone advert — "trade-in", "upgrade program", "3 billion iPhones sold" — from the
  // iPhone Wikipedia page) a name the topic does not have, running through 3 or more scenes, has taken the video over
  let takeover = "";
  const tookOver = j => { if (!Array.isArray(j.scenes)) return false; const cnt = new Map();
    for (const sc of j.scenes) { const seen = new Set(); for (const m of String(sc.en || "").matchAll(/(?<!^|[.!?:]\s)\b([A-Z][a-zA-Z]{2,}|i[A-Z][a-z]+)\b/g)) { const w = m[1].replace(/(?<=[a-z]{3})s$/, ""); if (/^(India|Indian|Telugu|Andhra|Pradesh|Telangana|WHO|Government|Habit|Share|Follow|One|Two|Three|Four|Five|Tip|Step)$/.test(w)) continue; if (!seen.has(w)) { seen.add(w); cnt.set(w, (cnt.get(w) || 0) + 1); } } }
    const top = [...cnt.entries()].filter(([w, n]) => n >= 3 && !String(j._topic || "").toLowerCase().includes(w.toLowerCase())).sort((a, b) => b[1] - a[1])[0];
    takeover = top ? top[0] : ""; return !!top; };
  const thin = j => !j || !Array.isArray(j.scenes) || j.scenes.length < thinMin || fewSteps(j) || notDoable(j) || tookOver(j) || j.scenes.every(s => !s || !s.visual || (s.visual.type === "statement" && !s.visual.q));
  async function plan(topic, facts = "", n = 18) {
    let j = null, by = ""; thinMin = Math.min(10, Math.max(6, n - 3)); listK = (String(topic).match(/(\d{1,2})\s*(?:\S*\s*)?(ప్రదేశా|జాగ్రత్త|చిట్కా|మార్గా|కారణా|విషయా|స్టెప్|సూత్రా|tips?|ways?|places?|steps?|reasons?|things?)/i) || [])[1] | 0; howTo = /జాగ్రత్త|చిట్కా|మార్గా|సూత్రా|ఎలా|tips?|ways?|steps?|how to|precaution/i.test(String(topic));
    for (let t = 0; t < 2 && thin(j); t++) {
      const out = await learn.callClaude({ patient: true, search: false, maxTokens: 6000, system: SYS,
        messages: [{ role: "user", content: "TOPIC: " + topic + "\n\nFACTS (the only facts to use):\n" + String(facts || topic).slice(0, 9000) + "\n\nAbout " + n + " scenes." + (listK ? "\n\nThis is a LIST of " + listK + " items: give exactly " + listK + " scenes with \"step\" (no 1 to " + listK + "), each one item of the TOPIC itself; the facts only support them." + (howTo ? " Each step is an ACTION the viewer can do today, said as advice (\"…చేయండి\", \"…వాడండి\", \"…వద్దు\") — never a fact about the subject (types, history, names of diseases)." : "") : "") + (t && takeover ? "\n\nThe last script was about " + takeover + " — the topic is not about it: no brand, company or product names, no advertising; stay on the topic itself." : "") + (t ? "\n\nThe last script was too thin or missed the list: give " + n + " scenes, EVERY scene with its picture kind and English searches" + (listK ? ", and the " + listK + " steps of the topic" : "") + "." : "") }] });
      const tx = String(out.text || ""); let k = null; try { k = JSON.parse(tx.slice(tx.indexOf("{"), tx.lastIndexOf("}") + 1)); } catch (e) { } if (k) k._topic = topic;
      if (k && Array.isArray(k.scenes) && (!j || k.scenes.length > j.scenes.length || thin(j))) { j = k; by = out.model || out.by || ""; }
      if (thin(k)) console.error("Explainer: a thin script came (" + (k && k.scenes ? k.scenes.length : 0) + " scenes, by " + (out.model || "?") + ")" + (t ? "" : "; asked again"));
    }
    if (!j || !Array.isArray(j.scenes) || j.scenes.length < 4) throw new Error("the script didn't come");
    j._by = by;
    j.subject = String(j.subject || "").replace(/[^A-Za-z0-9 .'-]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40);
    // (2 Jan, Habit's heat reel: 3-sentence lines ran past the screen and made a 101 s reel) a line keeps its first two
    // sentences, about 200 letters at most
    const two = x => { const p = String(x).match(/(?:[^.!?।]|\.(?=\d))+[.!?।]+/g) || [String(x)]; let o = p.slice(0, 2).join("").trim() || String(x); if (o.length > 220) o = (p[0] || o).trim(); return o.slice(0, 240); };
    j.scenes = j.scenes.filter(s => s && s.say).map(s => ({ say: two(s.say), label: String(s.label || "").slice(0, 40), key: String(s.key || "").slice(0, 30), en: String(s.en || "").slice(0, 90), sound: String(s.sound || "").slice(0, 40),
        step: s.step && Number(s.step.no) ? { no: Number(s.step.no), of: Number(s.step.of) || 0, title: String(s.step.title || "").slice(0, 30), tag: String(s.step.tag || "").slice(0, 30) } : null, visual: Object.assign({ type: "statement" }, s.visual || {}) }))
      .map(s => (KINDS.includes(s.visual.type) ? s : Object.assign(s, { visual: Object.assign(s.visual, { type: "statement" }) })));
    // code repairs what a weaker brain left out: (1) a scene with no photo search searches its own English line's main
    // words (with the subject); (2) a list video whose scenes say "first / second / మొదటి / రెండో…" gets its step tracker
    const STOP = new Set("the a an and or of to in on for with is are be this that it its your you we our their they them from at by as do not can will should must very more most first second third fourth fifth sixth seventh eighth ninth tenth tip step way reason also".split(" "));
    for (const sc of j.scenes) { const v = sc.visual;
      // (1 Jan, the beaches test: 11 of 16 scenes without a photo) a search written in Telugu letters finds nothing on the
      // photo sites: it is replaced by the scene's English words, like a missing one
      const TE = /[\u0C00-\u0C7F]/; if (v.q && TE.test(v.q)) delete v.q; if (Array.isArray(v.qs)) v.qs = v.qs.filter(x => x && !TE.test(x));
      if (!v.q && !["split", "compare", "map", "counter"].includes(v.type)) { const w = String(sc.en || "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter(x => x.length > 2 && !STOP.has(x)).slice(0, 3).join(" ");
        if (w || j.subject) v.q = (w + " " + (j.subject || "")).trim(); } }
    // (1 Jan, test 3: "ఆరోగ్య" (health) was read as "sixth") an ordinal counts only at the START of the label, the line or the English
    const ORD = [/^\s*(first|మొదట|ఒకటో|1[.)])/i, /^\s*(second|రెండ[ోవ]|2[.)])/i, /^\s*(third|మూడ[ోవ]|3[.)])/i, /^\s*(fourth|నాల్గ[ోవ]|నాలుగ[ోవ]|4[.)])/i, /^\s*(fifth|ఐద[ోవ]|5[.)])/i, /^\s*(sixth|ఆర[ోవ]\s|6[.)])/i, /^\s*(seventh|ఏడ[ోవ]|7[.)])/i, /^\s*(eighth|ఎనిమిద[ోవ]|8[.)])/i, /^\s*(ninth|తొమ్మిద[ోవ]|9[.)])/i, /^\s*(tenth|పద[ోవ]\s|10[.)])/i];
    if (!j.scenes.some(x => x.step)) {
      const hits = j.scenes.map(x => { const heads = [x.label, x.say, x.en].map(h => String(h || "")); return ORD.findIndex(re => heads.some(h => re.test(h))); });
      const found = [...new Set(hits.filter(k => k >= 0))];
      if (found.length >= 3 && found.includes(0) && found.includes(1)) { const of = Math.max(...found) + 1, seen = new Set();
        j.scenes.forEach((x, i) => { const k = hits[i]; if (k < 0 || seen.has(k)) return; seen.add(k);
          // (2 Jan, the Vizag reel: the label "1. ఆర్కే బీచ్" was dropped for starting with its number and the step read
          // "is RK Beach. Watching") the label without its number is the title; the English is cut at its first full stop
          const title = String(x.en || "").replace(/^(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)\s*(tip|step|precaution|way|reason|place|one|spot)?\s*[:,-]?\s*(is|are|was|the|comes|we have)?\s*/i, "").split(/[.!?;]/)[0].split(/\s+/).slice(0, 4).join(" ");
          const lab = String(x.label || "").replace(/^\s*(\d+[.)]|first|second|third|fourth|fifth|మొదటి(ది)?|రెండో(ది)?|మూడో(ది)?|నాలుగో(ది)?|నాల్గో(ది)?|ఐదో(ది)?)\s*[:.,-]?\s*/i, "").trim();
          const te = String(x.say || "").includes(":") ? String(x.say).split(":")[1].trim().split(/\s+/).slice(0, 3).join(" ").replace(/[,.;!]+$/, "").replace(/\s+(మరియు|and|ఇంకా)$/i, "") : "";
          x.step = { no: k + 1, of, title: String(lab && lab.length >= 2 && !/^(జాగ్రత్త|చిట్కా|స్టెప్|అడుగు|మార్గం|ప్రదేశం|కారణం|tip|step|way|place|reason)[ంలు]*$/i.test(lab) ? lab : te || title).slice(0, 30), tag: "" }; }); }
    }
    // (2 Jan, the dengue reel said "take the dengue vaccine" — not generally given in India) a scene telling people to take a
    // vaccine / medicine / tablet, when the topic is not about one, becomes the standard line: see a doctor, no self-medication
    if (!/vaccin|టీకా|వ్యాక్సిన్|medicine|మందు|tablet|మాత్ర/i.test(String(topic))) for (const x of j.scenes) {
      const t = String(x.say || "") + " " + String(x.en || "");
      if (/vaccin|టీకా|వ్యాక్సిన్|\bmedicines?\b|\btablets?\b|\bdose\b|paracetamol|antibiotic|మాత్రలు|మాత్ర వేసు|మందులు వేసు|మందు వేసు/i.test(t) && !/doctor|డాక్టర్|వైద్యుల|without a doctor|సొంతంగా మందులు/i.test(t)) {
        x.say = (String(x.say).match(/^\s*[^:]{2,20}:\s*/) || [""])[0] + "లక్షణాలు కనిపిస్తే సొంతంగా మందులు వేసుకోకుండా, వెంటనే దగ్గరి ప్రభుత్వ ఆసుపత్రిలో డాక్టర్‌ను కలవండి.";
        x.en = "If you have symptoms, do not self-medicate; see a doctor at the nearest government hospital."; x.key = "డాక్టర్‌ను కలవండి";
        x.label = "డాక్టర్‌ను కలవండి"; if (x.step) x.step.title = "డాక్టర్‌ను కలవండి"; if (x.visual) x.visual.q = "doctor patient India hospital";
        console.log("Explainer: a scene advising a vaccine / medicine was replaced by the standard see-a-doctor line"); } }
    // (2 Jan, Habit's lightning reel: "24,000 die worldwide every year" and "75% of survivors have problems" — world figures
    // that help no one in a village) in a reel that is not about the world, a scene built on a WORLD figure is dropped (a
    // step never is); an India / state figure stays
    if (!/world|global|ప్రపంచ|countries|దేశాల/i.test(String(topic))) { const keep = []; let dropped = 0, prevOut = false;
      j.scenes.forEach((x, i) => { const t = String(x.say || "") + " " + String(x.en || "");
        const fixed = x.step || i === 0 || i === j.scenes.length - 1;
        const world = /ప్రపంచ|worldwide|globally|around the world|in the world|world over|across the world|\bglobal\b/i.test(t) && !/india|భారత|ఆంధ్ర|andhra|telangana|తెలంగాణ|రాష్ట్ర/i.test(t);
        // the figure that leans on the one just dropped ("75% of those who survive…") goes with it
        const lean = prevOut && /of those|of them|among (?:them|those)|survivors?|వారిలో|వీరిలో|అలాగే/i.test(t) && !/india|భారత|ఆంధ్ర|andhra/i.test(t);
        if (!fixed && (world || lean)) { dropped++; prevOut = true; } else { keep.push(x); prevOut = false; } });
      if (dropped) { j.scenes = keep; console.log("Explainer: " + dropped + " scene(s) with a world figure taken out (not about the world)"); } }
    // (2 Jan: a tag came in Hindi — "शारीरिक श्रम" — in a Telugu reel) words in another Indian script are taken off the screen
    const OTHER = /[\u0900-\u097F\u0B80-\u0BFF\u0C80-\u0CFF\u0D00-\u0D7F]/;
    for (const x of j.scenes) { if (x.step && OTHER.test(x.step.tag || "")) x.step.tag = ""; if (x.step && OTHER.test(x.step.title || "")) x.step.title = String(x.label || "").replace(OTHER, "").trim().slice(0, 30);
      if (OTHER.test(x.label || "")) x.label = x.step && x.step.title ? x.step.title : ""; if (OTHER.test(x.key || "")) x.key = ""; }
    // (2 Jan, the kids-phone reel: the big screen word was "మొదటి చిట్కా" — "first tip" — on every step) a label that is only
    // a number + "tip / step" shows the step's own title instead
    for (const x of j.scenes) if (x.step && x.step.title && /^\s*(?:\d+[.)]?|మొదటి|రెండో|రెండవ|మూడో|మూడవ|నాలుగో|నాల్గో|ఐదో|ఐదవ|ఆరో|ఏడో|first|second|third|fourth|fifth)?\s*(?:చిట్కా|జాగ్రత్త|స్టెప్|అడుగు|మార్గం|ప్రదేశం|కారణం|tip|step|way|place|reason)[ంలు]*\s*[:!.]?\s*$/i.test(x.label || "")) x.label = x.step.title;
    return j;
  }

  // ---------- 🗺 the REAL map (1 Jan, blueprint "a real map picture"): each place is found on OpenStreetMap (Nominatim,
  // its open data; one look-up a second, kept in a cache), and the land is drawn from Natural Earth's world outlines
  // (public domain), as vector shapes — the same drawing the rest of the scene uses, so it is sharp at any size ----------
  const GEO = path.join(DATA_DIR, "geo-cache.json"); let geoC = {}; try { geoC = JSON.parse(fs.readFileSync(GEO, "utf8")); } catch (e) { }
  let lastGeo = 0;
  async function geo(name) {
    const k = String(name || "").trim().toLowerCase(); if (!k) return null;
    if (k in geoC) return geoC[k];
    const wait = 1100 - (Date.now() - lastGeo); if (wait > 0) await new Promise(r => setTimeout(r, wait)); lastGeo = Date.now();
    try {
      const j = await fetch("https://nominatim.openstreetmap.org/search?format=json&limit=1&q=" + encodeURIComponent(name), { headers: { "user-agent": "HabitAI-explainer/1.0 (https://bigdai.tech)", "accept-language": "en" }, signal: AbortSignal.timeout(12000) }).then(r => r.json());
      geoC[k] = j && j[0] ? [Number(j[0].lon), Number(j[0].lat)] : null;
    } catch (e) { return null; }
    try { fs.writeFileSync(GEO, JSON.stringify(geoC)); } catch (e) { }
    return geoC[k];
  }
  const LANDF = path.join(DATA_DIR, "ne_50m_land.geojson"); let land = null;
  async function world() {
    if (land) return land;
    if (!fs.existsSync(LANDF)) { try { const t = await fetch("https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson", { signal: AbortSignal.timeout(60000) }).then(r => r.ok ? r.text() : ""); if (t.length > 100000) fs.writeFileSync(LANDF, t); } catch (e) { } }
    try { const j = JSON.parse(fs.readFileSync(LANDF, "utf8")); land = (j.features || []).map(f => ({ name: (f.properties || {}).NAME || "", rings: (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates).map(p => p[0]) })); } catch (e) { land = []; }
    return land;
  }
  /** The map for a scene: the places' positions on screen and the land as ASS shapes (null = not found: the plain dots). */
  async function mapFor(places, W, H) {
    const P = []; for (const p of places) { const g = await geo(p.en || p.te); if (!g) return null; P.push(g); }
    if (P.length < 1) return null;
    let [x0, y0, x1, y1] = [Math.min(...P.map(p => p[0])), Math.min(...P.map(p => p[1])), Math.max(...P.map(p => p[0])), Math.max(...P.map(p => p[1]))];
    // room around the places, at the screen's shape (a little of the world always shows: at least 4 degrees)
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; let w = Math.max(4, (x1 - x0) * 1.5), h = Math.max(3, (y1 - y0) * 1.6);
    if (w / h < W / H) w = h * W / H; else h = w * H / W;
    x0 = cx - w / 2; x1 = cx + w / 2; y0 = cy - h / 2; y1 = cy + h / 2;
    const top = Math.round(H * 0.04), bot = Math.round(H * 0.86), Hh = bot - top;
    const X = lon => Math.round((lon - x0) / w * W), Y = lat => Math.round(top + (y1 - lat) / h * Hh);
    let shapes = "";
    for (const c of await world()) for (const ring of c.rings) {
      if (!ring.some(([lo, la]) => lo >= x0 - 5 && lo <= x1 + 5 && la >= y0 - 5 && la <= y1 + 5)) continue;
      let d = "", px = null, py = null;
      for (const [lo, la] of ring) { const x = X(lo), y = Y(la); if (px !== null && Math.abs(x - px) + Math.abs(y - py) < 3) continue; d += (d ? " " : "m ") + x + " " + y + (d ? "" : " l"); px = x; py = y; }
      if (d.split(" ").length > 8) shapes += d + " ";
    }
    return { pts: P.map(([lo, la]) => [X(lo), Y(la)]), shapes };
  }

  // ---------- drawing (ASS: the words, boxes, maps, counters — libass shapes Telugu correctly) ----------
  const esc = t => String(t || "").replace(/[{}\\]/g, "").replace(/\n/g, " ");
  const ts = s => { const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = (s % 60).toFixed(2).padStart(5, "0"); return `${h}:${String(m).padStart(2, "0")}:${x}`; };
  const ORANGE = "&H0030A0F5&", NAVY = "&H00331A0B&", WHITE = "&H00FFFFFF&";
  function assHead(W, H) {
    // (2 Jan, the first upright reels: words sized by the height ran to 3 lines and over each other) letters are sized by the
    // SHORT side, so an upright 720x1280 reel has the same letters as a 1280x720 one; the big label sits higher when upright
    const U = H > W ? Math.round(W * 1.35) : H, LV = H > W ? 0.34 : 0.25;
    return `[Script Info]\nScriptType: v4.00+\nPlayResX: ${W}\nPlayResY: ${H}\nWrapStyle: 0\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\n` +
      `Style: Label,Hind Guntur,${Math.round(U * 0.072)},&H00FFFFFF,&H00FFFFFF,&H0030A0F5,&H0030A0F5,-1,0,0,0,100,100,0,0,3,${Math.round(H * 0.018)},0,2,40,40,${Math.round(H * LV)},1\n` +
      // (1 Jan, the owner's example reel) the spoken line as a subtitle with its key word lit, and a small English line
      `Style: Sub,Hind Guntur,${Math.round(U * 0.05)},&H00FFFFFF,&H00FFFFFF,&H00000000,&H90000000,-1,0,0,0,100,100,0,0,1,${Math.max(2, Math.round(H * 0.004))},${Math.max(1, Math.round(H * 0.003))},2,60,60,${Math.round(H * 0.125)},1\n` +
      `Style: SubEn,Hind Guntur,${Math.round(U * 0.032)},&H00E8E8E8,&H00E8E8E8,&H00000000,&H90000000,0,0,0,0,100,100,0,0,1,${Math.max(1, Math.round(H * 0.003))},1,2,60,60,${Math.round(H * 0.075)},1\n` +
      `Style: Chip,Hind Guntur,${Math.round(U * 0.042)},&H00FFFFFF,&H00FFFFFF,&H0014141A,&H0014141A,-1,0,0,0,100,100,0,0,3,${Math.round(H * 0.012)},0,7,${Math.round(W * 0.04)},40,${Math.round(H * 0.1)},1\n` +
      `Style: Tag,Hind Guntur,${Math.round(U * 0.028)},&H0066FFB8,&H0066FFB8,&H0014141A,&H0014141A,0,0,0,0,100,100,0,0,3,${Math.round(H * 0.008)},0,7,${Math.round(W * 0.04)},40,${Math.round(H * 0.175)},1\n` +
      `Style: Big,Hind Guntur,${Math.round(U * 0.15)},&H00FFFFFF,&H00FFFFFF,&H0030A0F5,&H0030A0F5,-1,0,0,0,100,100,0,0,3,${Math.round(H * 0.022)},0,5,40,40,40,1\n` +
      `Style: Small,Hind Guntur,${Math.round(U * 0.058)},&H00FFFFFF,&H00FFFFFF,&H00331A0B,&H00331A0B,-1,0,0,0,100,100,0,0,3,${Math.round(H * 0.01)},0,5,10,10,10,1\n` +
      `Style: Draw,Hind Guntur,20,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1\n` +
      `Style: Brand,Hind Guntur,${Math.round(U * 0.032)},&H00FFFFFF,&H00FFFFFF,&H0030A0F5,&H0030A0F5,-1,0,0,0,100,100,0,0,3,${Math.round(H * 0.008)},0,9,24,24,20,1\n\n` +
      `[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n`;
  }
  const ev = (a, b, style, text, layer = 1) => `Dialogue: ${layer},${ts(a)},${ts(b)},${style},,0,0,0,,${text}\n`;
  const rect = (x, y, w, h) => `m ${x} ${y} l ${x + w} ${y} ${x + w} ${y + h} ${x} ${y + h}`;
  // the frame of the brand look: an orange bar on the left, a navy band at the bottom with a moving tick strip
  function frame(W, H, d) {
    let s = ev(0, d, "Draw", `{\\an7\\pos(0,0)\\1c${ORANGE}\\bord0\\shad0\\p1}${rect(0, 0, Math.round(W * 0.012), H)}{\\p0}`, 0);
    s += ev(0, d, "Draw", `{\\an7\\pos(0,0)\\1c${NAVY}\\1a&H30&\\bord0\\shad0\\p1}${rect(0, H - Math.round(H * 0.05), W, Math.round(H * 0.05))}{\\p0}`, 0);
    for (let i = 0; i < 26; i++) { const x = Math.round(i * W / 24); s += ev(0, d, "Draw", `{\\an7\\move(${x},${H - Math.round(H * 0.035)},${x - Math.round(W / 24)},${H - Math.round(H * 0.035)})\\1c${ORANGE}\\1a&H60&\\bord0\\shad0\\p1}${rect(0, 0, Math.round(W * 0.012), Math.round(H * 0.018))}{\\p0}`, 0); }
    return s;
  }
  const pop = `{\\fscx70\\fscy70\\t(0,180,\\fscx105\\fscy105)\\t(180,280,\\fscx100\\fscy100)}`;
  const NEON = "&H0066FFB8&";   // the reel's neon green (BGR)
  /** the subtitle: the spoken line (its key word lit in neon), and the short English line under it */
  function subtitles(sc, d, W = 1280, H = 720) {
    let t = esc(sc.say); if (t.length > 110) t = t.slice(0, 108).replace(/\s+\S*$/, "") + "…";
    // (2 Jan, an upright reel: a 3-line subtitle ran up into the English line and under the puppy) a long line on an upright
    // screen gets smaller letters, so it stays within two lines
    if (H > W && t.length > 60) t = `{\\fs${Math.round(W * 1.35 * 0.05 * Math.max(0.72, 60 / t.length + 0.12))}}` + t;
    const key = esc(sc.key);
    if (key && t.includes(key)) t = t.replace(key, `{\\c${NEON}\\3c&H00143A14&\\bord6}${key}{\\c&H00FFFFFF&\\3c&H00000000&\\bord3}`);
    // (2 Jan) both lines have their own fixed place — libass moved the English line ABOVE the Telugu to avoid a collision
    const xm = Math.round(W / 2), ys = H - Math.round(H * (H > W ? 0.1 : 0.125)), ye = H - Math.round(H * (H > W ? 0.045 : 0.06));
    return ev(0.05, d, "Sub", `{\\an2\\pos(${xm},${ys})}` + t, 3) + (sc.en ? ev(0.15, d, "SubEn", `{\\an2\\pos(${xm},${ye})}` + esc(sc.en), 3) : "");
  }
  /** a step of a list: the "3/12 Rain Shader" chip, its small tag, and the dots across the top filled up to this step */
  function stepBar(st, W, H, d) {
    if (!st || !st.no) return "";
    const of = Math.max(st.no, st.of || st.no), y = Math.round(H * 0.06), x0 = Math.round(W * 0.06), x1 = Math.round(W * 0.84);
    let s = ev(0, d, "Draw", `{\\an7\\pos(0,0)\\1c&H00FFFFFF&\\1a&H90&\\bord0\\shad0\\p1}${rect(x0, y - 1, x1 - x0, 3)}{\\p0}`, 2);
    for (let k = 1; k <= of; k++) { const x = Math.round(x0 + (x1 - x0) * (k - 1) / Math.max(1, of - 1)); const on = k <= st.no;
      s += ev(0, d, "Draw", `{\\an5\\pos(${x},${y})\\1c${on ? NEON : "&H00FFFFFF&"}\\1a&H${on ? "00" : "70"}&\\bord0\\shad0\\p1}m -7 0 b -7 -9 7 -9 7 0 b 7 9 -7 9 -7 0{\\p0}`, 2); }
    const cur = Math.round(x0 + (x1 - x0) * (st.no - 1) / Math.max(1, of - 1));
    s += ev(0, d, "Draw", `{\\an5\\pos(${cur},${y})\\1c${NEON}\\3c&H00FFFFFF&\\bord3\\shad0\\fscx60\\fscy60\\t(0,250,\\fscx100\\fscy100)\\p1}m -16 0 b -16 -21 16 -21 16 0 b 16 21 -16 21 -16 0{\\p0}`, 2);
    s += ev(0.1, d, "Chip", `{\\c${NEON}}${st.no}/${of}{\\c&H00FFFFFF&}  ${esc(st.title)}`, 3);
    if (st.tag) s += ev(0.3, d, "Tag", esc(st.tag), 3);
    return s;
  }
  function sceneAss(sc, W, H, d, brand) {
    let s = assHead(W, H) + frame(W, H, d) + (brand ? ev(0, d, "Brand", esc(brand)) : "") + stepBar(sc.step, W, H, d) + (sc.visual && sc.visual.type === "checklist" ? "" : subtitles(sc, d, W, H));
    const v = sc.visual || {}, lab = esc(sc.label);
    if (v.type === "counter") {
      const n = Number(String(v.n || "").replace(/[^\d.]/g, "")) || 0, steps = 24, dur = Math.min(1.6, d * 0.5);
      // a year counts up as a year ("1964", never "1,964")
      const isYear = n >= 1000 && n <= 2100 && n % 1 === 0 && (!v.unit || /సంవత్సర|ఏడాది|year/i.test(String(v.unit)));
      // (2 Jan: the cyber helpline came out as "1,930") a phone / helpline / code number is shown as it is, and does not count up
      const isCode = /హెల్ప్‌లైన్|helpline|phone|ఫోన్|number|నంబర్|toll|అంబులెన్స్|ambulance|pin|code|కోడ్/i.test(String(v.unit || "") + " " + String(sc.label || ""));
      const fmt = x => (n % 1 ? x.toFixed(1) : isYear || isCode ? String(Math.round(x)) : Math.round(x).toLocaleString("en-IN"));
      if (isCode) { s += ev(0, d, "Big", `{\\an5\\pos(${Math.round(W * 0.3)},${Math.round(H * 0.42)})\\fscx60\\fscy60\\t(0,250,\\fscx100\\fscy100)}${String(v.n).replace(/[^\d]/g, "")}`); }
      else for (let i = 0; i <= steps; i++) { const a = dur * i / steps, b = i === steps ? d : dur * (i + 1) / steps; s += ev(a, b, "Big", `{\\an5\\pos(${Math.round(W * 0.3)},${Math.round(H * 0.42)})}${fmt(n * (1 - Math.pow(1 - i / steps, 3)))}`); }
      if (v.unit) s += ev(0.3, d, "Small", `{\\an5\\pos(${Math.round(W * 0.3)},${Math.round(H * 0.62)})}${pop}${esc(v.unit)}`);
      if (lab && lab.replace(/\D/g, "") !== String(v.n).replace(/\D/g, "")) s += ev(0.5, d, "Label", pop + lab);
    } else if (v.type === "chapter") {
      s += ev(0, d, "Big", `{\\an5\\move(${Math.round(-W * 0.1)},${Math.round(H * 0.4)},${Math.round(W * 0.27)},${Math.round(H * 0.4)},0,350)}${String(v.no || 1).padStart(2, "0")}`);
      s += ev(0.25, d, "Small", `{\\an5\\pos(${Math.round(W * 0.27)},${Math.round(H * 0.62)})}${pop}${esc(v.title || sc.label)}`);
    } else if (v.type === "map") {
      const P = (Array.isArray(v.places) ? v.places : []).slice(0, 6); const k = Math.max(2, P.length);
      const real = v._map && v._map.pts.length === P.length;
      if (real && v._map.shapes) s += ev(0, d, "Draw", `{\\an7\\pos(0,0)\\1c&H00604A35&\\3c&H00A08C78&\\bord1\\shad0\\p1}${v._map.shapes}{\\p0}`, 0);   // the land
      const pts = real ? v._map.pts : P.map((p, i) => [Math.round(W * (0.12 + 0.76 * i / (k - 1))), Math.round(H * (i % 2 ? 0.36 : 0.56))]);
      const seg = Math.max(0.35, Math.min(0.9, (d - 0.8) / k));
      for (let i = 0; i < pts.length; i++) {
        const [x, y] = pts[i], t0 = i * seg;
        if (i && real) { const [x0, y0] = pts[i - 1], L = Math.hypot(x - x0, y - y0) || 1, nx = Math.round(-(y - y0) / L * 3), ny = Math.round((x - x0) / L * 3);   // the route on the real map
          s += ev(t0 - seg * 0.9, d, "Draw", `{\\an7\\pos(0,0)\\1c${ORANGE}\\bord0\\shad0\\fad(${Math.round(seg * 700)},0)\\p1}m ${x0 + nx} ${y0 + ny} l ${x + nx} ${y + ny} ${x - nx} ${y - ny} ${x0 - nx} ${y0 - ny}{\\p0}`); }
        else if (i) { const [x0, y0] = pts[i - 1];   // the line drawn from the last place to this one
          s += ev(t0 - seg * 0.9, d, "Draw", `{\\an7\\pos(0,0)\\1c${ORANGE}\\bord0\\shad0\\clip(${Math.min(x0, x)},0,${Math.min(x0, x) + 1},${H})\\t(${Math.round((t0 - seg * 0.9) * 0 + 0)},${Math.round(seg * 900)},\\clip(${Math.min(x0, x)},0,${Math.max(x0, x)},${H}))\\p1}m ${x0} ${y0 - 3} l ${x} ${y - 3} ${x} ${y + 3} ${x0} ${y0 + 3}{\\p0}`); }
        s += ev(t0, d, "Draw", `{\\an5\\pos(${x},${y})\\1c${ORANGE}\\3c${WHITE}\\bord4\\shad0\\fscx0\\fscy0\\t(0,200,\\fscx100\\fscy100)\\p1}m -14 0 b -14 -19 14 -19 14 0 b 14 19 -14 19 -14 0{\\p0}`);
        s += ev(t0 + 0.1, d, "Small", `{\\an5\\pos(${x},${y + (i % 2 ? -Math.round(H * 0.07) : Math.round(H * 0.07))})}${esc(P[i].te || P[i].en)}`);
      }
      if (lab) s += ev(Math.min(d - 0.5, k * seg), d, "Label", pop + lab);
    } else if (v.type === "calendar") {
      const cx = Math.round(W * 0.27), cy = Math.round(H * 0.45), cw = Math.round(W * 0.26), ch = Math.round(H * 0.42);
      s += ev(0, d, "Draw", `{\\an7\\pos(${cx - cw / 2},${cy - ch / 2})\\1c${WHITE}\\bord0\\shad0\\p1}${rect(0, 0, cw, ch)}{\\p0}`);
      s += ev(0, d, "Draw", `{\\an7\\pos(${cx - cw / 2},${cy - ch / 2})\\1c${ORANGE}\\bord0\\shad0\\p1}${rect(0, 0, cw, Math.round(ch * 0.3))}{\\p0}`);
      for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) s += ev(0.2 + (r * 6 + c) * 0.02, d, "Draw", `{\\an7\\pos(${cx - cw / 2 + 14 + c * Math.round((cw - 28) / 6)},${cy - ch / 2 + Math.round(ch * 0.38) + r * Math.round(ch * 0.2)})\\1c&H00E0D6CC&\\bord0\\shad0\\p1}${rect(0, 0, Math.round((cw - 28) / 6) - 8, Math.round(ch * 0.14))}{\\p0}`);
      s += ev(0.2, d, "Small", `{\\an5\\pos(${cx},${cy - ch / 2 + Math.round(ch * 0.15)})\\3c${ORANGE}}${pop}${esc(v.date || sc.label)}`);
      if (lab && lab !== esc(v.date)) s += ev(0.5, d, "Label", pop + lab);
    } else if (v.type === "statement") {
      s += ev(0.1, d, "Big", `{\\an5\\pos(${Math.round(W / 2)},${Math.round(H * 0.46)})\\fs${Math.round(H * 0.09)}}${pop}${lab || esc(sc.say).slice(0, 40)}`);
    } else if (v.type === "compare") {   // ముందు | తర్వాత: the two photos side by side, a neon line between, a word over each
      s += ev(0, d, "Draw", `{\\an7\\pos(0,0)\\1c${NEON}\\bord0\\shad0\\p1}${rect(Math.round(W / 2) - 3, 0, 6, H)}{\\p0}`, 2);
      s += ev(0.1, d, "Chip", `{\\an8\\pos(${Math.round(W * 0.25)},${Math.round(H * 0.25)})\\3c&H003C3CF0&}${esc(v.a || "ముందు")}`, 3);
      s += ev(0.1, d, "Chip", `{\\an8\\pos(${Math.round(W * 0.75)},${Math.round(H * 0.25)})\\3c&H00148C14&}${esc(v.b || "తర్వాత")}`, 3);
    } else if (v.type === "checklist") {   // the last screen: every step ticked, then the call to action
      const items = v.items || [], cols = items.length > 6 ? 2 : 1, rows = Math.ceil(items.length / cols), cw = Math.round(W * (cols > 1 ? 0.4 : 0.6)), rh = Math.min(Math.round(H * 0.1), Math.round(H * 0.62 / Math.max(1, rows)));
      const gx = Math.round((W - cols * cw - (cols - 1) * 24) / 2), gy = Math.round(H * 0.16);
      s += ev(0, d, "Chip", `{\\an8\\pos(${Math.round(W / 2)},${Math.round(H * 0.05)})}${esc(v.title || "")}  {\\c${NEON}}${items.length}/${items.length}`, 3);
      items.forEach((it, k) => { const c = k % cols, r = Math.floor(k / cols), x = gx + c * (cw + 24), y = gy + r * rh, t0 = 0.3 + k * Math.min(0.25, (d - 1.5) / Math.max(1, items.length));
        s += ev(t0, d, "Draw", `{\\an7\\pos(0,0)\\1c&H0014141A&\\1a&H30&\\3c${NEON}\\bord2\\shad0\\p1}${rect(x, y, cw, rh - 10)}{\\p0}`, 2);
        s += ev(t0, d, "SubEn", `{\\an4\\pos(${x + 16},${y + Math.round((rh - 10) / 2)})\\fs${Math.round(Math.min(rh * 0.5, H * 0.05))}\\c${NEON}}✓ {\\c&H00FFFFFF&}${k + 1}. ${esc(it)}`, 3); });
      if (v.cta) s += ev(Math.min(d - 1, 0.5 + items.length * 0.25), d, "Label", `{\\an8\\pos(${Math.round(W / 2)},${Math.min(H - Math.round(H * 0.14), gy + rows * rh + Math.round(H * 0.04))})}` + pop + esc(v.cta));
    } else if (lab) s += ev(0.25, d, "Label", pop + lab);
    // (1 Jan, the owner's second dan.ai.telugu reel) the FIRST scene of a list video shows what is coming: a card with the
    // steps as locked numbered slots and "0/N" — people stay to see them unlock one by one
    if (sc._preview && sc._preview.n >= 3) {
      const n = sc._preview.n, show = Math.min(n, 6), pw = Math.round(W * 0.78), ph = Math.round(H * 0.2), px = Math.round((W - pw) / 2), py = Math.round(H * 0.2), t0 = Math.min(0.6, d * 0.2);
      s += ev(t0, d, "Draw", `{\\an7\\pos(0,0)\\1c&H0014141A&\\1a&H20&\\3c${NEON}\\bord2\\shad0\\fad(200,0)\\p1}${rect(px, py, pw, ph)}{\\p0}`, 2);
      s += ev(t0, d, "SubEn", `{\\an7\\pos(${px + 22},${py + 18})\\fs${Math.round(H * 0.04)}\\c&H00FFFFFF&}${esc(sc._preview.title)}`, 3);
      s += ev(t0, d, "Chip", `{\\an9\\pos(${px + pw - 18},${py + 14})}{\\c${NEON}}0/${n}`, 3);
      const bw = Math.round((pw - 44 - (show - 1) * 14) / show), bh = Math.round(ph * 0.46), by = py + ph - bh - 20;
      for (let k = 0; k < show; k++) { const bx = px + 22 + k * (bw + 14), tk = t0 + 0.15 + k * 0.08;
        s += ev(tk, d, "Draw", `{\\an7\\pos(0,0)\\1c&H00FFFFFF&\\1a&HC0&\\3c&H00FFFFFF&\\3a&H60&\\bord2\\shad0\\p1}${rect(bx, by, bw, bh)}{\\p0}`, 2);
        s += ev(tk, d, "SubEn", `{\\an5\\pos(${bx + Math.round(bw / 2)},${by + Math.round(bh / 2)})\\fs${Math.round(bh * 0.42)}\\c&H00DDDDDD&}${k + 1 === show && n > show ? "…" + n : k + 1}`, 3); }
    }
    // a video of a series ends with its number ("DAY 29") over the checklist — the owner's reel style
    if (v.type === "checklist" && v.day) s += ev(Math.max(0.2, d - 2.2), d, "Label", `{\\an5\\pos(${Math.round(W / 2)},${Math.round(H * 0.5)})\\fs${Math.round(H * 0.16)}\\c${NEON}\\3c&H00000000&\\bord6\\fscx40\\fscy40\\t(0,300,\\fscx100\\fscy100)}` + esc(String(v.day)));
    return s;
  }

  // ---------- one scene → a short video (no sound) ----------
  async function sceneClip(sc, i, photos, W, H, d, work, brand) {
    const ass = path.join(work, "s" + i + ".ass"), out = path.join(work, "s" + i + ".mp4");
    fs.writeFileSync(ass, sceneAss(sc, W, H, d, brand));
    const v = sc.visual || {}, n = Math.ceil(d * FPS);
    const assArg = `ass=${ass.replace(/[:\\']/g, m => "\\" + m)}:fontsdir=${FONTS.replace(/[:\\']/g, m => "\\" + m)}:shaping=complex`;
    const args = ["-y", "-v", "error", "-f", "lavfi", "-i", `gradients=s=${W}x${H}:c0=0x0B1A33:c1=0x163A6B:x0=0:y0=0:x1=${W}:y1=${H}:d=${d.toFixed(2)}:speed=0.02:r=${FPS}`];
    photos.forEach(p => args.push("-f", "image2pipe", "-framerate", String(FPS), "-i", p));
    const zoom = (k, w, h, dir) => `[${k}:v]scale=${w * 2}:${h * 2}:force_original_aspect_ratio=increase,crop=${w * 2}:${h * 2},zoompan=z='${dir ? "min(zoom+0.0012,1.2)" : "if(eq(on,0),1.2,max(zoom-0.0012,1.0))"}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${n}:s=${w}x${h}:fps=${FPS},setsar=1`;
    let fc = "", last = "[0:v]";
    const P = photos.length;
    if (v.type === "photo" && P) { fc += zoom(1, W, H, i % 2) + ",eq=brightness=-0.05[p1];" + `${last}[p1]overlay=0:0[b];`; last = "[b]"; }
    else if (v.type === "compare" && P) {   // two halves, no gaps
      const w = Math.round(W / 2);
      photos.slice(0, 2).forEach((p, k) => { fc += zoom(k + 1, w, H, k % 2) + `[c${k}];` + `${last}[c${k}]overlay=${k * w}:0[b${k}];`; last = `[b${k}]`; });
    }
    else if (v.type === "split" && P) {
      const m = Math.round(W * 0.025), w = Math.round((W - m * (P + 1)) / P), h = Math.round(H * 0.68);
      photos.forEach((p, k) => { fc += zoom(k + 1, w, h, k % 2) + `,pad=${w + 8}:${h + 8}:4:4:color=0xF5A030[p${k}];`; });
      photos.forEach((p, k) => { fc += `${last}[p${k}]overlay=${m + k * (w + m) - 4}:${Math.round(H * 0.08)}[b${k}];`; last = `[b${k}]`; });
    } else if (P) {   // a photo beside the drawing (counter, chapter, calendar), or a dimmed one behind (map, statement)
      if (v.type === "map" || v.type === "statement") { fc += zoom(1, W, H, 1) + ",boxblur=14:2,eq=brightness=-0.38:saturation=0.8[p1];" + `${last}[p1]overlay=0:0[b];`; }
      else { const w = Math.round(W * 0.48), h = Math.round(H * 0.8); fc += zoom(1, w, h, i % 2) + `,pad=${w + 8}:${h + 8}:4:4:color=0xF5A030[p1];` + `${last}[p1]overlay=${Math.round(W * 0.5)}:${Math.round(H * 0.07)}[b];`; }
      last = "[b]";
    }
    fc += `${last}${assArg},format=yuv420p[v]`;
    args.push("-filter_complex", fc, "-map", "[v]", "-t", d.toFixed(2), "-r", String(FPS), "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-pix_fmt", "yuv420p", out);
    await run(FFMPEG, args);
    return out;
  }

  /** the whole video from a script: { file, seconds, scenes } */
  async function render(script, opt = {}) {
    let { W = 1280, H = 720, brand = "Habit", voiceFile = "", music = "", work } = opt;
    if (opt.aiPics && brand === "Habit") brand = "Habit · AI చిత్రాలు";   // 🤖 painted pictures are always said to be AI-made
    work = work || fs.mkdtempSync(path.join(DIR, "w-"));
    const scenes = script.scenes;
    // a list video ends on its checklist: every step ticked, then the call to action (the owner's example reel)
    { // one line for each step NUMBER (1 Jan, test 4: the chapter card and the scene after it both carried step 1 → 10 lines for 5 steps)
      const byNo = new Map(); for (const x of scenes) if (x.step && x.step.title && !byNo.has(x.step.no)) byNo.set(x.step.no, x);
      const steps = [...byNo.values()].sort((p, q) => p.step.no - q.step.no); if (steps.length >= 3 && !scenes.some(x => x.visual && x.visual.type === "checklist"))
        scenes.push({ say: "", label: "", visual: { type: "checklist", title: script.title || "", items: steps.map(x => x.step.title), cta: opt.cta || "Habit ని ఫాలో అవ్వండి", day: opt.day || "" }, _sec: Math.min(7, 2 + steps.length * 0.3) + (opt.day ? 1.2 : 0) });
      if (steps.length >= 3 && scenes[0] && !scenes[0].step) { const m = String(script.title || "").match(/(\d+)\s+(\S+)/);
        scenes[0]._preview = { n: byNo.size, title: m ? m[1] + " " + m[2] : byNo.size + " స్టెప్స్" }; } }
    // each scene lasts as long as its words (the voice's length shared by the letters of each "say")
    let total = 0; if (voiceFile) { try { total = Number((await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", voiceFile], 30000)).trim()) || 0; } catch (e) { } }
    const chars = scenes.map(s => Math.max(12, s.say.length)), sum = chars.reduce((a, b) => a + b, 0);
    const durs = scenes.map((s, i) => s._sec ? Math.max(1.6, s._sec + 0.25) : total ? Math.max(1.6, total * chars[i] / sum) : Math.max(2.2, Math.min(6, chars[i] / 14)));
    const XF = 0.35, clips = [];
    // (1 Jan, test 3: half the scenes were a bare blue screen) a small pool of the SUBJECT's own photos, found once and
    // used in turn, is the picture of any scene whose own search found nothing
    // (2 Jan, Habit's lightning reel: a "lightning arrester on a powerhouse wall" — found by the one word "lightning" — stood
    // behind two of the five steps) a photo found by ONE word of the subject may stand behind the opening or the closing
    // scene, never behind a step: a step with no photo of its own is shown clean, with its big title
    const pool = [], loosePool = new Set(); let poolUse = null;
    { const an = String(opt.anchor || "").trim(), tries = [...new Set([an, an.split(/\s+/).slice(-2).join(" ")])].filter(x => x && x.length > 2);
      for (const q of tries) { if (pool.length >= 4) break; try { const got = await reels.photoFor(q, path.join(work, "pool" + pool.length), { all: true }); if (got) pool.push(got); } catch (e) { } }
      // nothing whose title names every word: the whole subject once more, a title naming one of its words is enough
      // (2 Jan, Habit's own Vizag reel right after Claude's: every Vizag photo was "used in the last hour", so the pool came
      // out empty and 10 of 19 scenes were bare) the subject's own photos may repeat an earlier video's — never a bare screen
      for (const q of tries) { if (pool.length >= 3) break; try { const got = await reels.photoFor(q, path.join(work, "poolr" + pool.length), { all: true, reuse: true }); if (got && !pool.includes(got)) pool.push(got); } catch (e) { } }
      if (!pool.length && an) { try { const got = await reels.photoFor(an, path.join(work, "poolb"), { reuse: true }); if (got) pool.push(got); } catch (e) { } }
      // (2 Jan, Habit's heat reel: 7 of 10 scenes bare — no photo title says "heat stroke") last, any photo naming ONE main
      // word of the subject ("heat", "summer") is still the subject's picture
      for (const q of tries) { if (pool.length >= 2) break; try { const got = await reels.photoFor(q, path.join(work, "pooll" + pool.length), { reuse: true, loose: true }); if (got) { pool.push(got); loosePool.add(got); } } catch (e) { } } }
    // ((1 Jan, test 6) a Bengal CAT came from the word "Bengal" alone: the pool searches the whole subject and its last two
    // words, and a photo counts only when its title names EVERY main word)
    for (let i = 0; i < scenes.length; i++) {
      const sc = scenes[i], v = sc.visual || {};
      const qs = v.type === "split" || v.type === "compare" ? (v.qs || []).slice(0, v.type === "compare" ? 2 : 3) : v.type === "checklist" ? [] : v.type === "map" ? [((v.places || [])[0] || {}).en].filter(Boolean) : [v.q].filter(Boolean);
      const photos = [];
      // 🎨 (2 Jan, "వీడియో బొమ్మలు Kaggle OK") a picture painted for THIS sentence (vidpics.js) comes first; no search then
      const ai = opt.aiPics && opt.aiPics[i] && fs.existsSync(opt.aiPics[i]) ? opt.aiPics[i] : "";
      if (ai) { photos.push(ai); if (global.__phTitle) global.__phTitle.set(ai, { q: "🤖", title: "AI picture (Kaggle)" }); }
      // (31 Dec, the first real one: a London warehouse for "the port's fame", empty screens for "Dolphin's Nose") a search
      // carries the video's subject ("… Visakhapatnam"); nothing found → a photo of the subject itself; never an empty photo scene
      const anchor = String(opt.anchor || "").trim();
      // (2 Jan, the kids-phone reel: "mobile" added to "children reading books" brought a US Navy "Naval Mobile Construction"
      // photo) the subject's word is added only to a short search (1-2 words), and only a place or a name (capital letter)
      if (!ai) for (const q0 of qs) { const aw = anchor.split(/\s+/)[0] || "", q = anchor && q0.split(/\s+/).length <= 2 && /^[A-Z]/.test(aw) && !q0.toLowerCase().includes(aw.toLowerCase()) ? q0 + " " + aw : q0;
        try { const got = await reels.photoFor(q, path.join(work, "ph" + i + "_" + photos.length)) || (q !== q0 ? await reels.photoFor(q0, path.join(work, "pq" + i + "_" + photos.length)) : ""); if (got) photos.push(got); } catch (e) { } }
      // (2 Jan) the search from the scene's English line was taken out again: it brought a drum kit for "water drums" and a
      // least-squares diagram for "three least hour" — a subject photo is better than a wrong one
      // (2 Jan: ONE subject photo, a swimming pool, filled all 8 scenes) each subject photo stands in at most twice a video
      if (!photos.length && pool.length && v.type !== "map" && v.type !== "checklist") { poolUse = poolUse || new Map(); const p = pool.find(x => (poolUse.get(x) || 0) < 2 && !(sc.step && loosePool.has(x))); if (p) { poolUse.set(p, (poolUse.get(p) || 0) + 1); photos.push(p); } }
      // (2 Jan) what each scene searched and which photo came, so a wrong photo is seen without opening the video
      sc._photo = photos.map(p => { const m = global.__phTitle && global.__phTitle.get(p); return m ? m.q + " → " + m.title : pool.includes(p) ? "(subject photo)" : "?"; }).join(" | ") || "(no photo)";
      if (!photos.length && v.type === "photo") v.type = "statement";
      // (1 Jan, test 5: a statement's photo is blurred and darkened behind it, so the frame looked like a bare blue screen)
      // a statement that found its photo is shown as a photo scene — every sentence its own picture
      if (photos.length && v.type === "statement") v.type = "photo";
      if (v.type === "map" && Array.isArray(v.places) && v.places.length) { try { v._map = await mapFor(v.places.slice(0, 6), W, H); } catch (e) { v._map = null; } }
      if (v._map) photos.length = 0;   // the real map is the picture (no dimmed photo under it)
      clips.push(await sceneClip(sc, i, photos, W, H, durs[i] + (i < scenes.length - 1 ? XF : 0), work, brand));
    }
    // how many scenes got a picture — a video of bare screens must show in the log, not only on the screen
    { const bare = scenes.filter(x => x.visual && x.visual.type === "statement").length;
      console.log(`Explainer: pictures for ${scenes.length - bare} of ${scenes.length} scene(s)` + (pool.length ? `, ${pool.length} subject photo(s)` : ", no subject photo found") + (bare ? ` — ${bare} bare` : "") + (process.env.PEXELS_API_KEY || process.env.PIXABAY_API_KEY ? "" : " (no free stock-photo key set)") + " · photos so far: " + JSON.stringify(global.__phStat || {})); }
    // join with quick moves
    const out = path.join(DIR, "explainer-" + Date.now() + ".mp4");
    const args = ["-y", "-v", "error"]; clips.forEach(c => args.push("-i", c));
    const bed = opt.noSound ? "" : await soundBed(scenes, durs, work);
    if (voiceFile) args.push("-i", voiceFile); if (music) args.push("-stream_loop", "-1", "-i", music);
    if (bed) args.push("-i", bed);
    const tr = ["slideleft", "smoothup", "wipeleft", "slideright", "circleopen", "smoothleft"];
    let fc = "", last = "[0:v]", off = 0;
    for (let i = 1; i < clips.length; i++) { off += durs[i - 1]; fc += `${last}[${i}:v]xfade=transition=${tr[(i - 1) % tr.length]}:duration=${XF}:offset=${off.toFixed(2)}[x${i}];`; last = `[x${i}]`; }
    const len = durs.reduce((a, b) => a + b, 0);
    // 🐶 (2 Jan, the owner: "reels are made with animation now — like the examples") the Habit puppy presents the reel: it
    // stands in the corner, its mouth moving with the voice, blinking, swaying, hopping when a new step starts
    let pupDir = "", pupIn = -1, pupEnd = 0;
    if (voiceFile && opt.presenter !== false) { try {
      const starts = []; let acc = 0; durs.forEach((d, i) => { if (scenes[i] && scenes[i].step && scenes[i].step.no) starts.push(acc.toFixed(2)); acc += d; });
      pupDir = path.join(work, "pup"); const hpx = Math.round(H > W ? H * 0.155 : H * 0.3);   // (2 Jan) upright: smaller and below the big label box, above the subtitles
      await run(process.env.PYTHON || "python3", [path.join(__dirname, "toon", "presenter.py"), voiceFile, String(len.toFixed(2)), pupDir, String(hpx), [...new Set(starts)].join(",")], 300000);
      pupEnd = scenes.length && scenes[scenes.length - 1].visual && scenes[scenes.length - 1].visual.type === "checklist" ? len - durs[durs.length - 1] + 0.2 : len + 1;
      if (fs.existsSync(path.join(pupDir, "00000.png"))) pupIn = clips.length + (voiceFile ? 1 : 0) + (music ? 1 : 0) + (bed ? 1 : 0); } catch (e) { console.error("Explainer presenter:", String(e.message).slice(0, 160)); } }
    if (pupIn >= 0) fc += `[${pupIn}:v]fps=30,format=rgba[pup];${last}[pup]overlay=x=W-w-${Math.round(W * 0.01)}:y=${H > W ? "H*0.67" : "H*0.36"}:eof_action=pass:enable='lt(t,${pupEnd.toFixed(2)})'[pv];[pv]format=yuv420p[v]`;
    else fc += `${last}format=yuv420p[v]`;
    const vi = clips.length, mi = clips.length + (voiceFile ? 1 : 0);
    // the voice on top; music and the sound bed low under it (the sound a little louder than the music, it is the scene's own)
    const bi = clips.length + (voiceFile ? 1 : 0) + (music ? 1 : 0), ins = [];
    if (voiceFile) ins.push(`[${vi}:a]anull[va]`); if (music) ins.push(`[${mi}:a]volume=${voiceFile ? "0.10" : "0.25"}[ma]`); if (bed) ins.push(`[${bi}:a]volume=${voiceFile ? "0.22" : "0.5"}[ba]`);
    const lab = [voiceFile && "[va]", music && "[ma]", bed && "[ba]"].filter(Boolean);
    if (lab.length > 1) fc += ";" + ins.join(";") + ";" + lab.join("") + `amix=inputs=${lab.length}:duration=longest:dropout_transition=0:normalize=0[a]`;
    else if (lab.length === 1) fc += ";" + ins.join(";") + ";" + lab[0] + "anull[a]";
    if (pupIn >= 0) args.push("-framerate", "15", "-i", path.join(pupDir, "%05d.png"));
    args.push("-filter_complex", fc, "-map", "[v]");
    if (lab.length) args.push("-map", "[a]", "-c:a", "aac", "-b:a", "128k");
    args.push("-t", len.toFixed(2), "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-movflags", "+faststart", out);
    await run(FFMPEG, args, 1200000);
    try { fs.rmSync(work, { recursive: true, force: true }); } catch (e) { }
    return { file: out, seconds: Math.round(len), scenes: scenes.length, sounds: bed ? scenes.filter(x => x.sound).map(x => x.sound) : [] };
  }

  // ---------- 🔊 the sound bed (1 Jan, the owner's "Toy to Cinematic" guide: rain, the auto's engine and the splash kept
  // low under the voice). Each scene's "sound" words pick a recipe made here by ffmpeg from plain noise and tones — no
  // outside service, no account, nothing to pay. A word with no recipe yet is counted (sound-misses) so recipes can grow ----------
  const SOUNDS = [
    [/rain|storm|drizzle|shower|వర్ష/i, d => `anoisesrc=color=pink:amplitude=0.6:d=${d},highpass=f=350,lowpass=f=7000,volume=0.9`],
    [/thunder|ఉరుము/i, d => `anoisesrc=color=brown:amplitude=0.9:d=${d},lowpass=f=120,volume='if(lt(t,1.6),1.6*exp(-1.8*t),0.15)':eval=frame`],
    [/engine|auto|rickshaw|motor|bike|truck|bus|tractor|car\b|traffic|vehicle/i, d => `anoisesrc=color=brown:amplitude=0.8:d=${d},lowpass=f=220,tremolo=f=24:d=0.55,volume=1.4`],
    [/splash|puddle|water drop/i, d => `anoisesrc=color=white:amplitude=0.7:d=${d},highpass=f=900,lowpass=f=5000,volume='1.3*exp(-4*t)':eval=frame`],
    [/wave|sea|ocean|beach|shore|సముద్ర/i, d => `anoisesrc=color=brown:amplitude=0.8:d=${d},lowpass=f=1100,tremolo=f=0.14:d=0.85,volume=1.2`],
    [/wind|breeze|cyclone|గాలి/i, d => `anoisesrc=color=pink:amplitude=0.5:d=${d},bandpass=f=450:width_type=h:w=380,tremolo=f=0.35:d=0.7,volume=1.3`],
    [/crowd|people|market|bazaar|festival|cheer|జనం/i, d => `anoisesrc=color=pink:amplitude=0.5:d=${d},bandpass=f=900:width_type=h:w=1400,tremolo=f=3.1:d=0.35,volume=1.7`],
    [/whoosh|swoosh|swipe|fast|speed/i, d => `anoisesrc=color=white:amplitude=0.6:d=${d},bandpass=f=1400:width_type=h:w=1800,volume='if(lt(t,0.9),sin(PI*t/0.9),0)':eval=frame`],
    [/clock|tick|timer|గడియారం/i, d => `aevalsrc='0.6*sin(2*PI*2200*t)*exp(-400*mod(t,1))':s=44100:d=${d}`],
    [/heart|tension|suspense/i, d => `aevalsrc='0.9*sin(2*PI*48*t)*(exp(-22*mod(t,0.85))+0.7*exp(-22*mod(t-0.22,0.85)))':s=44100:d=${d}`],
    [/bird|morning|village|forest|పక్షి/i, d => `aevalsrc='0.25*sin(2*PI*(3200+900*sin(2*PI*9*t))*t)*gt(mod(t,2.3),1.9)':s=44100:d=${d}`],
    [/fire|flame|burn|మంట/i, d => `anoisesrc=color=pink:amplitude=0.45:d=${d},lowpass=f=1600,tremolo=f=7:d=0.6,volume=1.1`],
  ];
  const SMISS = path.join(DATA_DIR, "sound-misses.json");
  async function soundBed(scenes, durs, work) {
    // (1 Jan, test 5: a cyclone video came with no sound words at all) a scene with none gets one from its own words when
    // they name a sound of nature or a place (rain, thunder, waves, wind, engine, crowd, birds, fire, splash) — whole words only
    // (2 Jan: "చేయమంటే" (if asked to do) brought a FIRE sound — a Telugu root must start a word: no letter before it)
    const T = w => "(?<![\\u0C00-\\u0C7F])(?:" + w + ")";
    const NAT = [new RegExp("\\b(rain|rains|rainfall|storm|downpour|monsoon)\\b|" + T("వర్ష"), "i"), new RegExp("\\b(thunder|lightning)\\b|" + T("ఉరుము|పిడుగు"), "i"), new RegExp("\\b(sea|ocean|waves?|coast|beach|shore)\\b|" + T("సముద్ర|అలల|తీరం|బీచ్"), "i"), new RegExp("\\b(wind|winds|cyclone|gale)\\b|" + T("గాలి|తుఫాను|తుపాను"), "i"),
      /\b(traffic|engine|vehicles?|auto|rickshaw|bus|truck)\b/i, new RegExp("\\b(crowd|market|festival|people gathered)\\b|" + T("జనం|జాతర"), "i"), new RegExp("\\b(birds?|forest|village morning)\\b|" + T("పక్షి|అడవి"), "i"), new RegExp("\\b(fire|flames?)\\b|" + T("మంటలు|మంట |అగ్ని"), "i"), new RegExp("\\b(flood|flooded|splash|puddle)\\b|" + T("వరద"), "i")];
    const NAT_WORD = ["rain", "thunder", "sea waves", "wind", "traffic engine", "crowd", "birds", "fire", "water splash"];
    for (const sc of scenes) if (!sc.sound && sc.say) { const t = String(sc.en || "") + " " + String(sc.label || "") + " " + String(sc.say || ""); const k = NAT.findIndex(re => re.test(t)); if (k >= 0) sc.sound = NAT_WORD[k]; }
    if (!scenes.some(s => s.sound)) return "";
    const parts = []; let miss = {}; try { miss = JSON.parse(fs.readFileSync(SMISS, "utf8")); } catch (e) { }
    for (let i = 0; i < scenes.length; i++) {
      const d = Math.max(0.5, durs[i]).toFixed(2), w = path.join(work, "sb" + i + ".wav"), word = String(scenes[i].sound || "").trim();
      const rec = word && SOUNDS.find(([re]) => re.test(word));
      if (word && !rec) miss[word.toLowerCase()] = (miss[word.toLowerCase()] || 0) + 1;
      // each scene's sound fades in and out, so the moves between scenes stay soft
      const src = rec ? rec[1](d) + `,aresample=44100,aformat=channel_layouts=mono,afade=t=in:d=0.3,afade=t=out:st=${Math.max(0, d - 0.35).toFixed(2)}:d=0.35` : `anullsrc=r=44100:cl=mono,atrim=duration=${d}`;
      try { await run(FFMPEG, ["-y", "-v", "error", "-f", "lavfi", "-i", src, "-t", d, "-ar", "44100", "-ac", "1", w], 60000); } catch (e) { console.error("Explainer sound, scene " + (i + 1) + ":", String(e.message).slice(0, 160)); }
      if (!fs.existsSync(w)) { try { await run(FFMPEG, ["-y", "-v", "error", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=mono", "-t", d, w], 30000); } catch (e) { return ""; } }
      parts.push(w);
    }
    try { fs.writeFileSync(SMISS, JSON.stringify(miss)); } catch (e) { }
    const bed = path.join(work, "bed.wav"), a = ["-y", "-v", "error"]; parts.forEach(w => a.push("-i", w));
    a.push("-filter_complex", parts.map((w, i) => `[${i}:a]`).join("") + `concat=n=${parts.length}:v=0:a=1[o]`, "-map", "[o]", bed);
    try { await run(FFMPEG, a, 120000); } catch (e) { console.error("Explainer sound bed:", String(e.message).slice(0, 160)); return ""; }
    return fs.existsSync(bed) ? bed : "";
  }

  /** topic (+ facts) → script → voice → video */
  // (2 Jan, the reel test: Habit's own "5 places in Vizag" ran 116 s with 19 scenes and generic lines, Claude's 64 s with 8
  // — and its facts were EMPTY: the Telugu topic was looked up on Wikipedia as a title and found nothing) a list topic
  // ("5 ప్రదేశాలు", "7 tips") gets hook + intro + one scene a step + the ending; facts are gathered when too few came
  function scenesFor(topic) { const m = String(topic).match(/(\d{1,2})\s*(?:\S*\s*)?(ప్రదేశా|జాగ్రత్త|చిట్కా|మార్గా|కారణా|విషయా|స్టెప్|సూత్రా|tips?|ways?|places?|steps?|reasons?|things?|facts?)/i) || String(topic).match(/(?:top|టాప్)\s*(\d{1,2})/i);
    const k = m ? Number(m[1]) : 0; return k >= 2 && k <= 12 ? k + 4 : 12; }
  // (2 Jan, the dengue reel: the facts were the US CDC's history — 1942, 1946, malaria — and the whole reel was about it)
  // only the paragraphs that name the topic's KEY word are kept
  const GENW = /^(tips|ways|how|with|from|that|this|prevention|prevent|control|disease|diseases|health|safety|care|measures|management|india|indian|children|kids|during|season|rainy|summer|public|methods|guide)$/;
  async function gatherFacts(topic) {
    let keyW = [];
    let qs = /[\u0C00-\u0C7F]/.test(topic) ? [] : [topic];
    if (!qs.length) { try { const o = await learn.callClaude({ patient: true, search: false, maxTokens: 300, system: "Give 1-3 short English Wikipedia search phrases that hold the FACTS for this video topic, and the 1-3 English KEY words the facts must be about (e.g. dengue, mosquito). JSON only: {\"searches\": [\"...\"], \"key\": [\"...\"]}",
        messages: [{ role: "user", content: topic }] }); const t = String(o.text || ""); const jj = JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1)); qs = (jj.searches || []).map(String).filter(x => /[A-Za-z]/.test(x)).slice(0, 3); keyW = (jj.key || []).map(x => String(x).toLowerCase().trim()).filter(x => x.length > 2).slice(0, 4); } catch (e) { } }
    if (!keyW.length) keyW = qs.join(" ").toLowerCase().split(/\s+/).filter(w => w.length > 4 && !GENW.test(w)).map(w => w.replace(/s$/, "")).slice(0, 4);
    const out = [];
    for (const q of qs) { if (out.join("\n").length > 8000) break;
      try { const r = await fetch("https://en.wikipedia.org/w/api.php?action=query&format=json&generator=search&gsrlimit=2&prop=extracts&explaintext=1&exsectionformat=plain&gsrsearch=" + encodeURIComponent(q), { headers: { "User-Agent": "Habit-AI/1.0 (https://bigdai.tech)" }, signal: AbortSignal.timeout(15000) });
        // (2 Jan, the kids-phone reel: a search brought "Luna Park" and Michael Jackson pages, and the script stuffed their
        // years into the tips) a page counts only when its TITLE shares a main word with the search
        const qw = q.toLowerCase().split(/\s+/).filter(w => w.length > 3 && !/^(tips|ways|how|with|from|that|this|prevention|india|indian|children|kids)$/.test(w)).map(w => w.replace(/s$/, ""));
        const j = await r.json(); for (const pg of Object.values((j.query || {}).pages || {})) { const tt = String(pg.title || "").toLowerCase();
          if (!pg.extract || pg.extract.length < 300 || (qw.length && !qw.some(w => tt.includes(w)))) continue;
          if (/^(i[A-Z]|[A-Z][a-z]+ (Inc|Ltd|Corporation|Store)\b)|^(IPhone|IPad|Android|Samsung|Apple|Google|Facebook|WhatsApp|Instagram|YouTube|TikTok|Amazon|Flipkart)/.test(String(pg.title || "")) && !String(topic).toLowerCase().includes(String(pg.title).toLowerCase().split(/\s+/)[0])) continue;
          const paras = String(pg.extract).split(/\n+/).filter(p => p.length > 60 && (!keyW.length || keyW.some(k => p.toLowerCase().includes(k))));
          if (paras.length) out.push("[" + pg.title + "] " + paras.join("\n").slice(0, 4000)); } } catch (e) { } }
    if (out.length) console.log("Explainer: facts gathered for “" + String(topic).slice(0, 50) + "” from " + out.length + " Wikipedia page(s) (" + qs.join(" · ") + ")");
    return out.join("\n\n").slice(0, 9000);
  }
  async function make(topic, facts = "", opt = {}) {
    if (!opt.script && String(facts || "").length < 600) { const more = await gatherFacts(topic).catch(() => ""); if (more) facts = (facts ? facts + "\n\n" : "") + more; }
    const script = opt.script || await plan(topic, facts, opt.n || scenesFor(topic));
    const work = fs.mkdtempSync(path.join(DIR, "w-"));
    let voiceFile = "";
    let by = "none";
    try { if (reels.gtts && reels.gtts.ready()) { const wav = path.join(work, "voice.wav"); await reels.gtts.speak(script.scenes.map(s => s.say).join(" "), wav, { voice: "Puck", style: "Read this Telugu explainer like a confident news explainer presenter: clear, lively, small pauses between sentences." }); if (fs.existsSync(wav)) { voiceFile = wav; by = "gemini"; } } } catch (e) { }
    // (31 Dec, the first real one came out silent: Google's voice was used up for the day) our own free Telugu voice reads
    // each scene, and each scene lasts exactly as long as its words
    // (2 Jan: a video started a minute after a server restart came out SILENT — the free voice was still getting ready) the
    // video waits for the free voice to finish getting ready (up to 3 minutes) before it gives up on a voice
    if (!voiceFile && freeVoice && freeVoice.ok && !freeVoice.ok() && freeVoice.ready) { try { await Promise.race([freeVoice.ready(), new Promise(r => setTimeout(r, 180000))]); } catch (e) { } }
    if (!voiceFile && !(freeVoice && freeVoice.ok && freeVoice.ok())) console.error("Explainer: no voice — Google's is used up and our free voice isn't ready");
    if (!voiceFile && freeVoice && freeVoice.ok && freeVoice.ok()) {
      try {
        const parts = [];
        let failed = 0;
        for (let i = 0; i < script.scenes.length; i++) { const w = path.join(work, "v" + i + ".wav"); try { await freeVoice.speak(script.scenes[i].say, "teacher", w); } catch (e) { failed++; console.error("Explainer voice, scene " + (i + 1) + ":", String(e.message).slice(0, 120)); }
          // a scene the voice couldn't read gets a quiet gap as long as its words (one bad line never makes the whole video silent)
          if (!fs.existsSync(w)) { try { await run(FFMPEG, ["-y", "-v", "error", "-f", "lavfi", "-i", "anullsrc=r=22050:cl=mono", "-t", String(Math.max(1.6, script.scenes[i].say.length / 14)), w]); } catch (e) { } }
          if (fs.existsSync(w)) { script.scenes[i]._sec = Number((await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", w], 20000)).trim()) || 0; parts.push(w); } else { script.scenes[i]._sec = 0; } }
        if (failed > script.scenes.length / 2) { parts.length = 0; console.error("Explainer: our free voice failed for " + failed + " scenes"); }
        if (parts.length === script.scenes.length) {
          // (the voice's lines and the quiet gaps may differ in sample rate: each is brought to 44.1 kHz mono, then joined, with a 0.25 s pause after each)
          const wav = path.join(work, "voice.wav"), a = ["-y", "-v", "error"]; parts.forEach(w => a.push("-i", w));
          const fc = parts.map((w, i) => `[${i}:a]aresample=44100,aformat=channel_layouts=mono,apad=pad_dur=0.25[a${i}]`).join(";") + ";" + parts.map((w, i) => `[a${i}]`).join("") + `concat=n=${parts.length}:v=0:a=1[out]`;
          a.push("-filter_complex", fc, "-map", "[out]", wav); await run(FFMPEG, a);
          if (fs.existsSync(wav)) { voiceFile = wav; by = "habit (free voice)"; }
        } else script.scenes.forEach(s => delete s._sec);
      } catch (e) { console.error("Explainer: joining the voice failed:", String(e.message).slice(0, 200)); script.scenes.forEach(s => delete s._sec); }
    }
    // (1 Jan, the first list video: 13 of 15 scenes came without a photo — the Telugu topic was being added to English
    // photo searches) the searches carry the script's ENGLISH subject; a topic in Telugu letters is never added
    const anchor = opt.anchor || script.subject || (/[A-Za-z]/.test(topic) && !/[\u0C00-\u0C7F]/.test(topic) ? topic : "");
    // a series (opt.series, e.g. "vizag-facts") numbers its videos: "DAY 1", "DAY 2"… on the last screen, counted here
    const SER = path.join(DATA_DIR, "explainer-series.json"); let ser = {}; try { ser = JSON.parse(fs.readFileSync(SER, "utf8")); } catch (e) { }
    if (opt.series && !opt.day) opt.day = "DAY " + ((ser[opt.series] || 0) + 1);
    const r = await render(script, Object.assign({ anchor }, opt, { voiceFile, work, music: opt.music || (reels.musicFile ? reels.musicFile("news") : "") }));
    if (opt.series) { ser[opt.series] = (ser[opt.series] || 0) + 1; try { fs.writeFileSync(SER, JSON.stringify(ser)); } catch (e) { } }
    // 🎨 the same reel asks Kaggle for painted pictures of its scenes; when they come back it is made again with them
    if (!opt.aiPics && opt.vidpics !== false && global.__vidPics && process.env.VIDPICS !== "0") {
      try { const keep = JSON.parse(JSON.stringify(script)); keep.scenes.forEach(x => { delete x._photo; delete x._sec; });
        const o = {}; for (const k of ["W", "H", "series", "day"]) if (opt[k] != null) o[k] = opt[k];
        r.vidpics = global.__vidPics.add({ title: script.title || topic, subject: script.subject || "", scenes: script.scenes, kind: "explainer", ref: path.basename(r.file), script: keep, opt: Object.assign(o, { topic }) }).id; } catch (e) { }
    }
    return Object.assign(r, { title: script.title, script, voice: by });
  }
  return { plan, render, make, KINDS, mapFor, soundBed };
};
