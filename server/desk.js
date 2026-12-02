// 🖥 Habit Desk: see and use a Windows PC from the phone (like AnyDesk), through the Habit server.
//
//   HabitDesk.exe (on the PC) says hello once (it gets its own id and key), and can be linked to a Habit account with a
//   6-digit code from the app. Then:
//     • your own linked PCs: open from Habit › Work › ⋮ › 🖥 Habit Desk (the PC still always shows the red bar)
//     • helping someone: their HabitDesk.exe shows a one-time 9-digit help code; you enter it in Habit; THEY tap Accept
//       on their PC every time (with the scam warning), and you only see until they tick "Allow control"
//   The PC sends its screen as pictures about once a second (only when it changed); the phone's taps and keys go back
//   as small events. Nothing is kept: only the newest picture of a live session is in memory.
//   For now (one small server): at most MAX_LIVE sessions at a time, an hour each.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const MAX_LIVE = 6, SESSION_MS = 60 * 60e3, VIEWER_GONE_MS = 45e3, FRAME_MAX = 700 * 1024;

module.exports = function makeDesk({ dataDir, social, h }) {
  const { send, readBody, allowed, clientIp } = h;
  const FILE = path.join(dataDir, "desk.json");
  let db = { pcs: {} };
  try { db = Object.assign(db, JSON.parse(fs.readFileSync(FILE, "utf8"))); } catch (e) { }
  let saveTimer = null;
  const save = () => { if (saveTimer) return; saveTimer = setTimeout(() => { saveTimer = null; try { fs.writeFileSync(FILE, JSON.stringify(db)); } catch (e) { } }, 2000); };
  const hash = s => crypto.createHash("sha256").update(String(s)).digest("hex");
  const rnd = n => crypto.randomBytes(n).toString("hex");
  const digits = n => { let s = ""; while (s.length < n) s += crypto.randomInt(0, 10); return s; };

  const pairCodes = new Map();     // 6 digits → { uid, exp }
  const helpCodes = new Map();     // 9 digits → { pc, exp }
  const sessions = new Map();      // sid → { sid, pc, uid, kind, state, control, at, seen, frame, seq, w, h, inputs, waiters, pcSeen }
  const pcWait = new Map();        // pc → { res, timer } (the PC's long poll)
  const online = new Map();        // pc → last poll time

  // ---------- who is asking ----------
  function pcOf(req) {
    const m = String(req.headers["x-desk-key"] || "").match(/^([a-f0-9]{16})\.([a-f0-9]{32})$/);
    if (!m) return null;
    const p = db.pcs[m[1]];
    return p && p.key === hash(m[2]) ? Object.assign({ id: m[1] }, p) : null;
  }
  const uidOf = req => { try { return social.who(req) || null; } catch (e) { return null; } };
  const nameOf = uid => { try { return social.nameOf ? social.nameOf(uid) : "" } catch (e) { return ""; } };

  // ---------- sessions ----------
  const live = () => [...sessions.values()].filter(s => s.state === "live" || s.state === "asking");
  function end(s, why) {
    if (!s || s.state === "ended") return;
    s.state = "ended"; s.why = why || "";
    s.frame = null;
    for (const w of s.waiters.splice(0)) { try { w(); } catch (e) { } }
    wakePc(s.pc);
    setTimeout(() => sessions.delete(s.sid), 5 * 60e3).unref();
  }
  function tidy() {
    const now = Date.now();
    for (const [c, v] of pairCodes) if (v.exp < now) pairCodes.delete(c);
    for (const [c, v] of helpCodes) if (v.exp < now) helpCodes.delete(c);
    for (const s of sessions.values()) {
      if (s.state === "ended") continue;
      if (now - s.at > SESSION_MS) end(s, "time");
      else if (now - s.seen > VIEWER_GONE_MS) end(s, "viewer-left");
      else if (s.state === "asking" && now - s.at > 2 * 60e3) end(s, "no-answer");
    }
  }
  setInterval(tidy, 10e3).unref();

  /** What the PC should know now: someone asking, the live session (and its control), the phone's taps and keys. */
  function pcNews(pc) {
    const out = { inputs: [] };
    for (const s of sessions.values()) {
      if (s.pc !== pc) continue;
      if (s.state === "asking") out.ask = { sid: s.sid, who: s.who };
      if (s.state === "live") { out.session = { sid: s.sid, control: s.control, who: s.who, kind: s.kind }; out.inputs = out.inputs.concat(s.inputs.splice(0)); }
    }
    return out;
  }
  const hasNews = n => n.ask || n.session && n.inputs.length;
  function wakePc(pc) {
    const w = pcWait.get(pc);
    if (!w) return;
    pcWait.delete(pc); clearTimeout(w.timer);
    try { send(w.res, 200, pcNews(pc), null); } catch (e) { }
  }

  // ---------- raw picture body ----------
  function readJpeg(req) {
    return new Promise((resolve, reject) => {
      let size = 0; const chunks = [];
      req.on("data", c => { size += c.length; if (size > FRAME_MAX) { reject(new Error("too_large")); req.destroy(); } else chunks.push(c); });
      req.on("end", () => resolve(Buffer.concat(chunks)));
      req.on("error", reject);
    });
  }

  const handle = async function handle(req, res, url, origin) {
    const p = url.pathname;
    if (!p.startsWith("/api/desk/")) return false;
    const ip = clientIp(req);
    const j = async (max = 16 * 1024) => { try { return await readBody(req, max); } catch (e) { return {}; } };

    // ======== the PC (HabitDesk.exe) ========
    if (p === "/api/desk/hello" && req.method === "POST") {
      if (!allowed("dh:" + ip, undefined, 20)) return send(res, 429, { error: "Too many new PCs from here. Try later." }, origin), true;
      const b = await j();
      const id = rnd(8), key = rnd(16);
      db.pcs[id] = { key: hash(key), name: String(b.name || "PC").replace(/[<>]/g, "").slice(0, 40), uid: null, added: new Date().toISOString(), ver: String(b.ver || "").slice(0, 12) };
      save();
      return send(res, 200, { pc: id, key }, origin), true;
    }
    if (p === "/api/desk/download") {     // the newest HabitDesk.exe (GitHub release)
      res.writeHead(302, { Location: "https://github.com/kishorerevenue-svg/Big.D/releases/download/desk-latest/HabitDesk.exe" }); res.end(); return true;
    }
    const me = pcOf(req);
    if (p.startsWith("/api/desk/pc/")) {
      if (!me) return send(res, 401, { error: "This PC isn't known. Restart Habit Desk." }, origin), true;
      online.set(me.id, Date.now());
      if (db.pcs[me.id] && Date.now() - Date.parse(db.pcs[me.id].lastSeen || 0) > 60e3) { db.pcs[me.id].lastSeen = new Date().toISOString(); save(); }
      if (p === "/api/desk/pc/pair" && req.method === "POST") {
        const b = await j();
        const c = pairCodes.get(String(b.code || "").replace(/\D/g, ""));
        if (!c || c.exp < Date.now()) return send(res, 400, { error: "That code is wrong or old. Make a new one in Habit." }, origin), true;
        pairCodes.delete(String(b.code).replace(/\D/g, ""));
        db.pcs[me.id].uid = c.uid; if (b.name) db.pcs[me.id].name = String(b.name).replace(/[<>]/g, "").slice(0, 40); save();
        return send(res, 200, { ok: true, owner: nameOf(c.uid) || "" }, origin), true;
      }
      if (p === "/api/desk/pc/unpair" && req.method === "POST") { db.pcs[me.id].uid = null; save(); return send(res, 200, { ok: true }, origin), true; }
      if (p === "/api/desk/pc/help-code" && req.method === "POST") {
        for (const [c, v] of helpCodes) if (v.pc === me.id) helpCodes.delete(c);
        const code = digits(9);
        helpCodes.set(code, { pc: me.id, exp: Date.now() + 15 * 60e3 });
        return send(res, 200, { code, minutes: 15 }, origin), true;
      }
      if (p === "/api/desk/pc/poll") {
        const n = pcNews(me.id);
        if (hasNews(n) || url.searchParams.get("now") === "1") return send(res, 200, Object.assign(n, { linked: !!db.pcs[me.id].uid }), origin), true;
        const old = pcWait.get(me.id); if (old) { clearTimeout(old.timer); try { send(old.res, 200, { inputs: [] }, null); } catch (e) { } }
        const timer = setTimeout(() => { if (pcWait.get(me.id) && pcWait.get(me.id).res === res) { pcWait.delete(me.id); send(res, 200, Object.assign(pcNews(me.id), { linked: !!db.pcs[me.id].uid }), origin); } }, 25e3);
        pcWait.set(me.id, { res, timer });
        req.on("close", () => { const w = pcWait.get(me.id); if (w && w.res === res) { clearTimeout(w.timer); pcWait.delete(me.id); } });
        return true;
      }
      if (p === "/api/desk/pc/answer" && req.method === "POST") {
        const b = await j();
        const s = sessions.get(String(b.sid || ""));
        if (!s || s.pc !== me.id || s.state !== "asking") return send(res, 404, { error: "Gone." }, origin), true;
        if (b.accept) { s.state = "live"; s.control = !!b.control; s.liveAt = Date.now(); console.log("Desk: a help session was accepted on the PC" + (s.control ? " (with control)" : " (view only)")); }
        else end(s, "declined");
        for (const w of s.waiters.splice(0)) { try { w(); } catch (e) { } }
        return send(res, 200, { ok: true }, origin), true;
      }
      if (p === "/api/desk/pc/control" && req.method === "POST") {      // the PC person turns control on or off
        const b = await j();
        const s = sessions.get(String(b.sid || ""));
        if (s && s.pc === me.id && s.state === "live") s.control = !!b.control;
        return send(res, 200, { ok: true }, origin), true;
      }
      if (p === "/api/desk/pc/frame" && req.method === "POST") {
        const s = sessions.get(String(url.searchParams.get("sid") || ""));
        if (!s || s.pc !== me.id || s.state !== "live") { req.resume(); return send(res, 200, { stop: true }, origin), true; }
        let buf; try { buf = await readJpeg(req); } catch (e) { return send(res, 413, { error: "Too big." }, origin), true; }
        if (buf.length < 100 || buf[0] !== 0xFF || buf[1] !== 0xD8) return send(res, 400, { error: "Not a picture." }, origin), true;
        s.frame = buf; s.seq++; s.w = Number(req.headers["x-w"]) || 0; s.h = Number(req.headers["x-h"]) || 0; s.pcSeen = Date.now();
        for (const w of s.waiters.splice(0)) { try { w(); } catch (e) { } }
        return send(res, 200, { ok: true, control: s.control }, origin), true;
      }
      if (p === "/api/desk/pc/stop" && req.method === "POST") {
        const b = await j();
        const s = sessions.get(String(b.sid || ""));
        if (s && s.pc === me.id) end(s, "pc-stopped");
        return send(res, 200, { ok: true }, origin), true;
      }
      return send(res, 404, { error: "Not found" }, origin), true;
    }

    // ======== the phone (Habit) ========
    const uid = uidOf(req);
    if (!uid) return send(res, 401, { error: "Log in to Habit first." }, origin), true;
    if (!allowed("dk:" + uid, undefined, 4000)) return send(res, 429, { error: "Too many requests." }, origin), true;
    const mine = id => db.pcs[id] && db.pcs[id].uid === uid;
    const sessFor = sid => { const s = sessions.get(String(sid || "")); return s && s.uid === uid ? s : null; };

    if (p === "/api/desk/pair-code" && req.method === "POST") {
      for (const [c, v] of pairCodes) if (v.uid === uid) pairCodes.delete(c);
      const code = digits(6);
      pairCodes.set(code, { uid, exp: Date.now() + 10 * 60e3 });
      return send(res, 200, { code, minutes: 10 }, origin), true;
    }
    if (p === "/api/desk/pcs") {
      const now = Date.now();
      const list = Object.entries(db.pcs).filter(([, v]) => v.uid === uid).map(([id, v]) => ({ pc: id, name: v.name, online: now - (online.get(id) || 0) < 40e3, lastSeen: v.lastSeen || v.added }));
      return send(res, 200, { pcs: list, busy: live().length >= MAX_LIVE }, origin), true;
    }
    if (p === "/api/desk/forget" && req.method === "POST") {
      const b = await j();
      if (mine(b.pc)) { db.pcs[b.pc].uid = null; save(); for (const s of sessions.values()) if (s.pc === b.pc) end(s, "forgotten"); }
      return send(res, 200, { ok: true }, origin), true;
    }
    const start = (pc, kind) => {
      if (live().length >= MAX_LIVE) return { status: 503, error: "Habit Desk is full right now (our server is still small). Please try again in a few minutes." };
      for (const s of sessions.values()) if (s.pc === pc && s.state !== "ended") end(s, "replaced");
      const s = { sid: rnd(10), pc, uid, kind, state: kind === "own" ? "live" : "asking", control: kind === "own", who: nameOf(uid) || "A Habit user",
        at: Date.now(), seen: Date.now(), frame: null, seq: 0, w: 0, h: 0, inputs: [], waiters: [] };
      sessions.set(s.sid, s);
      wakePc(pc);
      console.log("Desk: a " + (kind === "own" ? "session to the user's own PC" : "help session (waiting for Accept)") + " started");
      return { sid: s.sid, state: s.state };
    };
    if (p === "/api/desk/open" && req.method === "POST") {
      const b = await j();
      if (!mine(b.pc)) return send(res, 404, { error: "That PC isn't linked to you." }, origin), true;
      if (Date.now() - (online.get(b.pc) || 0) > 40e3) return send(res, 409, { error: "That PC is off or Habit Desk isn't running on it." }, origin), true;
      const r = start(b.pc, "own"); return send(res, r.status || 200, r, origin), true;
    }
    if (p === "/api/desk/join" && req.method === "POST") {
      if (!allowed("dj:" + uid, undefined, 30)) return send(res, 429, { error: "Too many tries. Wait 10 minutes." }, origin), true;
      const b = await j();
      const code = String(b.code || "").replace(/\D/g, "");
      const c = helpCodes.get(code);
      if (!c || c.exp < Date.now()) return send(res, 404, { error: "That help code is wrong or old. Ask them to read the new code on their PC." }, origin), true;
      helpCodes.delete(code);               // (one use)
      if (Date.now() - (online.get(c.pc) || 0) > 40e3) return send(res, 409, { error: "Their PC isn't connected right now." }, origin), true;
      const r = start(c.pc, "help"); return send(res, r.status || 200, r, origin), true;
    }
    if (p === "/api/desk/state") {
      const s = sessFor(url.searchParams.get("sid"));
      if (!s) return send(res, 404, { state: "ended" }, origin), true;
      s.seen = Date.now();
      return send(res, 200, { state: s.state, control: s.control, why: s.why || "", w: s.w, h: s.h, kind: s.kind, name: (db.pcs[s.pc] || {}).name || "PC" }, origin), true;
    }
    if (p === "/api/desk/frame") {       // the newest picture after [after] (waits up to 20 s for a new one)
      const s = sessFor(url.searchParams.get("sid"));
      if (!s) return send(res, 404, { state: "ended" }, origin), true;
      s.seen = Date.now();
      const after = Number(url.searchParams.get("after") || 0);
      const give = () => {
        if (res.writableEnded) return;
        if (s.state === "ended") return send(res, 410, { state: "ended", why: s.why || "" }, origin);
        if (!s.frame || s.seq <= after) { res.writeHead(204, { "X-State": s.state, "X-Control": s.control ? "1" : "0" }); return res.end(); }
        res.writeHead(200, { "Content-Type": "image/jpeg", "Cache-Control": "no-store", "X-Seq": String(s.seq), "X-W": String(s.w), "X-H": String(s.h), "X-State": s.state, "X-Control": s.control ? "1" : "0" });
        res.end(s.frame);
      };
      if (s.state === "ended" || (s.frame && s.seq > after)) { give(); return true; }
      const w = () => { clearTimeout(t); give(); };
      const t = setTimeout(() => { const i = s.waiters.indexOf(w); if (i >= 0) s.waiters.splice(i, 1); give(); }, 20e3);
      s.waiters.push(w);
      req.on("close", () => { const i = s.waiters.indexOf(w); if (i >= 0) s.waiters.splice(i, 1); clearTimeout(t); });
      return true;
    }
    if (p === "/api/desk/input" && req.method === "POST") {
      const b = await j(32 * 1024);
      const s = sessFor(b.sid);
      if (!s || s.state !== "live") return send(res, 404, { error: "The session has ended." }, origin), true;
      if (!s.control) return send(res, 403, { error: "View only: the PC hasn't allowed control." }, origin), true;
      s.seen = Date.now();
      const ev = (Array.isArray(b.events) ? b.events : []).slice(0, 40).map(e => ({
        t: ["click", "move", "scroll", "text", "key", "drag"].includes(e.t) ? e.t : "",
        x: Math.max(0, Math.min(1, Number(e.x) || 0)), y: Math.max(0, Math.min(1, Number(e.y) || 0)),
        x2: Math.max(0, Math.min(1, Number(e.x2) || 0)), y2: Math.max(0, Math.min(1, Number(e.y2) || 0)),
        b: e.b === "r" ? "r" : "l", dbl: !!e.dbl, dy: Math.max(-20, Math.min(20, Math.round(Number(e.dy) || 0))),
        s: typeof e.s === "string" ? e.s.slice(0, 500) : "", k: typeof e.k === "string" ? e.k.replace(/[^a-z0-9+]/gi, "").slice(0, 24) : "" })).filter(e => e.t);
      s.inputs.push(...ev);
      if (s.inputs.length > 200) s.inputs.splice(0, s.inputs.length - 200);
      wakePc(s.pc);
      return send(res, 200, { ok: true }, origin), true;
    }
    if (p === "/api/desk/stop" && req.method === "POST") {
      const b = await j();
      const s = sessFor(b.sid);
      if (s) end(s, "viewer-stopped");
      return send(res, 200, { ok: true }, origin), true;
    }
    return send(res, 404, { error: "Not found" }, origin), true;
  };

  function status() { return { pcs: Object.keys(db.pcs).length, linked: Object.values(db.pcs).filter(p => p.uid).length, online: [...online.values()].filter(t => Date.now() - t < 40e3).length, live: live().length }; }
  return { handle, status };
};
