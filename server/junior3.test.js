// The junior on the FREE open brain (8,000 tokens a minute): a job must not die with "too big for one minute's room",
// and a refused tool call must come back to the brain with the reason. Uses a pretend brain on this computer (no internet).
// Run: node server/junior3.test.js
const http = require("http"), path = require("path"), assert = require("assert");
const repo = path.join(__dirname, "..");
let calls = 0, refused = 0, sawHint = false, script = null;
const srv = http.createServer((q, s) => {
  let b = ""; q.on("data", d => b += d); q.on("end", () => {
    calls++; const body = JSON.parse(b), out = script(body, calls);
    if (out.refuse) { refused++; s.writeHead(400, { "content-type": "application/json" }); return s.end(JSON.stringify({ error: { message: out.refuse } })); }
    s.writeHead(200, { "content-type": "application/json" });
    s.end(JSON.stringify({ usage: { total_tokens: 1 }, choices: [{ message: { content: "", tool_calls: [{ id: "c" + calls, type: "function", function: { name: out.tool, arguments: JSON.stringify(out.args) } }] } }] }));
  });
});
const fast = f => { const t = global.setTimeout; global.setTimeout = (fn, ms, ...a) => t(fn, Math.min(ms || 0, 5), ...a); return f().finally(() => { global.setTimeout = t; }); };
srv.listen(0, async () => {
  process.env.GROQ_BASE = "http://127.0.0.1:" + srv.address().port; process.env.GROQ_API_KEY = "test";
  try {
    const open = require("./openbrains.js")();
    // the minute's waiting is not what is tested here
    const now = Date.now; let skew = 0; Date.now = () => now() + (skew += 61000);
    const make = () => require("./junior3.js")({ repo, open, lessonsFor: () => [1, 2, 3].map(() => ({ problem: "p".repeat(160), cause: "c".repeat(200), fix: "f".repeat(200) })), appMap: "m".repeat(2500), review: null });
    const task = "In server/openbrains.js change one thing. " + "తెలుగు మాటలు ".repeat(60);
    // 1. long reads and long notes, step after step
    script = (b, n) => n > 14 ? { tool: "give_up", args: { why: "end of test" } } : n % 3 === 0 ? { tool: "note", args: { text: "plan " + "తెలుగు ".repeat(120) } } : { tool: "read", args: { file: "server/extras.js", from: n * 70, to: n * 70 + 69 } };
    let r = await fast(() => make().work(task));
    console.log("1.", r.why, "· calls", calls); assert(/end of test/.test(r.why), r.why);
    // 2. a refused tool call: the reason goes back to the brain
    calls = 0; script = b => { const last = JSON.stringify(b.messages); if (/expected integer/.test(last)) { sawHint = true; return { tool: "give_up", args: { why: "end of test" } }; } return { refuse: "Tool call validation failed: tool call validation failed: parameters for tool read did not match schema: errors: [`/from`: expected integer, but got string]" }; };
    r = await fast(() => make().work(task));
    console.log("2.", r.why, "· refused", refused); assert(sawHint && /end of test/.test(r.why), r.why);
    console.log("ALL OK"); process.exit(0);
  } catch (e) { console.error("FAILED:", e.message); process.exit(1); }
});
