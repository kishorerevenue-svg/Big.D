let pcTest = null;   // the last long-answer test of the home PC's brain (habit_pc_brain test)
// 🔌 The Claude connector for Habit (https://bigdai.tech/mcp): Claude, in any chat, can look at how Habit is doing and do
// the same few safe actions as the job box. Only the owner can connect: sign-in with the admin password (OAuth, as Claude's
// connectors expect). Nothing here can see keys, office files, users' private chats or who asked what.
//  - Read: status, brains, PC helper, self-test + exam + problem diary, recent server log (scrubbed), questions people asked.
//  - Do:   run the self-test, run the exam, update the server (from GitHub, checked, rolls back), restart.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { execFile, spawn } = require("child_process");

module.exports = function makeMcp({ dataDir, serverDir, baseUrl, adminPassword, h, brainsStatus, health, homeRelay, answers, learn, ownBrain, workshop, junior, ownerReports, selfBuild, lab, version, models, study, career, codeBook, lists, drill, skillBook, fileDrill, wordDrill, storyDrill, flightDrill, makeDrill, shelf, letterTest, practice, pcBig, gemmaRef, kaggle, ownEar, instagram, ytUpload, ytChannels, pcLearn, crossCheck, reviewBoard, examAsk, examOwn, ownVsTeacher, graduation, bigJobs, pushInfo, explainer, desk }) {
  const FILE = path.join(dataDir, "mcp-auth.json");
  let st = { clients: {}, tokens: [] };          // clients: id → { redirects, name, at }; tokens: [{ hash, kind, client, until }]
  try { st = Object.assign(st, JSON.parse(fs.readFileSync(FILE, "utf8"))); } catch (e) { }
  const save = () => { try { fs.writeFileSync(FILE, JSON.stringify(st), { mode: 0o600 }); } catch (e) { } };
  const sha = s => crypto.createHash("sha256").update(String(s)).digest("hex");
  const rand = n => crypto.randomBytes(n).toString("base64url");
  const codes = new Map();                        // code → { client, redirect, challenge, until }
  const tries = new Map();                        // ip → { n, at }
  const BASE = () => String(baseUrl()).replace(/\/+$/, "");
  const RESOURCE = () => BASE() + "/mcp";
  // only Claude's own sign-in return addresses
  const redirectOk = u => { try { const x = new URL(u); return x.protocol === "https:" && /^(claude\.ai|claude\.com|www\.claude\.ai)$/.test(x.hostname); } catch (e) { return false; } };
  const same = (a, b) => { const x = crypto.createHash("sha256").update(String(a)).digest(), y = crypto.createHash("sha256").update(String(b)).digest(); return crypto.timingSafeEqual(x, y); };

  const scrub = t => String(t || "")
    .replace(/(sk-ant-|AIza|AQ\.|hf_|ghp_|github_pat_|gsk_)[\w\-\.]{6,}/g, "[hidden]")
    .replace(/\b\d{4}\s?\d{4}\s?\d{4}\b/g, "[number hidden]")
    .replace(/(?<!\d)(\+?91[\s-]?)?[6-9]\d{9}(?!\d)/g, "[phone hidden]");

  // ---------------- OAuth (discovery, client registration, sign-in, tokens) ----------------
  function json(res, code, obj, extra) { res.writeHead(code, Object.assign({ "content-type": "application/json", "cache-control": "no-store", "access-control-allow-origin": "*" }, extra || {})); res.end(JSON.stringify(obj)); }
  function form(buf) { const o = {}; for (const [k, v] of new URLSearchParams(buf.toString("utf8"))) o[k] = v; return o; }
  const page = (msg, q, bad) => `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Connect Claude to Habit</title>
<style>body{font-family:system-ui,sans-serif;background:#0f2a4d;color:#fff;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0}
form{background:#fff;color:#16213a;border-radius:16px;padding:24px;max-width:360px;width:90%}h1{font-size:20px;margin:0 0 8px}p{font-size:14px;color:#5b6680}
input{width:100%;box-sizing:border-box;padding:12px;border:1px solid #cfd6e4;border-radius:10px;font-size:16px;margin:8px 0}button{width:100%;padding:12px;border:0;border-radius:10px;background:#d9a521;color:#111;font-weight:700;font-size:16px}
.bad{color:#dc2626;font-weight:600}</style></head><body><form method="post" action="/authorize">
<h1>🔌 Connect Claude to Habit</h1><p>Claude will be able to see how Habit is doing (status, brains, logs, exam, problems) and run the safe actions (self-test, exam, update, restart). It can't see keys, office files or people's chats.</p>
${msg ? `<p class="${bad ? "bad" : ""}">${msg}</p>` : ""}<input type="password" name="password" placeholder="Admin or teach-page password" autocomplete="current-password" required autofocus>
${Object.entries(q).map(([k, v]) => `<input type="hidden" name="${k}" value="${String(v).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]))}">`).join("")}
<button type="submit">Allow Claude</button></form></body></html>`;

  function issue(client) {
    const access = rand(32), refresh = rand(32), now = Date.now();
    st.tokens = st.tokens.filter(t => t.until > now).slice(-40);
    st.tokens.push({ hash: sha(access), kind: "access", client, until: now + 24 * 3600e3 });
    st.tokens.push({ hash: sha(refresh), kind: "refresh", client, until: now + 90 * 24 * 3600e3 });
    save();
    return { access_token: access, token_type: "Bearer", expires_in: 24 * 3600, refresh_token: refresh, scope: "habit" };
  }
  const tokenOk = t => { const hsh = sha(t); return st.tokens.some(x => x.kind === "access" && x.hash === hsh && x.until > Date.now()); };

  async function oauth(req, res, url, raw) {
    const p = url.pathname;
    if (p === "/.well-known/oauth-protected-resource" || p === "/.well-known/oauth-protected-resource/mcp")
      return json(res, 200, { resource: RESOURCE(), authorization_servers: [BASE()], bearer_methods_supported: ["header"], scopes_supported: ["habit"] }), true;
    if (p === "/.well-known/oauth-authorization-server" || p === "/.well-known/oauth-authorization-server/mcp" || p === "/.well-known/openid-configuration")
      return json(res, 200, { issuer: BASE(), authorization_endpoint: BASE() + "/authorize", token_endpoint: BASE() + "/token", registration_endpoint: BASE() + "/register",
        response_types_supported: ["code"], grant_types_supported: ["authorization_code", "refresh_token"], code_challenge_methods_supported: ["S256"],
        token_endpoint_auth_methods_supported: ["none"], scopes_supported: ["habit"] }), true;
    if (p === "/register" && req.method === "POST") {
      let b = {}; try { b = JSON.parse(raw.toString("utf8") || "{}"); } catch (e) { return json(res, 400, { error: "invalid_client_metadata" }), true; }
      const uris = (Array.isArray(b.redirect_uris) ? b.redirect_uris : []).map(String);
      if (!uris.length || !uris.every(redirectOk)) return json(res, 400, { error: "invalid_redirect_uri", error_description: "Only Claude can connect." }), true;
      const id = "habit-" + rand(12);
      const ids = Object.keys(st.clients); if (ids.length > 30) delete st.clients[ids[0]];
      st.clients[id] = { redirects: uris, name: String(b.client_name || "Claude").slice(0, 60), at: new Date().toISOString() };
      save();
      return json(res, 201, { client_id: id, client_name: st.clients[id].name, redirect_uris: uris, grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none" }), true;
    }
    if (p === "/authorize") {
      const q = req.method === "POST" ? form(raw) : Object.fromEntries(url.searchParams);
      const keep = { client_id: q.client_id || "", redirect_uri: q.redirect_uri || "", state: q.state || "", code_challenge: q.code_challenge || "", code_challenge_method: q.code_challenge_method || "", response_type: q.response_type || "code", scope: q.scope || "", resource: q.resource || "" };
      const c = st.clients[keep.client_id];
      if (!c || !c.redirects.includes(keep.redirect_uri) || keep.code_challenge_method !== "S256" || !keep.code_challenge) {
        res.writeHead(400, { "content-type": "text/plain; charset=utf-8" }); res.end("This sign-in link isn't valid. Start again from Claude's connector settings."); return true;
      }
      res.setHeader("x-frame-options", "DENY"); res.setHeader("content-security-policy", "frame-ancestors 'none'");
      if (req.method !== "POST") { res.writeHead(200, { "content-type": "text/html; charset=utf-8" }); res.end(page("", keep)); return true; }
      const ip = h.clientIp(req), t = tries.get(ip) || { n: 0, at: Date.now() };
      if (Date.now() - t.at > 15 * 60e3) { t.n = 0; t.at = Date.now(); }
      if (t.n >= 5) { res.writeHead(429, { "content-type": "text/html; charset=utf-8" }); res.end(page("Too many tries. Wait 15 minutes.", keep, true)); return true; }
      // the admin password, or the teach-page password (the same ones the teach page and the app's Brains card accept)
      const given = String(q.password || "").trim();
      const pws = [].concat(adminPassword()).map(x => String(x || "").trim()).filter(Boolean);
      if (!pws.length || !pws.some(pw => same(given, pw))) { t.n++; tries.set(ip, t); res.writeHead(401, { "content-type": "text/html; charset=utf-8" }); res.end(page("Wrong password.", keep, true)); return true; }
      tries.delete(ip);
      const code = rand(24);
      codes.set(code, { client: keep.client_id, redirect: keep.redirect_uri, challenge: keep.code_challenge, until: Date.now() + 5 * 60e3 });
      const back = new URL(keep.redirect_uri); back.searchParams.set("code", code); if (keep.state) back.searchParams.set("state", keep.state);
      console.log("Connector: Claude was allowed to connect");
      res.writeHead(302, { location: back.toString() }); res.end(); return true;
    }
    if (p === "/token" && req.method === "POST") {
      const b = /json/.test(String(req.headers["content-type"] || "")) ? (() => { try { return JSON.parse(raw.toString("utf8")); } catch (e) { return {}; } })() : form(raw);
      if (b.grant_type === "authorization_code") {
        const c = codes.get(String(b.code || "")); codes.delete(String(b.code || ""));
        if (!c || c.until < Date.now() || c.client !== b.client_id || c.redirect !== b.redirect_uri) return json(res, 400, { error: "invalid_grant" }), true;
        const v = crypto.createHash("sha256").update(String(b.code_verifier || "")).digest("base64url");
        if (v !== c.challenge) return json(res, 400, { error: "invalid_grant", error_description: "PKCE check failed" }), true;
        return json(res, 200, issue(c.client)), true;
      }
      if (b.grant_type === "refresh_token") {
        const hsh = sha(String(b.refresh_token || "")), i = st.tokens.findIndex(x => x.kind === "refresh" && x.hash === hsh && x.until > Date.now());
        if (i < 0) return json(res, 400, { error: "invalid_grant" }), true;
        const client = st.tokens[i].client; st.tokens.splice(i, 1);
        return json(res, 200, issue(client)), true;
      }
      return json(res, 400, { error: "unsupported_grant_type" }), true;
    }
    return false;
  }

  // ---------------- the tools ----------------
  const run = (cmd, args, ms = 30000) => new Promise(r => execFile(cmd, args, { timeout: ms, maxBuffer: 4 * 1024 * 1024 }, (e, out, err) => r(String(out || "") + String(err || ""))));
  function watchdog() {
    const rd = f => { try { return JSON.parse(fs.readFileSync(path.join(dataDir, f), "utf8")); } catch (e) { return null; } };
    const ageH = iso => iso ? (Date.now() - Date.parse(iso)) / 3600e3 : Infinity, out = [];
    const add = (what, ok, detail, todo) => out.push({ what, ok: !!ok, detail, todo: ok ? undefined : todo });
    const ex = rd("exam.json"); add("daily exam ran (last 26 h)", ageH(ex && ex.at) < 26, ex ? "last " + ex.at : "never", "health-check exam scheduling; run habit_run_exam");
    if (ex && ex.results) { const pc = ex.results.find(r => /PC brain/.test(r.brain)); add("our PC brain answered the exam", pc && pc.of > 0, pc ? pc.right + "/" + pc.of + (pc.error ? " · " + pc.error : "") : "not in the exam", "PC helper / model: habit_pc_brain"); }
    const st = rd("selftest.json"); add("self-test ran (last 26 h)", ageH(st && st.at) < 26, st ? "last " + st.at : "never", "health-check selfTest");
    try { const h = homeRelay ? homeRelay.status() || {} : {}; add("home PC seen (last 12 h)", h.alive || ageH(h.lastSeen) < 12, h.alive ? "connected, v" + h.helperVersion : "last " + (h.lastSeen || "never"), "owner: start habit-link.bat (board o-pc-restart)"); } catch (e) { }
    try { const w = selfBuild.list().filter(x => ["test-ok", "test-failed"].includes(x.status) && !x.claude); add("every junior fix has Claude's verification", !w.length, w.length + " waiting", "habit_fix_verify (no id) and verify each"); } catch (e) { }
    try { const j = global.__exJob; add("no explainer stuck", !(j && j.state === "making" && Date.now() - j.at > 40 * 60e3), j ? j.state : "none", "explainer job stuck: look at logs"); } catch (e) { }
    try { const l = fs.readFileSync(path.join(dataDir, "intent-misses.jsonl"), "utf8").trim().split("\n").filter(Boolean).length; add("intent misses turned into examples", l < 20, l + " kept", "retrain intent (tiny/gen_intent.py)"); } catch (e) { add("intent misses turned into examples", true, "none"); }
    return out;
  }
  const TOOLS = [
    { name: "habit_status", description: "How Habit is doing right now: server, app version, every brain (Claude, Groq open brains, Gemini, PC, server), today's use and limits.", inputSchema: { type: "object", properties: {} },
      fn: async () => ({ version: version(), uptimeMinutes: Math.round(process.uptime() / 60), brains: await brainsStatus(), learning: answers.stats(), tinyModels: require("./tinycls.js").info() }) },
    { name: "habit_health_report", description: "The daily self-test (brains + weather/news/panchangam sources), the latest subject exam scores per brain, and the problem diary (what went wrong in the app, last 3 days; kinds of problems only).", inputSchema: { type: "object", properties: {} },
      fn: async () => health.report() },
    { name: "habit_logs", description: "The last lines of the Habit server log (secrets and phone numbers hidden).", inputSchema: { type: "object", properties: { lines: { type: "integer", minimum: 10, maximum: 400, description: "how many lines (default 120)" } } },
      fn: async a => scrub(await run("pm2", ["logs", "soul-friend", "--lines", String(Math.max(10, Math.min(400, Number(a.lines) || 120))), "--nostream", "--raw"])) },
    { name: "habit_pc_brain", description: "The home PC helper: paired, connected, which brains the PC has, its Ollama version, working now, and the last long-answer test. test: 'long' (a ~400-word plain answer) or 'json' (the same as JSON, like Feeds) STARTS a test in the background (up to 5 minutes; ask again later for its result); model: which PC brain to test (default habit-gemma).", inputSchema: { type: "object", properties: { test: { type: "string", enum: ["long", "json"] }, model: { type: "string" } } },
      fn: async a => {
        const out = { helper: homeRelay.status(), ready: await ownBrain.homeReady(), model: ownBrain.homeModel(), why: ownBrain.homeWhy() };
        try { const r = await fetch(homeRelay.url + "/api/version", { signal: AbortSignal.timeout(15000) }); out.ollama = (await r.json()).version; } catch (e) { out.ollama = "couldn't ask: " + String(e.message || e).slice(0, 80); }
        if (a && a.test) {
          const t0 = Date.now(), json = a.test === "json", model = String(a.model || "habit-gemma");
          pcTest = { running: true, kind: a.test, model, at: new Date().toISOString() };
          (async () => {
            try {
              const r = await fetch(homeRelay.url + "/api/chat", { method: "POST", signal: AbortSignal.timeout(295000), body: JSON.stringify({ model, stream: false, keep_alive: "30m",
                ...(json ? { format: { type: "object", properties: { title: { type: "string" }, body: { type: "string" } }, required: ["title", "body"] } } : {}),
                messages: [{ role: "user", content: "తెలుగులో రైతుల కోసం వర్షాకాలంలో పంట జాగ్రత్తల గురించి సుమారు 400 పదాల వ్యాసం రాయండి." + (json ? " JSON: title, body." : "") }],
                options: { num_ctx: 4096, num_predict: 900, temperature: 0.5 } }) });
              const j = await r.json().catch(() => ({}));
              pcTest = { kind: a.test, model, at: pcTest.at, ok: r.ok && !j.error, seconds: Math.round((Date.now() - t0) / 1000), error: j.error || "", tokens: j.eval_count || 0, chars: String((j.message || {}).content || "").length, start: String((j.message || {}).content || "").slice(0, 160) };
            } catch (e) { pcTest = { kind: a.test, model, at: pcTest.at, ok: false, seconds: Math.round((Date.now() - t0) / 1000), error: String(e.message || e).slice(0, 200) }; }
          })();
        }
        out.test = pcTest;
        return out; } },
    { name: "habit_questions", description: "Questions people asked Habit (no names), most-missed first: which ones Habit couldn't answer yet, so the owner can teach lessons.", inputSchema: { type: "object", properties: { onlyMissed: { type: "boolean" } } },
      fn: async a => { const l = answers.list(); let q = l.questions.map(x => ({ q: scrub(x.q), lang: x.lang, people: x.people, times: x.times, missed: x.missed, found: x.found }));
        if (a.onlyMissed) q = q.filter(x => x.missed && !x.found); return { questions: q.slice(0, 60), learnedTotal: l.total }; } },
    { name: "habit_workshop", description: "Habit Workshop (self-tuning): the lessons Habit prepared from its own mistakes (missed questions, 👎 answers, wrong exam answers), waiting for the owner's ✅ on the teach page.", inputSchema: { type: "object", properties: {} },
      fn: async () => { const l = workshop.list(); return { lastRun: l.lastRun, approved: l.approved, dropped: l.dropped, waiting: l.items.map(i => ({ kind: i.kind, q: scrub(i.q), draft: scrub(i.draft).slice(0, 400), by: i.by })) }; } },
    { name: "habit_workshop_run", description: "Run the workshop now (1-3 minutes): Habit looks at its mistakes and prepares new lessons for the owner's ✅.", inputSchema: { type: "object", properties: {} },
      fn: async () => workshop.run() },
    { name: "habit_junior", description: "Habit's junior programmer: code-fix proposals it wrote for real errors in the server log (cause, fix, test result, the patch), waiting for Claude's review and the owner's ✅. Nothing is applied by itself.", inputSchema: { type: "object", properties: {} },
      // (16 Dec: the list ran past the connector's size and the waiting jobs at its end were cut off) jobs first, newest 15 fixes
      fn: async () => { const l = junior.list(); return { lastRun: l.lastRun, requests: (l.requests || []).slice(0, 10).map(r => ({ ...r, steps: (r.steps || []).slice(-8) })),
        items: (l.items || []).slice(0, 15).map(i => ({ ...i, diff: String(i.diff || "").slice(0, 1500), steps: (i.steps || []).slice(-6) })), lessons: (l.lessons || []).length }; } },
    { name: "habit_junior_run", description: "Ask the junior programmer to look at the error log now and propose fixes (1-3 minutes).", inputSchema: { type: "object", properties: {} },
      fn: async () => junior.run() },
    { name: "habit_junior_lesson", description: "The principal's notebook for the junior programmer: after Claude fixes something the junior couldn't (or fixed wrongly), write down the problem, the REAL cause and the REAL fix (and the files), so the junior reads it next time. With id, it also marks that junior item as reviewed (fixed by Claude).", inputSchema: { type: "object", properties: { id: { type: "string" }, problem: { type: "string" }, cause: { type: "string" }, fix: { type: "string" }, files: { type: "string" } }, required: ["cause", "fix"] },
      fn: async a => junior.addLesson(a || {}) },
    { name: "habit_fix_verify", description: "🔍 Claude's verification of a junior fix that waits for the owner (shown on its card in the Programmer room's 'Waiting for you' box, in Telugu): found = what Claude checked and found, in simple Telugu; advice = release | drop | fix (fix: Claude asks the junior to redo it); lesson = the one rule the junior should learn from it (English). Without id: the fixes waiting for a verification.", inputSchema: { type: "object", properties: { id: { type: "string" }, found: { type: "string" }, advice: { type: "string", enum: ["release", "drop", "fix"] }, lesson: { type: "string" } } },
      fn: async a => {
        if (!a || !a.id) return selfBuild.list().filter(x => ["test-ok", "test-failed"].includes(x.status) && !x.claude).map(x => ({ id: x.id, status: x.status, kind: x.kind, apk: x.apk, te: x.te }));
        if (!a.found || !a.advice) return { status: 400, error: "found and advice are needed" };
        const ok = selfBuild.note(String(a.id), { claude: { found: String(a.found).slice(0, 1200), advice: a.advice, lesson: String(a.lesson || "").slice(0, 600), at: new Date().toISOString() } });
        return ok ? { ok: true } : { status: 404, error: "no such fix in the self-build list" };
      } },
    { name: "habit_junior_review", description: "Mark a junior fix as reviewed by the principal (Claude), with a short note.", inputSchema: { type: "object", properties: { id: { type: "string" }, note: { type: "string" } }, required: ["id"] },
      fn: async a => {
        // (the connector's tool list is cached in Claude's apps, so habit_fix_verify can be reached here too:
        // note = {"verify":true,"found":"…","advice":"release|drop|fix","lesson":"…"})
        let v = null; try { v = JSON.parse(String(a.note || "")); } catch (e) { }
        if (v && v.verify) return TOOLS.find(t => t.name === "habit_fix_verify").fn({ id: a.id, found: v.found, advice: v.advice, lesson: v.lesson });
        return junior.review(a.id, a.note); } },
    { name: "habit_junior_task", description: "Give Habit's junior programmer a task (a fix or a small change, in plain words, naming the page or feature). It finds the code, writes the change and checks it (1-3 minutes); see it with habit_junior.", inputSchema: { type: "object", properties: { text: { type: "string" } }, required: ["text"] },
      fn: async a => { const r = junior.addRequest(a.text, { change: true }); if (!r.ok) return r; junior.run(0).catch(() => {}); return { started: true, note: "Junior v3 works step by step: on the free plan about a step a minute. Look with habit_junior (requests[0].steps shows its steps)." }; } },
    { name: "habit_selfbuild", description: "The self-build loop: each junior fix's build state (queued-build, building, test-ok with the test app link, test-failed with the reason, queued-release, released). With id: start the test build of that fix (app: a signed test app for the owner; server: code check + start test). Releasing is only the owner's button.", inputSchema: { type: "object", properties: { id: { type: "string" } } },
      fn: async a => a && a.id ? selfBuild.act(a.id, "build") : selfBuild.list() },
    { name: "habit_lab", description: "Habit Lab (the owner's experiment: Habit improves itself by its own ideas): its journal, newest first: what it noticed about itself, the goals it set itself (fix / improve / new idea / knowledge) and how each went.", inputSchema: { type: "object", properties: {} },
      fn: async () => {
        if (!lab) return "The lab is not on this server.";
        // the journal comes first and the missions short: in full they filled the whole answer (60,000 letters) and the journal was cut off
        const { missions = [], ...r } = lab.report(7);
        return { ...r, missions: missions.map(m => { const c = {}; for (const p of m.parts || []) c[p.status] = (c[p.status] || 0) + 1; return { id: m.id, title: m.title, status: m.status, parts: c }; }) };
      } },
    { name: "habit_lab_run", description: "Start a Habit Lab round now (it looks at itself, plans its own goals with deep thinking and gives code goals to its junior). Takes 1-3 minutes to plan; the junior's work follows.", inputSchema: { type: "object", properties: {} },
      fn: async () => lab ? lab.run("asked by Claude") : "The lab is not on this server." },
    { name: "habit_lab_mission", description: "Give Habit Lab a MISSION: a big theme it thinks through in many ways (8-12 angles), splits into small parts and builds part by part across rounds (it re-plans after every 4 parts). Without a title: lists the missions and their progress.", inputSchema: { type: "object", properties: { title: { type: "string" }, theme: { type: "string", description: "what to master, in a few sentences" }, id: { type: "string", description: "a mission's id, with act" }, act: { type: "string", enum: ["pause", "resume", "drop", "replan"] } } },
      fn: async a => {
        // (the connector keeps the old list of tools: the Model box and the study notes are reached through this tool's
        // id too: "models" lists, "model:<id>" gives one page, "model-make:<words>" makes one, "model-mark:<id>:ok|no:<note>",
        // "study" lists notes, "study:<topic>" studies now, "career" the levels)
        const id = String(a.id || "");
        // the free animation kits (server/kits.sh): what is installed and the install log
        if (id === "kits") { const K = path.join(__dirname, "..", "kits"); let log = ""; try { log = fs.readFileSync(path.join(__dirname, "data", "kits.log"), "utf8").slice(-1500); } catch (e) { }
          let have = []; try { have = fs.readdirSync(K); } catch (e) { } return { kits: have, log }; }
        if (skillBook && (id === "skills" || id === "skills-new")) return { stats: skillBook.stats(), skills: skillBook.list(id === "skills-new" ? "new" : undefined).slice(0, 60) };
        if (skillBook && id.startsWith("skill-mark:")) { const [, sid, verdict, ...rest] = id.split(":"); const [note, how] = rest.join(":").split("|"); return skillBook.mark(sid, verdict, note, how); }
        if (skillBook && id === "trials") return { stats: skillBook.trialStats(), review: skillBook.trialsReview(12) };
        if (skillBook && id === "trial-round") return skillBook.trialRound();
        if (skillBook && id.startsWith("trial-mark:")) { const [, rid, verdict, ...rest] = id.split(":"); return skillBook.principalVerdict(rid, verdict, rest.join(":")); }
        if (skillBook && id.startsWith("trial-add:")) { const [, sid, ...rest] = id.split(":"); const [situation, must, mustNot] = rest.join(":").split("|"); return skillBook.principalTrial(sid, situation, must, mustNot); }
        if (skillBook && id === "principal-test") return skillBook.principalTest();
        if (skillBook && id.startsWith("principal-answer:")) { const [, tid, ...rest] = id.split(":"); return skillBook.principalAnswer(tid, rest.join(":")); }
        if (skillBook && id.startsWith("skill-reflect:")) { return skillBook.reflect(id.split(":")[1], id.split(":").slice(2).join(":")); }
        if (id.startsWith("shelf-search:") && shelf) return await shelf.probe(id.slice(13));
        if (id.startsWith("shelf-probe:") && shelf) return (await shelf.probeAll(id.slice(12))).join("\n");
        if (id.startsWith("shelf-raw:") && shelf) { const [q, from] = id.slice(10).split("|"); const t = shelf.rawLike(q); return t ? JSON.stringify(t.slice(Number(from) || 0, (Number(from) || 0) + 2500)) : "None."; }
        if (id.startsWith("shelf-doc:") && shelf) { const d = shelf.docLike(id.slice(10)); return d ? d.title + " (" + d.url + ")\n" + d.heads.map((h, i) => (i + 1) + ") " + h.h.slice(0, 90) + " [" + h.len + "]").join("\n") : "No such document on the shelf."; }
        if (id === "practice" || id === "practice-run") { const pr = practice && practice(); if (!pr) return "Practice talks haven't started yet."; if (id === "practice-run") { const r = await pr.once(); return (r && r.skipped ? "Skipped: " + r.skipped : r ? "Done: " + r.score + "/10" : "Busy now.") + "\n\n" + pr.report(); } return pr.report(); }
        if (id === "topics-extra") { try { const j = await fetch("http://127.0.0.1:" + (process.env.PORT || 3000) + "/api/brain/topics-extra", { signal: AbortSignal.timeout(20000) }).then(r => r.json()); const g = j.groups || j;
          return Object.entries(g).map(([k, v]) => `${k}: ${(v.topics || []).length} topic(s)` + ((v.topics || [])[0] ? ` — e.g. "${String(v.topics[0][0]).slice(0, 70)}"` + (v.topics[0][2] ? ` (+${String(v.topics[0][2]).length} letters of text)` : "") : "")).join("\n"); } catch (e) { return "Couldn't read it: " + e.message; } }
        if (id === "hf-push") { const g = gemmaRef && gemmaRef(); return g ? JSON.stringify(await g.pushToHf()) : "no gemma"; }
        // the own-brain share per day (server.js brainShare): big = Gemini, the open brains, Claude; own = everything else
        // 🩺 (2 Jan, the owner: "small errors corrupt the whole thing") the watchdog: the things that MUST keep happening,
        // each checked from its own record — a red line means something stopped silently. Claude's every check-in reads it first
        // 📝 paper exams (court cases and other files): "paper-exam" runs all in the background, "paper-exam:<id>" one; "paper-exam-last" the marks
        if (id === "paper-exam" || id.startsWith("paper-exam:")) { if (!global.__paperExam) return "not ready"; const one = id.includes(":") ? id.split(":")[1] : ""; global.__paperLast = null; global.__paperRunning = (one || "all") + " since " + new Date().toISOString().slice(11, 16) + " UTC"; global.__paperExam(one).then(r => { global.__paperLast = r; }).catch(e => { global.__paperLast = { error: e.message }; }).finally(() => { global.__paperRunning = ""; }); return "Started: ask paper-exam-last in 3-8 minutes."; }
        // (2 Jan: a run that failed left no row, so it looked "still running") the last run's own state comes first
        if (id === "paper-exam-last") { const L = global.__paperLast, head = L && L.error ? "LAST RUN FAILED: " + String(L.error).slice(0, 300) + "\n" : global.__paperRunning ? "RUNNING: " + global.__paperRunning + "\n" : "";
          try { return head + fs.readFileSync(path.join(dataDir, "paper-exam.jsonl"), "utf8").trim().split("\n").slice(-6).join("\n"); } catch (e) { return head + "none yet"; } }
        if (id === "watchdog") { if (global.__watchdog) { const r = global.__watchdog.run(); return JSON.stringify({ at: r.at, red: r.red, amber: r.amber, green: r.green, lines: r.lines.map(l => ({ level: l.level, id: l.id, skill: l.skill, detail: l.detail, todo: l.todo })) }, null, 1); } return JSON.stringify(watchdog(), null, 1); }
        if (id === "own-share") { let j = {}; try { j = JSON.parse(fs.readFileSync(path.join(dataDir, "brainshare.json"), "utf8")); } catch (e) { }
          const BIG = /^(gemini|open|claude|groq|fast|smart|files|queue)$/i;   // (files: documents written by a big brain; queue: waits for one)
          return Object.keys(j).sort().reverse().slice(0, 14).map(d => { const c = j[d], all = Object.values(c).reduce((a, n) => a + n, 0), big = Object.entries(c).filter(([k]) => BIG.test(k)).reduce((a, [, n]) => a + n, 0);
            return { day: d, answers: all, own: all - big, big, share: all ? Math.round((all - big) * 100 / all) + "%" : "-", by: c }; })
            // 📏 (1 Jan) and how our own brain does on the SAME serious papers the teacher wrote (code's marks, newest last)
            .concat([{ watchdog: global.__watchdog ? global.__watchdog.last().lines.filter(l => l.level !== "green").map(l => l.level + " " + l.id + ": " + l.detail + (l.todo ? " → " + l.todo : "")) : watchdog().filter(x => !x.ok) }])
            .concat(graduation ? [{ graduation: graduation.text() }] : [])
            .concat((() => { try { const l = fs.readFileSync(path.join(dataDir, "intent-misses.jsonl"), "utf8").trim().split("\n").filter(Boolean); return l.length ? [{ intentMisses: l.length, todo: "read id intent-misses; add the real misses as examples to server/tiny/gen_intent.py (+ test_intent.jsonl), run python3 server/tiny/train.py intent, check held-out and hand test, commit" }] : []; } catch (e) { return []; } })())
            .concat(ownVsTeacher ? [{ ownVsTeacher: ownVsTeacher(10).map(r => ({ at: r.at.slice(0, 16), kind: r.kind, seconds: r.ownSeconds, own: r.own.kept + "/" + r.own.findings + " findings, " + r.own.madeUpNumbers.length + " made-up, " + r.own.fills + " blanks", teacher: r.teacher.kept + "/" + r.teacher.findings + ", " + r.teacher.madeUpNumbers.length + " made-up" })) }] : []); }
        if (id.startsWith("kaggle-log") && kaggle) return (await kaggle.lastLog(id.includes(":") ? id.split(":")[1] : "gemma")) + "\n\n" + kaggle.report();   // (the nightly check reads the run's status from the report)
        if (id.startsWith("kaggle-wake") && kaggle) { const r = await kaggle.start("Claude", id.includes(":test") ? "--test" : "--full", "wake"); return JSON.stringify(r) + "\n\n" + kaggle.report(); }
        if (id.startsWith("model-plan:") && models) { try { const r = await models.plan(id.slice(11), true); return r.md ? r.md : JSON.stringify(r); } catch (e) { return "Couldn't: " + e.message; } }
        if (id === "own-ear" && ownEar) { const ok = await Promise.race([ownEar.start(true), new Promise(r => setTimeout(() => r("still starting"), 50000))]); return JSON.stringify({ started: ok, ...ownEar.status() }); }
        if (id === "ig" && instagram) return instagram.status();
        if (id === "pc-learn" && pcLearn) return pcLearn.status();
        if (id.startsWith("yt-connect-link") && ytUpload) return ytUpload.connectLink(id.split(":")[1] || "news");
        if (id === "ytch" && ytChannels) return ytChannels.status();
        if (id === "ytch-tick" && ytChannels) { await ytChannels.tick(); return ytChannels.status(); }
        if (id.startsWith("ytch-make:") && ytChannels) return await ytChannels.makeNow(id.split(":")[1]);
        if (id === "ytch-shadow" && ytChannels) return JSON.stringify(ytChannels.shadow().slice(0, 5), null, 1);
        if (id === "yt" && ytUpload) return await ytUpload.check();
        if (id === "ig-install-log" && instagram) return instagram.installLog();
        if (id.startsWith("ig-preview") && instagram) { const r = await instagram.run(false, id.split(":")[1]); return JSON.stringify(r, null, 1).slice(0, 3000); }
        if (id.startsWith("ig-post-now") && instagram) { const r = await instagram.run(true, id.split(":")[1]); return JSON.stringify(r, null, 1).slice(0, 2000); }
        if (id === "ig-pause" && instagram) return instagram.pause(true);
        if (id === "ig-resume" && instagram) return instagram.pause(false);
        if (id.startsWith("pc-model-copy:")) { const w = id.slice(14); if (!/^(q4|q6|big|auto)$/.test(w)) return "q4 / q6 / big / auto"; fs.writeFileSync(path.join(dataDir, "homecopy.json"), JSON.stringify({ want: w, at: Date.now() })); return "The home PC's copy: " + w + " (ask pc-model to fetch it)"; }
        if (id.startsWith("pc-pull:") && homeRelay) { try { return String((await homeRelay.ask("/habit/pull", JSON.stringify({ model: id.slice(8) }), 60e3)).body || "").slice(0, 400); } catch (e) { return "Couldn't: " + e.message; } }
        if (id === "pc-pull-status" && homeRelay) { try { return String((await homeRelay.ask("/habit/pull-status", "{}", 60e3)).body || "").slice(0, 1500); } catch (e) { return "Couldn't: " + e.message; } }
        // the home PC takes its brain copy when it next connects (e.g. after a restart)
        // (1 Jan night) which PC brain does everything, by Claude's measured test ("pc-brain:habit-gemma"; "pc-brain:auto" clears it)
        if (id.startsWith("pc-brain:")) { const m = id.slice(9).trim(); if (!/^(auto|[a-z0-9][a-z0-9._:\-]{1,60})$/.test(m)) return "pc-brain:<ollama name> | auto";
          const f = path.join(dataDir, "pc-brain.json"); if (m === "auto") { try { fs.unlinkSync(f); } catch (e) { } delete process.env.HOME_BRAIN_MODEL; delete process.env.PC_LONG_MODEL; return "PC brain: chosen by the usual rules again"; }
          fs.writeFileSync(f, JSON.stringify({ model: m, at: new Date().toISOString() })); process.env.HOME_BRAIN_MODEL = m; process.env.PC_LONG_MODEL = m; return "PC brain for everything: " + m; }
        if (id === "pc-model-when-back") { fs.writeFileSync(path.join(dataDir, "pc-new-brain.json"), JSON.stringify({ at: new Date().toISOString(), why: "asked by Claude" })); return "The PC takes its brain copy when it connects."; }
        if (id === "pc-model" && homeRelay) { try { return String((await homeRelay.ask("/habit/model", "{}", 60e3)).body || "").slice(0, 400) || "asked"; } catch (e) { return "Couldn't: " + e.message; } }
        if (id === "pc-model-status" && homeRelay) { try { const r = await homeRelay.ask("/habit/model-status", "{}", 60e3); return String(r.body || r).slice(0, 1500); } catch (e) { return "Couldn't: " + e.message; } }
        if (id === "kaggle" && kaggle) { await Promise.race([kaggle.watch().catch(() => {}), new Promise(r => setTimeout(r, 90e3))]); return kaggle.report(); }
        if (id.startsWith("kaggle-queue:") && kaggle) { kaggle.queue(id.slice(13), "Claude (queued)"); await kaggle.watch().catch(() => {}); return kaggle.report(); }
        // 🎓 the exam with a FILE, as a person gives one: "exam-file:<title>::<text>" puts it in the test person's own files;
        // "exam-files-clear" empties them; "ask-chain:<json [{role,content},…]>" asks a follow-up with the talk so far
        if (id.startsWith("exam-file:") && learn) { const [t, ...rest] = id.slice(10).split("::"); const text = rest.join("::"); if (text.length < 40) return "text too short";
          const it = learn.addKnowledge(t.trim() || "test paper", "my:exam", text.slice(0, 200000), "typed", { scope: "my:claude-exam", by: "claude-exam", byName: "Exam" }); return "Kept in the test person's files: " + it.id + " (" + it.chars + " chars)"; }
        // 🗂 (31 Dec, the owner: "files are already stored in Habit and none of them is used — take one, read it, ask on it")
        // files-list: what is stored (title, kind, size, whose); file-read:<id> its text; exam-copy:<id> a copy for the exam person
        if (id === "files-list" && learn) return learn.listKnowledge(true).filter(i => i.scope !== "my:claude-exam").slice(-80).map(i => `${i.id} | ${String(i.title).slice(0, 70)} | ${i.kind || ""} | ${i.chars || 0} ch | ${i.scope ? (String(i.scope).startsWith("my:") ? "own files of " + (i.byName || "a person") : i.scope) : "shared library"} | via ${i.via || ""} | ${String(i.source || "").slice(0, 40)}`).join("\n") || "(none)";
        if (id.startsWith("file-read:") && learn) { const [fid, off] = id.slice(10).split(":"); const o = Number(off || 0) || 0; const t = learn.readKnowledge(fid); return t ? t.slice(o, o + 12000) + (t.length > o + 12000 ? "\n…(" + t.length + " chars in all; next: file-read:" + fid + ":" + (o + 12000) + ")" : "") : "no such file"; }
        if (id.startsWith("exam-copy:") && learn) { const it = learn.listKnowledge(true).find(i => i.id === id.slice(10)); const t = it && learn.readKnowledge(it.id); if (!t) return "no such file";
          const c = learn.addKnowledge(it.title, "my:exam", t.slice(0, 400000), "typed", { scope: "my:claude-exam", by: "claude-exam", byName: "Exam", ...(it.kind ? { kind: it.kind } : {}) }); return "Copied for the exam person: " + c.id + " (" + c.chars + " chars)"; }
        // 🎬 "explainer:<topic>" makes an explainer video in the background (facts from Wikipedia); "explainer-last" shows it
        if (id.startsWith("explainer:") && explainer) { if (global.__exJob && global.__exJob.state === "making") return "One is being made already."; let topic = id.slice(10).trim(), series = "";
          // (2 Jan) reels are upright (9:16, like the owner's examples); "!wide" at the end makes a 16:9 video
          let wide = false; { const w = topic.match(/\s+!wide$/i); if (w) { wide = true; topic = topic.slice(0, w.index).trim(); } }
          { const m = topic.match(/\s+#([\w-]{2,30})$/); if (m) { series = m[1]; topic = topic.slice(0, m.index).trim(); } }   // "… #series" numbers it (DAY n)
          global.__exJob = { state: "making", topic, at: Date.now() };
          (async () => { let facts = ""; try { const r = await fetch("https://en.wikipedia.org/w/api.php?action=query&format=json&prop=extracts&explaintext=1&redirects=1&titles=" + encodeURIComponent(topic), { headers: { "User-Agent": "Habit-AI/1.0 (https://bigdai.tech)" }, signal: AbortSignal.timeout(15000) }); const j = await r.json(); facts = Object.values((j.query || {}).pages || {}).map(p => p.extract || "").join("\n").slice(0, 9000); } catch (e) { }
            const r = await require("./busy").during("explainer video", () => explainer.make(topic, facts, Object.assign(wide ? {} : { W: 720, H: 1280 }, series ? { series } : {}))); const sheet = r.file + ".jpg";
            await new Promise(res => require("child_process").execFile("ffmpeg", ["-v", "error", "-y", "-i", r.file, "-vf", "fps=" + (12 / Math.max(12, r.seconds)).toFixed(3) + ",scale=427:-1,tile=4x3", "-frames:v", "1", sheet], () => res()));
            global.__exJob = Object.assign(global.__exJob, { state: "ready", url: BASE() + "/explainer/" + require("path").basename(r.file), seconds: r.seconds, scenes: r.scenes, title: r.title, voice: r.voice, sounds: (r.sounds || []).join(", ") || "none", kinds: r.script.scenes.map(s => s.visual.type).join(","), photos: r.script.scenes.map((s, i) => (i + 1) + ". " + String(s.label || "") + ": " + (s._photo || "")), sheet }); })()
            .catch(e => { global.__exJob = Object.assign(global.__exJob, { state: "failed", why: String(e.message || e).slice(0, 300) }); });
          return "Started: ask with id explainer-last in 3-6 minutes."; }
        // 🎬 (2 Jan, the owner: "you make a reel in full shape, give Habit the same prompt, see how it makes it") the same engine
        // with a script written by hand: "explainer-script:{json}" — {"topic": "...", "script": {"title","subject","scenes":[…]}}
        if (id.startsWith("explainer-script:") && explainer) { if (global.__exJob && global.__exJob.state === "making") return "One is being made already.";
          let j; try { j = JSON.parse(id.slice(17)); } catch (e) { return "bad JSON: " + e.message; }
          if (!j || !j.script || !Array.isArray(j.script.scenes) || j.script.scenes.length < 4) return "script.scenes needed";
          const topic = String(j.topic || j.script.title || "script"); j.script.scenes = j.script.scenes.map(x => Object.assign({ label: "", key: "", en: "", sound: "", step: null, visual: { type: "statement" } }, x));
          global.__exJob = { state: "making", topic: "[hand-written] " + topic, at: Date.now() };
          (async () => { try { const r = await require("./busy").during("explainer video", () => explainer.make(topic, "", Object.assign(j.wide ? {} : { W: 720, H: 1280 }, { script: j.script }, j.series ? { series: j.series } : {}))); const sheet = r.file + ".jpg";
            await new Promise(res => require("child_process").execFile("ffmpeg", ["-v", "error", "-y", "-i", r.file, "-vf", "fps=" + (12 / Math.max(12, r.seconds)).toFixed(3) + ",scale=427:-1,tile=4x3", "-frames:v", "1", sheet], () => res()));
            global.__exJob = Object.assign(global.__exJob, { state: "ready", url: BASE() + "/explainer/" + require("path").basename(r.file), seconds: r.seconds, scenes: r.scenes, title: r.title, voice: r.voice, sounds: (r.sounds || []).join(", ") || "none", kinds: r.script.scenes.map(s => s.visual.type).join(","), photos: r.script.scenes.map((s, i) => (i + 1) + ". " + String(s.label || "") + ": " + (s._photo || "")), sheet });
          } catch (e) { global.__exJob = Object.assign(global.__exJob, { state: "failed", error: String(e.message || e).slice(0, 300) }); } })();
          return "Started (hand-written script): ask explainer-last in 3-6 minutes."; }
        // 🎞️ (2 Jan) an animated story: "anim-story:{json}" — {"title","world":"ground","scenes":[{"say","to":{…},"cam":{…},"tags":[…]}]}; "anim-last" shows it
        if (id.startsWith("anim-story:") && global.__animStory) { if (global.__animJob && global.__animJob.state === "making") return "One is being made already.";
          let j; try { j = JSON.parse(id.slice(11)); } catch (e) { return "bad JSON: " + e.message; }
          if (!j || !Array.isArray(j.scenes) || j.scenes.length < 3) return "scenes needed";
          global.__animJob = { state: "making", title: String(j.title || ""), at: Date.now() };
          (async () => { try { const r = await require("./busy").during("animated story", () => global.__animStory.make(j)); const sheet = r.file + ".jpg";
            await new Promise(res => require("child_process").execFile("ffmpeg", ["-v", "error", "-y", "-i", r.file, "-vf", "fps=" + (12 / Math.max(12, r.seconds)).toFixed(3) + ",scale=300:-1,tile=6x2", "-frames:v", "1", sheet], () => res()));
            global.__animJob = Object.assign(global.__animJob, { state: "ready", url: BASE() + "/explainer/" + r.name, seconds: r.seconds, scenes: r.scenes, voice: r.voice, sheet }); }
          catch (e) { global.__animJob = Object.assign(global.__animJob, { state: "failed", error: String(e.message || e).slice(0, 400) }); } })();
          return "Started: ask anim-last in 3-8 minutes."; }
        // 🧠 "anim:<topic>" — Habit writes the story itself, then makes it
        if (id.startsWith("anim:") && global.__animStory) { if (global.__animJob && global.__animJob.state === "making") return "One is being made already.";
          const topic = id.slice(5).trim(); global.__animJob = { state: "making", title: "[Habit's own] " + topic, at: Date.now() };
          (async () => { try { const j = await global.__animStory.plan(topic); global.__animJob.script = j; const r = await require("./busy").during("animated story", () => global.__animStory.make(j)); const sheet = r.file + ".jpg";
            await new Promise(res => require("child_process").execFile("ffmpeg", ["-v", "error", "-y", "-i", r.file, "-vf", "fps=" + (12 / Math.max(12, r.seconds)).toFixed(3) + ",scale=300:-1,tile=6x2", "-frames:v", "1", sheet], () => res()));
            global.__animJob = Object.assign(global.__animJob, { state: "ready", url: BASE() + "/explainer/" + r.name, seconds: r.seconds, scenes: r.scenes, voice: r.voice, by: j.by, sheet }); }
          catch (e) { global.__animJob = Object.assign(global.__animJob, { state: "failed", error: String(e.message || e).slice(0, 400) }); } })();
          return "Started (Habit writes the story): ask anim-last in 4-10 minutes."; }
        // 🎨 the reels' painted pictures (vidpics.js): "vidpics" the state, "vidpics-now" asks Kaggle to paint at once
        if (id === "vidpics" && global.__vidPics) return JSON.stringify(global.__vidPics.status(), null, 1);
        if (id === "vidpics-now" && global.__vidPics && kaggle) { global.__vidPics.asked(); kaggle.queue("vidpics", "Claude asked (owner OK, 2 Jan)"); await kaggle.watch().catch(() => {}); return "Queued on Kaggle: " + JSON.stringify(global.__vidPics.status().waiting) + " reel(s) waiting.\n" + kaggle.report(); }
        if (id === "anim-last") { const j = global.__animJob; if (!j) return "None made yet."; const img = j.sheet && require("fs").existsSync(j.sheet) ? require("fs").readFileSync(j.sheet).toString("base64") : null; const t = Object.assign({}, j); delete t.sheet;
          return { _content: [{ type: "text", text: JSON.stringify(t, null, 1) }, ...(img ? [{ type: "image", data: img, mimeType: "image/jpeg" }] : [])] }; }
        if (id === "explainer-last") { const j = global.__exJob; if (!j) return "None made yet."; const img = j.sheet && require("fs").existsSync(j.sheet) ? require("fs").readFileSync(j.sheet).toString("base64") : null; const t = Object.assign({}, j); delete t.sheet;
          return { _content: [{ type: "text", text: JSON.stringify(t, null, 1) }, ...(img ? [{ type: "image", data: img, mimeType: "image/jpeg" }] : [])] }; }
        if (id === "push-status" && pushInfo) return JSON.stringify(pushInfo(), null, 1);
        if (id === "big-jobs" && bigJobs) return JSON.stringify(bigJobs.stats(), null, 1);
        if (id === "big-jobs-tick" && bigJobs) { await bigJobs.tick(); return JSON.stringify(bigJobs.stats(), null, 1); }
        if (id === "exam-files-clear" && learn) { let n = 0; for (const i of learn.listKnowledge(true).filter(i => i.scope === "my:claude-exam")) { try { learn.removeKnowledge(i.id); n++; } catch (e) { } } return "Removed " + n; }
        // 🧠 "own-ask:<message>" — the request to OUR OWN brain only (habit-gemma on the home PC, no outside brain), in the background; "own-last" shows it
        if (id.startsWith("own-ask:") && examOwn) { if (global.__ownJob && global.__ownJob.state === "asking") return "One is running already (started " + Math.round((Date.now() - global.__ownJob.at) / 1000) + " s ago)."; global.__ownJob = { state: "asking", q: id.slice(8).slice(0, 200), at: Date.now() };
          examOwn(id.slice(8)).then(r => { global.__ownJob = Object.assign(global.__ownJob, { state: "done" }, r); }).catch(e => { global.__ownJob = Object.assign(global.__ownJob, { state: "failed", error: e.message }); });
          return "Started on the home PC's own brain: ask with id own-last in 3-6 minutes."; }
        if (id === "own-last") return JSON.stringify(global.__ownJob || "none yet", null, 1);
        // 📏 own brain vs the teacher on the same real papers (newest last)
        if (id === "own-score" && ownVsTeacher) return JSON.stringify(ownVsTeacher(20), null, 1);
        // 🎓 the graduation table (refresh: read every exam again now)
        // 🗺 the real map for an explainer: "map-test:Visakhapatnam|Dubai|Suez|Rotterdam" — where each place falls, and the land drawn
        if (id.startsWith("map-test:") && explainer && explainer.mapFor) { try { const r = await explainer.mapFor(id.slice(9).split("|").map(x => ({ en: x.trim() })), 1280, 720); return r ? JSON.stringify({ pts: r.pts, landShapes: r.shapes.split("m ").length - 1, chars: r.shapes.length }) : "a place wasn't found"; } catch (e) { return "Couldn't: " + e.message; } }
        // 🎯 where the tiny intent model and the answer disagreed (newest last) — real sentences for its next training
        if (id === "intent-misses") { try { return fs.readFileSync(path.join(dataDir, "intent-misses.jsonl"), "utf8").trim().split("\n").slice(-60).join("\n") || "none yet"; } catch (e) { return "none yet"; } }
        if (id === "graduation" && graduation) return graduation.text();
        if (id === "graduation-refresh" && graduation) { await graduation.refresh(); return graduation.text(); }
        if (id.startsWith("ask-chain:") && examAsk) { try { const all = JSON.parse(id.slice(10)); const last = all.pop(); return JSON.stringify(await examAsk(last.content, "auto", all.slice(-8)), null, 1); } catch (e) { return "Couldn't: " + e.message; } }
        if (id.startsWith("ask:") && examAsk) { try { return JSON.stringify(await examAsk(id.slice(4), "auto"), null, 1); } catch (e) { return "Couldn't: " + e.message; } }   // 🎓 Claude's exam (also habit_ask)
        if (id === "review-board" && reviewBoard) return JSON.stringify(reviewBoard.stats(), null, 1);
        if (id === "review-test" && reviewBoard) { const r = await reviewBoard.review({ q: "Write the para-wise remarks for W.P.No.1234/2026: the petitioner claims Sy.No.45/2 of Chinnapuram is wrongly in the 22A list. Also say which Act applies.", draft: "Para-wise remarks. Para 1: The petitioner claims Sy.No.77/1 extent Ac.2.00. It is submitted that the land is government land. The writ petition may be dismissed. Sri K. Ramana, phone 9876543210. The petitioner has no right over the land and the inclusion in the prohibited list is correct as per the records of the office.", papers: "Sy.No. 45/2 Ac.2.00 claimed. 22A list: Sy.No. 54/2 Ac.2.00. Adangal: Sy.No. 45/2 Ac.1.50 pattadar K. Ramana.", deadline: Date.now() + 45000 }); return JSON.stringify(r, null, 1); }
        if (id === "crosscheck-test" && crossCheck) { const r = await crossCheck.selfTest(); return JSON.stringify(r, null, 1) + "\n" + JSON.stringify(crossCheck.stats()); }
        if (id === "kaggle-stories" && kaggle) { const r = await kaggle.start("Claude (owner OK 31 Dec)", null, "stories"); return JSON.stringify(r) + "\n\n" + kaggle.report(); }
        if (id.startsWith("kaggle-run") && kaggle) { const r = await kaggle.start(id.includes(":owner") ? "Claude (owner OK)" : "Claude", id.includes(":test") ? "--test --phone no" : "--full --phone no", "gemma", id.includes(":force")); return JSON.stringify(r) + "\n\n" + kaggle.report(); }
        if (id === "pc-big") return JSON.stringify(pcBig ? pcBig.status() : { none: true }, null, 1);
        if (id === "shelf") return shelf ? shelf.report() : "No shelf on this server.";
        if (id.startsWith("research:") && shelf) { const r = await shelf.research(id.slice(9), { budgetMs: 60000 }); return `Topics: ${r.topics.join(" | ") || "(none needed)"}\nFrom the shelf: ${r.fromShelf}, pages read now: ${r.read}\nUsed:\n` + (r.used.map(u => `- ${u.title} — ${u.h.slice(0, 80)} (${u.url})`).join("\n") || "(nothing)") + "\n\n" + shelf.report(); }
        if (id.startsWith("shelf-read:") && shelf) { try { const d = await shelf.readUrl(id.slice(11)); return d ? `Kept: ${d.title} — ${d.n} sections (${d.kind})` : "Nothing readable there."; } catch (e) { return "Couldn't read it: " + String(e.message || e).slice(0, 120); } }
        if (id.startsWith("letter-test:")) { const x = letterTest && letterTest(); if (!x) return "The letter part of the server hasn't started yet."; try { return await x(id.slice(12)); } catch (e) { return "Couldn't: " + String(e.message || e).slice(0, 150); } }
        if (id === "make-drill" || id.startsWith("make-drill:")) return makeDrill ? await makeDrill(id.slice(11)) : "Not here.";
        if (id.startsWith("flights:")) { const t0 = Date.now(), x = flightDrill && await flightDrill(id.slice(8)); return x ? x.reply + "\n(" + (Date.now() - t0) + " ms)" : "Not a flight fare question."; }
        if (id === "story-drill" || id.startsWith("story-drill:")) { const x = storyDrill && storyDrill(); return x ? x(id.slice(12)) : "The story workshop isn't here."; }
        if (id === "word-drill" || id === "word-drill-run") { const x = wordDrill && wordDrill(); if (!x) return "The letter part of the server hasn't started yet: try again in a minute."; if (id === "word-drill-run") { x.run().catch(() => {}); return "Started: ask with id word-drill in 2-4 minutes."; } return x.report(); }
        if (id === "file-drill" || id === "file-drill-run") { const x = fileDrill && fileDrill(); if (!x) return "The letter part of the server hasn't started yet: try again in a minute."; return id === "file-drill-run" ? x.run() : x.report(); }
        if (id === "drill" || id === "drill-run") { if (!drill) return "No drill on this server."; if (id === "drill-run") { drill.run(12, "claude").catch(() => {}); return "Drill started: ask with id \"drill\" in a few minutes."; } return drill.report(); }
        if (/^(models?|study|career)/.test(id) && !a.act) {
          const call = TOOLS.find(t => t.name === (id === "models" ? "habit_models" : id.startsWith("model:") ? "habit_model_get" : id.startsWith("model-make:") ? "habit_model_make" : id.startsWith("model-mark:") ? "habit_model_mark" : id.startsWith("study") ? "habit_study" : "habit_career"));
          const rest = id.replace(/^[a-z-]+:?/, "");
          if (id.startsWith("model-mark:")) { const [mid, ok, ...note] = rest.split(":"); return call.fn({ id: mid, ok: ok === "ok", note: note.join(":") }); }
          return call.fn(id.startsWith("model:") ? { id: rest } : id.startsWith("model-make:") ? { what: rest } : id.startsWith("study:") ? { topic: rest } : {});
        }
        return !lab ? "The lab is not on this server." : a.id && a.act ? lab.missionAct(a.id, a.act) : a.title ? lab.addMission(a.title, a.theme, "owner (via Claude)") : lab.missions();
      } },
    { name: "habit_owner_reports", description: "Problems the owner reported to the pet by talking ('this is a bug…'), for Claude to fix. Each has its words, the app version and status (new / fixed / dropped).", inputSchema: { type: "object", properties: {} },
      fn: async () => ownerReports.list() },
    { name: "habit_ask", description: "Claude's exam of Habit: send ONE message to the pet exactly as a person would (as a test person, no owner data) and get its reply, which brain answered, the review board's checks, the time and any document it made. history: earlier turns [{role, content}] for a follow-up.",
      inputSchema: { type: "object", properties: { q: { type: "string" }, lang: { type: "string", enum: ["auto", "te", "en"] }, history: { type: "array", items: { type: "object" } } }, required: ["q"] },
      fn: async a => { if (!examAsk) return "not available"; try { return JSON.stringify(await examAsk(a.q, a.lang || "auto", Array.isArray(a.history) ? a.history.slice(-8) : []), null, 1); } catch (e) { return "Couldn't: " + e.message; } } },
    { name: "habit_desk_check", description: "Claude's daily check of the Office desk (only desks whose person turned 'Claude check' on): the instructions the rules found in their office WhatsApp groups (last [days], default 2) and the group messages NOT taken as instructions. Fix with desk + id + notTask true/false, or desk + add (a missed instruction's text) + chat + from. Private office data: read it only to check, never copy it elsewhere.",
      inputSchema: { type: "object", properties: { days: { type: "number" }, desk: { type: "string" }, id: { type: "string" }, notTask: { type: "boolean" }, due: { type: "string" }, add: { type: "string" }, chat: { type: "string" }, from: { type: "string" } } },
      fn: async a => { if (!desk) return "not available"; if (a.desk) return desk.checkFix(a); return JSON.stringify(desk.forCheck(Math.max(1, Math.min(7, Number(a.days) || 2))), null, 1); } },
    { name: "habit_yt_review", description: "Claude's review of Habit's YouTube Shorts. Without id: the Shorts of the last [hours] (default 48) with title, the spoken text (description), views and privacy. With id (a YouTube video id): that Short's 4 stills as a picture. With id and act 'hide': makes that Short private (not deleted); act 'show' makes it public again. act 'test' (no id): makes a test Short of the most exciting story now (not uploaded) and shows its stills.",
      inputSchema: { type: "object", properties: { id: { type: "string" }, hours: { type: "number" }, act: { type: "string", enum: ["hide", "show", "test"] } } },
      fn: async a => {
        if (!ytUpload) return "YouTube is not set up.";
        if (a.act === "test") { const t = await ytChannels.testShort(); if (t.fail) return t.fail; const img = t.image; delete t.image; return { _content: [{ type: "text", text: JSON.stringify(t) }, ...(img ? [{ type: "image", data: img, mimeType: "image/jpeg" }] : [])] }; }
        if (a.id && a.act) { try { const u = await ytUpload.setPrivacy(a.id, a.act === "hide" ? "private" : "public"); console.log("YouTube review: Claude made “" + u.title + "” " + u.privacy); return "Done: “" + u.title + "” is now " + u.privacy; } catch (e) { return "Couldn't: " + e.message; } }
        if (a.id) { const b = ytChannels && ytChannels.sheetOf(a.id); return b ? { _content: [{ type: "image", data: b, mimeType: "image/jpeg" }] } : "No stills kept for that Short (only Shorts uploaded from 29 Dec have them)."; }
        const list = ytUpload.recent(a.hours || 48);
        return list.length ? list.map(u => "• " + u.id + " [" + (u.key || "news") + "] " + u.at.slice(0, 16) + " " + (u.privacy || "") + (u.stats ? " ▶" + (u.stats.viewCount || 0) + " 👍" + (u.stats.likeCount || 0) : "") + "\n  " + u.title + "\n  " + String(u.desc || "").replace(/\s+/g, " ").slice(0, 700)).join("\n") : "No Shorts in that time.";
      } },
    { name: "habit_owner_report_shots", description: "The screenshots the owner attached to a problem report (📎 in Improve Habit), as pictures.", inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
      fn: async a => { const s = ownerReports.shots(a.id); return s.length ? { _content: s.map(d => ({ type: "image", data: d, mimeType: "image/jpeg" })) } : "No screenshots for that report."; } },
    { name: "habit_owner_report_mark", description: "Mark an owner's problem report as fixed or dropped after Claude handled it.", inputSchema: { type: "object", properties: { id: { type: "string" }, status: { type: "string", enum: ["fixed", "dropped", "new"] } }, required: ["id", "status"] },
      fn: async a => ownerReports.mark(a.id, a.status) },
    { name: "habit_models", description: "The Model box: Habit's small working app designs (title, idea, design look, way of thinking, status new/ok/no, the owner's word).", inputSchema: { type: "object", properties: {} },
      fn: async () => models ? models.list(true).slice(0, 60) : "The Model box isn't on." },
    { name: "habit_model_get", description: "One Model box design with its full HTML page, so Claude can open and test it.", inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
      fn: async a => (models && models.get(a.id, true)) || "Not found." },
    { name: "habit_model_make", description: "Ask Habit to make a Model box design now (by words), waiting for it (1-3 minutes). Returns the new model (without its HTML; read it with habit_model_get).", inputSchema: { type: "object", properties: { what: { type: "string" } }, required: ["what"] },
      fn: async a => { if (!models) return "The Model box isn't on."; try { return await models.make(a.what); } catch (e) { return "Couldn't make it: " + e.message; } } },
    { name: "habit_model_mark", description: "Mark a Model box design ✅ (ok) or ❌ (no) with a teaching note: the note steers the next designs.", inputSchema: { type: "object", properties: { id: { type: "string" }, ok: { type: "boolean" }, note: { type: "string" } }, required: ["id", "ok"] },
      fn: async a => models ? models.mark(a.id, !!a.ok, a.note || "") : "The Model box isn't on." },
    { name: "habit_study", description: "What Habit studied by itself (tech notes: inside, others, ideas for Habit, sources), newest first; with topic: study that topic now (1-2 minutes).", inputSchema: { type: "object", properties: { topic: { type: "string" } } },
      fn: async a => { if (!study) return "Studying isn't on."; if (a.topic) { try { return await study.study(a.topic, "claude"); } catch (e) { return "Couldn't study it: " + e.message; } } return study.list(); } },
    { name: "habit_career", description: "The junior's and the Lab's career levels, numbers, next level and promises; and the code book's numbers.", inputSchema: { type: "object", properties: {} },
      fn: async () => ({ junior: career && career.level("junior"), lab: career && career.level("lab"), promises: career && { junior: career.promises("junior"), lab: career.promises("lab") }, codeBook: codeBook && codeBook.stats(), lists: lists && lists.stats() }) },
    { name: "habit_run_selftest", description: "Run the self-test now (about 10-30 s): every brain gets one small question; weather, panchangam and news sources are read once.", inputSchema: { type: "object", properties: {} },
      fn: async () => health.selfTest() },
    { name: "habit_run_exam", description: "Run the subject exam now (1-4 minutes): every brain answers 12 questions (maths, Telugu, science, GK, AP, land records, programming, health); scores and wrong answers.", inputSchema: { type: "object", properties: {} },
      fn: async () => health.runExam() },
    { name: "habit_update", description: "Update the Habit server from GitHub now (checks the new code, rolls back if it doesn't answer). The server restarts; ask habit_update_result after about 2 minutes.", inputSchema: { type: "object", properties: {} },
      fn: async () => { const log = path.join(dataDir, "mcp-update.log");
        // started fully apart from the server (its parent shell exits at once), so the restart can't stop it halfway:
        // the update finishes its check and goes back to the old code if the new one doesn't answer
        spawn("bash", ["-c", `setsid bash -c 'sleep 3; bash "${serverDir}/quick-update.sh"' > "${log}" 2>&1 < /dev/null &`], { detached: true, stdio: "ignore" }).unref();
        return "Update started. The server restarts if there are new fixes; ask habit_update_result in about 2 minutes."; } },
    { name: "habit_update_result", description: "What the last update (started from Claude) did.", inputSchema: { type: "object", properties: {} },
      fn: async () => { try { return scrub(fs.readFileSync(path.join(dataDir, "mcp-update.log"), "utf8")).slice(-3000) || "(nothing yet)"; } catch (e) { return "No update was started from Claude yet."; } } },
    { name: "habit_restart", description: "Restart the Habit server (about 10 s without answers).", inputSchema: { type: "object", properties: {} },
      fn: async () => { spawn("bash", ["-c", "sleep 2; pm2 restart soul-friend --update-env"], { detached: true, stdio: "ignore" }).unref(); return "Restarting in 2 seconds; ask habit_status in about 20 seconds."; } },
  ];

  async function rpc(m) {
    const reply = result => ({ jsonrpc: "2.0", id: m.id, result });
    const fail = (code, message) => ({ jsonrpc: "2.0", id: m.id, error: { code, message } });
    if (m.method === "initialize") return reply({ protocolVersion: (m.params && m.params.protocolVersion) || "2025-06-18", capabilities: { tools: { listChanged: false } },
      serverInfo: { name: "habit", title: "Habit AI", version: String(version()) },
      instructions: "Habit AI's own server (bigdai.tech). Use habit_status first; habit_health_report for problems, exam and self-test; habit_logs for details. Reply to the owner in very simple English." });
    if (m.method === "ping") return reply({});
    if (m.method === "tools/list") return reply({ tools: TOOLS.map(({ fn, ...t }) => t) });
    if (m.method === "tools/call") {
      const t = TOOLS.find(x => x.name === (m.params && m.params.name));
      if (!t) return fail(-32602, "unknown tool");
      try {
        const out = await t.fn((m.params && m.params.arguments) || {});
        console.log("Connector: Claude used " + t.name);
        if (out && Array.isArray(out._content)) return reply({ content: out._content });      // (pictures)
        const text = typeof out === "string" ? out : JSON.stringify(out, null, 1);
        return reply({ content: [{ type: "text", text: text.slice(0, 60000) }] });
      } catch (e) { return reply({ content: [{ type: "text", text: "Problem: " + String(e.message || e).slice(0, 300) }], isError: true }); }
    }
    if (m.id === undefined || m.id === null) return null;   // notifications
    return fail(-32601, "method not found");
  }

  /** Handles /mcp, OAuth and discovery. Returns true when it answered. */
  async function handle(req, res, url) {
    const p = url.pathname;
    const isOauth = p.startsWith("/.well-known/oauth-") || p === "/.well-known/openid-configuration" || p === "/register" || p === "/authorize" || p === "/token";
    if (!isOauth && p !== "/mcp") return false;
    if (req.method === "OPTIONS") { res.writeHead(204, { "access-control-allow-origin": "*", "access-control-allow-methods": "GET, POST, DELETE, OPTIONS", "access-control-allow-headers": "authorization, content-type, mcp-protocol-version, mcp-session-id" }); res.end(); return true; }
    const raw = await new Promise((resolve, reject) => { let n = 0; const c = []; req.on("data", d => { n += d.length; if (n > 256 * 1024) { reject(new Error("too large")); req.destroy(); } else c.push(d); }); req.on("end", () => resolve(Buffer.concat(c))); req.on("error", reject); }).catch(() => null);
    if (raw === null) { res.writeHead(413); res.end(); return true; }
    if (isOauth) { if (await oauth(req, res, url, raw)) return true; res.writeHead(404); res.end(); return true; }
    // /mcp
    const auth = String(req.headers.authorization || "");
    const tok = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
    if (!tok || !tokenOk(tok)) {
      res.writeHead(401, { "content-type": "application/json", "www-authenticate": `Bearer resource_metadata="${BASE()}/.well-known/oauth-protected-resource"`, "access-control-allow-origin": "*", "access-control-expose-headers": "www-authenticate" });
      res.end(JSON.stringify({ error: "invalid_token" })); return true;
    }
    if (req.method === "GET") { res.writeHead(405, { allow: "POST" }); res.end(); return true; }      // (no server-to-Claude stream)
    if (req.method === "DELETE") { res.writeHead(200); res.end(); return true; }
    let msg; try { msg = JSON.parse(raw.toString("utf8")); } catch (e) { return json(res, 400, { jsonrpc: "2.0", id: null, error: { code: -32700, message: "parse error" } }), true; }
    const out = Array.isArray(msg) ? (await Promise.all(msg.map(rpc))).filter(Boolean) : await rpc(msg);
    if (!out || (Array.isArray(out) && !out.length)) { res.writeHead(202); res.end(); return true; }
    json(res, 200, out); return true;
  }
  return { handle };
};
