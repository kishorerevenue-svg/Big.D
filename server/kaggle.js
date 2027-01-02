// 🚀 KAGGLE BY ITSELF (the owner, 12 Dec, after run #5: "the Kaggle site is made to confuse; whatever you can do
// automatically, do it — tell me only what I must do"). With one key from the owner (KAGGLE_API_TOKEN, saved once with
// set-key.sh) the server:
//   - finds his habit-gemma notebook and watches each run (running / done / failed) and reads the exam at the end;
//   - starts the next training run by itself once a week (Saturday night, when no run is going), with GPU T4 x2 and the
//     internet on — no menus, no buttons. KAGGLE_AUTO=0 stops the weekly start; "Run now" from the Programmer room or Claude.
// The notebook gets the Hugging Face token from its Kaggle secret as before; if a push by the API leaves the secret
// unticked, it asks this server once with a ticket that works only for that run (16 hours) — never anyone else.
// Needs python3; the official `kaggle` package installs itself the first time.
"use strict";
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { execFile, exec } = require("child_process");

module.exports = function makeKaggle({ DATA_DIR, SERVER_DIR, baseUrl }) {
  const FILE = path.join(DATA_DIR, "kaggle.json");
  const PY = process.env.PYTHON || "python3";
  const SCRIPT = path.join(SERVER_DIR, "kaggle_run.py");
  const RAW = "https://raw.githubusercontent.com/kishorerevenue-svg/Big.D/main/brain/habit_gemma.py";
  const hooks = [];   // (14 Dec) what to do by itself when a job ends (e.g. the small brain → the home PC takes it)
  let st = { ref: "", title: "", runs: [], tickets: [], note: "", jobs: {} };
  try { st = Object.assign(st, JSON.parse(fs.readFileSync(FILE, "utf8"))); } catch (e) { }
  // (13 Dec) more than one notebook: the brain's training (GPU) and the wake-word ear (CPU, no GPU hours)
  const JOBS = {
    gemma: { name: "🎓 habit-gemma training", script: "habit_gemma.py", args: "--full --phone no", gpu: true, env: "KAGGLE_NOTEBOOK",
      pick: k => /habit[-_ ]?gemma/i.test(k.ref + " " + k.title) && !/wake|ear|cartoon|q4/i.test(k.ref + " " + k.title) },
    wake: { name: "👂 wake word / ear", script: "habit_wake.py", args: "--full", gpu: false, env: "KAGGLE_WAKE_NOTEBOOK",
      pick: k => /c9053e4218|wake|habit[-_ ]?ear/i.test(k.ref + " " + k.title) },
    // (13 Dec, the owner: "do the pending ear work") Habit's own speech-to-text ear (Whisper small taught Telugu and office
    // talk): a new notebook the server makes itself; it runs after the wake-word run (one job at a time)
    speech: { name: "🗣 speech ear (Whisper)", script: "habit_speech.py", args: "--full", gpu: true, env: "KAGGLE_SPEECH_NOTEBOOK",
      pick: k => /habit[-_ ]?speech/i.test(k.ref + " " + k.title), create: "habit-speech" },
    // the trained brain made small (Q4_K_M) for a home PC without a graphics card (CPU, ~20-30 minutes)
    gemmaq4: { name: "🎓 habit-gemma made small for the PC", script: "habit_gemma_q4.py", args: "", gpu: false, env: "KAGGLE_GEMMAQ4_NOTEBOOK",
      pick: k => /habit[-_ ]?gemma[-_ ]?q4/i.test(k.ref + " " + k.title), create: "habit-gemma-q4" },
    // the fast copy of the speech ear for the server (CPU, a few minutes)
    // 📖 (31 Dec, the owner: "Kaggle stories OK") the story Shorts' scenes painted (SDXL, GPU, ~1 hour for 3 stories)
    stories: { name: "📖 story pictures", script: "habit_cartoons.py", args: "--stories 3", gpu: true, env: "KAGGLE_STORIES_NOTEBOOK",
      pick: k => /habit[-_ ]?stories/i.test(k.ref + " " + k.title), create: "habit-stories" },
    // 🎨 (2 Jan, the owner: "వీడియో బొమ్మలు Kaggle OK") every reel's scenes painted as 3D pictures (SDXL) and, where time
    // allows, short moving clips (Wan 2.1 1.3B) — the list comes from bigdai.tech/api/vidpics/jobs (GPU, ~1-3 hours)
    vidpics: { name: "🎨 reel pictures", script: "habit_cartoons.py", args: "--vidpics 4", gpu: true, env: "KAGGLE_VIDPICS_NOTEBOOK",
      pick: k => /habit[-_ ]?vidpics/i.test(k.ref + " " + k.title), create: "habit-vidpics" },
    speechct2: { name: "🗣 speech ear — fast copy", script: "habit_speech_ct2.py", args: "", gpu: false, env: "KAGGLE_SPEECHCT2_NOTEBOOK",
      pick: k => /habit[-_ ]?speech[-_ ]?ct2/i.test(k.ref + " " + k.title), create: "habit-speech-ct2" }
  };
  st.jobs = st.jobs || {};
  if (!st.jobs.gemma) st.jobs.gemma = { ref: st.ref || "", title: st.title || "", runs: st.runs || [] };
  for (const k of Object.keys(JOBS)) st.jobs[k] = st.jobs[k] || { ref: "", title: "", runs: [] };
  const J = k => st.jobs[k];
  const save = () => { try { fs.writeFileSync(FILE + ".tmp", JSON.stringify(st, null, 1)); fs.renameSync(FILE + ".tmp", FILE); } catch (e) { } };
  const hasKey = () => !!(String(process.env.KAGGLE_API_TOKEN || "").trim() || (process.env.KAGGLE_USERNAME && process.env.KAGGLE_KEY));
  const ist = (t = Date.now()) => new Date(t + 5.5 * 3600e3);

  // ---------- the kaggle package (installs itself once) ----------
  let ready = null;
  function ensure() {
    if (ready) return ready;
    ready = new Promise(res => {
      exec(PY + ' -c "import kaggle.api.kaggle_api_extended"', { timeout: 60e3 }, e => {
        if (!e) return res(true);
        const sh = PY + " -m pip install -q --break-system-packages --ignore-installed certifi kaggle && " + PY + " -m pip install -q --break-system-packages \"python-dateutil<3\" || " + PY + " -m pip install -q kaggle || " +
          "(export DEBIAN_FRONTEND=noninteractive; apt-get install -y -q python3-pip >/dev/null 2>&1 && " + PY + " -m pip install -q --break-system-packages kaggle)";
        exec(sh, { timeout: 600e3 }, () => exec(PY + ' -c "import kaggle.api.kaggle_api_extended"', { timeout: 60e3 }, e2 => {
          if (e2) { st.note = "couldn't install the kaggle package; on the server run: python3 -m pip install --break-system-packages kaggle"; save(); ready = null; }
          res(!e2);
        }));
      });
    });
    return ready;
  }
  async function py(args, ms = 120e3) {
    if (!hasKey()) return { error: "no key: the owner saves KAGGLE_API_TOKEN once (board item 🔑 Kaggle key)" };
    if (!(await ensure())) return { error: st.note || "the kaggle package is missing" };
    return new Promise(res => execFile(PY, [SCRIPT, ...args], { timeout: ms, env: Object.assign({}, process.env, { KAGGLE_CONFIG_DIR: path.join(DATA_DIR, "kaggle-cfg") }), maxBuffer: 4e6 },
      (e, out) => { const line = String(out || "").trim().split("\n").filter(Boolean).pop() || ""; try { res(JSON.parse(line)); } catch (x) { res({ error: (e ? String(e.message || e) : "no answer").slice(0, 300) }); } }));
  }

  // ---------- which notebook ----------
  async function notebook(job = "gemma") {
    const jb = J(job), spec = JOBS[job];
    if (process.env[spec.env]) { jb.ref = process.env[spec.env]; return { ref: jb.ref, title: jb.title || jb.ref.split("/")[1] }; }
    if (jb.ref && jb.title) return { ref: jb.ref, title: jb.title };
    const r = await py(["find", ""]);
    if (r.error) return r;
    const ks = (r.kernels || []).filter(k => k.ref);
    const k = ks.find(spec.pick);
    if (!k && spec.create) {             // a notebook the server makes itself (the first push creates it)
      const w = await py(["who"]); if (!w.user) return { error: "couldn't see the Kaggle user name: " + (w.error || "?") };
      jb.ref = w.user + "/" + spec.create; jb.title = spec.create; save();
      return { ref: jb.ref, title: jb.title };
    }
    if (!k) return { error: "no " + spec.name + " notebook found among the owner's Kaggle notebooks (" + ks.map(k => k.ref).join(", ").slice(0, 200) + ")" };
    jb.ref = k.ref; jb.title = k.title; save();
    return { ref: k.ref, title: k.title };
  }

  // ---------- one run ----------
  function ticket() {
    const t = crypto.randomBytes(18).toString("hex");
    st.tickets = (st.tickets || []).filter(x => x.until > Date.now()).concat([{ t, until: Date.now() + 16 * 3600e3 }]);
    save(); return t;
  }
  /** The notebook's one cell: the same line the owner pasted, plus where to ask for the token if the secret is unticked. */
  function notebookText(t, args, script = "habit_gemma.py") {
    const cell = (src) => ({ cell_type: "code", execution_count: null, metadata: {}, outputs: [], source: src });
    const lines = [
      "import os\n",
      "os.environ['HABIT_SERVER'] = " + JSON.stringify(baseUrl) + "\n",
      "os.environ['HABIT_TICKET'] = " + JSON.stringify(t) + "   # works only for this run (16 hours)\n",
      "!curl -fsSL " + RAW.replace("habit_gemma.py", script) + " -o " + script + " && python " + script + " " + args + "\n"];
    return JSON.stringify({ cells: [cell(lines)], metadata: { kernelspec: { name: "python3", display_name: "Python 3", language: "python" }, language_info: { name: "python" } }, nbformat: 4, nbformat_minor: 4 }, null, 1);
  }
  let starting = false;
  async function start(why = "owner", args, job = "gemma", force = false) {
    const spec = JOBS[job]; if (!spec) return { error: "unknown job " + job };
    args = args || spec.args;
    if (starting) return { error: "already starting" };
    starting = true;
    try {
      // one Kaggle job at a time (the owner's rule): nothing else may be running
      for (const other of Object.keys(JOBS)) {
        const o = J(other); if (!o.ref) continue;
        const sx = await py(["status", o.ref]);
        // (31 Dec: the weekly run of 26 Dec stayed "queued" for 5 days and never started — every new run was refused)
        // a run "queued" for more than a day is stale: with force, a new version replaces it
        const lastRun = (o.runs || []).slice(-1)[0];
        const stale = force && sx.status === "queued" && lastRun && Date.now() - lastRun.at > 24 * 3600e3;
        if (/running|queued/.test(sx.status || "") && !stale) return { error: JOBS[other].name + " is running on Kaggle now (" + sx.status + "): one job at a time" };
      }
      const nb = await notebook(job); if (nb.error) return nb;
      const dir = path.join(DATA_DIR, "kaggle-push-" + job); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
      const t = ticket();
      fs.writeFileSync(path.join(dir, "notebook.ipynb"), notebookText(t, args, spec.script));
      fs.writeFileSync(path.join(dir, "kernel-metadata.json"), JSON.stringify({ id: nb.ref, title: nb.title, code_file: "notebook.ipynb", language: "python",
        kernel_type: "notebook", is_private: true, enable_gpu: spec.gpu, enable_tpu: false, enable_internet: true, dataset_sources: [], competition_sources: [], kernel_sources: [], model_sources: [] }, null, 1));
      const r = await py(["push", dir, spec.gpu ? "gpu" : "cpu"], 300e3);
      if (r.error || !r.ref) { st.note = spec.name + " push failed: " + (r.error || "no answer"); save(); return { error: st.note }; }
      const jb = J(job); jb.runs.push({ at: Date.now(), why, version: r.version, url: r.url, status: "queued" }); jb.runs = jb.runs.slice(-30); st.note = ""; save();
      return { ok: true, job, version: r.version, url: r.url };
    } finally { starting = false; }
  }

  // ---------- watching ----------
  async function watchJob(job) {
    const jb = J(job); if (!jb.ref && job !== "gemma") return;          // the wake notebook is looked at once it was used
    const nb = await notebook(job); if (nb.error) { st.note = nb.error; save(); return; }
    const s = await py(["status", nb.ref]); if (s.error) { st.note = "status: " + s.error; save(); return; }
    jb.now = { status: s.status, failure: s.failure || "", at: Date.now() };
    if (job === "gemma") st.now = jb.now;
    let last = jb.runs[jb.runs.length - 1];
    if ((!last || ["complete", "error", "cancelled", "cancel_acknowledged"].includes(last.status)) && /running|queued/.test(s.status)) {
      last = { at: Date.now(), why: "started on the Kaggle page", status: s.status }; jb.runs.push(last);
    }
    if (!last) { save(); return; }
    const was = last.status; last.status = s.status || last.status; last.checked = Date.now();
    if (s.failure) last.failure = String(s.failure).slice(0, 300);
    if (was !== last.status && ["complete", "error"].includes(last.status)) {
      last.ended = Date.now();
      const lg = await py(["log", nb.ref, path.join(DATA_DIR, "kaggle-out-" + job)], 600e3);
      if (!lg.error) { last.tail = (lg.tail || []).slice(-40); last.last = (lg.last || []).slice(-25); last.files = (lg.files || []).slice(0, 30);
        const all = (lg.tail || []).concat(lg.last || []);
        const ok = all.some(l => /IS READY|✅/i.test(l)), notOk = all.some(l => /NOT READY|❌|Traceback|Error:/.test(l));
        last.result = ok && !notOk ? "✅ done (see the lines)" : notOk ? "❌ see the lines" : last.status === "error" ? "❌ the run stopped" : "done"; }
      else last.result = last.status === "error" ? "❌ the run stopped" : "done (couldn't read the log: " + lg.error + ")";
      for (const fn of hooks) { try { fn(job, last); } catch (e) { } }
    }
    save();
  }
  /** Jobs waiting for their turn (one Kaggle job at a time): started by themselves when nothing else runs. */
  function queue(job, why) { st.queue = (st.queue || []).filter(q => q.job !== job).concat([{ job, why, at: Date.now() }]); save(); }
  async function watch() {
    if (!hasKey()) return;
    st.note = "";
    for (const job of Object.keys(JOBS)) { try { await watchJob(job); } catch (e) { } }
    if ((st.queue || []).length && !Object.keys(JOBS).some(j => J(j).now && /running|queued/.test(J(j).now.status || ""))) {
      const q = st.queue[0]; const r = await start(q.why || "queued", null, q.job);
      if (!r.error) st.queue.shift(); else st.note = JOBS[q.job].name + " waits: " + r.error;
      save();
    }
    st.ref = J("gemma").ref; st.title = J("gemma").title; st.runs = J("gemma").runs; save();
  }
  /** Weekly by itself: Saturday after 21:30 IST, at least 6 days after the last start, no run going. */
  async function weekly() {
    if (!hasKey() || process.env.KAGGLE_AUTO === "0") return;
    const d = ist(); if (d.getUTCDay() !== 6 || d.getUTCHours() * 60 + d.getUTCMinutes() < 21 * 60 + 30) return;
    const last = J("gemma").runs[J("gemma").runs.length - 1];
    if (last && Date.now() - last.at < 6 * 86400e3) return;
    const r = await start("weekly (by itself)", null, "gemma");
    if (r.error) { st.note = "weekly start: " + r.error; save(); }
  }
  setTimeout(() => watch().catch(() => {}), 90e3).unref();
  setInterval(() => watch().then(weekly).catch(() => {}), 30 * 60e3).unref();

  function report() {
    const L = [];
    L.push("🚀 Kaggle by itself — " + (hasKey() ? "key ✓" : "NO KEY yet (board: 🔑 Kaggle key)") + " · weekly training start " + (process.env.KAGGLE_AUTO === "0" ? "OFF" : "ON (Saturday night)"));
    if (st.note) L.push("⚠️ " + st.note);
    if ((st.queue || []).length) L.push("⏳ waiting their turn: " + st.queue.map(q => JOBS[q.job].name).join(", "));
    for (const job of Object.keys(JOBS)) {
      const jb = J(job);
      L.push("\n" + JOBS[job].name + (jb.ref ? " — " + jb.ref : "") + (jb.now ? " — Kaggle says: " + jb.now.status + (jb.now.failure ? " (" + jb.now.failure + ")" : "") : ""));
      for (const r of jb.runs.slice(-3).reverse()) {
        L.push(`• ${ist(r.at).toISOString().slice(0, 16).replace("T", " ")} IST — ${r.why} — ${r.status}${r.version ? " (v" + r.version + ")" : ""}${r.result ? " — " + r.result : ""}${r.failure ? " — " + r.failure : ""}`);
        if (r.tail && r.tail.length) L.push("   " + r.tail.slice(-6).join("\n   "));
      }
    }
    return L.join("\n");
  }

  /** GET /api/kaggle/secret?t=…&name=HF_TOKEN — only for a run this server started, while its ticket lasts. */
  async function handle(req, res, url, origin, { send }) {
    if (url.pathname !== "/api/kaggle/secret" && url.pathname !== "/api/kaggle/patterns") return false;
    const t = String(url.searchParams.get("t") || ""), name = String(url.searchParams.get("name") || "");
    const okT = (st.tickets || []).some(x => x.until > Date.now() && x.t.length === t.length && crypto.timingSafeEqual(Buffer.from(x.t), Buffer.from(t)));
    // the kinds of things people say to Habit (shapes only, seen 3+ times) for the speech ear's training run
    if (url.pathname === "/api/kaggle/patterns") {
      if (!okT) { send(res, 403, { error: "no" }, origin); return true; }
      let p = {}; try { p = JSON.parse(fs.readFileSync(path.join(DATA_DIR, "hearpatterns.json"), "utf8")); } catch (e) { }
      const lines = Object.entries(p).filter(([, v]) => v.n >= 3).sort((a, b) => b[1].n - a[1].n).slice(0, 2000).map(([k]) => k);
      res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }); res.end(lines.join("\n"));
      return true;
    }
    if (!okT || name !== "HF_TOKEN" || !process.env.HF_TOKEN) { send(res, 403, { error: "no" }, origin); return true; }
    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }); res.end(String(process.env.HF_TOKEN).trim());
    return true;
  }

  /** The last run's important lines (for Claude). */
  async function lastLog(job = "gemma") { const nb = await notebook(job); if (nb.error) return nb.error;
    const lg = await py(["log", nb.ref, path.join(DATA_DIR, "kaggle-out-" + job)], 600e3); if (lg.error) return "log: " + lg.error;
    return "files: " + (lg.files || []).join(", ").slice(0, 400) + "\n" + (lg.tail || []).join("\n") + "\n--- the last lines ---\n" + (lg.last || []).join("\n"); }
  return { onDone: fn => hooks.push(fn), start, queue, watch, report, handle, lastLog, status: () => ({ key: hasKey(), note: st.note, jobs: Object.fromEntries(Object.keys(JOBS).map(k => [k, { ref: J(k).ref, now: J(k).now, runs: J(k).runs.slice(-3) }])) }) };
};
