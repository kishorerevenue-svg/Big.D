// Big OPEN brains, free (fix #1): Groq runs large open-weight models (gpt-oss-120b, Qwen) for free within daily limits,
// and says it doesn't use API data for training. When Claude can't answer, hard questions go here first (deep thinking),
// then Gemini; normal questions use Gemini first and come here when Gemini rests. Never for private things (office files,
// scans): the caller decides that.
// Free limits (Groq's Free Plan, per model): about 30 a minute, 1,000 a day, 8,000 tokens a minute, 200,000 tokens a day.
// Each request must fit in 8,000 tokens (question + answer + thinking), so long prompts are shortened here.
// (a text cut in the middle of an emoji leaves half of it: the brain refuses the whole request, so lone halves go)
// lone halves of emoji (from text cut in the middle) are dropped from every string BEFORE it becomes JSON; the old way
// (a pattern on the finished JSON) also cut text that only looked like one ("\\ud83d" written in code), breaking the body
const LONE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;
// …and, to be watertight, any lone half still written as an escape (from a name, not a value) is dropped from the finished
// JSON by reading its escapes in order (so a "\\ud83d" written in code text stays as it is)
const ESC = /\\(u[dD][89abAB][0-9a-fA-F]{2}(?:\\u[dD][c-fC-F][0-9a-fA-F]{2})?|u[dD][c-fC-F][0-9a-fA-F]{2}|.)/g;
const toJson = o => JSON.stringify(o, (k, v) => typeof v === "string" ? v.replace(LONE, "") : v)
  .replace(ESC, (m, x) => /^u[dD][89abAB]/.test(x) ? (x.length > 5 ? m : "") : /^u[dD][c-fC-F]/.test(x) ? "" : m);
module.exports = function makeOpenBrains({ fetchImpl } = {}) {
  const fetch_ = fetchImpl || fetch;
  const key = () => String(process.env.GROQ_API_KEY || "").trim();
  const BASE = () => String(process.env.GROQ_BASE || "https://api.groq.com/openai/v1").replace(/\/+$/, "");
  const MODELS = () => String(process.env.GROQ_MODELS || "openai/gpt-oss-120b,qwen/qwen3.8-27b").split(",").map(s => s.trim()).filter(Boolean);
  const TPD = () => Number(process.env.GROQ_TPD || 190000), RPD = () => Number(process.env.GROQ_RPD || 950), RPM = () => Number(process.env.GROQ_RPM || 25);
  const seenTpm = {};                               // per model: the tokens-a-minute Groq itself reports (x-ratelimit-limit-tokens)
  const TPM = m => Number(process.env.GROQ_TPM || 0) || (m && seenTpm[m]) || Math.max(8000, ...Object.values(seenTpm), 0) || 8000;
  const paid = m => TPM(m) > 30000;                // (the Developer plan: no daily token cap)
  const st = {};                                   // per model: { day, tokens, reqs, minute: [], restUntil, why }
  const day = () => new Date().toISOString().slice(0, 10);   // (Groq counts in UTC)
  const of = m => { const d = day(); const s = st[m] = st[m] || { day: d, tokens: 0, reqs: 0, minute: [], restUntil: 0, why: "" }; if (s.day !== d) Object.assign(s, { day: d, tokens: 0, reqs: 0, by: {} }); return s; };
  // (2 Jan, the watchdog: the open teachers' whole day was used by 02:00 IST and nobody knew by whom) every call's tokens
  // are counted by the Habit file that asked (from the call's own path), so the day's eaters show up
  const caller = () => { const st0 = String(new Error().stack || "").split("\n"); for (const l of st0) { const m = l.match(/server[\/\\]([\w-]+)\.js/); if (m && !/^(openbrains|learn)$/.test(m[1])) return m[1]; } return "?"; };
  const spend = (s, n) => { s.tokens += n; const w = caller(); s.by = s.by || {}; s.by[w] = (s.by[w] || 0) + n; };
  const okModel = m => { const s = of(m), now = Date.now(); s.minute = s.minute.filter(t => now - t < 60e3);
    return now > s.restUntil && (paid(m) || s.tokens < TPD()) && (paid(m) || s.reqs < RPD()) && s.minute.length < (paid(m) ? 500 : RPM()); };
  const on = () => !!key() && MODELS().some(okModel);

  // rough token count: English ~3.5 letters a token, Telugu and other scripts ~1 letter a token
  const est = t => { let n = 0; for (const ch of String(t || "")) n += ch.charCodeAt(0) < 128 ? 0.29 : 1.0; return Math.ceil(n); };
  const textOf = m => typeof m.content === "string" ? m.content : Array.isArray(m.content) ? m.content.filter(b => b && b.type === "text").map(b => b.text).join("\n") : "";
  /** Cuts text to about [tokens], keeping its start and its end (the rules at the end of a prompt matter). */
  function cut(t, tokens) {
    t = String(t || "");
    if (est(t) <= tokens) return t;
    let lo = 0, hi = t.length;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (est(t.slice(0, mid)) <= tokens) lo = mid; else hi = mid - 1; }
    const keep = lo, head = Math.floor(keep * 0.6), tail = keep - head;
    return t.slice(0, head) + "\n…\n" + t.slice(t.length - tail);
  }

  async function once(model, opts, squeeze) {
    const { system, messages, maxTokens, deep } = opts;
    const msgs = messages.map(m => ({ role: m.role === "assistant" ? "assistant" : "user", content: textOf(m) })).filter(m => m.content);
    if (!msgs.length) throw Object.assign(new Error("nothing to send"), { status: 400 });
    const reasoning = /gpt-oss/i.test(model);
    // room: question + answer (+ thinking) must fit in one minute's tokens
    const lim = of(model);   // (1 Jan: qwen on Groq allows 1,000 OUTPUT and 7,000 INPUT tokens a minute — asked for more, it refused at once; the limits its errors name are kept and kept to)
    const out = Math.min(Number(maxTokens) || 1500, deep ? 3500 : 2000, lim.otpm ? Math.max(300, lim.otpm - 120) : 1e9) + (reasoning ? (deep ? 1500 : 600) : 0);
    let room = Math.min(TPM(model), 8000, lim.itpm ? lim.itpm + out - 300 : 1e9) - out - 200;     // (normal answers stay small even on the paid plan: they are faster)
    if (squeeze) room = Math.floor(room * 0.6);
    let hist = msgs.slice(squeeze ? -2 : -6);
    const histTok = () => hist.reduce((a, m) => a + est(m.content) + 4, 0);
    while (hist.length > 1 && histTok() > room * 0.45) hist = hist.slice(1);
    hist = hist.map((m, i) => i === hist.length - 1 ? { ...m, content: cut(m.content, Math.floor(room * 0.4)) } : { ...m, content: cut(m.content, 300) });
    const sys = system ? cut(String(system), Math.max(600, room - histTok())) : "";
    const body = { model, messages: [...(sys ? [{ role: "system", content: sys }] : []), ...hist], max_completion_tokens: Math.max(400, Math.min(out, Math.min(TPM(model), 8000) - est(sys) - histTok() - 100)), temperature: 0.6 };
    if (reasoning) body.reasoning_effort = deep ? "medium" : "low";   // (its thinking counts in the 8,000: "high" can leave no room for the answer)
    const s = of(model);
    s.minute.push(Date.now()); s.reqs++;
    const r = await fetch_(BASE() + "/chat/completions", { method: "POST", headers: { authorization: "Bearer " + key(), "content-type": "application/json" },
      body: toJson(body), signal: AbortSignal.timeout(Math.max(3000, Math.min(deep ? 40000 : 25000, opts.deadline ? opts.deadline - Date.now() : 1e9))) });
    learnLimits(model, r);
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      const msg = String((data.error && data.error.message) || "groq " + r.status);
      { const o = msg.match(/OTPM\)?:?\s*Limit\s*(\d+)/i), i = msg.match(/ITPM\)?:?\s*Limit\s*(\d+)/i); if (o) s.otpm = Number(o[1]); if (i) s.itpm = Number(i[1]); }
      const e = Object.assign(new Error(msg), { status: r.status });
      if (r.status === 429) {
        const wait = Number(r.headers.get && r.headers.get("retry-after")) || 0;
        const daily = /per day|TPD|RPD/i.test(msg);
        s.restUntil = Date.now() + (daily ? 3 * 3600e3 : Math.max(wait * 1000, 60e3)); s.why = "429 " + msg.slice(0, 80);
        if (daily) s.tokens = TPD();
      } else if (r.status === 404 || r.status === 400 && /model/i.test(msg)) { s.restUntil = Date.now() + 12 * 3600e3; s.why = r.status + " " + msg.slice(0, 80); }
      else if (r.status === 401 || r.status === 403) { s.restUntil = Date.now() + 3600e3; s.why = r.status + " key: " + msg.slice(0, 60); }
      throw e;
    }
    const u = data.usage || {};
    spend(s, Number(u.total_tokens) || (est(JSON.stringify(body.messages)) + 500));
    const c = (data.choices || [])[0] || {};
    const text = String((c.message || {}).content || "").replace(/<think>[\s\S]*?<\/think>/g, "").trim();
    if (!text) throw Object.assign(new Error("the open brain gave no answer (" + (c.finish_reason || "empty") + ")"), { status: 502 });
    return { text, sources: [], truncated: c.finish_reason === "length", via: "groq", model };
  }

  function learnLimits(model, r) {
    try { const t = Number(r.headers.get("x-ratelimit-limit-tokens")); if (t > 0 && t !== seenTpm[model]) { seenTpm[model] = t; console.log("Open brains: " + model + " allows " + t + " tokens a minute" + (t > 30000 ? " (paid plan: the junior gets full room)" : "")); } } catch (e) { }
  }
  // tokens sent in the last minute (to wait instead of hitting Groq's limit)
  const sent = {};
  function minuteTokens(m) { const now = Date.now(); sent[m] = (sent[m] || []).filter(x => now - x.t < 60e3); return sent[m].reduce((a, x) => a + x.n, 0); }

  /** For the junior programmer (an agent): one call with a long conversation, nothing shortened. The caller keeps it
   *  within room(); this waits when the minute's tokens would run over. Returns { text, model, tokens }. */
  async function chat({ system, messages, maxTokens = 3000, effort = "medium" }) {
    const list = MODELS().filter(okModel);
    if (!list.length) throw Object.assign(new Error("the open brains are resting"), { status: 429 });
    const model = list[0], s = of(model);
    const need = est(system) + messages.reduce((a, m) => a + est(m.content) + 4, 0) + maxTokens + (/gpt-oss/i.test(model) ? 1500 : 0);
    if (need > TPM(model) * 0.95) throw Object.assign(new Error("too big for one minute's room (" + need + " of " + TPM(model) + ")"), { status: 413, tooBig: true });
    for (let i = 0; i < 70 && minuteTokens(model) + need > TPM(model) * 0.9; i++) await new Promise(r => setTimeout(r, 1000));
    (sent[model] = sent[model] || []).push({ t: Date.now(), n: need });
    const body = { model, messages: [{ role: "system", content: String(system || "") }].concat(messages.map(m => ({ role: m.role === "assistant" ? "assistant" : "user", content: String(m.content) }))),
      max_completion_tokens: maxTokens + (/gpt-oss/i.test(model) ? 1500 : 0), temperature: 0.3 };
    if (/gpt-oss/i.test(model)) body.reasoning_effort = effort;
    s.minute.push(Date.now()); s.reqs++;
    const r = await fetch_(BASE() + "/chat/completions", { method: "POST", headers: { authorization: "Bearer " + key(), "content-type": "application/json" }, body: toJson(body), signal: AbortSignal.timeout(90000) });
    learnLimits(model, r);
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      const msg = String((data.error && data.error.message) || "groq " + r.status);
      if (r.status === 429) { const wait = Number(r.headers.get && r.headers.get("retry-after")) || 20; s.restUntil = Date.now() + (/per day|TPD|RPD/i.test(msg) ? 3 * 3600e3 : wait * 1000); s.why = "429 " + msg.slice(0, 80); }
      throw Object.assign(new Error(msg), { status: r.status });
    }
    const u = data.usage || {}; spend(s, Number(u.total_tokens) || need);
    const c = (data.choices || [])[0] || {};
    const text = String((c.message || {}).content || "").replace(/<think>[\s\S]*?<\/think>/g, "").trim();
    if (!text) throw Object.assign(new Error("no answer (" + (c.finish_reason || "empty") + ")"), { status: 502 });
    return { text, model, tokens: Number(u.total_tokens) || need };
  }
  /** For Junior v3 with REAL tools (the brain's own way of using tools): messages may hold assistant tool_calls and
   *  role "tool" results. Returns { calls: [{ id, name, args }], text, message (to put back in the conversation), model, tokens }. */
  // the brain answered in words instead of calling a tool ("Tool choice is required…"): it is asked once more, a little
  // more freely (that second answer almost always calls the tool); the junior's run doesn't stop for it
  async function chatTools(opts) {
    try { return await chatToolsOnce(opts); }
    catch (e) {
      if (!(e.status === 400 && /tool choice is required|did not call a tool/i.test(String(e.message)))) throw e;
      return chatToolsOnce(Object.assign({}, opts, { temperature: 0.6 }));
    }
  }
  async function chatToolsOnce({ system, messages, tools, maxTokens = 3000, effort = "medium", temperature = 0.2 }) {
    const list = MODELS().filter(okModel).filter(m => /gpt-oss/i.test(m)).concat(MODELS().filter(okModel).filter(m => !/gpt-oss/i.test(m)));
    if (!list.length) throw Object.assign(new Error("the open brains are resting"), { status: 429 });
    const model = list[0], s = of(model);
    const need = est(system) + messages.reduce((a, m) => a + est(typeof m.content === "string" ? m.content : "") + est(m.tool_calls ? JSON.stringify(m.tool_calls) : "") + 6, 0) + est(JSON.stringify(tools)) + maxTokens + (effort === "low" ? 700 : 1500);
    if (need > TPM(model) * 0.97) throw Object.assign(new Error("too big for one minute's room (" + need + " of " + TPM(model) + ")"), { status: 413, tooBig: true });
    for (let i = 0; i < 75 && minuteTokens(model) + need > TPM(model) * 0.92; i++) await new Promise(r => setTimeout(r, 1000));
    (sent[model] = sent[model] || []).push({ t: Date.now(), n: need });
    const body = { model, messages: [{ role: "system", content: String(system || "") }].concat(messages), tools, tool_choice: "required",
      max_completion_tokens: maxTokens + (effort === "low" ? 700 : 1500), temperature };
    if (/gpt-oss/i.test(model)) body.reasoning_effort = effort;
    s.minute.push(Date.now()); s.reqs++;
    const r = await fetch_(BASE() + "/chat/completions", { method: "POST", headers: { authorization: "Bearer " + key(), "content-type": "application/json" }, body: toJson(body), signal: AbortSignal.timeout(120000) });
    learnLimits(model, r);
    const data = await r.json().catch(() => ({}));
    if (!r.ok) {
      const msg = String((data.error && data.error.message) || "groq " + r.status);
      if (r.status === 429) { const wait = Number(r.headers.get && r.headers.get("retry-after")) || 20; s.restUntil = Date.now() + (/per day|TPD|RPD/i.test(msg) ? 3 * 3600e3 : wait * 1000); s.why = "429 " + msg.slice(0, 80); }
      // (a brain that wrote a broken tool call: Groq says so; the caller asks it again)
      throw Object.assign(new Error(msg), { status: r.status, badCall: r.status === 400 && /tool|function|json/i.test(msg) });
    }
    const u = data.usage || {}; spend(s, Number(u.total_tokens) || need);
    const c = (data.choices || [])[0] || {}, m = c.message || {};
    const calls = (m.tool_calls || []).map(tc => { let args = {}; try { args = JSON.parse((tc.function && tc.function.arguments) || "{}"); } catch (e) { args = { _bad: String((tc.function && tc.function.arguments) || "").slice(0, 200) }; } return { id: tc.id, name: tc.function && tc.function.name, args }; });
    const message = { role: "assistant", content: m.content || "", tool_calls: (m.tool_calls || []).map(tc => ({ id: tc.id, type: "function", function: { name: tc.function.name, arguments: tc.function.arguments } })) };
    if (!message.tool_calls.length) delete message.tool_calls;
    return { calls, text: String(m.content || ""), message, model, tokens: Number(u.total_tokens) || need };
  }

  /** How many tokens one call may use now (the free plan: about 8,000; the paid Developer plan: much more). */
  const room = () => Math.max(...MODELS().map(m => TPM(m)), 8000);

  /** The question to the first open brain with room left today. Same result shape as Claude's. Throws if none could answer. */
  async function call(opts) {
    if (!key()) throw Object.assign(new Error("no Groq key"), { status: 503 });
    if ((opts.messages || []).some(m => Array.isArray(m.content) && m.content.some(b => b && b.type !== "text"))) throw Object.assign(new Error("photos and files don't go to the open brains"), { status: 400 });
    let last = null;
    for (const m of (opts.only ? [opts.only] : MODELS())) {
      if (!okModel(m)) continue;
      if (opts.deadline && opts.deadline - Date.now() < 4000) break;          // ⏱ too little time left: the next way answers
      try { return await once(m, opts, false); }
      catch (e) {
        last = e;
        if (e.status === 413 || (e.status === 400 && /too large|context|tokens/i.test(e.message))) {
          try { return await once(m, opts, true); } catch (e2) { last = e2; }
        }
        console.error("AI: open brain " + m + " couldn't answer:", e.status || "", String(e.message || "").slice(0, 120));
      }
    }
    throw last || Object.assign(new Error("the open brains' free limit for today is used"), { status: 429 });
  }

  /** How much of today's free open-brain room is left (0–1), across the free models. */
  /** Pacing (11 Dec: the whole day's free room was used by 11 am): background work may use the day's room only as fast as
   *  the day goes — the share used must stay below the part of the day gone (Groq's day starts 00:00 UTC) plus 15%. */
  function paceOk() { const gone = (Date.now() % 86400e3) / 86400e3; return (1 - dayLeft()) <= Math.min(1, gone + 0.15); }
  function dayLeft() { const ms = MODELS().filter(m => !paid(m)); if (!ms.length) return 1; return Math.max(...ms.map(m => Math.max(0, 1 - of(m).tokens / TPD()))); }
  function status() {
    return { on: !!key(), models: MODELS().map(m => { const s = of(m); return { model: m, tokens: s.tokens, by: Object.entries(s.by || {}).sort((a, b) => b[1] - a[1]).slice(0, 6), tokenLimit: paid(m) ? 0 : TPD(), perMinute: TPM(m), used: s.reqs, limit: paid(m) ? 0 : RPD(), restingUntil: s.restUntil > Date.now() ? s.restUntil : 0, why: s.why }; }) };
  }
  // (13 Dec: every restart forgot today's use, so the day's room ran out unseen) the day's counts are kept across restarts
  const dump = () => Object.fromEntries(Object.entries(st).map(([m, s]) => [m, { day: s.day, tokens: s.tokens, by: s.by, reqs: s.reqs, restUntil: s.restUntil, why: s.why, otpm: s.otpm, itpm: s.itpm }]));
  const load = o => { for (const [m, s] of Object.entries(o || {})) if (s && s.day === day()) st[m] = Object.assign({ minute: [] }, s); };
  return { dump, load, on, call, chat, chatTools, room, dayLeft, paceOk, paid: () => MODELS().some(paid), status, est, cut, models: MODELS };
};
