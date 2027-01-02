// 👨‍💻 Habit's junior programmer (Habit Workshop, phase 3, first version).
// Every night (03:10 IST) and on demand it reads the server's error log, finds real code errors (TypeError, "Cannot read
// properties…", "… is not a function", with the file and line), shows the big OPEN brain (Groq gpt-oss) the error and
// the code around it, and asks for the smallest safe fix as a patch. Then it TESTS the patch on a separate copy of the
// code (never the live one): does it apply cleanly, and does every changed file pass the code check.
// Nothing goes live from here: a proposal waits for Claude's review and the owner's ✅, and Claude applies it through the
// normal way (a test build first). Secrets and phone numbers are hidden before anything is sent to the open brain.
const fs = require("fs");
const path = require("path");
const os = require("os");
const crypto = require("crypto");
const { execFile } = require("child_process");

module.exports = function makeJunior({ dataDir, serverDir, learn, health, codeBook }) {
  let career = null;
  const FILE = path.join(dataDir, "junior.json");
  const REPO = path.resolve(serverDir, "..");
  let skillsFor = null;     // 📘 the skill book: how to program well here (the principal's, its own, the Lab's)
  let st = { items: [], lastRun: "" };
  try { st = Object.assign(st, JSON.parse(fs.readFileSync(FILE, "utf8"))); } catch (e) { }
  // (16 Dec: every server update killed the junior's running job, and nobody sent it again) a job cut by a restart starts
  // again by itself, at most twice (a job that itself breaks the server would otherwise loop)
  for (const r of st.requests || []) if (r.status === "working") {
    r.restarts = (r.restarts || 0) + 1;
    if (r.restarts <= 2) { r.status = "new"; (r.steps = r.steps || []).push("↻ the server restarted: starting again (" + r.restarts + "/2)"); }
    else { r.status = "stopped"; (r.steps = r.steps || []).push("✖ stopped: the server restarted 3 times during this job"); }
  }
  const save = () => { try { fs.writeFileSync(FILE, JSON.stringify(st)); } catch (e) { } };
  // the principal's lessons that come with the code (server/junior-lessons.json), joined to the ones written at run time
  try {
    const kept = JSON.parse(fs.readFileSync(path.join(serverDir, "junior-lessons.json"), "utf8"));
    st.lessons = st.lessons || [];
    for (const l of kept) if (l && l.id && !st.lessons.some(x => x.id === l.id)) st.lessons.push(l);
  } catch (e) { }
  const sh = (cmd, args, opts = {}) => new Promise(r => execFile(cmd, args, Object.assign({ timeout: 60000, maxBuffer: 8 * 1024 * 1024 }, opts), (e, out, err) => r({ ok: !e, out: String(out || ""), err: String(err || "") })));
  const scrub = t => String(t || "").replace(/(sk-ant-|AIza|AQ\.|hf_|ghp_|github_pat_|gsk_)[\w\-\.]{6,}/g, "[hidden]").replace(/(?<!\d)(\+?91[\s-]?)?[6-9]\d{9}(?!\d)/g, "[phone]");
  let busy = false;
  let j3 = null, jb = null;                       // Junior v3 and its brain (made when first needed)

  // ---------- 1. real code errors from the log ----------
  const ERR = /(TypeError|ReferenceError|RangeError|SyntaxError|Cannot read propert|Cannot set propert|is not a function|is not defined|is not iterable|Unexpected token)/;
  const WHERE = /server\/([\w\-]+\.js):(\d+)(?::\d+)?/;
  function logFiles() {
    const dir = path.join(process.env.PM2_HOME || path.join(os.homedir(), ".pm2"), "logs");
    try { return fs.readdirSync(dir).filter(f => /^soul-friend-(error|out)/.test(f)).map(f => path.join(dir, f)); } catch (e) { return []; }
  }
  function tail(f, bytes = 400 * 1024) {
    try { const s = fs.statSync(f), fd = fs.openSync(f, "r"), n = Math.min(bytes, s.size), b = Buffer.alloc(n); fs.readSync(fd, b, 0, n, s.size - n); fs.closeSync(fd); return b.toString("utf8"); } catch (e) { return ""; }
  }
  function errors() {
    const found = new Map();
    for (const f of logFiles()) {
      const lines = tail(f).split("\n");
      for (let i = 0; i < lines.length; i++) {
        if (!ERR.test(lines[i])) continue;
        let where = null;
        for (let j = i; j < Math.min(lines.length, i + 8) && !where; j++) { const m = lines[j].match(WHERE); if (m && !/node_modules/.test(lines[j])) where = { file: m[1], line: Number(m[2]) }; }
        if (!where) continue;
        const msg = scrub(lines[i].replace(/^\d+\|[\w-]+\s*\|\s*/, "").trim()).slice(0, 300);
        const sig = where.file + ":" + where.line + " " + msg.replace(/\d+/g, "#").replace(/'[^']*'|"[^"]*"/g, "…").slice(0, 120);
        const prev = found.get(sig);
        found.set(sig, { sig, msg, file: "server/" + where.file, line: where.line, times: (prev ? prev.times : 0) + 1, stack: scrub(lines.slice(i, i + 6).join("\n")).slice(0, 1200) });
      }
    }
    // app crashes from the problem diary (kind "crash", code "NullPointer PetService.kt:1234")
    try {
      for (const d of (health && health.report().trouble) || []) for (const it of d.items) {
        const m = it.match(/^(\d+)× crash \| (\w+) ([\w]+\.kt):(\d+) \| ([^|]*)\|/);
        if (!m) continue;
        const file = "android/app/src/main/java/com/soulfriend/pet/" + m[3], sig = "app " + m[3] + ":" + m[4] + " " + m[2];
        const prev = found.get(sig);
        found.set(sig, { sig, msg: m[2] + "Exception in the app (version " + m[5].trim() + ")", file, line: Number(m[4]), times: (prev ? prev.times : 0) + Number(m[1]),
          stack: m[2] + "Exception at " + m[3] + ":" + m[4] + " (Android app, version " + m[5].trim() + "; the line may have moved a little in newer code)", app: true });
      }
    } catch (e) { }
    return [...found.values()].sort((a, b) => b.times - a.times);
  }

  // ---------- 1b. the owner's own problem reports ("Habit, there's a problem: …"), from the owner's phone only ----------
  /** A request from the owner. [change]: it came from 🛠 Improve Habit, so it is a change to the app by definition (never "just a question"). */
  function addRequest(text, opts = {}) {
    const t = scrub(String(text || "").trim()).slice(0, 8000);   // (room for the words of files attached in Improve Habit)
    if (t.length < 8) return { status: 400, error: "Say what the problem is." };
    const id = crypto.randomBytes(5).toString("hex");
    st.requests = (st.requests || []).concat([{ id, at: new Date().toISOString(), text: t, status: "new", change: !!opts.change }]).slice(-50);
    save();
    return { ok: true, id };
  }
  /** Where in our code a problem may be: files and lines where most of the keywords appear. */
  function findCode(words, text = "") {
    const dirs = [["server", /\.js$/], ["android/app/src/main/java/com/soulfriend/pet", /\.kt$/]];
    // when the owner names a file and/or a function ("ProgramPage.kt, the starters() list"), look exactly there
    const named = [...new Set((String(text).match(/[\w-]+\.(?:kt|js)\b/g) || []).map(f => f.toLowerCase()))];
    const fns = [...new Set((String(text).match(/\b[A-Za-z_]\w{2,}(?=\s*\(\))/g) || []))];
    const pick = f => !named.length || named.includes(f.toLowerCase());
    if (fns.length) for (const [dir, re] of dirs) {
      let files = []; try { files = fs.readdirSync(path.join(REPO, dir)).filter(f => re.test(f) && pick(f)); } catch (e) { }
      for (const f of files) {
        let lines; try { lines = fs.readFileSync(path.join(REPO, dir, f), "utf8").split("\n"); } catch (e) { continue; }
        for (const fn of fns) {
          const i = lines.findIndex(l => new RegExp("\\b(?:fun|function)\\s+" + fn + "\\s*\\(|\\b(?:const|let|var|val)\\s+" + fn + "\\s*=\\s*(?:async\\s*)?(?:\\(|function|\\w+\\s*=>)").test(l));
          if (i >= 0) return { file: dir + "/" + f, line: i + 1, tight: true, score: 999, kinds: 9 };   // the code view starts at the function
        }
      }
    }
    const ws = [...new Set(words.map(w => String(w).toLowerCase()).filter(w => w.length >= 3))].slice(0, 8);
    if (!ws.length) return null;
    let best = null;
    for (const [dir, re] of dirs) {
      let files = [];
      try { files = fs.readdirSync(path.join(REPO, dir)).filter(f => re.test(f) && pick(f)); } catch (e) { }
      for (const f of files) {
        let lines; try { lines = fs.readFileSync(path.join(REPO, dir, f), "utf8").split("\n"); } catch (e) { continue; }
        // a window of 40 lines with the most different keywords (and most hits)
        for (let i = 0; i < lines.length; i += 10) {
          const chunk = lines.slice(i, i + 40).join("\n").toLowerCase();
          const kinds = ws.filter(w => chunk.includes(w)).length;
          if (!kinds) continue;
          const score = kinds * 10 + ws.reduce((a, w) => a + Math.min(5, chunk.split(w).length - 1), 0);
          if (!best || score > best.score) best = { file: dir + "/" + f, line: i + 20, score, kinds };
        }
      }
    }
    return best && (best.kinds >= 2 || named.length) ? best : null;   // a file the owner named needs only one keyword
  }
  /** Junior v2: up to [n] likely places for a request (what the owner named, then the map's guess, then the keyword search), each different. */
  function candidates(u, text, n = 3) {
    const out = [], add = w => { if (w && !out.some(o => o.file === w.file && Math.abs(o.line - w.line) < 30)) out.push(w); };
    if (/\.(kt|js)\b|\w\(\)/.test(text)) add(findCode(u.keywords, text));
    if (u.func) add(findCode(u.keywords, (u.file ? u.file.split("/").pop() + " " : "") + u.func + "()"));
    if (u.file) add(findCode(u.keywords, u.file.split("/").pop()));
    add(findCode(u.keywords, text));
    // and the best keyword spots in OTHER files (the cause is often somewhere else than the screen)
    const seen = new Set(out.map(o => o.file));
    const ws = [...new Set(u.keywords.map(w => String(w).toLowerCase()).filter(w => w.length >= 3))].slice(0, 8);
    const spots = [];
    for (const [dir, re] of [["server", /\.js$/], ["android/app/src/main/java/com/soulfriend/pet", /\.kt$/]]) {
      let files = []; try { files = fs.readdirSync(path.join(REPO, dir)).filter(f => re.test(f)); } catch (e) { }
      for (const f of files) {
        if (seen.has(dir + "/" + f)) continue;
        let lines; try { lines = fs.readFileSync(path.join(REPO, dir, f), "utf8").split("\n"); } catch (e) { continue; }
        let best = null;
        for (let i = 0; i < lines.length; i += 10) {
          const chunk = lines.slice(i, i + 40).join("\n").toLowerCase();
          const kinds = ws.filter(w => chunk.includes(w)).length;
          if (kinds >= 2 && (!best || kinds > best.kinds)) best = { file: dir + "/" + f, line: i + 20, kinds };
        }
        if (best) spots.push(best);
      }
    }
    spots.sort((a, b) => b.kinds - a.kinds).forEach(add);
    return out.slice(0, n);
  }
  const pause = ms => new Promise(r => setTimeout(r, ms));

  // the map of the app, so the junior knows which file and function draws each screen
  const APP_MAP = "MAP OF THE APP (screen → file, function): Work list (letters, programs, files in rows; + and ⋮ menus) → Work.kt build/rows/rowView/plus/menu; " +
    "the message bar at the bottom of chats (📎, words, 🎤, ➤) → Work.kt class ChatBar, and for letters Letter.kt composer; " +
    "letter chat (Public/Office pills, Habit's bubbles, Prepare the rough copy) → Letter.kt buildChat/topBar/menu; rough copy and changes → Letter.kt buildRough/revise; " +
    "program chat and 🛠 Improve Habit chat (its greeting bubble, the language pills Auto/HTML/JavaScript/Python, the quick-start pills New/Calculator/Form) → ProgramPage.kt chat (pills from starters and pill); " +
    "the code screen (Run, Copy, Make it an app) → CodeActivity.kt; mini-apps → MiniAppActivity.kt; Programmer room → ProgrammerActivity.kt; " +
    "Home page → MainActivity.kt homePage; bottom bar tabs → MainActivity.kt TABS/buildNav; page titles and the ? help → MainActivity.kt pageHeader, Ui.kt section/help; " +
    "the pet talking and listening → PetService.kt; voice typing → MainActivity.kt listen; Library → Library.kt box; server answers → server/server.js askPet; " +
    "EVERY request the app sends to the server (headers like X-Device, timeouts) → Net.kt post/get (and Brain.kt ask for the pet, ChatSync.kt api for chats); " +
    "settings saved on the phone → Store.kt; the app's version → BuildConfig.VERSION_NAME; letters on the server → server/extras.js; the junior itself → server/junior.js.";
  // (18 Dec: 110 failed starts in the log — the open brains' day was used, Gemini's junior share still had room and the pick-up
  // let the job in, but this first reading asked only the open brains, so the job never started) when they can't, Gemini reads it.
  async function askBrain(o) {
    try { return await learn.open.call(o); }
    catch (e) { if (!(learn.gemini && learn.juniorGemOk && learn.juniorGemOk())) throw e; return learn.gemini(o); }
  }
  async function understand(text) {
    const o = await askBrain({ system: "You read a problem report about the Habit AI app (an Android pet app with a Node.js server) from its owner, maybe in Telugu. " +
      "Reply with JSON only: {\"kind\": \"code\" if the app or server behaves wrongly, \"answer\" if only an answer's content was wrong, \"idea\" if it's a new feature wish, " +
      "\"summary\": \"the problem in one clear English sentence\", \"keywords\": [4 to 8 English words likely to appear in the code, e.g. function or variable names like stopListening, tts, reminder, alarm], " +
      "\"file\": \"the most likely file from the map below\", \"function\": \"the most likely function from the map, or empty\", " +
      // 🧭 the planner (27 Dec, the owner: "rather than only limits, let it decide by itself: which box — big or small — and
      // how to do a big task without spending much"): the same one call also sizes the work and splits a big one
      "\"size\": \"small\" (one place, a few lines), \"medium\" (one or two files) or \"big\" (a new feature, many files, or both app and server), " +
      "\"brain\": \"small\" when a plain, clear change a small free brain can do, else \"big\", " +
      "\"parts\": [only when big: 2 to 4 small parts in order, each ONE sentence, each doable in one file and useful by itself; the first part is the one that helps people most]}. " +
      "Anything about what a screen shows (a button, pills, labels, an icon missing or in the wrong place, layout, words on the screen) is \"code\". " + APP_MAP,
      messages: [{ role: "user", content: text }], maxTokens: 900 });
    const j = JSON.parse((String(o.text || "").match(/\{[\s\S]*\}/) || ["{}"])[0]);
    return { kind: String(j.kind || "code"), summary: String(j.summary || text).slice(0, 300), keywords: Array.isArray(j.keywords) ? j.keywords.map(String).slice(0, 8) : [],
      file: String(j.file || "").replace(/[^\w.\/-]/g, "").slice(0, 80), func: String(j.function || "").replace(/[^\w]/g, "").slice(0, 40),
      size: ["small", "medium", "big"].includes(j.size) ? j.size : "medium", brain: j.brain === "small" ? "small" : "big",
      parts: Array.isArray(j.parts) ? j.parts.map(x => String(x || "").trim().slice(0, 300)).filter(x => x.length > 10).slice(0, 4) : [] };
  }

  // ---------- 2. the open brain writes a fix ----------
  function codeAround(file, line, before = 45, after = 35) {
    const all = fs.readFileSync(path.join(REPO, file), "utf8").split("\n");
    const from = Math.max(0, line - 1 - before), to = Math.min(all.length, line - 1 + after);
    return { from: from + 1, text: all.slice(from, to).map((l, i) => String(from + i + 1).padStart(5) + "| " + l).join("\n") };
  }
  // rough token count (as the open brain counts): English ~3.5 letters a token, Telugu ~1 letter a token
  const est = t => { let n = 0; for (const ch of String(t || "")) n += ch.charCodeAt(0) < 128 ? 0.29 : 1.0; return Math.ceil(n); };
  async function propose(e) {
    // the code view: from the function the owner named, or around the error; made smaller until it fits the
    // free brain's room whole (else its middle would be cut out, maybe the very line to change)
    let before = e.tight ? 2 : 45, after = e.tight ? 45 : 35, c = codeAround(e.file, e.line, before, after);
    while (est(c.text) > 1300 && before + after > 16) {
      if (e.tight) after -= 4; else { before = Math.max(4, before - 3); after = Math.max(6, after - 2); }
      c = codeAround(e.file, e.line, before, after);
    }
    const sys = "You are Habit's junior programmer (" + (e.app ? "Android, Kotlin" : "Node.js") + "). You get an error from the " + (e.app ? "app's crash report" : "server log") + " and the code around it (with line numbers). " +
      "Find the real cause and write the SMALLEST safe fix: guard the missing value, fix the wrong name, etc. Don't rewrite or reformat other code, don't add libraries. " +
      "Reply with JSON only: {\"cause\": \"one or two simple sentences\", \"fix\": \"what you changed, simply\", \"risk\": \"low|medium|high\", " +
      "\"edits\": [{\"find\": \"exact existing lines copied from the code (without the line numbers)\", \"replace\": \"the new lines\"}]}. " +
      "Each find must appear exactly once in the file. If you are not sure of the cause, return edits: [] and explain in cause.";
    const past = lessonsFor(e.msg + " " + e.stack + " " + e.file)
    const lessons = past.length ? "\n\nLessons from your principal (Claude) on similar problems you couldn't fix before. The real cause was often in another place than the screen showed:\n" +
      past.map(l => "- Problem: " + l.problem.slice(0, 200) + " | Real cause: " + l.cause.slice(0, 220) + " | Real fix: " + l.fix.slice(0, 220) + (l.files ? " | Files: " + l.files : "")).join("\n") : "";
    const user = "Error (seen " + e.times + " times):\n" + e.stack + "\n\nFile: " + e.file + " (lines " + c.from + "…)\n" + c.text +
      (e.retry ? "\n\nYOUR LAST TRY FAILED: " + e.retry + ". Copy each \"find\" EXACTLY from the code above (whole lines, same spaces, without the line numbers), and make it appear only once." : "");
    const o = await askBrain({ system: sys + lessons, messages: [{ role: "user", content: user }], maxTokens: 2500, deep: true });
    const t = String(o.text || "");
    const j = JSON.parse((t.match(/\{[\s\S]*\}/) || ["{}"])[0]);
    return { cause: String(j.cause || "").slice(0, 600), fix: String(j.fix || "").slice(0, 600), risk: String(j.risk || "?").slice(0, 10),
      edits: (Array.isArray(j.edits) ? j.edits : []).slice(0, 6).map(x => ({ find: String(x.find || ""), replace: String(x.replace || "") })).filter(x => x.find), model: o.model };
  }

  // ---------- 3. test it on a separate copy of the code ----------
  async function test(file, edits) {
    const src = fs.readFileSync(path.join(REPO, file), "utf8");
    const base = path.basename(file), kotlin = /\.kt$/.test(file);
    let out = src;
    for (const x of edits) {
      const n = out.split(x.find).length - 1;
      if (n !== 1) return { ok: false, why: n ? "a change matches " + n + " places" : "a change doesn't match the code", diff: "" };
      out = out.replace(x.find, () => x.replace);
    }
    if (out === src) return { ok: false, why: "no change", diff: "" };
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "habit-junior-"));
    try {
      fs.mkdirSync(path.join(dir, "old")); fs.mkdirSync(path.join(dir, "new"));
      fs.writeFileSync(path.join(dir, "old", base), src); fs.writeFileSync(path.join(dir, "new", base), out);
      const d = await sh("git", ["diff", "--no-index", "--no-color", "-U3", "old/" + base, "new/" + base], { cwd: dir });
      const diff = d.out.split("a/old/" + base).join("a/" + file).split("b/new/" + base).join("b/" + file).replace(/^diff --git .*\n/, "diff --git a/" + file + " b/" + file + "\n").slice(0, 12000);
      // (the app's Kotlin can't be built here: it fits the code, and Claude's test build checks the rest)
      if (kotlin) return { ok: true, build: true, why: "fits the code; needs a test build of the app", diff };
      const chk = await sh(process.execPath, ["--check", path.join(dir, "new", base)]);
      return chk.ok ? { ok: true, why: "applies cleanly and passes the code check", diff } : { ok: false, why: "code check failed: " + chk.err.split("\n").slice(0, 4).join(" ").slice(0, 300), diff };
    } finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { } }
  }

  async function run(max = Number(process.env.JUNIOR_PER_NIGHT || 3)) {
    if (busy) return { busy: true };
    // (16 Dec: the junior hadn't worked for 3 hours with 9 jobs waiting: the open brains were resting, and this line
    // stopped it even when its own Gemini share had room — the 15-minute pick-up allowed Gemini, this didn't)
    if (!learn.open.on() && !(learn.juniorGemOk && learn.juniorGemOk())) return { made: 0, why: "the open brains (Groq) are resting and the junior's Gemini share is used" };
    busy = true;
    let made = 0;
    try {
      // the owner's own requests first, then the owner's missions (🎯), then the Lab's own daily ideas (🧪)
      const rank = x => /^🧪/.test(x.text) ? 2 : /^🎯/.test(x.text) ? 1 : 0;
      // (2 Jan, the watchdog: 16 jobs in a day, 0 done, 21 lakh tokens for nothing — and the open teachers' day was gone, so
      // our brain got no teaching) after 4 jobs fail with no change in one day and none succeed, the junior rests till tomorrow
      // — except the owner's own requests (no 🎯 / 🧪), which still go
      const dayIst = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10), todayItems = (st.items || []).filter(x => x && x.v === 3 && new Date(Date.parse(x.at) + 5.5 * 3600e3).toISOString().slice(0, 10) === dayIst);
      const resting = todayItems.filter(x => x.status === "failed").length >= 4 && !todayItems.some(x => x.status !== "failed");
      if (resting && st.restNoted !== dayIst) { st.restNoted = dayIst; console.log("Junior: " + todayItems.length + " jobs failed today with no change — only the owner's own requests until tomorrow"); }
      for (const r of (st.requests || []).filter(x => x.status === "new" && (!resting || !/^(🧪|🎯)/.test(x.text))).sort((a, b) => rank(a) - rank(b)).slice(0, 2)) {
        try {
          const u = await understand(r.text);
          if (r.change) u.kind = "code";          // (from 🛠 Improve Habit: always a change to the app)
          r.kind = u.kind; r.summary = u.summary;
          if (u.kind !== "code") { r.status = u.kind === "answer" ? "use-lessons" : "idea"; continue; }
          // where: a file or function the owner named, else the map's guess, else the keywords
          // Junior v3: works step by step on the whole app (search, read, edit, check, finish), like Claude
          if (process.env.JUNIOR_V2 !== "1") {
            jb = jb || brainForJunior(); j3 = j3 || require("./junior3.js")({ repo: REPO, open: jb, lessonsFor, appMap: APP_MAP, review: seniorReview });
            r.status = "working"; r.steps = []; save();
            // 🧭 the planner's word: a big task is not done in one go — part 1 is this job, the other parts wait as their own
            // small jobs (each sized again when its turn comes); the token budget and the brain's box follow the size
            if (u.size === "big" && u.parts.length >= 2 && !r.part) {
              const headLine = String(r.text).split("\n")[0].slice(0, 300), of = u.parts.length;
              r.part = 1; r.parts = of; r.whole = r.text;
              r.text = headLine + "\nPART 1 of " + of + ": " + u.parts[0] + "\n(Do ONLY this part; the other parts come as their own jobs.)\n\nThe whole task, for context:\n" + String(r.whole).slice(0, 2500);
              const later = u.parts.slice(1).map((t, i) => ({ id: crypto.randomBytes(5).toString("hex"), at: new Date().toISOString(), status: "new", change: true, part: i + 2, parts: of, of: r.id,
                text: headLine + "\nPART " + (i + 2) + " of " + of + ": " + t + "\n(Earlier parts were separate jobs; do ONLY this part.)\n\nThe whole task, for context:\n" + String(r.whole).slice(0, 2000) }));
              st.requests = (st.requests || []).concat(later).slice(-60);
              r.steps.push("🧭 planner: a big task — split into " + of + " parts; this job is part 1"); save();
            }
            // (27 Dec, Sunday check) 80,000 was too little: in Gemini's room one step costs ~14,000 tokens, so 15 of 15 jobs
            // stopped after ~6 steps with no change at all (1.3 million tokens for nothing). Enough for ~10-20 steps, still far
            // below the old 2-16 lakh a job: small 1.5 lakh, medium 2.2 lakh, big 3 lakh.
            const tokenMax = u.size === "small" ? 150000 : u.size === "big" ? 300000 : 220000;
            jb = jb || brainForJunior();
            jb.preferSmall = u.brain === "small" && u.size !== "big";
            const hint = candidates(u, r.text, 3).map(w => w.file.split("/").pop() + ":" + w.line).join(", ");
            const book = skillsFor ? skillsFor("junior", r.text + " " + u.summary, 5) : "";
            const res = await j3.work(r.text + "\n\n(In simple words: " + u.summary + ")" + (hint ? "\n(Places that may matter, from the app map and a keyword search: " + hint + ". Check them, but search for yourself.)" : "") + (book ? "\n\n" + book : ""), { onStep: x => { r.steps.push(x); r.steps = r.steps.slice(-40); save(); }, extraSteps: career ? career.extraSteps() : 0, codeBook, waits: r.waits || 0, tokenMax });
            jb.preferSmall = false;
            // the free brains were resting for a long time: not the junior's failure — the job waits and is tried again later
            if (!res.ok && res.retryLater) { r.status = "new"; r.waits = (r.waits || 0) + 1; save(); console.log("Junior: the free brains are resting; job " + r.id + " waits (" + r.waits + ")"); break; }
            st.items.push({ id: crypto.randomBytes(5).toString("hex"), at: new Date().toISOString(), sig: "request " + r.id, error: "Owner's request: " + u.summary, file: res.file || "", line: 0, times: 1, request: r.text,
              cause: res.cause || res.why || "", fix: res.fix || res.summary || "", risk: res.risk || "?", by: "junior v3 (" + jb.label() + ")", tested: !!res.ok, test: res.ok ? res.why : res.why,
              diff: String(res.diff || "").slice(0, 60000), files: res.files || [], steps: res.steps || [], tokens: res.tokens || 0, status: res.ok ? "new" : "failed", v: 3, senior: res.review || "" });
            // 🎓 learning by itself: a mistake the senior review caught (and the junior fixed), or a GitHub build that failed
            // (and the junior fixed), becomes its OWN lesson, marked self-learned, for the principal to look over
            if (res.ok) try {
              const built = /did NOT pass the real build on GitHub/.test(r.text);
              if ((res.learned || []).length || built) selfLesson({
                problem: String(res.summary || u.summary || r.text).slice(0, 300),
                cause: built ? "My first change did not build on GitHub: " + (String(r.text).split("The build robot said:")[1] || "").trim().slice(0, 380)
                  : "My first change had: " + res.learned.join(" · ").slice(0, 420),
                fix: "What fixed it: " + String(res.fix || res.summary || "").slice(0, 420),
                files: (res.files || []).map(f => f.split("/").pop()).join(", ")
              });
            } catch (e) { }
            r.status = "proposed"; made++;
            console.log("Junior v3: " + (res.ok ? "made a change in " + (res.files || []).join(", ") : "couldn't (" + String(res.why || "").slice(0, 80) + ")") + " in " + (res.steps || []).length + " steps, " + res.tokens + " tokens");
            continue;
          }
          // Junior v2: try up to 3 likely places; at each, if the fix doesn't fit, read why and try once more
          const places = candidates(u, r.text, 3);
          if (!places.length) { r.status = "not-found"; continue; }
          let e = null, p = null, t = null, tries = [];
          for (const where of places) {
            let why = "";
            for (let attempt = 0; attempt < 2; attempt++) {
              if (tries.length) await pause(15000);         // (the free brain's room per minute)
              e = { sig: "request " + r.id, msg: "Owner's report: " + u.summary, file: where.file, line: where.line, tight: !!where.tight, times: 1, app: /\.kt$/.test(where.file), retry: why,
                stack: "The app's owner reports: " + r.text + "\n(In simple words: " + u.summary + ")\nThe code below is ONE place where this may happen (place " + (places.indexOf(where) + 1) + " of " + places.length + ", found by the map and the keywords " + u.keywords.join(", ") + "); if the change doesn't belong here, return edits: [] and say in cause where it belongs." };
              try { p = await propose(e); } catch (x) { p = { cause: "the brain couldn't answer (" + String(x.message || "").slice(0, 60) + ")", fix: "", risk: "?", edits: [], model: "" }; }
              t = p.edits.length ? await test(e.file, p.edits) : { ok: false, why: "no fix proposed: " + p.cause.slice(0, 120), diff: "" };
              tries.push(where.file.split("/").pop() + ":" + where.line + " → " + (t.ok ? "fits" : t.why.slice(0, 60)));
              // "not here, it belongs in Net.kt (post)": follow its own hint, once
              if (!p.edits.length && places.length < 5) {
                const hf = (String(p.cause + " " + p.fix).match(/\b([A-Z]\w+\.kt|[a-z]\w*\.js)\b/) || [])[1];
                const hfn = (String(p.cause + " " + p.fix).match(/\b([a-z]\w{2,})\s*\(\)/) || [])[1];
                const w2 = hf ? findCode(u.keywords, hf + (hfn ? " " + hfn + "()" : "")) : null;
                if (w2 && !places.some(o => o.file === w2.file && Math.abs(o.line - w2.line) < 30)) places.push(w2);
              }
              if (t.ok || !p.edits.length) break;            // fits, or "not here": next place
              why = t.why;
            }
            if (t.ok) break;
          }
          if (!t.ok) t.why = "tried " + tries.length + "×: " + tries.join(" · ").slice(0, 300);
          st.items.push({ id: crypto.randomBytes(5).toString("hex"), at: new Date().toISOString(), sig: e.sig, error: e.msg, file: e.file, line: e.line, times: 1, request: r.text,
            cause: p.cause, fix: p.fix, risk: p.risk, by: p.model, tested: t.ok, test: t.why, diff: t.diff, status: t.ok ? "new" : "failed" });
          r.status = "proposed"; made++;
        } catch (err) { r.status = "new"; console.error("Junior: couldn't work on a request:", String(err.message || err).slice(0, 120)); }
      }
      const todo = errors().filter(e => !st.items.some(i => i.sig === e.sig && (i.status !== "failed" || Date.now() - Date.parse(i.at) < 7 * 86400e3)));
      for (const e of todo.slice(0, max)) {
        try {
          if (!fs.existsSync(path.join(REPO, e.file))) continue;
          const p = await propose(e);
          const t = p.edits.length ? await test(e.file, p.edits) : { ok: false, why: "no fix proposed", diff: "" };
          st.items.push({ id: crypto.randomBytes(5).toString("hex"), at: new Date().toISOString(), sig: e.sig, error: e.msg, file: e.file, line: e.line, times: e.times,
            cause: p.cause, fix: p.fix, risk: p.risk, by: p.model, tested: t.ok, test: t.why, diff: t.diff, status: t.ok ? "new" : "failed" });
          made++;
        } catch (err) { console.error("Junior: couldn't make a fix:", String(err.message || err).slice(0, 120)); }
      }
      st.items = st.items.slice(-100); st.lastRun = new Date().toISOString(); save();
      if (made) console.log("Junior programmer: " + made + " fix proposal(s) for Claude's review");
      return { made, errorsSeen: todo.length };
    } finally { busy = false; }
  }
  function list() { return { lastRun: st.lastRun, items: st.items.slice(-30).reverse(), requests: (st.requests || []).slice(-20).reverse(), lessons: (st.lessons || []).slice(-10).reverse(),
    forReview: st.items.filter(i => !i.reviewed && (i.status === "failed" || i.status === "new")).length }; }

  // ---------- 🎓 the notebook: when the junior couldn't, the principal (Claude) writes down the real cause and fix ----------
  const words = t => [...new Set(String(t || "").toLowerCase().match(/[a-z][a-z0-9_]{3,}/g) || [])].filter(w => !/^(that|this|with|from|have|when|then|there|their|which|after|before|into|could|would|should|page|app|habit)$/.test(w));
  function selfLesson(b) {
    st.lessons = st.lessons || [];
    const key = (String(b.cause) + String(b.fix)).slice(0, 200);
    if (st.lessons.some(l => (String(l.cause) + String(l.fix)).slice(0, 200) === key)) return;
    st.lessons.push({ id: crypto.randomBytes(4).toString("hex"), at: new Date().toISOString(), problem: "(self-learned) " + b.problem, cause: b.cause, fix: b.fix, files: String(b.files || "").slice(0, 200), item: "", by: "self" });
    st.lessons = st.lessons.slice(-60);
    save();
    console.log("Junior: learned a lesson by itself (" + String(b.cause).slice(0, 80) + ")");
  }
  function addLesson(b) {
    const it = b.id ? st.items.find(i => i.id === String(b.id)) : null;
    const problem = String(b.problem || (it && (it.request || it.error)) || "").slice(0, 400);
    const cause = String(b.cause || "").slice(0, 500), fix = String(b.fix || "").slice(0, 500);
    if (problem.length < 8 || cause.length < 8 || fix.length < 8) return { status: 400, error: "Give the problem, the real cause and the real fix." };
    st.lessons = st.lessons || [];
    st.lessons.push({ id: crypto.randomBytes(4).toString("hex"), at: new Date().toISOString(), problem, cause, fix, files: String(b.files || "").slice(0, 200), item: it ? it.id : "" });
    st.lessons = st.lessons.slice(-60);
    if (it) { it.reviewed = true; it.status = it.status === "failed" ? "fixed-by-claude" : it.status; it.done = new Date().toISOString(); }
    save();
    return { ok: true, lessons: st.lessons.length };
  }
  /** The lessons that look like this problem (by shared words), best first. */
// The junior's brain for one task: Gemini's big room (whole files, many steps) while its daily share lasts;
// otherwise the open brains (Groq: small room on the free plan, big on the paid one). Chosen when a task starts.
// 🧐 The senior review: ANOTHER brain reads the junior's change before it is finished (deep thinking, text only:
// the big open brain thinks it through when Claude rests, so the junior's Gemini work gets a second opinion).
async function seniorReview({ task, diff, summary, notes }) {
  if (!diff || !diff.trim()) return null;
  const lessons = lessonsFor ? lessonsFor(task, 3) : [];
  const system = "You are a strict senior developer reviewing a junior's change to Habit AI (an Android app in Kotlin + a Node.js server). Think it through step by step, then answer.\n" +
    "Check: 1) does it do EVERYTHING the owner asked (not half)? 2) will it work when a person really uses the screen: typing in a box (re-building a view resets the text and cursor), tapping, going back, an empty list, Telugu text, a small phone? " +
    "3) will it compile / run (wrong names, missing imports, types; in Kotlin raw strings no dollar sign)? 4) does it break something else that uses the same code? 5) does it break a lesson below?\n" +
    "Only real problems that would hurt the owner or the users: no style wishes, no 'could also add'. If it is good, say ok.\n" +
    (lessons.length ? "Lessons the junior must follow:\n" + lessons.map(l => "- " + String(l.cause).slice(0, 220) + " → " + String(l.fix).slice(0, 220)).join("\n") + "\n" : "") +
    "Reply with JSON only: {\"ok\": true|false, \"problems\": [\"each real problem in one or two plain sentences, with the file and what to do\"]}";
  const ask = "THE OWNER ASKED:\n" + task + "\n\nTHE JUNIOR'S PLAN AND NOTES:\n" + (notes || "(none)") + "\n\nTHE JUNIOR SAYS IT DID:\n" + summary + "\n\nTHE CHANGE (git diff):\n" + diff;
  const r = await learn.callClaude({ private: true, system, maxTokens: 3000, search: false, model: process.env.SMART_MODEL || "claude-sonnet-5-5", messages: [{ role: "user", content: ask }] });
  const t = String((r && r.text) || ""); let j = null;
  try { j = JSON.parse((t.match(/\{[\s\S]*\}/) || [""])[0]); } catch (e) { }
  if (!j || typeof j.ok !== "boolean") return null;
  return { ok: j.ok || !(Array.isArray(j.problems) && j.problems.length), problems: (Array.isArray(j.problems) ? j.problems : []).map(x => String(x)).filter(Boolean).slice(0, 6), by: (r && r.model) || "" };
}
function brainForJunior() {
  const open = learn.open, b = { mode: "open", est: open.est, cut: open.cut };
  b.room = () => {
    // (the planner) a plain small change goes to the small free room when it has day left: Gemini's big room is kept for big work
    const smallOk = b.preferSmall && open.on() && (!open.dayLeft || open.dayLeft() >= 0.4);
    if (!smallOk && !open.paid() && learn.juniorGemOk && learn.juniorGemOk()) { b.mode = "gemini"; return Number(process.env.JUNIOR_GEM_ROOM || 120000); }
    b.mode = "open"; return open.room();
  };
  b.chatTools = async o => {
    if (b.mode === "gemini") {
      // Gemini resting for a while (its minute or its share): the task waits for it (up to 16 minutes) instead of stopping halfway
      for (let k = 0; ; k++) {
        try { return await learn.gemTools(o); }
        catch (e) {
          const rest = (learn.juniorGem().restingUntil || 0) - Date.now();
          // Google "too busy" (500/503): it passes in minutes, so wait (1, 2, 3, 4, 5 minutes) instead of losing the work so far
          if ((e.status === 500 || e.status === 503) && k < 5) { console.log("Junior: Gemini is busy; the task waits " + (k + 1) + " min"); await new Promise(r => setTimeout(r, (k + 1) * 60000)); continue; }
          // Gemini's share for the junior is used up: the open brain carries on with the same work (review 8 Dec: jobs
          // stopped halfway with "Gemini is resting"), so the task doesn't fail for it
          if ((e.status === 429 || e.gemBudget) && open.on() && (k >= 2 || learn.juniorGem().used >= learn.juniorGem().daily)) {
            console.log("Junior: Gemini's share is used; the open brain carries on with the task"); b.mode = "open"; return open.chatTools(o);
          }
          if (!(e.status === 429 || e.gemBudget) || k >= 2 || learn.juniorGem().used >= learn.juniorGem().daily) { if (e.status === 429 || e.gemBudget) e.message = "Gemini is resting (" + e.message + ")"; throw e; }
          console.log("Junior: Gemini rests " + Math.round(Math.max(rest, 60000) / 60000) + " min; the task waits");
          await new Promise(r => setTimeout(r, Math.min(Math.max(rest, 60000), 16 * 60000) + 5000));
        }
      }
    }
    // the open brains rest (their minute or their day): Gemini's junior share carries on, when there is some
    try { return await open.chatTools(o); }
    catch (e) {
      if (e.status === 429 && learn.juniorGemOk && learn.juniorGemOk()) { console.log("Junior: the open brains rest; Gemini carries on with the task"); b.mode = "gemini"; return learn.gemTools(o); }
      throw e;
    }
  };
  b.status = () => open.status();
  b.label = () => b.mode === "gemini" ? "gemini (big room)" : (open.paid() ? "open brain (big room)" : "open brain (free room)");
  return b;
}
  function lessonsFor(text, n = 2) {
    const w = new Set(words(text));
    return (st.lessons || []).map(l => ({ l, score: words(l.problem + " " + l.cause + " " + l.files).filter(x => w.has(x)).length }))
      .filter(x => x.score >= 2).sort((a, b) => b.score - a.score).slice(0, n).map(x => x.l);
  }
  /** Marks a fix as looked at by the principal (with an optional note). */
  function review(id, note) {
    const it = st.items.find(i => i.id === String(id));
    if (!it) return { status: 404, error: "Not found." };
    it.reviewed = true; if (note) it.review = String(note).slice(0, 400); save(); return { ok: true };
  }
  /** The owner's ✅ (asks Claude to apply it next time) or ✕. */
  function mark(id, status) {
    const it = st.items.find(i => i.id === String(id));
    if (!it || !["approved", "dropped", "applied"].includes(status)) return { status: 404, error: "Not found." };
    it.status = status; it.done = new Date().toISOString(); save(); return { ok: true };
  }

  const istDay = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
  let ranDay = st.lastRun ? new Date(Date.parse(st.lastRun) + 5.5 * 3600e3).toISOString().slice(0, 10) : "";
  setInterval(() => {
    const ist = new Date(Date.now() + 5.5 * 3600e3);
    if (ist.getUTCHours() === 3 && ist.getUTCMinutes() >= 10 && ranDay !== istDay()) { ranDay = istDay(); run().catch(() => {}); }
  }, 60e3).unref();
  // 🔁 Always working (the owner, 9 Dec: "the principal relaxed, so they relaxed too?"): the junior used to work only at
  // night and when the Lab handed it a goal — when the free brains were busy at that moment, the goals just waited for the
  // next night. Now every 15 minutes it picks up any waiting job, as soon as a brain has room.
  setInterval(() => {
    if (busy || !(st.requests || []).some(x => x.status === "new")) return;
    if (!learn.open.on() && !(learn.juniorGemOk && learn.juniorGemOk())) return;
    // paced through the day: when the open brains' room is used faster than the day goes, wait (Gemini's junior share may go on)
    // (2 Jan: a one-line job Claude gave waited an hour — the day's pace was behind, so the loop never started) an owner's /
    // Claude's own request (not a 🧪 Lab idea or 🎯 mission) does not wait for the day's pace
    const ownerJob = (st.requests || []).some(x => x.status === "new" && !/^(🧪|🎯)/.test(String(x.text || "")));
    if (!ownerJob && learn.open.paceOk && !learn.open.paceOk() && !(learn.juniorGemOk && learn.juniorGemOk())) return;
    run(0).then(r => { if (r && !r.busy) console.log("Junior: picked up waiting jobs" + (r.made != null ? " (" + r.made + " made)" : "")); }).catch(() => {});
  }, 15 * 60e3).unref();

  return { run, list, mark, errors, test, addRequest, findCode, addLesson, lessonsFor, review, setCareer: c => { career = c; }, setSkills: f => { skillsFor = f; } };
};
