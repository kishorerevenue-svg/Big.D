// 🎙 (31 Dec, the owner: "the voice-over has no style, nobody wants to watch") a natural, lively Telugu voice for the YouTube
// Shorts: Google's Gemini speech model (free key we already have), told to read like an energetic news presenter.
// Only for Shorts (a few a day), with its own small daily count; if it can't, our own free Piper voice reads as before.
const fs = require("fs");
const path = require("path");
const { execFile } = require("child_process");
module.exports = function makeGtts({ DATA_DIR }) {
  const F = path.join(DATA_DIR, "gtts.json");
  let st = { day: "", used: 0, model: "", modelAt: 0, lastError: "", ok: 0 };
  try { st = Object.assign(st, JSON.parse(fs.readFileSync(F, "utf8"))); } catch (e) { }
  const save = () => { try { fs.writeFileSync(F, JSON.stringify(st)); } catch (e) { } };
  const key = () => process.env.GEMINI_API_KEY || "";
  const BASE = () => process.env.GEMINI_BASE || "https://generativelanguage.googleapis.com";
  const CAP = () => Number(process.env.GTTS_DAILY || 12);
  const VOICES = ["Puck", "Charon", "Kore", "Fenrir", "Aoede"];
  async function model() {
    if (process.env.GEMINI_TTS_MODEL) return process.env.GEMINI_TTS_MODEL;
    if (st.model && Date.now() - st.modelAt < 3 * 86400e3) return st.model;
    const r = await fetch(BASE() + "/v1beta/models?pageSize=200", { headers: { "x-goog-api-key": key() }, signal: AbortSignal.timeout(15000) });
    const j = await r.json();
    const names = (j.models || []).map(m => String(m.name || "").replace(/^models\//, "")).filter(n => /tts/i.test(n));
    // the newest flash speech model first (cheaper limits), then any other
    names.sort((a, b) => (/flash/.test(b) - /flash/.test(a)) || b.localeCompare(a, undefined, { numeric: true }));
    if (!names.length) throw new Error("no speech model on this key");
    st.model = names[0]; st.modelAt = Date.now(); save();
    return st.model;
  }
  const ready = () => !!key() && process.env.GTTS !== "0";
  async function speak(text, wavOut, { voice = "Puck", style = "" } = {}) {
    if (!ready()) throw new Error("no Gemini key");
    const day = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
    if (st.day !== day) { st.day = day; st.used = 0; }
    if (st.used >= CAP()) throw new Error("today's Gemini voice count is used");
    const m = await model();
    // (2 Jan, the owner: in one Short the voice first said "I am … anchor" — words that were not in the text, so the captions
    // ran ahead of the voice) the voice reads the text WORD FOR WORD: no greeting, no name, no channel, nothing added
    const prompt = (style || "Read this Telugu news aloud like an energetic, warm Telugu TV news presenter: clear, lively, natural pace, with excitement on the big words.") + " Read ONLY the text below, word for word, from its first word: do not add any greeting, introduction, your name, the channel's name or any closing line.\n\n" + text;
    const r = await fetch(BASE() + "/v1beta/models/" + encodeURIComponent(m) + ":generateContent", { method: "POST", signal: AbortSignal.timeout(120000),
      headers: { "x-goog-api-key": key(), "content-type": "application/json" },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: VOICES.includes(voice) ? voice : "Puck" } } } } }) });
    const j = await r.json().catch(() => ({}));
    st.used++; save();
    if (!r.ok) { st.lastError = ((j.error && j.error.message) || "HTTP " + r.status).slice(0, 200); if (r.status === 404) st.model = ""; save(); throw new Error(st.lastError); }
    const part = (((j.candidates || [])[0] || {}).content || {}).parts || [];
    const inl = (part.find(p => p.inlineData) || {}).inlineData;
    if (!inl || !inl.data) { st.lastError = "no audio came back"; save(); throw new Error(st.lastError); }
    const rate = Number((String(inl.mimeType || "").match(/rate=(\d+)/) || [])[1] || 24000);
    const pcm = wavOut + ".pcm"; fs.writeFileSync(pcm, Buffer.from(inl.data, "base64"));
    await new Promise((res, rej) => execFile(process.env.FFMPEG || "ffmpeg", ["-y", "-v", "error", "-f", "s16le", "-ar", String(rate), "-ac", "1", "-i", pcm, "-af", "loudnorm=I=-15:TP=-1.5", wavOut], { timeout: 60000 }, e => e ? rej(e) : res()));
    try { fs.unlinkSync(pcm); } catch (e) { }
    st.ok++; st.lastError = ""; save();
    return wavOut;
  }
  const status = () => ({ on: ready(), model: st.model, today: st.used, cap: CAP(), ok: st.ok, lastError: st.lastError });
  return { speak, ready, status };
};
