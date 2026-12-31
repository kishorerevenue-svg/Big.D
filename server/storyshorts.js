// 📖 Story Shorts (31 Dec, the owner sent a story reel: "the whole nature around it was made wonderfully — make ours like that")
// A story is told in 10-16 scenes: a free brain writes the Telugu story and, for each scene, a picture description in one
// shared look (rich 3D-animated nature, warm light, the same characters every time). Kaggle's free GPU paints the scenes
// (brain/habit_cartoons.py --stories, Stable Diffusion XL, open licence) and keeps them in the owner's Hugging Face dataset;
// the server then edits them like the good reels: every scene moves, fast "whip" changes, the lively voice, big captions.
// The kinds of stories are an open list that grows (the brain may add new kinds); our own characters only — never famous
// cartoon characters, brands or real people's faces.
const fs = require("fs");
const path = require("path");

module.exports = function makeStoryShorts({ DATA_DIR, learn, reels, yt }) {
  const F = path.join(DATA_DIR, "storyshorts.json");
  const DIR = path.join(DATA_DIR, "storyshorts"); fs.mkdirSync(DIR, { recursive: true });
  let st = { next: 1, jobs: [], kinds: [], log: [] };
  try { st = Object.assign(st, JSON.parse(fs.readFileSync(F, "utf8"))); } catch (e) { }
  const save = () => { try { fs.writeFileSync(F + ".tmp", JSON.stringify(st)); fs.renameSync(F + ".tmp", F); } catch (e) { } };
  const log = m => { st.log.unshift(new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(5, 16).replace("T", " ") + " " + m); st.log = st.log.slice(0, 40); save(); console.log("Story Shorts: " + m); };

  // the kinds of stories (open: the brain adds new kinds it thinks people will love; each is used in turn)
  const KINDS = ["a Panchatantra fable", "a Telugu village folk tale", "a Tenali Ramakrishna wit story", "a true inspiring love story from history",
    "a true story of a common person who did something amazing", "a Ramayana episode (no close-ups of gods' faces)", "a Mahabharata episode (no close-ups of gods' faces)",
    "a funny story of a clever animal", "a kind-hearted grandmother's story", "a story about a farmer and the rain", "a brave girl's adventure", "a friendship story of two animals"];
  const kinds = () => [...new Set(KINDS.concat(st.kinds || []))];
  const LOOK = "3D animated film still, rich detailed nature, lush green forest, golden sunlight rays, soft volumetric light, vibrant colours, cinematic composition, highly detailed environment, Pixar-like style, vertical frame";

  const SYS = "You write Telugu story Shorts for the YouTube channel \"కథల లోకం\". Simple spoken Telugu, warm and gripping, 60-110 seconds when read aloud. " +
    "Our OWN characters only (no famous cartoon characters, no brands, no real people's faces; gods only from far away). No violence shown in detail. " +
    "Answer JSON only: {\"title\": \"a hook title in Telugu, under 55 characters\", \"characters\": \"one English line describing the main characters' look so every picture keeps them the same (clothes, colours, age, animal kind)\", " +
    "\"scenes\": [{\"say\": \"what the voice says in this scene, in Telugu, 1-2 sentences\", \"picture\": \"an English picture description of this scene for an image AI: place, time of day, who is there, what they do, the camera view\"}] (10 to 16 scenes), " +
    "\"moral\": \"one closing line in Telugu\", \"newKind\": \"optional: another kind of story people would love, in English, or empty\"}";

  // a TRUE story is told only from its Wikipedia page (31 Dec, the owner: "does it read this from outside? from where?"):
  // the brain names a real story, the page is read, and the story may use only what the page says
  async function grounding(kind) {
    if (!/true|history|real|నిజ/i.test(kind)) return null;
    const pick = await learn.callClaude({ bulk: true, patient: true, search: false, maxTokens: 200, system: "Answer JSON only: {\"wiki\": \"the exact English Wikipedia page title\"}",
      messages: [{ role: "user", content: "Name one real, well-documented, family-friendly " + kind + " that has its own English Wikipedia page. Not one of: " + st.jobs.slice(-30).map(j => j.wiki || "").filter(Boolean).join("; ") }] });
    let w = ""; try { const t = String(pick.text || ""); w = JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1)).wiki; } catch (e) { }
    if (!w) return null;
    const r = await fetch("https://en.wikipedia.org/w/api.php?action=query&format=json&prop=extracts&explaintext=1&redirects=1&titles=" + encodeURIComponent(w), { headers: { "User-Agent": "Habit-AI/1.0 (https://bigdai.tech)" }, signal: AbortSignal.timeout(15000) });
    const j = await r.json(); const pg = Object.values((j.query || {}).pages || {})[0] || {};
    const text = String(pg.extract || "").slice(0, 7000);
    return text.length > 600 ? { wiki: pg.title || w, url: "https://en.wikipedia.org/wiki/" + encodeURIComponent(String(pg.title || w).replace(/ /g, "_")), text } : null;
  }
  async function write() {
    const kind = kinds()[(st.next - 1) % kinds().length];
    let g = null; try { g = await grounding(kind); } catch (e) { g = null; }
    if (/true|history|real/i.test(kind) && !g) throw new Error("no Wikipedia page found for a true story; next time");
    const ask = g ? "Tell this TRUE story from its Wikipedia page. Use ONLY the facts in this text — never add a name, number, date or event that is not in it:\n\n" + g.text
      : "Write " + kind + ". Make it new — not one of these: " + st.jobs.slice(-30).map(j => j.title).join("; ");
    const out = await learn.callClaude({ bulk: true, patient: true, search: false, maxTokens: 2600, system: SYS, messages: [{ role: "user", content: ask }] });
    const t = String((out && out.text) || "");
    let j = null; try { j = JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1)); } catch (e) { }
    if (!j || !Array.isArray(j.scenes) || j.scenes.length < 6 || !j.title) throw new Error("the story didn't come out right");
    if (j.newKind && String(j.newKind).length < 80 && !kinds().includes(j.newKind)) st.kinds = (st.kinds || []).concat(String(j.newKind)).slice(-60);
    const id = "s" + String(st.next++).padStart(4, "0");
    const job = { id, kind, at: Date.now(), state: "paint", wiki: g ? g.wiki : "", source: g ? g.url : "", title: String(j.title).slice(0, 70), moral: String(j.moral || ""),
      scenes: j.scenes.slice(0, 16).map(s => ({ say: String(s.say || ""), prompt: (String(j.characters || "") + ". " + String(s.picture || "") + ". " + LOOK).slice(0, 700) })) };
    st.jobs.push(job); st.jobs = st.jobs.slice(-60); save();
    log("wrote “" + job.title + "” (" + job.scenes.length + " scenes, " + kind + ") — waiting for Kaggle to paint it");
    return job;
  }

  /** What Kaggle should paint (public: only story picture descriptions, nothing private). */
  const jobs = () => st.jobs.filter(j => j.state === "paint").slice(0, 6).map(j => ({ id: j.id, title: j.title, negative: "text, letters, watermark, logo, brand, famous character, real person photo, scary, gore, blurry, deformed, extra limbs", scenes: j.scenes.map(s => s.prompt) }));

  // the painted scenes come back through the owner's Hugging Face dataset <user>/habit-cartoons, folder stories/<id>/
  let repo = "";
  async function repoName() {
    if (repo) return repo;
    if (process.env.CARTOONS_REPO) return (repo = String(process.env.CARTOONS_REPO).trim());
    if (!process.env.HF_TOKEN) return "";
    try { const j = await fetch("https://huggingface.co/api/whoami-v2", { headers: { Authorization: "Bearer " + process.env.HF_TOKEN }, signal: AbortSignal.timeout(8000) }).then(r => r.json()); if (j && j.name) repo = `${j.name}/habit-cartoons`; } catch (e) { }
    return repo;
  }
  async function fetchPainted(job) {
    const r = await repoName(); if (!r) return false;
    const head = process.env.HF_TOKEN ? { Authorization: "Bearer " + process.env.HF_TOKEN } : {};
    const list = await fetch(`https://huggingface.co/api/datasets/${r}/tree/main/stories/${job.id}`, { headers: head, signal: AbortSignal.timeout(15000) }).then(x => x.ok ? x.json() : []).catch(() => []);
    const pics = (Array.isArray(list) ? list : []).map(x => x.path).filter(p => /\/\d+\.(png|jpg)$/.test(p)).sort();
    if (pics.length < Math.min(job.scenes.length, 6)) return false;
    const d = path.join(DIR, job.id); fs.mkdirSync(d, { recursive: true });
    job.files = [];
    for (const p of pics) {
      const f = path.join(d, path.basename(p));
      if (!fs.existsSync(f)) { const b = await fetch(`https://huggingface.co/datasets/${r}/resolve/main/${p}`, { headers: head, signal: AbortSignal.timeout(60000) }); if (!b.ok) return false; fs.writeFileSync(f, Buffer.from(await b.arrayBuffer())); }
      job.files.push(f);
    }
    job.state = "edit"; save();
    log("got " + job.files.length + " painted scenes for “" + job.title + "”");
    return true;
  }

  async function edit(job) {
    const said = job.scenes.map(s => s.say).join(" ") + " " + job.moral;
    const item = { id: 950000000 + Number(job.id.slice(1)), title: job.title, body: said, cat: "kids", layout: "short", story: true, brand: "కథల లోకం", images: job.files, voice: "Kore" };
    await reels.make(item);
    const f = reels.file(item.id);
    if (!fs.existsSync(f)) throw new Error("the video wasn't made");
    job.video = f; job.state = "ready"; save();
    log("made the video for “" + job.title + "”");
    return job;
  }

  let busy = false;
  async function tick() {
    if (busy) return; busy = true;
    try {
      // keep 2 stories waiting for Kaggle (written ahead), bring back painted ones, edit them
      if (st.jobs.filter(j => j.state === "paint").length < 2) { try { await write(); } catch (e) { log("couldn't write a story now: " + e.message); } }
      for (const j of st.jobs.filter(j => j.state === "paint").slice(0, 4)) { try { await fetchPainted(j); } catch (e) { } }
      for (const j of st.jobs.filter(j => j.state === "edit").slice(0, 1)) { try { await edit(j); } catch (e) { log("couldn't edit “" + j.title + "”: " + e.message); } }
    } finally { busy = false; }
  }
  // every 20 minutes while no story waits for its pictures (the free brains are often busy for a while), else hourly
  let lastTick = 0;
  setInterval(() => { const waiting = st.jobs.some(j => j.state === "paint"); if (!waiting || Date.now() - lastTick > 60 * 60e3) { lastTick = Date.now(); tick().catch(() => {}); } }, 20 * 60e3).unref();
  setTimeout(() => tick().catch(() => {}), 5 * 60e3).unref();

  const ready = () => st.jobs.filter(j => j.state === "ready" && j.video && fs.existsSync(j.video));
  function markPosted(id, link) { const j = st.jobs.find(x => x.id === id); if (j) { j.state = "posted"; j.link = link; save(); try { fs.unlinkSync(j.video); } catch (e) { } } }
  const status = () => "📖 Story Shorts: " + ["paint", "edit", "ready", "posted"].map(s => s + " " + st.jobs.filter(j => j.state === s).length).join(" · ") + " · kinds " + kinds().length + (st.log.length ? "\n   " + st.log.slice(0, 5).join("\n   ") : "");
  return { tick, jobs, ready, markPosted, status, write };
};
