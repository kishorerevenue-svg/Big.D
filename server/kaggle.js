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
  let st = { ref: "", title: "", runs: [], tickets: [], note: "" };
  try { st = Object.assign(st, JSON.parse(fs.readFileSync(FILE, "utf8"))); } catch (e) { }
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
  async function notebook() {
    if (process.env.KAGGLE_NOTEBOOK) { st.ref = process.env.KAGGLE_NOTEBOOK; return { ref: st.ref, title: st.title || st.ref.split("/")[1] }; }
    if (st.ref && st.title) return { ref: st.ref, title: st.title };
    const r = await py(["find", "habit"]);
    if (r.error) return r;
    const ks = (r.kernels || []).filter(k => k.ref);
    // the training notebook: the one whose name says habit-gemma (not habit-wake / habit-cartoons)
    const k = ks.find(k => /habit[-_ ]?gemma/i.test(k.ref + " " + k.title) && !/wake|ear|cartoon/i.test(k.ref + " " + k.title));
    if (!k) return { error: "no habit-gemma notebook found among the owner's Kaggle notebooks (" + ks.map(k => k.ref).join(", ").slice(0, 200) + ")" };
    st.ref = k.ref; st.title = k.title; save();
    return { ref: k.ref, title: k.title };
  }

  // ---------- one run ----------
  function ticket() {
    const t = crypto.randomBytes(18).toString("hex");
    st.tickets = (st.tickets || []).filter(x => x.until > Date.now()).concat([{ t, until: Date.now() + 16 * 3600e3 }]);
    save(); return t;
  }
  /** The notebook's one cell: the same line the owner pasted, plus where to ask for the token if the secret is unticked. */
  function notebookText(t, args) {
    const cell = (src) => ({ cell_type: "code", execution_count: null, metadata: {}, outputs: [], source: src });
    const lines = [
      "import os\n",
      "os.environ['HABIT_SERVER'] = " + JSON.stringify(baseUrl) + "\n",
      "os.environ['HABIT_TICKET'] = " + JSON.stringify(t) + "   # works only for this run (16 hours)\n",
      "!curl -fsSL " + RAW + " -o habit_gemma.py && python habit_gemma.py " + args + "\n"];
    return JSON.stringify({ cells: [cell(lines)], metadata: { kernelspec: { name: "python3", display_name: "Python 3", language: "python" }, language_info: { name: "python" } }, nbformat: 4, nbformat_minor: 4 }, null, 1);
  }
  let starting = false;
  async function start(why = "owner", args = "--full --phone no") {
    if (starting) return { error: "already starting" };
    starting = true;
    try {
      const nb = await notebook(); if (nb.error) return nb;
      const now = await py(["status", nb.ref]);
      if (/running|queued/.test(now.status || "")) return { error: "a run is already going on Kaggle (" + now.status + ")" };
      const dir = path.join(DATA_DIR, "kaggle-push"); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
      const t = ticket();
      fs.writeFileSync(path.join(dir, "habit-gemma.ipynb"), notebookText(t, args));
      fs.writeFileSync(path.join(dir, "kernel-metadata.json"), JSON.stringify({ id: nb.ref, title: nb.title, code_file: "habit-gemma.ipynb", language: "python",
        kernel_type: "notebook", is_private: true, enable_gpu: true, enable_tpu: false, enable_internet: true, dataset_sources: [], competition_sources: [], kernel_sources: [], model_sources: [] }, null, 1));
      const r = await py(["push", dir], 300e3);
      if (r.error || !r.ref) { st.note = "push failed: " + (r.error || "no answer"); save(); return { error: st.note }; }
      st.runs.push({ at: Date.now(), why, version: r.version, url: r.url, status: "queued" }); st.runs = st.runs.slice(-30); st.note = ""; save();
      return { ok: true, version: r.version, url: r.url };
    } finally { starting = false; }
  }

  // ---------- watching ----------
  async function watch() {
    if (!hasKey()) return;
    const nb = await notebook(); if (nb.error) { st.note = nb.error; save(); return; }
    const s = await py(["status", nb.ref]); if (s.error) { st.note = "status: " + s.error; save(); return; }
    st.note = ""; st.now = { status: s.status, failure: s.failure || "", at: Date.now() };
    let last = st.runs[st.runs.length - 1];
    // a run the owner started by hand (like run #5): note it too
    if ((!last || ["complete", "error", "cancelled", "cancel_acknowledged"].includes(last.status)) && /running|queued/.test(s.status)) {
      last = { at: Date.now(), why: "started on the Kaggle page", status: s.status }; st.runs.push(last);
    }
    if (!last) { save(); return; }
    const was = last.status; last.status = s.status || last.status; last.checked = Date.now();
    if (s.failure) last.failure = String(s.failure).slice(0, 300);
    if (was !== last.status && ["complete", "error"].includes(last.status)) {
      last.ended = Date.now();
      const lg = await py(["log", nb.ref, path.join(DATA_DIR, "kaggle-out")], 600e3);
      if (!lg.error) { last.tail = (lg.tail || []).slice(-40); last.files = (lg.files || []).slice(0, 30);
        const ok = (lg.tail || []).some(l => /habit-gemma IS READY/i.test(l)), notOk = (lg.tail || []).some(l => /NOT READY|❌/.test(l));
        last.result = ok ? "✅ habit-gemma is ready (passed the exam)" : notOk ? "❌ not kept (see the exam lines)" : last.status === "error" ? "❌ the run stopped" : "done"; }
      else last.result = last.status === "error" ? "❌ the run stopped" : "done (couldn't read the log: " + lg.error + ")";
    }
    st.note = ""; save();
  }
  /** Weekly by itself: Saturday after 21:30 IST, at least 6 days after the last start, no run going. */
  async function weekly() {
    if (!hasKey() || process.env.KAGGLE_AUTO === "0") return;
    const d = ist(); if (d.getUTCDay() !== 6 || d.getUTCHours() * 60 + d.getUTCMinutes() < 21 * 60 + 30) return;
    const last = st.runs[st.runs.length - 1];
    if (last && Date.now() - last.at < 6 * 86400e3) return;
    const r = await start("weekly (by itself)");
    if (r.error) { st.note = "weekly start: " + r.error; save(); }
  }
  setTimeout(() => watch().catch(() => {}), 90e3).unref();
  setInterval(() => watch().then(weekly).catch(() => {}), 30 * 60e3).unref();

  function report() {
    const L = [];
    L.push("🚀 Kaggle by itself — " + (hasKey() ? "key ✓" : "NO KEY yet (board: 🔑 Kaggle key)") + (st.ref ? " · notebook " + st.ref : "") +
      " · weekly start " + (process.env.KAGGLE_AUTO === "0" ? "OFF" : "ON (Saturday night)"));
    if (st.note) L.push("⚠️ " + st.note);
    if (st.now) L.push("Kaggle says now: " + st.now.status + (st.now.failure ? " — " + st.now.failure : "") + " (" + ist(st.now.at).toISOString().slice(11, 16) + " IST)");
    for (const r of st.runs.slice(-5).reverse()) {
      L.push(`• ${ist(r.at).toISOString().slice(0, 16).replace("T", " ")} IST — ${r.why} — ${r.status}${r.version ? " (version " + r.version + ")" : ""}${r.result ? " — " + r.result : ""}${r.failure ? " — " + r.failure : ""}`);
      if (r.tail && r.tail.length) L.push("   " + r.tail.slice(-8).join("\n   "));
    }
    return L.join("\n");
  }

  /** GET /api/kaggle/secret?t=…&name=HF_TOKEN — only for a run this server started, while its ticket lasts. */
  async function handle(req, res, url, origin, { send }) {
    if (url.pathname !== "/api/kaggle/secret") return false;
    const t = String(url.searchParams.get("t") || ""), name = String(url.searchParams.get("name") || "");
    const okT = (st.tickets || []).some(x => x.until > Date.now() && x.t.length === t.length && crypto.timingSafeEqual(Buffer.from(x.t), Buffer.from(t)));
    if (!okT || name !== "HF_TOKEN" || !process.env.HF_TOKEN) { send(res, 403, { error: "no" }, origin); return true; }
    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" }); res.end(String(process.env.HF_TOKEN).trim());
    return true;
  }

  /** The last run's important lines (for Claude). */
  async function lastLog() { const nb = await notebook(); if (nb.error) return nb.error;
    const lg = await py(["log", nb.ref, path.join(DATA_DIR, "kaggle-out")], 600e3); if (lg.error) return "log: " + lg.error;
    return "files: " + (lg.files || []).join(", ").slice(0, 400) + "\n" + (lg.tail || []).join("\n") + "\n--- the last lines ---\n" + (lg.last || []).join("\n"); }
  return { start, watch, report, handle, lastLog, status: () => ({ key: hasKey(), ref: st.ref, note: st.note, runs: st.runs.slice(-5) }) };
};
