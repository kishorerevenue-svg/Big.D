// 🏠 The PC helper relay (replaces the SSH pipe, which got stuck on Windows).
// A small helper window on the owner's PC asks the server "any work for me?" (normal HTTPS, like a browser), runs the work
// on the PC's Ollama brain, and sends the answer back. No SSH, no open ports on the PC.
//  - Pairing: the teach page shows a 6-digit code (10 minutes); the PC helper exchanges it once for a long key (kept on the PC).
//  - The server's own code talks to the PC brain exactly like to Ollama, at http://127.0.0.1:PORT/home-relay (local only).
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

module.exports = function makeHomeRelay({ dataDir, port }) {
  const FILE = path.join(dataDir, "home-keys.json");
  let keys = [];                                   // [{ hash, at, name }]
  try { keys = JSON.parse(fs.readFileSync(FILE, "utf8")) || []; } catch (e) { keys = []; }
  const save = () => { try { fs.writeFileSync(FILE, JSON.stringify(keys), { mode: 0o600 }); } catch (e) { } };
  const sha = s => crypto.createHash("sha256").update(String(s)).digest("hex");
  // the pairing code lasts 24 hours (a free cloud machine can take many "Out of capacity" retries) and survives server restarts;
  // at most 10 wrong tries per code, then the code is gone
  const PFILE = path.join(dataDir, "home-pairing.json");
  let pairing = null;                              // { code, until, bad }
  try { pairing = JSON.parse(fs.readFileSync(PFILE, "utf8")); if (!pairing || Date.now() > pairing.until) pairing = null; } catch (e) { pairing = null; }
  const savePairing = () => { try { if (pairing) fs.writeFileSync(PFILE, JSON.stringify(pairing), { mode: 0o600 }); else fs.unlinkSync(PFILE); } catch (e) { } };
  let tries = 0, triesAt = 0;

  const url = "http://127.0.0.1:" + port + "/home-relay";
  let seen = 0, tags = null, pcName = "", helperVersion = 0, pcGpu = "", pcRam = "";          // the helper's last call, its brain's models
  // connected: it asked for work lately, or it is working on something now (a long answer can take minutes)
  const alive = () => Date.now() - seen < 45e3 || [...taken.values()].some(j => Date.now() - j.at < 300e3);
  const queue = [];                                // jobs waiting for the PC: { id, method, path, body, resolve, reject, at }
  const taken = new Map();                         // id → job, while the PC works on it
  let waiter = null;                               // the PC helper's open "any work?" request

  function newCode() {
    const code = String(crypto.randomInt(100000, 1000000));
    pairing = { code, until: Date.now() + 24 * 3600e3, bad: 0 };
    savePairing();
    return { code, minutes: 24 * 60, hours: 24 };
  }
  function pair(code, name) {
    if (Date.now() - triesAt > 10 * 60e3) { tries = 0; triesAt = Date.now(); }
    if (++tries > 10) throw Object.assign(new Error("Too many tries. Make a new code on the teach page."), { status: 429 });
    if (pairing && Date.now() <= pairing.until && String(code || "").trim() !== pairing.code) { pairing.bad = (pairing.bad || 0) + 1; if (pairing.bad >= 10) pairing = null; savePairing(); }
    if (!pairing || Date.now() > pairing.until || String(code || "").trim() !== pairing.code) throw Object.assign(new Error("That code is wrong or old. Make a new code on the teach page."), { status: 403 });
    pairing = null; savePairing();
    const key = crypto.randomBytes(24).toString("hex");
    keys = keys.slice(-2).concat([{ hash: sha(key), at: new Date().toISOString(), name: String(name || "PC").slice(0, 40) }]);   // (at most 3 PCs)
    save();
    console.log("Home PC: paired " + String(name || "PC").slice(0, 40));
    return key;
  }
  const keyOk = k => !!k && keys.some(x => x.hash === sha(k));
  function forget() { keys = []; save(); }

  // the PC helper: "any work for me?" (waits up to 25 s); its body is the PC brain's model list (a heartbeat too)
  function next(req, res, bodyBuf, name) {
    if (!alive()) { console.log("Home PC: the PC helper connected (" + String(name || "PC").slice(0, 40) + ")"); for (const f of onConn) setTimeout(() => { try { f(); } catch (e) { } }, 8000); }
    seen = Date.now(); pcName = String(name || "").slice(0, 40); helperVersion = Number(req.headers["x-helper-version"] || 2) || 2;
    if (req.headers["x-pc-gpu"]) pcGpu = String(req.headers["x-pc-gpu"]).slice(0, 120); if (req.headers["x-pc-ram"]) pcRam = String(req.headers["x-pc-ram"]).slice(0, 20);
    try { if (bodyBuf && bodyBuf.length) tags = JSON.parse(bodyBuf.toString("utf8")); } catch (e) { }
    const give = job => {
      taken.set(job.id, job);
      res.writeHead(200, { "content-type": "application/octet-stream", "x-job-id": job.id, "x-job-path": job.path, "x-job-method": job.method });
      res.end(job.body || Buffer.alloc(0));
    };
    // (1 Jan, helper v9) a helper that is still running a brain job says "busy" and keeps checking in: it gets only the
    // helper's own small jobs (/habit/…) until its brain is free, so the PC never looks offline during a long answer
    const busy = req.headers["x-busy"] === "1"; busyNow = busy;
    const ix = busy ? queue.findIndex(q => String(q.path || "").startsWith("/habit/")) : (queue.length ? 0 : -1);
    const j = ix >= 0 ? queue.splice(ix, 1)[0] : null;
    if (j) return give(j);
    if (waiter) { try { waiter.done(); } catch (e) { } }
    const t = setTimeout(() => { if (waiter && waiter.res === res) waiter = null; res.writeHead(204); res.end(); }, 25e3);
    waiter = { res, busy, done: () => { clearTimeout(t); res.writeHead(204); res.end(); }, give: job => { clearTimeout(t); waiter = null; give(job); } };
    req.on("close", () => { if (waiter && waiter.res === res) { clearTimeout(t); waiter = null; } });
  }
  function done(id, status, bodyBuf) {
    seen = Date.now();
    const job = taken.get(id);
    if (!job) return false;
    taken.delete(id);
    job.resolve({ status: Number(status) || 200, body: bodyBuf || Buffer.alloc(0) });
    return true;
  }

  // the server's own code (local only): /home-relay/api/tags and /home-relay/api/chat, like Ollama
  function local(req, res, bodyBuf, subPath) {
    if (subPath === "/api/tags" && req.method === "GET") {
      if (!alive() || !tags) { res.writeHead(503, { "content-type": "application/json" }); return res.end('{"error":"the PC helper is not connected"}'); }
      res.writeHead(200, { "content-type": "application/json" }); return res.end(JSON.stringify(tags));
    }
    if (!alive()) { res.writeHead(503, { "content-type": "application/json" }); return res.end('{"error":"the PC helper is not connected"}'); }
    // 🧠 (1 Jan, tested) the home brain spent its whole token budget "thinking" and gave empty or cut answers: every chat to
    // the home PC asks it to answer straight away, unless the caller said otherwise
    if (subPath === "/api/chat" && bodyBuf && bodyBuf.length) { try { const j = JSON.parse(bodyBuf.toString("utf8")); if (j && j.think === undefined) { j.think = false; bodyBuf = Buffer.from(JSON.stringify(j)); } } catch (e) { } }
    const id = crypto.randomBytes(8).toString("hex");
    let timer;
    new Promise((resolve, reject) => {
      const job = { id, method: req.method, path: subPath, body: bodyBuf, resolve, reject, at: Date.now() };
      timer = setTimeout(() => { const i = queue.indexOf(job); if (i >= 0) queue.splice(i, 1); taken.delete(id); reject(new Error("the PC took too long")); }, 300e3);
      // a person waiting for the pet's answer goes before background writing
      if (req.headers["x-habit-priority"] === "pet") lastPet = Date.now();
      if (waiter && !waiter.busy) waiter.give(job); else if (req.headers["x-habit-priority"] === "pet") queue.unshift(job); else queue.push(job);
    }).then(r => {
      clearTimeout(timer);
      res.writeHead(r.status, { "content-type": "application/json; charset=utf-8" }); res.end(r.body);
    }, e => {
      clearTimeout(timer);
      res.writeHead(504, { "content-type": "application/json" }); res.end(JSON.stringify({ error: e.message }));
    });
    req.on("close", () => { if (!res.writableEnded) { const i = queue.findIndex(j => j.id === id); if (i >= 0) queue.splice(i, 1); } });
  }

  /** A job for the PC from the server's own code (version 3 helpers): e.g. "/habit/read" {url} → { status, body }. */
  function ask(jobPath, body, timeoutMs = 120e3) {
    if (!alive()) return Promise.reject(new Error("the PC helper is not connected"));
    const id = crypto.randomBytes(8).toString("hex");
    return new Promise((resolve, reject) => {
      const job = { id, method: "POST", path: jobPath, body: Buffer.from(typeof body === "string" ? body : JSON.stringify(body)), at: Date.now(), reject,
        resolve: r => { clearTimeout(t); resolve(r); } };
      const t = setTimeout(() => { const i = queue.indexOf(job); if (i >= 0) queue.splice(i, 1); taken.delete(id); reject(new Error("the PC took too long")); }, timeoutMs);
      if (waiter && (!waiter.busy || String(job.path || "").startsWith("/habit/"))) waiter.give(job); else queue.push(job);
    });
  }
  const canRead = () => alive() && helperVersion >= 3;
  let lastPet = 0;   // when a person last talked to the pet through the PC (the PC's own work waits while people talk)
  function status() { return { helperVersion, canRead: canRead(), gpu: pcGpu, ram: pcRam, paired: keys.length, alive: alive(), lastSeen: seen ? new Date(seen).toISOString() : "", pc: pcName, waiting: queue.length, working: taken.size, models: tags && tags.models ? tags.models.map(m => m.name) : [] }; }
  let busyNow = false;
  const onConn = [];   // (1 Jan) work that waits for the PC to come back (e.g. a new brain made while the PC was off)
  return { url, alive, newCode, pair, keyOk, forget, next, done, local, status, ask, canRead, lastPet: () => lastPet, onConnect: f => onConn.push(f) };
};
