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
  { key: "news", name: "Vennela News", kind: "feed", cats: ["news"], slots: [8, 13, 19], on: true, tags: ["TeluguNews", "తెలుగువార్తలు", "Shorts"],
    about: "తెలుగు ట్రెండింగ్ వార్తలు, తటస్థంగా, మూలంతో" },
  { key: "facts", name: "నిజాలు", kind: "script", slots: [9, 18], on: true, about: "కొత్త నిజాలు, అరుదైన నిజాలు, ఎవరూ చెప్పని నిజాలు — ప్రతిదానికీ మూలం" },
  { key: "gita", name: "గీతా సారం", kind: "script", slots: [6], on: true, about: "రోజుకో భగవద్గీత శ్లోకం, సులభ అర్థం, నేటి జీవితంలో ఉదాహరణ" },
  { key: "beware", name: "జాగ్రత్త!", kind: "script", slots: [11, 20], on: true, about: "స్కామ్ హెచ్చరికలు, 30 సెకన్లలో ప్రభుత్వ పథకాలు" },
  { key: "stories", name: "కథల లోకం", kind: "script", slots: [17], on: true, about: "మహాభారతం, రామాయణం, పంచతంత్రం, నీతి కథలు — సిరీస్‌లుగా" },
  { key: "comedy", name: "హాస్య పాత్రలు", kind: "script", slots: [14, 21], on: true, about: "మన సొంత పాత్రల వెటకారం: కోతి స్వామి, చిలక జ్యోతిష్యుడు, దున్నపోతు ప్రొఫెసర్, బామ్మ జ్ఞానం" },
  { key: "bujji", name: "బుజ్జి బొమ్మలు", kind: "serial", slots: [], on: false, about: "మన పెద్ద కథ, భాగాలుగా (owner + Claude write it)" },
];

module.exports = function makeYtChannels({ DATA_DIR, yt, media, reels, ownBrain }) {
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

  async function postFeed(ch) {
    const since = Date.now() - 36 * 3600e3, used = new Set(st.used || []);
    const items = media.allItems().filter(i => !i.hidden && (ch.cats || []).includes(i.cat) && i.at > since && !used.has(String(i.id)) && reels.has(i.id))
      .sort((a, b) => (b.reelVoice === true) - (a.reelVoice === true) || b.at - a.at);
    // (26 Dec: the owner is a government employee — the conduct rules ask for neutrality) no party politics, elections or
    // criticism of the government on our channels; such news is simply skipped
    const POL = ch.noPolitics === false ? null : /వైసీపీ|వైఎస్సార్సీపీ|టీడీపీ|తెలుగుదేశం|జనసేన|బీజేపీ|కాంగ్రెస్|బీఆర్ఎస్|ఎన్నిక|ఓట్ల|ప్రతిపక్ష|విమర్శ|ఆరోపణ|నిరసన|ధర్నా|\b(ysrcp|ycp|tdp|janasena|bjp|congress|brs|election|opposition|protest|alleg)/i;
    const item = items.find(i => i.reelVoice === true && !(POL && POL.test(i.title + " " + (i.body || ""))));
    if (!item) return { wait: items.length ? "the newest videos have no voice yet (new ones get our free voice)" : "no new video yet" };
    const title = (await ownTitle(item, ch)) || String(item.title || "").slice(0, 90);
    const meta = { title: title.slice(0, 95), source: item.url || "", needSource: ch.key === "news",
      description: (String(item.body || "").slice(0, 1500) + (item.url ? "\n\nమూలం: " + item.url : "") + "\n\nAI సహాయంతో తయారైన వీడియో · " + ch.name + "\n" + (ch.tags || []).map(t => "#" + t).join(" ")).slice(0, 4900),
      tags: (ch.tags || []).concat(["Telugu", "Shorts"]) };
    const c = await check(reels.file(item.id), meta, item);
    if (!c.ok) { st.used.push(String(item.id)); save(); return { fail: "Habit's check stopped “" + item.title.slice(0, 60) + "”: " + c.why }; }
    const y = await yt.upload(reels.file(item.id), meta, ch.key);
    st.used = st.used.concat(String(item.id)).slice(-2000); save();
    return { ok: true, link: y.link, title: meta.title, sec: Math.round(c.sec) };
  }

  let busy = false;
  async function tick() {
    if (busy || !yt) return;
    busy = true;
    try {
      const now = ist(), day = now.toISOString().slice(0, 10), h = now.getUTCHours();
      for (const ch of channels()) {
        if (!ch.on || !yt.ready(ch.key)) continue;
        if ((st.rest[ch.key] || 0) > Date.now()) continue;
        const slot = (ch.slots || []).filter(s => s <= h && h < s + 3).pop();
        if (slot === undefined) continue;
        const k = ch.key + "|" + day + "|" + slot;
        if (st.done[k]) continue;
        if (ch.kind !== "feed") { if (!st.done[k + "|w"]) { st.done[k + "|w"] = 1; save(); note(ch.key, "connected, but its Short maker is still being built"); } continue; }
        let r;
        try { r = await postFeed(ch); } catch (e) { r = { fail: String(e.message || e) }; }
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

  function status() {
    const out = ["📺 Habit's YouTube channels (India time slots) · small brain titles: " + st.own.used + " used / " + st.own.tried + " tried"];
    for (const ch of channels()) {
      const ups = ((yt && yt.uploadsFor) ? yt.uploadsFor(ch.key) : []).slice(0, 3);
      out.push("• " + ch.name + " [" + ch.key + "] — " + (yt && yt.ready(ch.key) ? "connected ✓" : "not connected") + (ch.on ? "" : " · off") + " · " + ch.kind +
        " · slots " + ((ch.slots || []).join(", ") || "—") + ((st.rest[ch.key] || 0) > Date.now() ? " · ⏸ resting" : "") +
        (ups.length ? " · last: " + ups.map(u => u.title.slice(0, 40) + (u.stats ? " ▶" + (u.stats.viewCount || 0) : "")).join(" | ") : ""));
    }
    out.push("Recent:"); for (const l of (st.log || []).slice(0, 10)) out.push("  " + l.at.slice(5, 16).replace("T", " ") + " " + l.key + ": " + l.t);
    return out.join("\n");
  }
  return { tick, status, channels };
};
