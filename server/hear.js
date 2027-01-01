// 🎙 Smart listening (7 Dec): the app records your voice itself (no voice-typing beeps, no stopping at a short pause) and
// sends it here; a big brain writes down what you said, in mixed Telugu + English, knowing the app's own words.
// Gemini first (it hears Telugu very well), then Groq's free Whisper. The sound is never kept or logged.
"use strict";
const SYSTEM = `You are a transcriber: you write down what a person said, exactly, and nothing else. You NEVER answer the person, never translate, never explain.
The speaker is from Andhra Pradesh and often mixes Telugu and English in one sentence. Write Telugu words in Telugu script and English words in English letters, the way they were spoken (for example: pet, upload, screenshot, photos, analysis, app, Habit, Lab, mission, junior, server, update, file, letter, office, Tahsildar).
Keep the speaker's meaning. Never turn a word into a different, rude or unrelated word: when a word is unclear, choose the most likely word for someone talking to a helpful phone app.
Remove only stutters and accidental repeats (e.g. "కానీ కానీ" → "కానీ") and fillers (అ, ఆ, umm). Add normal punctuation.
If there is no speech at all, reply with exactly: (nothing)
Reply with only the words.`;
module.exports = function makeHear({ learn, shelf, lists, DATA_DIR, ownEar }) {
  // 🗣 THE KINDS OF THINGS PEOPLE SAY (13 Dec, the owner: "learning a skill and taking someone's data are different — the ear
  // should learn the TYPES of voice commands"). The sound is never kept. Only the shape of what was said is counted —
  // numbers become {n}, anything with a phone number or an email is dropped — and a shape is used only once it has come
  // up at least 3 times (common ways of asking, not one person's private sentence). The ear's training (Kaggle,
  // habit_speech.py) has free voices say these shapes, so Habit's own ear learns how people really ask, with no one's voice.
  const fsx = require("fs"), pathx = require("path");
  const PF = DATA_DIR ? pathx.join(DATA_DIR, "hearpatterns.json") : "";
  let pats = {}; try { if (PF) pats = JSON.parse(fsx.readFileSync(PF, "utf8")); } catch (e) { }
  let patSave = null;
  function frame(t) {
    let x = String(t || "");
    if (/\S+@\S+\.\S+/.test(x) || /(\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}/.test(x)) return "";      // never a phone number or an email
    x = x.replace(/\d+(?:[\/\-.]\d+)*[A-Za-z]?/g, "{n}").replace(/\s+/g, " ").trim();
    const w = x.split(" ").length; if (w < 2 || w > 14) return "";
    return x;
  }
  function notePattern(t) {
    const f = frame(t); if (!f || !PF) return;
    const e = pats[f] || (pats[f] = { n: 0 }); e.n++; e.at = Date.now();
    const keys = Object.keys(pats); if (keys.length > 4000) keys.sort((a, b) => (pats[a].n - pats[b].n) || (pats[a].at - pats[b].at)).slice(0, keys.length - 3000).forEach(k => delete pats[k]);
    clearTimeout(patSave); patSave = setTimeout(() => { try { fsx.writeFileSync(PF, JSON.stringify(pats)); } catch (e) { } }, 5000);
  }
  // 🎯 LISTENING FOR THE RIGHT WORDS (13 Dec, the owner: "not only the G.O.s — people ask addresses, places, names, numbers:
  // how does the ear get those right?"). Big speech systems are tuned by "context": they are told the words this person
  // is likely to say. Habit gives its ear: the Acts on its shelf (most-asked first), office and land words, places in
  // the district — an open list that grows by itself — and every repair it learned (a word misheard twice is fixed
  // straight away next time). Numbers are written as digits, in the forms offices use.
  if (lists) try { lists.seed("hear-words", ["Tahsildar", "MRO", "RDO", "VRO", "VRA", "Collector", "Joint Collector", "Mandal", "Pendurthi", "Visakhapatnam", "Anakapalli", "Sabbavaram",
    "Anandapuram", "Bheemunipatnam", "Padmanabham", "Gajuwaka", "Pedagantyada", "Gopalapatnam", "Chinagadili", "Seethammadhara", "Maharanipeta", "Mulagada", "Kothavalasa",
    "Survey No.", "Sy.No.", "pattadar passbook", "Adangal", "1-B", "ROR", "mutation", "Meebhoomi", "Inam", "assignment", "22A", "prohibited list", "encroachment",
    "Dharani", "Webland", "Aadhaar", "ration card", "pension", "caste certificate", "income certificate", "Spandana", "grievance", "G.O.Ms.No.", "Memo", "proceedings",
    "Revenue Divisional Officer", "Village Secretariat", "ward", "door number", "pin code"], "words, names and places people in Andhra Pradesh (especially around Visakhapatnam) say to a phone helper that voice typing often mishears: revenue and land terms, office names and posts, scheme names, mandals, villages and towns of north coastal Andhra, hospitals, bus stands, landmarks — each item one exact word or name as it is written"); } catch (e) { }
  function vocab() {
    const out = [];
    try { if (shelf && shelf.hearWords) out.push(...shelf.hearWords(20)); } catch (e) { }
    try { if (lists) out.push(...lists.all("hear-words").slice(0, 80)); } catch (e) { }
    return [...new Set(out.map(w => String(w).trim()).filter(Boolean))];
  }
  const fix = t => { try { return shelf && shelf.fixText ? shelf.fixText(t) : t; } catch (e) { return t; } };
  /** Junk instead of speech: the word list echoed back, file names, or a run of numbers with no real words. */
  function junk(t) {
    const s = String(t || ""); if (!s) return false;
    if (/\.(pdf|docx?|html?)\b/i.test(s)) return true;
    const toks = s.split(/[\s,]+/).filter(Boolean); if (toks.length < 4) return false;
    const numeric = toks.filter(x => /\d/.test(x) && !/^\d{1,3}[A-Za-z]?$/.test(x)).length;
    if (numeric / toks.length > 0.4) return true;
    const V = new Set(vocab().map(w => w.toLowerCase()));
    const echoed = s.split(/,\s*/).filter(x => V.has(x.trim().toLowerCase())).length;
    return echoed >= 4;
  }
  const v = { day: "", gem: 0, groq: 0 };
  const today = () => { const d = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10); if (v.day !== d) Object.assign(v, { day: d, gem: 0, groq: 0 }); };
  const clean = t => { t = String(t || "").replace(/^["“'\s]+|["”'\s]+$/g, "").trim(); return /^\(?nothing\)?\.?$/i.test(t) ? "" : t.slice(0, 4000); };
  async function viaGemini(b64, lang, hint) {
    const r = await learn.gemini({ system: SYSTEM, maxTokens: 900, search: false, messages: [{ role: "user", content: [
      { type: "document", source: { type: "base64", media_type: "audio/wav", data: b64 } },
      { type: "text", text: "Write down this speech." + (lang ? " The app's language is " + lang + "." : "") + (hint ? " The person is on this screen of the app: " + hint + "." : "") +
        " Words and names this person often says (when a sound is close to one of these, it is most likely that one): " + vocab().slice(0, 90).join(", ") + "." +
        " If two or more different people speak (different voices), write each person's words on a new line starting with 'Person 1:', 'Person 2:'… — the same voice always keeps its number; one person alone: no labels." +
        " Write numbers as digits in the usual office forms: survey numbers like 123/4A, door numbers like 12-3-45, G.O. numbers like G.O.Ms.No.123, phone numbers in groups, money like ₹5,000." }] }] });
    return fix(clean(r.text));
  }
  async function viaGroq(buf, lang, hint, bare) {
    const key = String(process.env.GROQ_API_KEY || "").trim();
    if (!key) throw new Error("no Groq key");
    const f = new FormData();
    f.append("file", new Blob([buf], { type: "audio/wav" }), "talk.wav");
    f.append("model", process.env.GROQ_STT_MODEL || "whisper-large-v3");
    if (/^te/i.test(lang)) f.append("language", "te");
    // (Whisper reads only about 220 tokens of prompt: the most useful words first)
    // (13 Dec: a long word list made Whisper write the list back instead of the speech — keep it short, words only)
    if (!bare) f.append("prompt", ("Telugu and English mixed. " + vocab().filter(w => /^[\p{L} .'-]+$/u.test(w)).slice(0, 14).join(", ") + ".").slice(0, 300));
    f.append("response_format", "verbose_json");   // (it also says which language it heard)
    const r = await fetch((process.env.GROQ_BASE || "https://api.groq.com/openai/v1").replace(/\/+$/, "") + "/audio/transcriptions",
      { method: "POST", headers: { authorization: "Bearer " + key }, body: f, signal: AbortSignal.timeout(30000) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error((j.error && j.error.message) || "Groq " + r.status), { status: r.status });
    // (1 Jan night, the owner: he spoke Telugu and the pet wrote "Tell me, tell me in detail…") Whisper, not told the
    // language, HEARD Telugu but wrote an English translation: then it is asked again, told that it is Telugu
    const heard = String(j.language || "").toLowerCase();
    if (!/^te/i.test(lang) && /^(te|telugu)$/.test(heard) && !/[\u0C00-\u0C7F]/.test(String(j.text || "")) && !bare) {
      console.log("Smart listening: Whisper heard Telugu but wrote English — hearing it again as Telugu");
      try { return await viaGroq(buf, "te", hint, true); } catch (e) { }
    }
    return fix(clean(j.text));
  }
  /** b64: a WAV (16 kHz mono). Returns { text, via } or throws. */
  // 🧠 Smart cutting (the owner, 10 Dec: "keep listening, and when it feels the question is complete, send it to the brain"):
  // at a short pause the phone asks whether what was said so far is a finished thought. It is NOT finished when it ends
  // in a joining word ("and", "అంటే", "ఇంకా", "ఎందుకంటే"…), is a bare one-word start, or trails off; otherwise it is.
  const JOIN = /(?:^|\s)(and|or|but|so|because|then|the|a|an|to|of|in|on|for|with|about|like|that|which|if|when|um+|uh+|hmm+|మరియు|ఇంకా|అంటే|కానీ|ఎందుకంటే|అయితే|తర్వాత|తరువాత|లేదా|అని|అలాగే|మరి|ఆ|ఈ|అది|ఇది|అంటే\s*ఏంటంటే|ఏంటంటే|ఎలాగంటే|కూడా|ఉదాహరణకు|అంతే\s*కాకుండా)[\s,.…-]*$/i;
  function complete(t) {
    const s = String(t || "").replace(/\s+/g, " ").trim();
    if (!s) return false;
    if (/[?？!।]$/.test(s)) return true;
    if (/(\.\.\.|…|,|-)$/.test(s)) return false;
    if (JOIN.test(s)) return false;
    const words = s.split(" ").length;
    if (words < 2 && !/^(stop|ok|okay|yes|no|bye|hello|hi|చాలు|సరే|అవును|వద్దు|ఆపు|హలో|బై|thanks|థాంక్స్)$/i.test(s.replace(/[.!?]/g, ""))) return false;
    return true;
  }

  // (12 Dec: the pet showed "writing it down" for 42 s and then "didn't understand": Gemini was out of its free share and
  // kept the voice waiting past the phone's 45 s.) Each way gets a short time; after Gemini fails on a voice, Whisper
  // goes first for 10 minutes; the whole hearing stays within about 25 seconds.
  let gemVoiceBadUntil = 0;
  const within = (p, ms, what) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error(what + " took too long")), ms))]);
  async function hear(b64, lang, hint, quick) {
    const r = await hear1(b64, lang, hint, quick);
    if (!quick && r && r.text) try { notePattern(r.text); } catch (e) { }
    return r;
  }
  async function hear1(b64, lang, hint, quick) {
    today();
    if (Date.now() < gemVoiceBadUntil) quick = true;            // Whisper first while Gemini is struggling
    const buf = Buffer.from(String(b64 || ""), "base64");
    if (buf.length < 16000 || buf.length > 4.5e6 || buf.slice(0, 4).toString() !== "RIFF") throw Object.assign(new Error("Bad sound."), { status: 400 });
    const errs = [];
    // (a quick look at a pause goes to Whisper first: fast, and it keeps Gemini's daily voice share for the real hearing)
    if (!quick && learn.geminiOn() && v.gem < Number(process.env.VOICE_GEM_DAILY || 400)) {
      try { const t = await within(viaGemini(b64, lang, hint), 11000, "Gemini"); v.gem++; if (junk(t)) throw new Error("junk instead of speech"); return { text: t, via: "gemini", complete: complete(t) }; }
      catch (e) { gemVoiceBadUntil = Date.now() + 10 * 60e3; errs.push("Gemini: " + String(e.message || e).slice(0, 80)); }
    }
    try {
      let t = await within(viaGroq(buf, lang, hint), 13000, "Whisper"); v.groq++;
      if (junk(t)) { console.error("Smart listening: Whisper wrote junk, hearing again without the word list"); t = await within(viaGroq(buf, lang, hint, true), 10000, "Whisper"); v.groq++; if (junk(t)) throw new Error("junk instead of speech"); }
      // Telugu said, but written in English letters ("letter ni PGRS ki reply rastu"): hear it again as Telugu
      const roman = (t.match(/\b(ki|ni|lo|ka|cheyi|cheyyi|chey|chesi|nunchi|varu|garu|rastu|raayi|kosam|ledu|undi|unnayi|ante|kuda|enti|naku|meeru|ivvu|istunnattu|cheppu|kavali|chudu|emaina|ippudu)\b/gi) || []).length;
      if (!/^te/i.test(lang) && roman >= 3) { try { const t2 = await within(viaGroq(buf, "te", hint), 8000, "Whisper"); v.groq++; if (t2) t = t2; } catch (e) { } }
      return { text: t, via: "whisper", complete: complete(t) };
    } catch (e) { errs.push("Whisper: " + String(e.message || e).slice(0, 80)); }
    if (quick && learn.geminiOn() && v.gem < Number(process.env.VOICE_GEM_DAILY || 400)) {
      try { const t = await within(viaGemini(b64, lang, hint), 11000, "Gemini"); v.gem++; return { text: t, via: "gemini", complete: complete(t) }; } catch (e) { gemVoiceBadUntil = Date.now() + 10 * 60e3; errs.push("Gemini: " + String(e.message || e).slice(0, 80)); }
    }
    // 🗣 Habit's own ear (habit-speech on the server): when the cloud ears are resting or failed
    if (ownEar) {
      try { const t = fix(await ownEar.hear(b64, lang)); if (t && !junk(t)) { v.own = (v.own || 0) + 1; return { text: t, via: "own", complete: complete(t) }; } }
      catch (e) { errs.push("own ear: " + String(e.message || e).slice(0, 60)); }
    }
    console.error("Smart listening: couldn't write it down (" + errs.join("; ") + ")");
    throw Object.assign(new Error("Couldn't write it down just now."), { status: 503 });
  }
  return { hear, complete, junk, status: () => (today(), { gemini: v.gem, whisper: v.groq }) };
};
