// 🔔 THE PET'S OWN NOTIFICATIONS (1 Jan, the owner: "notifications don't come"; blueprint: "a document waiting in the
// queue is ready" had no notification). Habit leaves a short note for the person here and wakes their phone with a push
// that carries NO words (like chat's); the phone fetches its notes (GET /api/pet/notes, its own device key) and shows them.
// Notes are kept 3 days, at most 20 a person. Used for: a big job written (court instructions, a report), the office desk's
// morning line (today's deadlines, late work, replies to give).
"use strict";
const fs = require("fs");
const path = require("path");
module.exports = function makePetNotes({ DATA_DIR, wake }) {
  const F = path.join(DATA_DIR, "pet-notes.json");
  let db = { notes: {}, sent: 0 };
  try { db = Object.assign(db, JSON.parse(fs.readFileSync(F, "utf8"))); } catch (e) { }
  const save = () => { try { fs.writeFileSync(F, JSON.stringify(db)); } catch (e) { } };
  /** A note for [uid]: [title] (one line), [text] (a few lines), [open]: which page the tap opens (pet, desk, files). */
  function add(uid, title, text, open = "pet", kind = "note") {
    if (!uid || !title) return false;
    const list = (db.notes[uid] || []).filter(n => Date.now() - n.at < 3 * 86400e3 && !(n.kind === kind && kind !== "note" && n.title === title));
    list.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), at: Date.now(), title: String(title).slice(0, 80), text: String(text || "").slice(0, 400), open, kind });
    db.notes[uid] = list.slice(-20); db.sent++; save();
    try { wake && wake(uid); } catch (e) { }
    return true;
  }
  /** The phone's notes (and they are taken: a note shows once). */
  function take(uid) { const out = (db.notes[uid] || []).filter(n => Date.now() - n.at < 3 * 86400e3); delete db.notes[uid]; if (out.length) save(); return out; }
  const stats = () => ({ waiting: Object.values(db.notes).reduce((a, l) => a + l.length, 0), people: Object.keys(db.notes).length, sent: db.sent });
  return { add, take, stats };
};
