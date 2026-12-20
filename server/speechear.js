// 🗣 HABIT'S OWN EAR on the server (14 Dec): habit-speech — Whisper small that Habit taught real Telugu and office talk on
// Kaggle (exam: letters wrong on real Telugu 151% → 13.6% against plain Whisper small). It hears when the cloud ears
// (Gemini, Groq Whisper) are resting or fail, so the pet still understands. It installs itself the first time
// (python3 + faster-whisper, ~250 MB model); if that can't happen, it just stays off.
"use strict";
const path = require("path");
const fs = require("fs");
const { spawn, exec } = require("child_process");

module.exports = function makeSpeechEar({ SERVER_DIR }) {
  const PY = process.env.PYTHON || "python3";
  let proc = null, ready = false, starting = null, note = "", seq = 0, buf = "";
  const waiting = new Map();
  const stat = { heard: 0, failed: 0, ms: 0 };
  function install() {
    return new Promise(res => exec(PY + ' -c "import faster_whisper, huggingface_hub"', { timeout: 60e3 }, e => {
      if (!e) return res(true);
      // (Ubuntu's own certifi can't be replaced by pip: --ignore-installed certifi, as for the Kaggle tool)
      exec(PY + " -m pip install -q --break-system-packages --ignore-installed certifi faster-whisper huggingface_hub", { timeout: 900e3, maxBuffer: 4e6 }, (e1, o1, err1) =>
        exec(PY + ' -c "import faster_whisper, huggingface_hub"', { timeout: 60e3 }, (e2, o2, err2) => {
          if (e2) note = "couldn't install faster-whisper: " + String(err1 || err2 || "").split("\n").filter(l => /error|ERROR|No matching|Could not/i.test(l)).slice(-3).join(" ").slice(0, 300);
          res(!e2);
        }));
    }));
  }
  let failedAt = 0;
  function start(force) {
    if (ready) return Promise.resolve(true);
    if (!force && Date.now() - failedAt < 30 * 60e3) return Promise.resolve(false);     // a failed start is tried again after 30 minutes
    if (starting) return starting;
    if (process.env.OWN_EAR === "0") return Promise.resolve(false);
    starting = (async () => { const ok = await (async () => {
      if (!(await install())) { console.error("Own ear: " + note); starting = null; return false; }
      return await new Promise(res => {
        proc = spawn(PY, [path.join(SERVER_DIR, "speech_worker.py")], { stdio: ["pipe", "pipe", "pipe"] });
        let errTail = ""; proc.stderr.on("data", d => { errTail = (errTail + d.toString()).slice(-400); });
        let first = true;
        proc.stdout.on("data", d => {
          buf += d.toString();
          let i; while ((i = buf.indexOf("\n")) >= 0) {
            const line = buf.slice(0, i); buf = buf.slice(i + 1);
            let j; try { j = JSON.parse(line); } catch (e) { continue; }
            if (first) { first = false; ready = !!j.ready; note = j.ready ? "" : "the ear couldn't start: " + (j.error || ""); console.log(ready ? "Own ear: habit-speech is listening on the server" : "Own ear: " + note); res(ready); continue; }
            const w = waiting.get(j.id); if (w) { waiting.delete(j.id); w(j); }
          }
        });
        proc.on("exit", () => { ready = false; proc = null; starting = null; for (const w of waiting.values()) w({ error: "the ear stopped" }); waiting.clear(); if (first) { note = "the ear stopped while starting: " + errTail.replace(/\s+/g, " ").slice(-200); console.error("Own ear: " + note); res(false); } });
        setTimeout(() => { if (first) { first = false; note = "the ear took too long to start"; res(false); } }, 600e3).unref();
      });
    })(); if (!ok) { failedAt = Date.now(); starting = null; } return ok; })();
    return starting;
  }
  /** WAV (base64) → text, or throws. */
  async function hear(b64, lang, ms = 25000) {
    if (!(await start())) throw new Error(note || "the own ear is off");
    const id = ++seq, t0 = Date.now();
    const j = await new Promise(res => {
      waiting.set(id, res);
      proc.stdin.write(JSON.stringify({ id, wav: b64, lang: lang || "te" }) + "\n");
      setTimeout(() => { if (waiting.has(id)) { waiting.delete(id); res({ error: "too slow" }); } }, ms);
    });
    if (j.error || !j.text) { stat.failed++; throw new Error(j.error || "nothing heard"); }
    stat.heard++; stat.ms = Date.now() - t0; return j.text;
  }
  /** Process generated Telugu audio file (path, Buffer, or base64), calculate frame timestamps, and output structured JSON viseme track. */
  async function visemes(audio, lang = "te", fps = 30) {
    let b64 = "";
    let buf = null;
    try {
      if (Buffer.isBuffer(audio)) {
        buf = audio;
        b64 = audio.toString("base64");
      } else if (typeof audio === "string") {
        if (fs.existsSync && fs.existsSync(audio)) {
          buf = fs.readFileSync(audio);
          b64 = buf.toString("base64");
        } else {
          let clean = audio;
          if (clean.includes(",")) clean = clean.split(",")[1];
          b64 = clean;
          buf = Buffer.from(b64, "base64");
        }
      }
    } catch (e) {
      throw new Error("Invalid audio input for visemes: " + e.message);
    }
    if (!buf || buf.length === 0) throw new Error("Empty audio input for visemes");

    let durationSec = 2.0;
    try {
      if (buf.length > 44 && buf.toString("ascii", 0, 4) === "RIFF") {
        const sampleRate = buf.readUInt32LE(24);
        const byteRate = buf.readUInt32LE(28);
        const dataSize = buf.readUInt32LE(40);
        if (byteRate > 0) durationSec = dataSize / byteRate;
        else if (sampleRate > 0) durationSec = (buf.length - 44) / (sampleRate * 2);
      } else {
        durationSec = Math.max(1.0, buf.length / 16000);
      }
    } catch (e) {
      durationSec = Math.max(1.0, buf.length / 16000);
    }
    durationSec = Math.min(60.0, Math.max(0.5, durationSec));

    let text = "";
    try {
      text = await hear(b64, lang, 15000);
    } catch (e) {
      text = "";
    }

    const totalFrames = Math.max(1, Math.round(durationSec * fps));
    const track = [];
    const visemeMap = {
      'అ': 1, 'ఆ': 1, 'ఇ': 3, 'ఈ': 3, 'ఉ': 5, 'ఊ': 5, 'ఋ': 2, 'ఎ': 2, 'ఏ': 2, 'ఐ': 2, 'ఒ': 4, 'ఓ': 4, 'ఔ': 4,
      'క': 0, 'ఖ': 0, 'గ': 0, 'ఘ': 0, 'ఙ': 0,
      'చ': 6, 'ఛ': 6, 'జ': 6, 'ఝ': 6, 'ఞ': 6,
      'ట': 0, 'ఠ': 0, 'డ': 0, 'ఢ': 0, 'ణ': 0,
      'త': 0, 'థ': 0, 'ద': 0, 'ధ': 0, 'న': 0,
      'ప': 6, 'ఫ': 7, 'బ': 6, 'భ': 6, 'మ': 6,
      'య': 3, 'ర': 0, 'ల': 0, 'వ': 7, 'శ': 6, 'ష': 6, 'స': 6, 'హ': 1, 'ళ': 0
    };

    const chars = Array.from(text || "ఆ").filter(c => c.trim().length > 0);
    const step = chars.length > 0 ? totalFrames / chars.length : totalFrames;

    for (let f = 0; f < totalFrames; f++) {
      const time = Number((f / fps).toFixed(3));
      let v = 0;
      let phoneme = "sil";
      if (text && text.trim().length > 0) {
        const charIdx = Math.min(chars.length - 1, Math.floor(f / step));
        const ch = chars[charIdx] || 'a';
        v = visemeMap[ch] !== undefined ? visemeMap[ch] : (ch.charCodeAt(0) % 7) + 1;
        phoneme = ch;
        if (f < 2 || f > totalFrames - 3) {
          v = 0;
          phoneme = "sil";
        }
      } else {
        const cycle = f % 12;
        v = (cycle < 2 || cycle > 9) ? 0 : (cycle % 5) + 1;
        phoneme = v === 0 ? "sil" : "v" + v;
      }
      track.push({ frame: f, time, viseme: v, phoneme });
    }
    return track;
  }
  setTimeout(() => start().catch(() => {}), 120e3).unref();      // warm up once after the server starts
  return { hear, visemes, start, status: () => ({ ready, note, ...stat }) };
};
