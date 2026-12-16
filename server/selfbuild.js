// 🏗 Habit builds its own fixes (the self-build loop).
//
//   junior programmer writes a fix (tested on a copy)
//     → owner taps "▶ Build test app" in the Programmer room          (status: queued-build)
//     → GitHub's self-build workflow takes it (every 10 min)          (building)
//         app code: a signed test app, published as a pre-release the owner installs and tries
//         server code: the code check and a start test
//     → test-ok (with the test app link) or test-failed (with the reason)
//     → owner taps "🚀 Release"                                        (queued-release → releasing)
//     → the workflow puts the fix into main: app fixes get the normal one-tap release for everyone,
//       server fixes are taken by the server's own update (which goes back by itself if anything fails) → released
//
// The workflow proves who it is with GitHub's signed token (OpenID Connect): only this repository's self-build.yml
// on main is accepted. No passwords are kept anywhere.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { spawn } = require("child_process");

const REPO_NAME = "kishorerevenue-svg/big.d";
const WORKFLOW = /^kishorerevenue-svg\/big\.d\/\.github\/workflows\/self-build\.yml@refs\/heads\/main$/i;

module.exports = function makeSelfBuild({ dataDir, serverDir, junior }) {
  const FILE = path.join(dataDir, "selfbuild.json");
  let st = { items: {} };
  try { st = JSON.parse(fs.readFileSync(FILE, "utf8")); } catch (e) { }
  if (!st.items) st.items = {};
  const save = () => { try { fs.writeFileSync(FILE, JSON.stringify(st, null, 1)); } catch (e) { } };
  const now = () => new Date().toISOString();

  // ---------- GitHub's signed token ----------
  let jwks = null, jwksAt = 0;
  async function keys(fresh) {
    if (fresh || !jwks || Date.now() - jwksAt > 3600e3) {
      const r = await fetch("https://token.actions.githubusercontent.com/.well-known/jwks", { signal: AbortSignal.timeout(10000) });
      jwks = (await r.json()).keys || []; jwksAt = Date.now();
    }
    return jwks;
  }
  async function fromWorkflow(req) {
    try {
      const m = String(req.headers.authorization || "").match(/^Bearer\s+([\w-]+)\.([\w-]+)\.([\w-]+)$/i);
      if (!m) return null;
      const head = JSON.parse(Buffer.from(m[1], "base64url").toString());
      if (head.alg !== "RS256") return null;
      let k = (await keys()).find(x => x.kid === head.kid);
      if (!k) k = (await keys(true)).find(x => x.kid === head.kid);
      if (!k) return null;
      const ok = crypto.verify("RSA-SHA256", Buffer.from(m[1] + "." + m[2]), crypto.createPublicKey({ key: k, format: "jwk" }), Buffer.from(m[3], "base64url"));
      if (!ok) return null;
      const p = JSON.parse(Buffer.from(m[2], "base64url").toString());
      const t = Date.now() / 1000;
      if (p.iss !== "https://token.actions.githubusercontent.com" || p.aud !== "bigdai.tech") return null;
      if (!(p.exp > t) || (p.nbf && p.nbf > t + 60)) return null;
      if (String(p.repository || "").toLowerCase() !== REPO_NAME) return null;
      if (!WORKFLOW.test(p.job_workflow_ref || p.workflow_ref || "")) return null;
      return p;
    } catch (e) { return null; }
  }

  // ---------- "build now": the server starts the workflow at once (GitHub's own timer is unreliable) ----------
  // needs BUILD_TOKEN once: a GitHub token for Big.D with only "Actions: Read and write" (bash set-key.sh BUILD_TOKEN)
  function buildToken() {
    // the file first: set-key.sh saves the newest token there
    try { const m = fs.readFileSync(path.join(serverDir, ".env"), "utf8").match(/^BUILD_TOKEN=["']?([^"'\s]+)/m); if (m) return m[1]; } catch (e) { }
    return String(process.env.BUILD_TOKEN || "").trim();
  }
  // a refused key (401/403) is not tried again for 6 hours (a NEW key is tried at once): the log said "403" ~40 times a day
  let refused = { key: "", until: 0 };
  function kick() {
    const t = buildToken(); if (!t) return;
    if (refused.key === t && Date.now() < refused.until) return;
    fetch("https://api.github.com/repos/kishorerevenue-svg/Big.D/actions/workflows/self-build.yml/dispatches", {
      method: "POST", signal: AbortSignal.timeout(15000),
      headers: { Authorization: "Bearer " + t, Accept: "application/vnd.github+json", "User-Agent": "habit-server", "content-type": "application/json" },
      body: JSON.stringify({ ref: "main" }) })
      .then(r => { if (r.status === 401 || r.status === 403) refused = { key: t, until: Date.now() + 6 * 3600e3 };
        if (!r.ok) console.error("Self-build: GitHub said", r.status, "to 'build now'" + (refused.key === t ? " (the key needs 'Actions: Read and write'; not asking again for 6 hours, or at once with a new key)" : "")); else console.log("Self-build: the build robot was started at once"); })
      .catch(e => console.error("Self-build: couldn't reach GitHub:", String(e.message || e).slice(0, 100)));
  }
  const canKick = () => !!buildToken();

  // ---------- the fixes ----------
  const proposal = id => (junior.list().items || []).find(i => i.id === id) || null;
  const kindOf = file => /\.kt$|\.xml$/.test(file || "") ? "app" : "server";

  /** The owner's buttons: build (a test app / a server check), release, drop. */
  function act(id, what) {
    id = String(id || ""); const p = proposal(id);
    if (!p) return { status: 404, error: "That fix isn't there any more." };
    const s = st.items[id] || { id, status: "" };
    if (what === "build") {
      if (!p.tested || !p.diff) return { status: 400, error: "This fix didn't pass its first check, so it can't be built." };
      if (["queued-build", "building", "queued-release", "releasing", "released"].includes(s.status)) return { status: 400, error: "It's already on its way." };
      // (Junior v3 may change several files: an app build when any of them is the app's)
      Object.assign(s, { status: "queued-build", kind: (p.files && p.files.length ? (p.files.some(f => /\.kt$|\.xml$/.test(f)) ? "app" : "server") : kindOf(p.file)), asked: now(), log: "", apk: "" });
      try { junior.mark(id, "approved"); } catch (e) { }
    } else if (what === "release") {
      if (s.status !== "test-ok") return { status: 400, error: "Build and test it first." };
      Object.assign(s, { status: "queued-release", asked: now() });
    } else if (what === "drop") {
      if (["building", "releasing", "released"].includes(s.status)) return { status: 400, error: "It can't be dropped now." };
      s.status = "dropped";
      try { junior.mark(id, "dropped"); } catch (e) { }
    } else return { status: 400, error: "Unknown button." };
    st.items[id] = s; save();
    if (what !== "drop") kick();
    return { ok: true, status: s.status };
  }

  /** The workflow asks for the next job (and takes it). A job that was taken but never answered comes back after an hour. */
  function next() {
    for (const s of Object.values(st.items)) {
      if ((s.status === "building" || s.status === "releasing") && Date.now() - Date.parse(s.taken || 0) > 3600e3) s.status = s.status === "building" ? "queued-build" : "queued-release";
    }
    const s = Object.values(st.items).filter(x => x.status === "queued-build" || x.status === "queued-release").sort((a, b) => Date.parse(a.asked) - Date.parse(b.asked))[0];
    if (!s) return { job: null };
    const p = proposal(s.id);
    if (!p) { s.status = "dropped"; save(); return { job: null }; }
    const stage = s.status === "queued-build" ? "build" : "release";
    s.status = stage === "build" ? "building" : "releasing"; s.taken = now(); save();
    return { job: { id: s.id, stage, kind: s.kind, file: p.file, diff: p.diff, title: (p.fix || p.cause || "a fix").replace(/\s+/g, " ").slice(0, 120) } };
  }

  /** The workflow's answer. A released server fix is taken at once by the server's own update. */
  function result(b) {
    const s = st.items[String(b && b.id || "")];
    if (!s) return { status: 404, error: "Unknown job." };
    const ok = !!b.ok, log = String(b.log || "").slice(-1500);
    if (b.stage === "build") {
      Object.assign(s, { status: ok ? "test-ok" : "test-failed", log, apk: ok ? String(b.apk || "").slice(0, 300) : "", branch: String(b.branch || "").slice(0, 80), built: now() });
      const v = (log.match(/Test app (\d+\.\d+\.\d+) built/) || [])[1]; if (ok && v) s.version = v;
      // 🔁 the real build on GitHub failed: the junior reads the robot's error and makes the change again (twice at most)
      if (!ok && (s.retries || 0) < 2) {
        const p = proposal(s.id) || {};
        s.retries = (s.retries || 0) + 1; s.note = "the junior is fixing the build error (try " + s.retries + " of 2)";
        try {
          const r = junior.addRequest(String(p.request || p.error || p.fix || "").slice(0, 1200) +
            "\n\nIMPORTANT: your earlier change for this (fix " + s.id + ") did NOT pass the real build on GitHub. The build robot said:\n" + log.slice(-1100) +
            "\n\nMake the change again so that it builds: fix exactly what the error says (a missing import, a wrong name, a wrong type...).", { change: true });
          if (r && r.ok) setTimeout(() => junior.run(0).catch(() => { }), 500);
        } catch (e) { }
      }
    }
    else if (b.stage === "release") {
      Object.assign(s, { status: ok ? "released" : "test-ok", log, commit: String(b.commit || "").slice(0, 40), released: ok ? now() : s.released });
      if (ok) {
        try { junior.mark(s.id, "applied"); } catch (e) { }
        if (s.kind === "server") {
          const log2 = path.join(dataDir, "mcp-update.log");
          spawn("bash", ["-c", `setsid bash -c 'sleep 3; bash "${serverDir}/quick-update.sh"' > "${log2}" 2>&1 < /dev/null &`], { detached: true, stdio: "ignore" }).unref();
        }
      }
    } else return { status: 400, error: "Unknown stage." };
    save();
    // one job per run: more waiting → start the next run
    if (Object.values(st.items).some(x => x.status === "queued-build" || x.status === "queued-release")) kick();
    return { ok: true };
  }

  // 🔁 a new app update for everyone makes a waiting test app older than the phone's app (Android won't install it):
  // such test apps are built again by themselves on top of the new update. Checked every 30 minutes.
  async function rebuildStale() {
    try { await checkStale(); } catch (e) { }
    // anything waiting (also from before a restart) → start the robot now
    if (Object.values(st.items).some(x => x.status === "queued-build" || x.status === "queued-release")) kick();
  }
  async function checkStale() {
    try {
      const t = buildToken();
      const r = await fetch("https://api.github.com/repos/kishorerevenue-svg/Big.D/releases/latest", { headers: Object.assign({ "user-agent": "habit-ai" }, t ? { Authorization: "Bearer " + t } : {}), signal: AbortSignal.timeout(15000) });
      if (!r.ok) { console.error("Self-build: couldn't read the latest update from GitHub (" + r.status + ")"); return; }
      const tag = String((await r.json()).tag_name || ""), live = (tag.match(/(\d+)\.(\d+)\.(\d+)/) || []).slice(1).map(Number);
      if (live.length !== 3) return;
      const older = v => { const a = String(v || "").split(".").map(Number); if (a.length !== 3) return false; for (let i = 0; i < 3; i++) if (a[i] !== live[i]) return a[i] < live[i]; return true; };
      let n = 0;
      for (const s of Object.values(st.items)) { const ver = s.version || (String(s.log || "").match(/Test app (\d+\.\d+\.\d+) built/) || [])[1];
        if (s.status === "test-ok" && s.kind === "app" && ver && older(ver) && Date.now() - Date.parse(s.built || 0) < 7 * 86400e3) {
        Object.assign(s, { status: "queued-build", asked: now(), note: "built again on top of update " + tag.replace(/^lite-v/, "") }); n++;
      } }
      if (n) { save(); console.log("Self-build: " + n + " test app(s) built again on top of the new update"); }
    } catch (e) { }
  }
  setTimeout(() => rebuildStale(), 60e3); setInterval(() => rebuildStale(), 30 * 60e3).unref();

  const get = id => st.items[id] || null;
  const list = () => Object.values(st.items).sort((a, b) => Date.parse(b.asked || 0) - Date.parse(a.asked || 0)).slice(0, 30);
  /** Extra notes on a fix (its Telugu description and the check's advice for the owner), kept with it. */
  const note = (id, o) => { const it = st.items[id]; if (!it) return false; Object.assign(it, o); save(); return true; };
  return { fromWorkflow, act, next, result, get, list, kindOf, canKick, note };
};
