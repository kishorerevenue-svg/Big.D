// 🖥 THE HOME BIG BRAIN (12 Dec, the owner: "write the program now; I'll upgrade the system later"). It sleeps until the
// home PC has a graphics card that can run a bigger brain: the PC helper (v4) tells the server the card and its memory by
// itself. Then the biggest model that fits that memory and that the PC has downloaded does the background work (study,
// lists, the Lab, practice talks…) — free, private, no daily limits — and stands in for the cloud brains when they all
// rest. With today's GT 740 nothing changes.
"use strict";
module.exports = function makePcBig({ homeRelay, onWork = null }) {
  // which model fits the card's memory (an owner's choice wins: PC_BIG_MODEL)
  // (23 Dec, the owner: "our future plan is a high-configuration system") two more steps for a big card: open licences only
  const LADDER = [[60, "gpt-oss:120b"], [20, "qwen3:32b"], [15, "gpt-oss:20b"], [11, "qwen3:14b"], [7.5, "qwen3:8b"]];
  let tags = { at: 0, names: [] };
  const vram = () => {
    const g = String((homeRelay.status() || {}).gpu || "");
    if (/GT\s?\d{3}\b|GTX\s?(6|7|9)\d\d|Quadro K|Intel|AMD Radeon\(TM\) Graphics/i.test(g)) return 0;    // too old / no CUDA brain
    const mib = g.match(/(\d{4,6})\s*MiB/i); if (mib) return Number(mib[1]) / 1024;                    // nvidia-smi
    const gb = g.match(/(\d+(?:\.\d+)?)\s*GB/i); return gb ? Number(gb[1]) : 0;                          // (Windows' count stops at 4 GB)
  };
  const wanted = () => {
    if (process.env.PC_BIG_MODEL) return String(process.env.PC_BIG_MODEL).trim();
    const v = vram(); const step = LADDER.find(([gb]) => v >= gb); return step ? step[1] : "";
  };
  async function look() {
    if (Date.now() - tags.at < 60e3) return tags.names;
    tags.at = Date.now();
    try { const j = await fetch(homeRelay.url + "/api/tags", { signal: AbortSignal.timeout(10000) }).then(r => r.json()); tags.names = (j.models || []).map(m => String(m.name || m.model || "")); } catch (e) { tags.names = []; }
    return tags.names;
  }
  const has = m => tags.names.includes(m) || tags.names.includes(m + ":latest");
  /** Ready: a card that can run it, the model downloaded, the PC connected. */
  function ok() { const m = wanted(); if (!m || !homeRelay.alive()) return false; look().catch(() => {}); return has(m); }
  const stats = { answered: 0, failed: 0 };
  /** Same shape as the cloud brains' answer: { text, model }. */
  // 🌙 THE NIGHT SHIFT (16 Dec, the owner: "the Lab isn't doing its work"): the free cloud brains' day was used up by
  // small background work (growing lists, skill notes), so the junior and the Lab found no room. From midnight to 6:30
  // (India time), when nobody is talking to the pet, that small work goes to the home PC's own brain (habit-gemma): free
  // and unlimited, slow but nobody is waiting (each piece fits the PC's 5-minute window). Only while the PC is connected and not busy.
  let nightBusy = 0, nightFails = 0, nightRestUntil = 0;   // (16 Dec: the PC's Ollama broke off long answers again and again → it rests)
  function nightOk() {
    if (process.env.PC_NIGHT === "0" || !homeRelay.alive() || nightBusy > 0 || Date.now() < nightRestUntil) return false;
    const ist = new Date(Date.now() + 5.5 * 3600e3), h = ist.getUTCHours() + ist.getUTCMinutes() / 60;
    // (16 Dec, the owner: "give the PC more work") by day too — but only when nobody has talked to the pet for 20 minutes
    const quiet = !homeRelay.lastPet || Date.now() - homeRelay.lastPet() > 20 * 60e3;
    if (h >= 6.5 && !quiet) return false;
    const st = homeRelay.status() || {}; if ((st.working || 0) + (st.waiting || 0) > 1) return false;
    look().catch(() => {}); return has("habit-gemma");
  }
  async function call({ system, messages, maxTokens = 1500, predict = 0, noLesson = false, numCtx = 0, noThink = false }, night = false) {
    // (16 Dec, tested: the old habit-gemma finishes long answers, the new Q4 copy doesn't yet) the night shift uses the one that finishes
    const model = night ? (process.env.PC_LONG_MODEL || (has("habit-gemma-old") ? "habit-gemma-old" : "habit-gemma")) : wanted();
    if (night) nightBusy++;
    try { const out = await callWith(model, { system, messages, maxTokens, predict, noLesson, numCtx, noThink }, night); if (night) nightFails = 0; return out; }
    catch (e) { if (night && ++nightFails >= 2) { nightRestUntil = Date.now() + 45 * 60e3; nightFails = 0; console.log("Home PC: its brain broke off twice — the night shift rests 45 minutes"); } throw e; }
    finally { if (night) nightBusy--; }
  }
  // (16 Dec) the window holds the question AND the whole answer, so the PC's Ollama never has to shift it (that broke long answers)
  const fitCtx = (msgs, predict) => Math.min(12288, Math.max(4096, Math.ceil((msgs.reduce((n, m) => { const t = String(m.content || ""); const te = (t.match(/[\u0C00-\u0C7F]/g) || []).length; return n + (t.length - te) / 3.5 + te / 1.3; }, 0) + predict + 400) / 1024) * 1024));   // (1 Jan) Telugu letters cost far more tokens than English
  // (20 Dec: the PC's Ollama keeps breaking off — "read tcp …" and empty answers — the old GT 740 card (4 GB) can't hold
  // the long windows) after a break the same question is tried once on the PC's processor only (num_gpu 0: slower, but
  // steady with 16 GB memory); when that works, the PC stays on its processor for 6 hours and the log says so.
  let cpuUntil = 0;
  async function callWith(model, args, night) {
    try { return await callOnce(model, args, night, Date.now() < cpuUntil); }
    catch (e) {
      if (Date.now() < cpuUntil) throw e;
      const out = await callOnce(model, args, night, true);
      cpuUntil = Date.now() + 6 * 3600e3; stats.cpuOnly = (stats.cpuOnly || 0) + 1;
      console.log("Home PC: its graphics card broke off; on the processor alone it answered — the PC stays on the processor for 6 hours");
      return out;
    }
  }
  async function callOnce(model, { system, messages, maxTokens = 1500, predict = 0, noLesson = false, numCtx = 0, noThink = false }, night, cpu) {
    const msgs = [{ role: "system", content: String(system || "") }].concat((messages || []).map(m => ({ role: m.role, content: typeof m.content === "string" ? m.content
      : (m.content || []).filter(c => c.type === "text").map(c => c.text).join("\n") })));
    const r = await fetch(homeRelay.url + "/api/chat", { method: "POST", signal: AbortSignal.timeout(night ? 290000 : 300000), body: JSON.stringify({
      model, stream: false, keep_alive: "30m", messages: msgs, ...(noThink ? { think: false } : {}), options: Object.assign({ num_ctx: numCtx || (night ? fitCtx(msgs, predict || 700) : 8192), num_predict: predict || Math.min(Number(maxTokens) || 1500, night ? 700 : 8000), temperature: 0.4 }, cpu ? { num_gpu: 0 } : {}) }) });
    const j = await r.json().catch(() => ({}));
    const text = String((j.message || {}).content || "").trim();
    if (!r.ok || !text) { stats.failed++; throw Object.assign(new Error("home big brain: " + (j.error || (r.ok ? "empty answer (" + (j.done_reason || "no reason") + ", " + (j.eval_count || 0) + " tokens; " + (j.message && j.message.thinking ? "went to thinking: " + String(j.message.thinking).slice(0, 60) : "content " + JSON.stringify(String((j.message || {}).content || "").slice(0, 30))) + ")" : r.status) || "empty")), { status: 503 }); }
    stats.answered++; if (night) stats.night = (stats.night || 0) + 1;
    if (night && onWork && !noLesson) { try { onWork({ system, messages, text }); } catch (e) { } }   // 🎓 every answer becomes a lesson (pclearn.js)
    return { text, model, sources: [], via: night ? "home-night" : "home-big" };
  }
  function status() { return { cpuOnlyUntil: cpuUntil ? new Date(cpuUntil).toISOString() : "", wanted: wanted() || "none (this card can't run a bigger brain)", vram: vram(), ready: ok(), downloaded: tags.names, ...stats }; }
  return { ok, nightOk, call, status, wanted, vram };
};
