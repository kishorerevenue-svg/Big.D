// 🗣 HABIT'S OWN EAR on the server (14 Dec): habit-speech — Whisper small that Habit taught real Telugu and office talk on
// Kaggle (exam: letters wrong on real Telugu 151% → 13.6% against plain Whisper small). It hears when the cloud ears
// (Gemini, Groq Whisper) are resting or fail, so the pet still understands. It installs itself the first time
// (python3 + faster-whisper, ~250 MB model); if that can't happen, it just stays off.
"use strict";
const path = require("path");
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
  setTimeout(() => start().catch(() => {}), 120e3).unref();      // warm up once after the server starts
  return { hear, start, status: () => ({ ready, note, ...stat }) };
};
