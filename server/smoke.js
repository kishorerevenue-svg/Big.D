// 🔎 The real page check (D1, 20 Dec 2026): a junior fix said "release" although it stopped every page, and another wrote
// over our cartoon drawings when the server started. Starting is not enough, so this:
//   1. starts THIS server for real (a free port, an empty data folder),
//   2. opens real pages (home, board, chat, privacy…) and wants an answer from each,
//   3. looks whether the server changed any of its own code files while starting.
// Run in the server folder: node smoke.js   → prints "STARTED OK" (and exit 0), or "FAIL …" with the reason in plain words.
const fs = require("fs"), os = require("os"), path = require("path"), net = require("net"), crypto = require("crypto");
const { spawn } = require("child_process");
const DIR = __dirname, PAGES = ["/health", "/", "/board", "/privacy", "/workshop", "/api/chat/me", "/api/media/feed", "/no-such-page"];
const CODE = /\.(js|py|sh|json|html|css)$/, SKIP = /^(node_modules|data|\.git|__pycache__)$/;

function prints(dir = DIR, out = new Map()) {
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.test(f.name)) continue;
    const p = path.join(dir, f.name);
    if (f.isDirectory()) prints(p, out);
    else if (f.isFile() && CODE.test(f.name)) out.set(path.relative(DIR, p), crypto.createHash("sha1").update(fs.readFileSync(p)).digest("hex"));
  }
  return out;
}
const freePort = () => new Promise(res => { const s = net.createServer().listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => res(p)); }); });
const pause = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const before = prints(), port = await freePort(), data = fs.mkdtempSync(path.join(os.tmpdir(), "habit-smoke-"));
  let log = "", ended = false;
  const p = spawn(process.execPath, ["server.js"], { cwd: DIR, env: Object.assign({}, process.env, { PORT: String(port), DATA_DIR: data, LAB: "0", KAGGLE_AUTO: "0" }) });
  for (const s of [p.stdout, p.stderr]) s.on("data", d => { log = (log + d).slice(-4000); });
  p.on("exit", () => { ended = true; });
  const finish = why => {
    try { p.kill("SIGKILL"); } catch (e) { }
    try { fs.rmSync(data, { recursive: true, force: true }); } catch (e) { }
    console.log(why ? "FAIL " + why : "STARTED OK · " + PAGES.length + " pages answer · no code file changed by itself");
    process.exit(why ? 1 : 0);
  };
  const ask = async (u, ms) => { const r = await fetch("http://127.0.0.1:" + port + u, { signal: AbortSignal.timeout(ms), redirect: "manual" }); await r.arrayBuffer(); return r.status; };
  for (let i = 0; i < 40 && !ended && !/running on port/.test(log); i++) await pause(500);
  if (ended || !/running on port/.test(log)) return finish("the server does not start: " + log.split("\n").filter(Boolean).slice(-4).join(" ").slice(0, 400));
  for (const u of PAGES) {
    let s = 0; try { s = await ask(u, 6000); } catch (e) { }
    if (!s) return finish("the page " + u + " does not answer with this change (does a handler say 'done' for pages that are not its own?)");
    if (s >= 500 && s !== 503) return finish("the page " + u + " breaks with this change (error " + s + ")");
  }
  await pause(3000);
  if (ended) return finish("the server stopped by itself soon after starting: " + log.split("\n").filter(Boolean).slice(-4).join(" ").slice(0, 400));
  const after = prints(), changed = [...new Set([...before.keys(), ...after.keys()])].filter(f => before.get(f) !== after.get(f));
  if (changed.length) return finish("the server writes over its own code files when it starts: " + changed.slice(0, 5).join(", "));
  finish("");
})();
