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
module.exports = function makeHear({ learn }) {
  const v = { day: "", gem: 0, groq: 0 };
  const today = () => { const d = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10); if (v.day !== d) Object.assign(v, { day: d, gem: 0, groq: 0 }); };
  const clean = t => { t = String(t || "").replace(/^["“'\s]+|["”'\s]+$/g, "").trim(); return /^\(?nothing\)?\.?$/i.test(t) ? "" : t.slice(0, 4000); };
  async function viaGemini(b64, lang, hint) {
    const r = await learn.gemini({ system: SYSTEM, maxTokens: 900, search: false, messages: [{ role: "user", content: [
      { type: "document", source: { type: "base64", media_type: "audio/wav", data: b64 } },
      { type: "text", text: "Write down this speech." + (lang ? " The app's language is " + lang + "." : "") + (hint ? " The person is on this screen of the app: " + hint + "." : "") }] }] });
    return clean(r.text);
  }
  async function viaGroq(buf, lang, hint) {
    const key = String(process.env.GROQ_API_KEY || "").trim();
    if (!key) throw new Error("no Groq key");
    const f = new FormData();
    f.append("file", new Blob([buf], { type: "audio/wav" }), "talk.wav");
    f.append("model", process.env.GROQ_STT_MODEL || "whisper-large-v3");
    if (/^te/i.test(lang)) f.append("language", "te");
    f.append("prompt", "Telugu and English mixed. Habit app, pet, upload, screenshot, Lab, mission, junior, Tahsildar. " + String(hint || "").slice(0, 150));
    f.append("response_format", "json");
    const r = await fetch((process.env.GROQ_BASE || "https://api.groq.com/openai/v1").replace(/\/+$/, "") + "/audio/transcriptions",
      { method: "POST", headers: { authorization: "Bearer " + key }, body: f, signal: AbortSignal.timeout(30000) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error((j.error && j.error.message) || "Groq " + r.status), { status: r.status });
    return clean(j.text);
  }
  /** b64: a WAV (16 kHz mono). Returns { text, via } or throws. */
  async function hear(b64, lang, hint) {
    today();
    const buf = Buffer.from(String(b64 || ""), "base64");
    if (buf.length < 16000 || buf.length > 4.5e6 || buf.slice(0, 4).toString() !== "RIFF") throw Object.assign(new Error("Bad sound."), { status: 400 });
    const errs = [];
    if (learn.geminiOn() && v.gem < Number(process.env.VOICE_GEM_DAILY || 400)) {
      try { const t = await viaGemini(b64, lang, hint); v.gem++; return { text: t, via: "gemini" }; } catch (e) { errs.push("Gemini: " + String(e.message || e).slice(0, 80)); }
    }
    try {
      let t = await viaGroq(buf, lang, hint); v.groq++;
      // Telugu said, but written in English letters ("letter ni PGRS ki reply rastu"): hear it again as Telugu
      const roman = (t.match(/\b(ki|ni|lo|ka|cheyi|cheyyi|chey|chesi|nunchi|varu|garu|rastu|raayi|kosam|ledu|undi|unnayi|ante|kuda|enti|naku|meeru|ivvu|istunnattu|cheppu|kavali|chudu|emaina|ippudu)\b/gi) || []).length;
      if (!/^te/i.test(lang) && roman >= 3) { try { const t2 = await viaGroq(buf, "te", hint); v.groq++; if (t2) t = t2; } catch (e) { } }
      return { text: t, via: "whisper" };
    } catch (e) { errs.push("Whisper: " + String(e.message || e).slice(0, 80)); }
    console.error("Smart listening: couldn't write it down (" + errs.join("; ") + ")");
    throw Object.assign(new Error("Couldn't write it down just now."), { status: 503 });
  }
  return { hear, status: () => (today(), { gemini: v.gem, whisper: v.groq }) };
};
