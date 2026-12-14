// 🖥 THE HOME BIG BRAIN (12 Dec, the owner: "write the program now; I'll upgrade the system later"). It sleeps until the
// home PC has a graphics card that can run a bigger brain: the PC helper (v4) tells the server the card and its memory by
// itself. Then the biggest model that fits that memory and that the PC has downloaded does the background work (study,
// lists, the Lab, practice talks…) — free, private, no daily limits — and stands in for the cloud brains when they all
// rest. With today's GT 740 nothing changes.
"use strict";
module.exports = function makePcBig({ homeRelay }) {
  // which model fits the card's memory (an owner's choice wins: PC_BIG_MODEL)
  const LADDER = [[15, "gpt-oss:20b"], [11, "qwen3:14b"], [7.5, "qwen3:8b"]];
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
  async function call({ system, messages, maxTokens = 1500 }) {
    const model = wanted();
    const msgs = [{ role: "system", content: String(system || "") }].concat((messages || []).map(m => ({ role: m.role, content: typeof m.content === "string" ? m.content
      : (m.content || []).filter(c => c.type === "text").map(c => c.text).join("\n") })));
    const r = await fetch(homeRelay.url + "/api/chat", { method: "POST", signal: AbortSignal.timeout(300000), body: JSON.stringify({
      model, stream: false, keep_alive: "30m", messages: msgs, options: { num_predict: Math.min(Number(maxTokens) || 1500, 8000), temperature: 0.4 } }) });
    const j = await r.json().catch(() => ({}));
    const text = String((j.message || {}).content || "").trim();
    if (!r.ok || !text) { stats.failed++; throw Object.assign(new Error("home big brain: " + (j.error || r.status || "empty")), { status: 503 }); }
    stats.answered++;
    return { text, model, sources: [] };
  }
  function status() { return { wanted: wanted() || "none (this card can't run a bigger brain)", vram: vram(), ready: ok(), downloaded: tags.names, ...stats }; }
  return { ok, call, status, wanted, vram };
};
