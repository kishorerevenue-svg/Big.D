// 🎨 Video pictures painted on Kaggle (2 Jan, the owner: "వీడియో బొమ్మలు Kaggle OK" — the examples he gave are AI-made
// 3D cut-away pictures, and archive photos never reach that). Every reel's scenes get a painted 3D picture of exactly
// what the sentence says: the server keeps the scene descriptions here, Kaggle's free GPU paints them (SDXL, and short
// moving clips with Wan 2.1 where time allows — brain/habit_cartoons.py --vidpics), they come back through the owner's
// Hugging Face dataset <user>/habit-cartoons/vidpics/<id>/NN.jpg (NN.mp4), and the reel is made again with them.
// Public list: only picture descriptions, nothing private. Every picture is labelled 🤖 AI-made in the reel.
const fs = require("fs");
const path = require("path");

const LOOK = "cinematic 3D render, soft global illumination, Pixar-like stylised realism, rich detail, warm natural light, vertical composition, clean background, set in Andhra Pradesh, India, Indian people in everyday Indian clothes";
const NEGATIVE = "text, letters, words, caption, watermark, logo, brand, famous character, real celebrity, politician, flag, scary, gore, blood, blurry, deformed, extra fingers, ugly, low quality";

module.exports = function makeVidPics({ DATA_DIR }) {
  const F = path.join(DATA_DIR, "vidpics.json"), DIR = path.join(DATA_DIR, "vidpics");
  try { fs.mkdirSync(DIR, { recursive: true }); } catch (e) { }
  let st = { next: 1, jobs: [], lastAsk: 0, log: [] };
  try { st = Object.assign(st, JSON.parse(fs.readFileSync(F, "utf8"))); } catch (e) { }
  const save = () => { try { fs.writeFileSync(F + ".tmp", JSON.stringify(st)); fs.renameSync(F + ".tmp", F); } catch (e) { } };
  const log = m => { st.log = [new Date().toISOString().slice(0, 16) + " " + m].concat(st.log || []).slice(0, 30); console.log("Video pictures: " + m); };

  /** the picture of one scene: what the sentence SHOWS (the English line + the scene's picture idea), in the one look */
  function promptOf(sc, subject) {
    const v = sc.visual || {};
    const what = [sc.en, v.q, (v.qs || []).join(", "), sc.step && sc.step.title ? "" : ""].filter(Boolean).join(". ");
    return (String(subject ? "Topic: " + subject + ". " : "") + what + ". " + LOOK).replace(/\s+/g, " ").slice(0, 600);
  }
  /** a reel asks for its pictures: {title, subject, scenes:[{en, visual}], kind, ref} → the job */
  function add({ title, subject, scenes, kind = "explainer", ref = null, script = null, opt = null }) {
    const id = "v" + String(st.next++).padStart(4, "0");
    const job = { id, at: Date.now(), state: "paint", kind, title: String(title || "").slice(0, 80), ref, script, opt,
      scenes: (scenes || []).slice(0, 20).map(sc => ({ prompt: sc.prompt || promptOf(sc, subject), skip: !!(sc.visual && /^(checklist|map|counter)$/.test(sc.visual.type)) })) };
    st.jobs.push(job); st.jobs = st.jobs.slice(-40); save();
    log("“" + job.title + "” waits for " + job.scenes.filter(s => !s.skip).length + " painted pictures (" + id + ")");
    return job;
  }
  // (2 Jan) a reel handed to one Kaggle run is not handed to the next run for 12 hours (no painting the same reel twice)
  const jobs = () => { const out = st.jobs.filter(j => j.state === "paint" && !(j.handedAt && Date.now() - j.handedAt < 12 * 3600e3)).slice(0, 4);
    out.forEach(j => { j.handedAt = Date.now(); }); if (out.length) save();
    return out.map(j => ({ id: j.id, title: j.title, negative: NEGATIVE, scenes: j.scenes.map((s, k) => ({ k, prompt: s.skip ? "" : s.prompt })) })); };

  let repo = "";
  async function repoName() {
    if (repo) return repo;
    if (process.env.CARTOONS_REPO) return (repo = String(process.env.CARTOONS_REPO).trim());
    if (!process.env.HF_TOKEN) return "";
    try { const j = await fetch("https://huggingface.co/api/whoami-v2", { headers: { Authorization: "Bearer " + process.env.HF_TOKEN }, signal: AbortSignal.timeout(8000) }).then(r => r.json()); if (j && j.name) repo = `${j.name}/habit-cartoons`; } catch (e) { }
    return repo;
  }
  /** brings back a job's painted pictures (and clips); true when they are here */
  async function fetchPainted(job) {
    const r = await repoName(); if (!r) return false;
    const head = process.env.HF_TOKEN ? { Authorization: "Bearer " + process.env.HF_TOKEN } : {};
    const list = await fetch(`https://huggingface.co/api/datasets/${r}/tree/main/vidpics/${job.id}`, { headers: head, signal: AbortSignal.timeout(15000) }).then(x => x.ok ? x.json() : []).catch(() => []);
    const files = (Array.isArray(list) ? list : []).map(x => x.path).filter(p => /\/\d+\.(jpg|png|mp4)$/.test(p)).sort();
    const want = job.scenes.filter(s => !s.skip).length;
    if (files.filter(p => /\.(jpg|png)$/.test(p)).length < Math.max(1, Math.floor(want * 0.8))) return false;
    const d = path.join(DIR, job.id); fs.mkdirSync(d, { recursive: true });
    job.pics = []; job.clips = [];
    for (const p of files) {
      const f = path.join(d, path.basename(p));
      if (!fs.existsSync(f)) { const b = await fetch(`https://huggingface.co/datasets/${r}/resolve/main/${p}`, { headers: head, signal: AbortSignal.timeout(90000) }); if (!b.ok) return false; fs.writeFileSync(f, Buffer.from(await b.arrayBuffer())); }
      const k = Number(path.basename(p).replace(/\D+/g, "")); (/\.mp4$/.test(p) ? job.clips : job.pics)[k] = f;
    }
    job.state = "painted"; job.paintedAt = Date.now(); save();
    log("got " + job.pics.filter(Boolean).length + " pictures" + (job.clips.filter(Boolean).length ? " and " + job.clips.filter(Boolean).length + " clips" : "") + " for “" + job.title + "”");
    return true;
  }
  const waiting = () => st.jobs.filter(j => j.state === "paint");
  const painted = () => st.jobs.filter(j => j.state === "painted");
  function mark(id, state, extra = {}) { const j = st.jobs.find(x => x.id === id); if (j) { Object.assign(j, extra, { state }); save(); } return j; }
  const status = () => ({ waiting: waiting().length, painted: painted().length, made: st.jobs.filter(j => j.state === "made").length, lastAsk: st.lastAsk ? new Date(st.lastAsk).toISOString() : "",
    jobs: st.jobs.slice(-8).map(j => ({ id: j.id, title: j.title, state: j.state, pics: (j.pics || []).filter(Boolean).length, clips: (j.clips || []).filter(Boolean).length, url: j.url || "" })), log: (st.log || []).slice(0, 8) });
  function asked() { st.lastAsk = Date.now(); save(); }
  return { add, jobs, fetchPainted, waiting, painted, mark, status, asked, get lastAsk() { return st.lastAsk || 0; }, LOOK };
};
