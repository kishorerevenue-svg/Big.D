// 🎞️ Animated story videos (2 Jan, the owner: "your videos are the worst — at least reach the examples I gave": continuous
// animated cut-away stories, the voice telling it, the words lighting up as they are said). A story is a list of scenes;
// each scene says one or two sentences and moves the drawn world (toon/<world>.py) to a new state with the camera. The
// voice is made scene by scene, so each scene lasts exactly as long as its words; inside a scene the words are laid on
// the voice's real spoken stretches (silencedetect), and the captions light up word by word (karaoke).
const fs = require("fs");
const path = require("path");
const { execFile } = require("child_process");

module.exports = function makeAnimStory({ DATA_DIR, reels, freeVoice }) {
  const DIR = path.join(DATA_DIR, "explainer"); try { fs.mkdirSync(DIR, { recursive: true }); } catch (e) { }
  const FONTS = path.join(__dirname, "fonts");
  const run = (cmd, args, ms = 900000) => new Promise((res, rej) => execFile(cmd, args, { timeout: ms, maxBuffer: 1 << 26 }, (e, out, err) => e ? rej(new Error(String(err || e.message).slice(-500))) : res(String(out) + String(err || ""))));
  const secs = async f => Number((await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f], 30000)).trim()) || 0;
  const ts = t => { t = Math.max(0, t); const h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = (t % 60).toFixed(2).padStart(5, "0"); return `${h}:${String(m).padStart(2, "0")}:${s}`; };
  const esc = s => String(s || "").replace(/[{}\\]/g, "").replace(/\n/g, " ");

  async function spans(wav, dur) {
    const out = await new Promise(res => execFile("ffmpeg", ["-v", "info", "-i", wav, "-af", "silencedetect=noise=-32dB:d=0.22", "-f", "null", "-"], { timeout: 60000, maxBuffer: 8e6 }, (e, so, se) => res(String(se || ""))));
    const sil = []; let st = null;
    for (const m of out.matchAll(/silence_(start|end): (-?[\d.]+)/g)) { if (m[1] === "start") st = Math.max(0, Number(m[2])); else if (st != null) { sil.push([st, Number(m[2])]); st = null; } }
    if (st != null) sil.push([st, dur]);
    const sp = []; let t = 0; for (const [a, b] of sil) { if (a - t > 0.1) sp.push([t, a]); t = b; } if (dur - t > 0.1) sp.push([t, dur]);
    return sp.length ? sp : [[0, dur]];
  }

  /** the voice of one scene: Google's lively voice when it has room, else our own free Telugu voice */
  async function voiceOf(text, wav, who) {
    if (reels && reels.gtts && reels.gtts.ready()) {
      try { await reels.gtts.speak(text, wav, { voice: "Puck", style: "Tell this like a friendly, confident Telugu explainer on YouTube: warm, lively, clear, natural pace, a little excitement on the key words." }); if (fs.existsSync(wav)) return "gemini"; } catch (e) { }
    }
    if (freeVoice && freeVoice.ready && !freeVoice.ok()) { try { await Promise.race([freeVoice.ready(), new Promise(r => setTimeout(r, 180000))]); } catch (e) { } }
    if (freeVoice && freeVoice.ok()) { await freeVoice.speak(text, who || "teacher", wav); return "habit (free voice)"; }
    throw new Error("no voice is ready");
  }

  function assFile(W, H, title, scenes, file) {
    const yC = Math.round(H * 0.655);
    const head = `[Script Info]\nScriptType: v4.00+\nPlayResX: ${W}\nPlayResY: ${H}\nWrapStyle: 2\nScaledBorderAndShadow: yes\n\n[V4+ Styles]\n` +
      "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\n" +
      `Style: Cap,Hind Guntur,${Math.round(W * 0.095)},&H00FFFFFF,&H00FFFFFF,&H00101010,&H99000000,-1,0,0,0,100,100,0,0,1,${Math.round(W * 0.009)},${Math.round(W * 0.004)},5,30,30,0,1\n` +
      `Style: Title,Hind Guntur,${Math.round(W * 0.075)},&H00FFFFFF,&H00FFFFFF,&H00000000,&HC0000000,-1,0,0,0,100,100,0,0,3,${Math.round(W * 0.018)},0,8,40,40,${Math.round(H * 0.07)},1\n` +
      `Style: End,Hind Guntur,${Math.round(W * 0.07)},&H00FFFFFF,&H00FFFFFF,&H00000000,&H90000000,-1,0,0,0,100,100,0,0,1,5,2,5,40,40,0,1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n`;
    const ev = [];
    // the title on top, for the first scene (a question that makes people stay)
    if (title) ev.push(`Dialogue: 2,${ts(0)},${ts(Math.max(2.5, scenes[0].dur))},Title,,0,0,0,,{\\fad(200,300)\\1c&HFFFFFF&\\3c&H1A1AE8&\\4c&H1A1AE8&}${esc(title)}`);
    // karaoke: up to 3 words (or 18 letters) at a time; the word being said is yellow and a little bigger
    for (const sc of scenes) {
      const words = sc.words; if (!words.length) continue;
      const lines = []; let cur = [];
      for (const w of words) { const txt = cur.map(x => x.w).join(" "); if (cur.length && (cur.length >= 3 || (txt + " " + w.w).length > 18 || /[.!?,]$/.test(cur[cur.length - 1].w))) { lines.push(cur); cur = []; } cur.push(w); }
      if (cur.length) lines.push(cur);
      lines.forEach((ln, li) => {
        const a = ln[0].s, b = li < lines.length - 1 ? lines[li + 1][0].s : Math.max(ln[ln.length - 1].e, a + 0.5);
        ln.forEach((w, wi) => {
          const s0 = wi === 0 ? a : w.s, s1 = wi < ln.length - 1 ? ln[wi + 1].s : b;
          const text = ln.map((x, xi) => xi === wi ? `{\\1c&H00D7FF&\\fscx112\\fscy112}${esc(x.w)}{\\1c&HFFFFFF&\\fscx100\\fscy100}` : esc(x.w)).join(" ");
          ev.push(`Dialogue: 4,${ts(s0)},${ts(s1)},Cap,,0,0,0,,{\\pos(${W / 2},${yC})${wi === 0 ? "\\fscx90\\fscy90\\t(0,90,\\fscx100\\fscy100)" : ""}}${text}`);
        });
      });
    }
    fs.writeFileSync(file, head + ev.join("\n") + "\n");
  }

  /** story: {title, world:"ground", scenes:[{say, to, cam, tags, glide}], music?} → {file, url-name, seconds, voice} */
  async function make(story, opt = {}) {
    const W = opt.W || 720, H = opt.H || 1280, world = String(story.world || "ground").replace(/[^a-z]/g, "");
    const py = path.join(__dirname, "toon", world + ".py"); if (!fs.existsSync(py)) throw new Error("no such world: " + world);
    const work = fs.mkdtempSync(path.join(DIR, "a-")); let by = "";
    const scenes = [];
    for (let i = 0; i < story.scenes.length; i++) {
      const sc = story.scenes[i], wav = path.join(work, "v" + i + ".wav");
      by = await voiceOf(String(sc.say || "").trim(), wav, story.voice);
      const raw = await secs(wav);
      // a short breath after each scene (the picture keeps moving), longer after the last
      const dur = raw + (i === story.scenes.length - 1 ? 1.6 : 0.35);
      const sp = await spans(wav, raw);
      const ws = String(sc.say).replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
      const wt = ws.map(w => w.replace(/[^\u0C00-\u0C7FA-Za-z0-9]/g, "").length + (/[.!?]$/.test(w) ? 3 : /,$/.test(w) ? 1.5 : 0) + 1), tot = wt.reduce((a, b) => a + b, 0) || 1;
      const speech = sp.reduce((a, x) => a + x[1] - x[0], 0) || raw;
      const at = f => { let left = f * speech; for (const x of sp) { const L = x[1] - x[0]; if (left <= L) return x[0] + left; left -= L; } return sp[sp.length - 1][1]; };
      let acc = 0; const t0 = scenes.reduce((a, s) => a + s.dur, 0);
      const words = ws.map((w, k) => { const o = { w, s: t0 + at(acc / tot), e: t0 + at((acc + wt[k]) / tot) }; acc += wt[k]; return o; });
      scenes.push({ dur: Number(dur.toFixed(3)), wav, words, to: sc.to || {}, cam: sc.cam || {}, tags: sc.tags || [], glide: sc.glide });
    }
    const total = scenes.reduce((a, s) => a + s.dur, 0);
    const ass = path.join(work, "cap.ass"); assFile(W, H, story.title, scenes, ass);
    const spec = { W, H, fps: 30, out: path.join(work, "pic.mp4"), ass, fontsdir: FONTS, font: path.join(FONTS, "HindGuntur-Bold.ttf"), start: story.start || {}, cam: story.cam || {},
      scenes: scenes.map(s => ({ dur: s.dur, to: s.to, cam: s.cam, tags: s.tags, glide: s.glide })) };
    fs.writeFileSync(path.join(work, "spec.json"), JSON.stringify(spec));
    await run(process.env.PYTHON || "python3", [py, path.join(work, "spec.json")], 1800000);
    // the voice: each scene's line, then its breath of quiet, joined
    const a = ["-y", "-v", "error"]; scenes.forEach(s => a.push("-i", s.wav));
    const fc = scenes.map((s, i) => `[${i}:a]aresample=44100,aformat=channel_layouts=mono,apad,atrim=0:${s.dur.toFixed(3)}[a${i}]`).join(";") + ";" + scenes.map((s, i) => `[a${i}]`).join("") + `concat=n=${scenes.length}:v=0:a=1[out]`;
    const voice = path.join(work, "voice.wav"); a.push("-filter_complex", fc, "-map", "[out]", voice); await run("ffmpeg", a);
    // the world's own sound: rain while it rains (soft noise, louder with the rain), made here from plain noise
    let rainNow = Number((story.start || {}).rain) || 0; const rainAt = scenes.map(s => { if (s.to.rain != null) rainNow = Number(s.to.rain); return rainNow; });
    let bed = "";
    if (rainAt.some(x => x > 0.2)) { bed = path.join(work, "bed.wav"); let t = 0; const vol = rainAt.map((r, i) => { const a0 = t; t += scenes[i].dur; return `between(t,${a0.toFixed(2)},${t.toFixed(2)})*${(0.55 * r).toFixed(2)}`; }).join("+");
      try { await run("ffmpeg", ["-y", "-v", "error", "-f", "lavfi", "-i", `anoisesrc=color=pink:amplitude=0.5:d=${total.toFixed(2)}`, "-af", `highpass=f=400,lowpass=f=6000,volume='${vol}':eval=frame`, "-ar", "44100", "-ac", "1", bed]); } catch (e) { bed = ""; } }
    const music = opt.music || (reels && reels.musicFile ? reels.musicFile(story.mood === "calm" ? "devotional" : "news") : "");
    const name = "story-" + Date.now() + ".mp4", out = path.join(DIR, name), tmp = out + ".part.mp4";
    const args = ["-y", "-v", "error", "-i", spec.out, "-i", voice];
    if (music && fs.existsSync(music)) args.push("-stream_loop", "-1", "-i", music);
    const hasM = music && fs.existsSync(music), bi = hasM ? 3 : 2; if (bed) args.push("-i", bed);
    const mixIn = ["[v]"].concat(hasM ? ["[m]"] : [], bed ? ["[b]"] : []);
    args.push("-filter_complex", `[1:a]volume=1.7[v];` + (hasM ? `[2:a]volume=0.10,atrim=0:${total.toFixed(2)},afade=t=out:st=${(total - 1.5).toFixed(2)}:d=1.5[m];` : "") + (bed ? `[${bi}:a]volume=0.5[b];` : "") +
      (mixIn.length > 1 ? `${mixIn.join("")}amix=inputs=${mixIn.length}:duration=first:dropout_transition=0:normalize=0[a]` : `[v]anull[a]`),
      "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "128k", "-shortest", "-movflags", "+faststart", tmp);
    await run("ffmpeg", args); fs.renameSync(tmp, out);
    try { fs.rmSync(work, { recursive: true, force: true }); } catch (e) { }
    return { file: out, name, seconds: Number(total.toFixed(1)), scenes: scenes.length, voice: by };
  }
  return { make };
};
