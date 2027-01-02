// ⏳ (2 Jan, the owner's reel test: the 30-minute auto-update restarted the server in the middle of a video and of a paper
// exam — both were lost) a long job marks the server BUSY in /tmp/habit-busy.json (kept fresh every minute while it runs);
// quick-update.sh waits while the mark is fresh, at most an hour, then updates anyway.
const fs = require("fs");
const FILE = "/tmp/habit-busy.json";
const jobs = new Map(); let beat = null, n = 0;
function write() { try { if (!jobs.size) { fs.rmSync(FILE, { force: true }); return; }
  const list = [...jobs.values()]; fs.writeFileSync(FILE, JSON.stringify({ what: list.map(j => j.what).join(", "), since: Math.min(...list.map(j => j.at)), at: Date.now() })); } catch (e) { } }
function start(what) { const id = ++n; jobs.set(id, { what: String(what || "job").slice(0, 60), at: Date.now() }); write();
  if (!beat) { beat = setInterval(write, 60e3); if (beat.unref) beat.unref(); } return id; }
function done(id) { jobs.delete(id); write(); if (!jobs.size && beat) { clearInterval(beat); beat = null; } }
/** runs fn while the server is marked busy */
async function during(what, fn) { const id = start(what); try { return await fn(); } finally { done(id); } }
try { fs.rmSync(FILE, { force: true }); } catch (e) { }   // a fresh start: nothing of the old process is running
module.exports = { start, done, during, FILE };
