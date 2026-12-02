// 📝 The owner's problem reports: when the owner tells the pet "this is a bug: …" / "ఇది సరిగా పని చేయడం లేదు …", the pet
// notes it here (only the owner's reports are kept; the owner's app is recognised by its team key). Claude reads them
// (connector tool habit_owner_reports, the teach page, the job "owner-reports") and fixes them; the junior programmer gets
// the error-log side of the same problem. Each report can be marked fixed.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

module.exports = function makeOwnerReports({ dataDir }) {
  const FILE = path.join(dataDir, "owner-reports.json");
  const SHOTS = path.join(dataDir, "owner-shots");
  let items = [];
  try { items = JSON.parse(fs.readFileSync(FILE, "utf8")) || []; } catch (e) { items = []; }
  const save = () => { try { fs.writeFileSync(FILE, JSON.stringify(items)); } catch (e) { } };
  function add(text, extra = {}) {
    const t = String(text || "").trim().slice(0, 1500);
    if (t.length < 4) return null;
    const r = { id: crypto.randomBytes(4).toString("hex"), at: new Date().toISOString(), text: t, version: String(extra.version || "").slice(0, 20), heard: String(extra.heard || "").slice(0, 600), status: "new" };
    // 📎 screenshots the owner attached (kept for Claude to look at)
    const shots = Array.isArray(extra.shots) ? extra.shots.slice(0, 3) : [];
    if (shots.length) {
      try { fs.mkdirSync(SHOTS, { recursive: true }); } catch (e) { }
      let n = 0;
      for (const b64 of shots) { try { const buf = Buffer.from(String(b64), "base64"); if (buf.length > 1000 && buf.length < 3e6) { fs.writeFileSync(path.join(SHOTS, r.id + "-" + n + ".jpg"), buf); n++; } } catch (e) { } }
      if (n) r.shots = n;
      if (extra.seen) r.seen = String(extra.seen).slice(0, 1500);
    }
    items.push(r); items = items.slice(-200); save();
    console.log("Owner report: a new problem was reported (" + r.id + ")");
    return r;
  }
  function list() { return { items: items.slice().reverse().slice(0, 60), open: items.filter(i => i.status === "new").length }; }
  function mark(id, status) {
    const r = items.find(i => i.id === String(id));
    if (!r || !["new", "fixed", "dropped"].includes(status)) return { status: 404, error: "Not found." };
    r.status = status; r.done = new Date().toISOString(); save(); return { ok: true };
  }
  /** The screenshots of a report (for Claude's connector). */
  function shots(id) {
    const r = items.find(i => i.id === String(id));
    if (!r || !r.shots) return [];
    const out = [];
    for (let n = 0; n < r.shots; n++) { try { out.push(fs.readFileSync(path.join(SHOTS, r.id + "-" + n + ".jpg")).toString("base64")); } catch (e) { } }
    return out;
  }
  return { add, list, mark, shots };
};
