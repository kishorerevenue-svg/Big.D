// 🧑‍💻 Junior v3: Habit's programmer that works step by step, like Claude does.
//
// It gets a task (a fix or a NEW FEATURE), then in a loop it decides one step at a time:
//   search the whole app · read a file (whole files when the brain has room) · edit · create a file · check · finish
// It sees the result of every step, so it can look in other files, read the error of a check and try again.
// Its work is a "staged" copy: nothing touches the real code. At the end its changes become one patch (a diff) that goes
// the usual way: the build robot makes a test app (or checks a server change), and only the owner's 🚀 Release puts it
// into Habit. It may not touch the doors that keep that promise (the build robot, keys, the update and approval code).
//
// Room: on Groq's free plan a call has about 8,000 tokens (it reads ~120 lines at a time and works slowly);
// on the paid Developer plan (found by itself from Groq's answers) it reads whole files and works fast.
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFile } = require("child_process");

const CODE_DIRS = [["server", /\.js$/], ["android/app/src/main/java/com/soulfriend/pet", /\.kt$/], ["android/app/src/main", /AndroidManifest\.xml$/], ["server/public", /\.html$/]];
// the doors that keep "nothing reaches people until the owner releases it" (and the secrets): never touched by the junior
const LOCKED = /(^\.github\/)|(\.env)|(server\/(selfbuild|mcp|junior|junior3|smoke|quick-update|set-key|job-runner|report-push)\.(js|sh))|(\.(jks|keystore|pem|key)$)|(google-services\.json)/;

module.exports = function makeJunior3({ repo, open, lessonsFor, appMap, review }) {
  const sh = (cmd, args, opts = {}) => new Promise(r => execFile(cmd, args, Object.assign({ timeout: 60000, maxBuffer: 8 * 1024 * 1024 }, opts), (e, out, err) => r({ ok: !e, out: String(out || ""), err: String(err || "") })));
  const est = t => open.est(t);
  const rel = f => String(f || "").replace(/\\/g, "/").replace(/^\/+/, "").replace(/^.*?Big\.D\//, "");

  function allowed(file) {
    const f = rel(file);
    if (!f || f.includes("..") || LOCKED.test(f)) return false;
    return CODE_DIRS.some(([d, re]) => f.startsWith(d + "/") && re.test(f) && !f.slice(d.length + 1).includes("/") ) || /^android\/app\/src\/main\/res\/(values|drawable)\/[\w.-]+\.xml$/.test(f);
  }
  function listFiles() {
    const out = [];
    for (const [d, re] of CODE_DIRS) { try { for (const f of fs.readdirSync(path.join(repo, d))) if (re.test(f)) out.push(d + "/" + f); } catch (e) { } }
    return out;
  }

  /** One task: returns { ok, diff, files, summary, cause, fix, risk, steps, why, tokens }. */
  async function work(task, opts = {}) {
    const big = open.room() > 30000;                       // the paid plan: whole files, more steps
    // (+10 steps per career level: senior, super senior, professor, pro)
    const MAX_STEPS = (big ? 55 : 35) + Math.max(0, Math.min(40, Number(opts.extraSteps) || 0)), READ_MAX = big ? 300 : 70, CALL_ROOM = big ? Math.min(16000, Math.floor(open.room() * 0.5)) : Math.floor(open.room() * 0.92);
    // (26 Dec, the owner: "2 to 16 lakh tokens for one job is far too much — use less, get more") every step sent the whole
    // history again: in Gemini's big room a step grew to ~35,000 tokens and one job used 16.7 lakh. Now one call holds at most
    // 30,000 tokens, and a whole job has a budget: past 40% it must change the code (was 60% till 1 Jan), past 85% check and finish, at 100% it stops.
    // (1 Jan night, learning monitor: 7 of 7 jobs stopped at 75% with nothing changed, after only ~8 steps: in the big room
    // each step re-sent ~15-20k tokens, so 150k was 8 steps of reading. One call now holds at most 16k — about twice the
    // steps for the same budget — and the "change it now" push comes at 40%, not 60%.)
    const TOKEN_MAX = Number(opts.tokenMax) || Number(process.env.JUNIOR_TOKENS) || (big ? 300000 : 150000);   // (the planner gives it by the task's size)
    const staged = new Map();                                // file → new content (created or changed)
    const readSeen = {}, editVer = {};                                     // file → [from, to] parts already read in this job
    const original = new Map();
    const steps = [];                                        // what the junior did (for the owner to watch)
    let tokens = 0, checked = null, reviews = 0, planned = false, lastReview = null, firstProblems = [];
    // search budget (Strength plan A2, 6 Dec): failed jobs spent 15-29 of their 40 steps searching and never got to the change
    const SEARCH_MAX = big ? 8 : 6; let searches = 0;
    const notes = [], journal = [], done = new Map();          // its working memory: survives when old results are dropped for room
    const cur = f => staged.has(f) ? staged.get(f) : fs.readFileSync(path.join(repo, f), "utf8");

    // ---------- the tools ----------
    const tools = {
      search({ query }) {
        const q = String(query || "").trim(); if (q.length < 2) return "Give a word or a regular expression to search.";
        if (++searches > SEARCH_MAX) return "Search budget used (" + SEARCH_MAX + " searches). You have found enough: outline/read the files you already found, call note with your plan, then change the code (edit, replace_lines or create).";
        let re; try { re = new RegExp(q, "i"); } catch (e) { re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"); }
        const hits = [];
        for (const f of listFiles().concat([...staged.keys()].filter(f => !listFiles().includes(f)))) {
          let lines; try { lines = cur(f).split("\n"); } catch (e) { continue; }
          for (let i = 0; i < lines.length && hits.length < (big ? 60 : 25); i++) if (re.test(lines[i])) hits.push(f + ":" + (i + 1) + ": " + lines[i].trim().slice(0, 140));
        }
        return hits.length ? hits.join("\n") : "Nothing found for " + q;
      },
      // (2 Jan, the watchdog: 16 jobs in a day, 0 done — each stopped at ~75% of its tokens after 6-20 reads. Two causes:
      // the same file read again and again (storycraft.js 3 times in one job), and Habit's long lines (a 300-line read of
      // server.js is ~50,000 letters). A read now gives at most ~9,000 letters, a long line is cut, and a part already read
      // in this job is not sent again — the junior is told to search for a name or make the change.)
      read({ file, from, to }) {
        const f = rel(file); if (!allowed(f)) return "Not allowed or not a code file: " + f;
        let all; try { all = cur(f).split("\n"); } catch (e) { return "No such file: " + f; }
        const a = Math.max(1, Number(from) || 1), b0 = Math.min(all.length, Math.max(a, Number(to) || a + READ_MAX - 1), a + READ_MAX - 1);
        // (2 Jan, a one-line job: after its edit the junior read the same changed file 6 times in a row) a read is "already
        // seen" for the file's CURRENT version: an edit makes a new version, and reading that one part again once is fine
        const ver = (editVer[f] || 0), seen = (readSeen[f] = readSeen[f] || []), again = seen.find(([x, y, v]) => a >= x && b0 <= y && (v || 0) === ver);
        if (again) return "You already read " + f + " lines " + again[0] + "–" + again[1] + " in this job (it is above). Don't read it again: search for the exact name you need, or make the change now.";
        let out = "", b = a - 1;
        for (let i = a; i <= b0; i++) { let l = all[i - 1]; if (l.length > 260) l = l.slice(0, 240) + " …(line cut, " + l.length + " letters)"; const row = String(i).padStart(5) + "| " + l + "\n"; if (out.length + row.length > 9000 && i > a) break; out += row; b = i; }
        seen.push([a, b, ver]);
        return f + " (" + all.length + " lines) lines " + a + "–" + b + (b < b0 ? " (stopped at 9,000 letters; read on from " + (b + 1) + " only if you must)" : "") + ":\n" + out;
      },
      edit({ file, find, replace }) {
        const f = rel(file); if (!allowed(f)) return "Not allowed: " + f + " (the build robot, keys and approval code are locked).";
        let src; try { src = cur(f); } catch (e) { return "No such file: " + f + " (use create for a new file)."; }
        const fd = String(find || ""); if (!fd) return "find is empty.";
        const n = src.split(fd).length - 1;
        if (n !== 1) {
          // help: the closest line, so it can copy it exactly next time
          const first = fd.split("\n").map(x => x.trim()).find(x => x.length > 6) || fd.trim();
          const near = src.split("\n").map((l, i) => [i + 1, l]).filter(([, l]) => l.includes(first.slice(0, 30))).slice(0, 3).map(([i, l]) => i + "| " + l).join("\n");
          return (n ? "find matches " + n + " places: make it longer so it is unique." : "find doesn't match the file exactly (copy whole lines, same spaces, no line numbers).") + (near ? "\nClosest lines:\n" + near : "");
        }
        if (!original.has(f)) original.set(f, src);
        const out = src.replace(fd, () => String(replace || ""));
        staged.set(f, out); checked = null; editVer[f] = (editVer[f] || 0) + 1;
        const at = out.indexOf(String(replace || "")); const line = at >= 0 ? out.slice(0, at).split("\n").length : 1;
        return "Edited " + f + " around line " + line + ". " + (out.split("\n").length - src.split("\n").length >= 0 ? "+" : "") + (out.split("\n").length - src.split("\n").length) + " lines.";
      },
      create({ file, content }) {
        const f = rel(file); if (!allowed(f)) return "Not allowed here: " + f + " (new files go in server/*.js, the app's Kotlin folder, or server/public/*.html).";
        if (fs.existsSync(path.join(repo, f)) && !staged.has(f)) return "That file exists: use edit.";
        if (!original.has(f)) original.set(f, null);
        staged.set(f, String(content || "")); checked = null;
        return "Created " + f + " (" + String(content || "").split("\n").length + " lines).";
      },
      outline({ file }) {
        const f = rel(file); if (!allowed(f)) return "Not allowed or not a code file: " + f;
        let all; try { all = cur(f).split("\n"); } catch (e) { return "No such file: " + f; }
        const re = /^\s*((private |internal |override |public |open |data |inner |suspend |async |export )*(fun |class |object |interface |function |const \w+ = (async )?(\(|function)|app\.(get|post|put|delete)\(|router\.|\w+\s*\([^)]*\)\s*\{\s*$)|\/\/ -{3,})/;
        const out = all.map((l, i) => [i + 1, l]).filter(([, l]) => re.test(l)).map(([i, l]) => String(i).padStart(5) + "| " + l.trim().slice(0, 110));
        return f + " (" + all.length + " lines), its parts:\n" + (out.slice(0, big ? 300 : 70).join("\n") || "(no functions found: read it)");
      },
      replace_lines({ file, from, to, content }) {
        const f = rel(file); if (!allowed(f)) return "Not allowed: " + f + " (the build robot, keys and approval code are locked).";
        let src; try { src = cur(f); } catch (e) { return "No such file: " + f; }
        const all = src.split("\n"), a = Number(from), b = Number(to);
        if (!(a >= 1 && b >= a - 1 && b <= all.length)) return "from/to must be line numbers inside the file (1–" + all.length + "); to = from-1 inserts before line from.";
        if (b - a > 60) return "Replace at most 60 lines at once.";
        if (!original.has(f)) original.set(f, src);
        const add = String(content == null ? "" : content).replace(/\n$/, "");
        const rows = add === "" ? [] : add.split("\n");
        all.splice(a - 1, b - a + 1, ...rows);
        staged.set(f, all.join("\n")); checked = null;
        const s0 = Math.max(1, a - 3), s1 = Math.min(all.length, a + rows.length + 2);
        return "Done. " + f + " lines " + s0 + "–" + s1 + " now (check they're right; the line numbers BELOW line " + b + " moved by " + (rows.length - (b - a + 1)) + "):\n" + all.slice(s0 - 1, s1).map((l, i) => String(s0 + i).padStart(5) + "| " + l).join("\n");
      },
      note({ text }) {
        const t = String(text || "").trim(); if (!t) return "Write something to keep.";
        notes.push(t.slice(0, big ? 3000 : 900));
        while (notes.length > 1 && est(notes.join("\n")) > (big ? 6000 : 1100)) notes.shift();
        return "Kept in your notebook (" + notes.length + " notes). It stays in front of you every step.";
      },
      async check() { checked = await checkAll(); return checked.report; },
    };

    // ---------- the checks: server code is started for real on a copy; the app's Kotlin is looked over (the robot builds it) ----------
    async function checkAll() {
      if (!staged.size) return { ok: false, report: "Nothing changed yet." };
      const lines = []; let ok = true;
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), "habit-junior3-"));
      try {
        const js = [...staged.keys()].filter(f => f.startsWith("server/") && f.endsWith(".js"));
        if (js.length) {
          await sh("cp", ["-r", path.join(repo, "server"), path.join(dir, "server")]);
          try { fs.rmSync(path.join(dir, "server", "data"), { recursive: true, force: true }); } catch (e) { }
          for (const f of [...staged.keys()].filter(f => f.startsWith("server/"))) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), staged.get(f)); }
          for (const f of js) { const c = await sh(process.execPath, ["--check", path.join(dir, f)]); if (!c.ok) { ok = false; lines.push("✖ " + f + ": " + c.err.split("\n").slice(0, 5).join(" ").slice(0, 400)); } else lines.push("✔ " + f + " passes the code check"); }
          if (ok) {
            // (D1, 20 Dec) not only "it starts": real pages must answer, and no code file may be changed by the start
            const t = await sh(process.execPath, ["smoke.js"], { cwd: path.join(dir, "server"), timeout: 100000 });
            if (/STARTED OK/.test(t.out)) lines.push("✔ the server starts with these changes and the real pages answer");
            else { ok = false; lines.push("✖ the real page check fails: " + (t.out + " " + t.err).split("\n").filter(Boolean).slice(-4).join(" ").slice(0, 400)); }
          }
        }
        for (const f of [...staged.keys()].filter(f => f.endsWith(".kt"))) {
          const c = staged.get(f);
          const bal = (o, cl) => (c.split(o).length - 1) - (c.split(cl).length - 1);
          const probs = [];
          if (bal("{", "}") !== 0) probs.push("{ } don't pair up (" + bal("{", "}") + ")");
          if (bal("(", ")") !== 0) probs.push("( ) don't pair up (" + bal("(", ")") + ")");
          if ((c.split('"""').length - 1) % 2) probs.push('a """ raw string isn\'t closed');
          const imports = (c.match(/^package .*$/m) || []).length ? "" : "no package line";
          if (imports) probs.push(imports);
          if (probs.length) { ok = false; lines.push("✖ " + f + ": " + probs.join("; ")); } else lines.push("✔ " + f + " looks well formed (the build robot compiles it for real)");
        }
        for (const f of [...staged.keys()].filter(f => f.endsWith(".html") || f.endsWith(".xml"))) lines.push("• " + f + " changed");
      } finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { } }
      return { ok, report: lines.join("\n") };
    }

    async function diff() {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), "habit-junior3d-"));
      try {
        let out = "";
        for (const [f, txt] of staged) {
          const a = path.join(dir, "a"), b = path.join(dir, "b"); fs.mkdirSync(a, { recursive: true }); fs.mkdirSync(b, { recursive: true });
          const name = f.replace(/\//g, "__");
          const old = original.get(f);
          if (old !== null && old !== undefined) fs.writeFileSync(path.join(a, name), old);
          fs.writeFileSync(path.join(b, name), txt);
          const d = await sh("git", ["diff", "--no-index", "--no-color", "-U3", old === null ? "/dev/null" : "a/" + name, "b/" + name], { cwd: dir });
          out += d.out.split("a/" + name).join("a/" + f).split("b/" + name).join("b/" + f).replace(/^diff --git .*$/m, "diff --git a/" + f + " b/" + f).replace(/^--- a\/a\//m, "--- a/").replace(/^\+\+\+ b\/b\//m, "+++ b/");
        }
        return out;
      } finally { try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { } }
    }

    // ---------- the loop ----------
    const past = lessonsFor ? lessonsFor(task, 3) : [];
    const SYSTEM = "You are Habit's programmer (Habit AI: an Android app in Kotlin + a Node.js server). You work like a careful senior developer, ONE step at a time, on a staged copy of the code. " +
      "Each turn reply with JSON only: {\"think\": \"one short sentence\", \"tool\": \"search|read|edit|create|check|finish|give_up\", \"args\": {...}}.\n" +
      "Tools: search {query: words or a regular expression} → matching lines in all files · read {file, from, to} → numbered lines (at most " + READ_MAX + " per read) · " +
      "edit {file, find, replace} → find must be copied EXACTLY from what you read (whole lines, same spaces, NO line numbers) and appear once · create {file, content} → a new file · " +
      "check {} → server code: code check + the server really starts; Kotlin: well-formed (the build robot compiles it) · finish {summary, cause, fix, risk: low|medium|high} → only after check passes · give_up {why}.\n" +
      "How to work: understand the task; SEARCH before you guess (the cause is often in another file than the screen); READ enough to be sure; make the smallest change that does the whole job " +
      "(for a new feature: everything it needs, following the patterns already in the code); then CHECK; if the check fails, read the error and fix it; then FINISH. " +
      // (14 Dec, the owner's 'Superpowers' guide: plan before code, tiny tasks, test, verify before saying done)
      "THINK IN ROUNDS, like a senior developer (plan before code; tiny tasks; prove it works before you say done): " +
      "ROUND 1, PLAN: after you have looked around (search/outline/read), and BEFORE your first change, call note with your plan: (a) what the owner really wants, in one line; (b) where it lives (files, functions, line numbers); (c) what could break (other screens using the same code, typing in boxes, Telugu text, an empty list, a small phone, the server restarting); (d) how you will check it. " +
      "In that plan, a big job is split into SMALL PARTS of a few steps each (e.g. 1. the server route, 2. the app button, 3. the Telugu texts), in order; write the parts as a numbered list in the note. " +
      "ROUND 2, DO: make the change ONE PART AT A TIME, following the patterns already in the code; after each part CHECK, and note '✓ part N' before starting the next. " +
      "ROUND 3, LOOK AGAIN: read your changed lines once more and imagine using the screen step by step (open it, type, tap, go back, rotate, nothing in the list, Telugu on). Fix anything wrong, then check. " +
      "VERIFY BEFORE YOU SAY DONE: in finish.summary say exactly what you checked and what passed (which check, which part); never say done for a part you didn't check. " +
      "ROUND 4, REVIEW: when you finish, a senior reviewer (another brain) reads your change. If it finds problems you get them back: fix them (or write in a note why a point is wrong), check again and finish again.\n" +
      "Kotlin raw strings (\"\"\"…\"\"\") must not contain the dollar sign. Keep Telugu + English texts where the app has both. Never touch the build robot, keys, or the approval code (they are locked).\n" +
      (appMap ? appMap + "\n" : "") +
      (past.length ? "Lessons (from your principal Claude, and ones you learned yourself):\n" + past.map(l => "- " + l.problem.slice(0, 160) + " → real cause: " + l.cause.slice(0, 200) + " → real fix: " + l.fix.slice(0, 200)).join("\n") + "\n" : "");
    // the tools, in the brain's own tool format (it calls them; we answer with each result)
    const TOOLS = [
      ["search", "Find lines in the whole app (server, app Kotlin, manifest, web pages) by words or a regular expression.", { query: { type: "string" } }, ["query"]],
      ["read", "Read numbered lines of a file (at most " + READ_MAX + " a time).", { file: { type: "string" }, from: { type: "integer" }, to: { type: "integer" } }, ["file"]],
      ["edit", "Change a file: find must be copied EXACTLY from what you read (whole lines, same spaces, no line numbers) and appear once.", { file: { type: "string" }, find: { type: "string" }, replace: { type: "string" } }, ["file", "find", "replace"]],
      ["outline", "List a file's functions/classes with their line numbers (cheap: do this before reading a big file).", { file: { type: "string" } }, ["file"]],
      ["replace_lines", "Replace lines from..to of a file with new content (to = from-1 inserts before line from). Use the line numbers you read; at most 60 lines.", { file: { type: "string" }, from: { type: "integer" }, to: { type: "integer" }, content: { type: "string" } }, ["file", "from", "to", "content"]],
      ["note", "Keep something in your notebook: the exact lines you plan to change (with line numbers), what you found, your plan. Old tool results get dropped for room; the notebook stays.", { text: { type: "string" } }, ["text"]],
      ["create", "Make a new file (for a new feature).", { file: { type: "string" }, content: { type: "string" } }, ["file", "content"]],
      ["check", "Check everything changed: server code is code-checked and the server really started; Kotlin is looked over (the build robot compiles it).", {}, []],
      ["finish", "Finish (only after check passes).", { summary: { type: "string" }, cause: { type: "string" }, fix: { type: "string" }, risk: { type: "string", enum: ["low", "medium", "high"] } }, ["summary", "fix"]],
      ["give_up", "Stop when it truly can't be done; say why.", { why: { type: "string" } }, ["why"]],
    ].map(([name, description, properties, required]) => ({ type: "function", function: { name, description, parameters: { type: "object", properties, required } } }));
    const SYS = SYSTEM.replace(/Each turn reply with JSON only:[^\n]*\n/, "Each turn call ONE tool. Your room is small: older tool results are DROPPED, so after reading something important call note with the exact lines (and line numbers) you will need. Use outline before reading a big file. To change code, edit (exact text) or replace_lines (line numbers).\n").replace(/Tools: search[^\n]*\n/, "");
    // a head start (review 8 Dec: 5 of 14 jobs "ran out of steps" while still searching and re-reading): the files the
    // task names are outlined right in the task, so the junior starts at the right lines
    const named = [...new Set((String(task).match(/(?:android\/app\/src\/main\/java\/com\/soulfriend\/pet\/\w+\.kt|server\/[\w-]+\.js|brain\/[\w-]+\.(?:py|json))/g) || []))].slice(0, 3);
    const start = named.map(f => { try { return tools.outline({ file: f }); } catch (e) { return ""; } }).filter(x => x && !/^(No such|Not allowed)/.test(x));
    // 📚 the code book: what each named file is for, and the latest changes (so it works on the app as it is now)
    const book = opts.codeBook ? (() => { try { const s = opts.codeBook.summary(big ? 5000 : 1200); return s; } catch (e) { return ""; } })() : "";
    // (lean: when even the start is too big for the free brain's one-minute room, the code book and outlines get shorter)
    // (20 Dec, 5 of the last 15 jobs died with "too big for one minute's room": the LATEST tool result, the notebook and the
    // step list were never shortened) squeeze: how hard everything is shortened on the free brain
    let lean = 0, squeeze = 0, badWhy = "";
    const lastBit = (t, n) => t.length > n ? "…" + t.slice(-n) : t;
    const makeTask = () => "TASK from the app's owner:\n" + String(task).slice(0, big ? 8000 : lean ? 2500 : 4000) + (book && lean < 2 ? "\n\nFROM HABIT'S CODE BOOK:\n" + book.slice(0, lean ? 500 : 99999) : "") + (start.length ? "\n\nTHE FILES THIS TASK NAMES (outlined for you; read only the lines you need, then change them):\n" + start.join("\n\n").slice(0, big ? 12000 : lean ? 1200 : 3000) : "");
    let TASK = makeTask();
    const head = { role: "user", content: TASK };
    const remake = () => { head.content = TASK + (notes.length ? "\n\nYOUR NOTEBOOK:\n" + lastBit(notes.map((x, i) => "(" + (i + 1) + ") " + x).join("\n"), big ? 1e6 : [2400, 1600, 900, 500][squeeze]) : "") + (journal.length ? "\n\nWHAT YOU DID SO FAR (results may be dropped):\n" + journal.slice(big ? -30 : [-18, -12, -8, -5][squeeze]).join("\n") : "") + (staged.size ? "\nFiles changed so far: " + [...staged.keys()].join(", ") : ""); };
    const log = [];                                          // the conversation after the task: assistant tool calls and their results
    let final = null, fails = 0, restWaited = 0;
    // keep within one call's room: older results are shortened first, then the oldest steps are dropped
    const fit = () => {
      remake();
      const budget = CALL_ROOM - est(SYS) - est(head.content) - est(JSON.stringify(TOOLS)) - (big ? 7500 : 2300);
      const size = () => log.reduce((a, m) => a + est(typeof m.content === "string" ? m.content : "") + est(m.tool_calls ? JSON.stringify(m.tool_calls) : "") + 6, 0);
      for (let k = 0; k < log.length - 4 && size() > budget; k++) if (log[k].role === "tool" && log[k].content.length > 400) log[k].content = log[k].content.slice(0, 300) + "\n…(older result shortened)";
      while (log.length > 2 && size() > budget) {                 // drop the oldest step: its call and all its results
        log.shift(); while (log.length && log[0].role === "tool") log.shift();
      }
      // what is left is the newest step: its result is cut too when it alone is bigger than the room (Telugu counts ~4x)
      for (let k = 0; !big && k < 12 && size() > budget; k++) {
        const m = log.filter(x => x.role === "tool").sort((a, b) => est(b.content) - est(a.content))[0];
        if (!m || m.content.length < 500) break;
        m.content = m.content.slice(0, Math.floor(m.content.length * 0.7)) + "\n…(cut for room: read fewer lines at a time)";
      }
    };

    for (let n = 1; n <= MAX_STEPS && !final; n++) {
      fit();
      // (14 Dec: a long job used the open brains' whole day by afternoon) the junior stops when only the people's third of
      // the day is left — the job waits and is tried again tomorrow
      if (open.dayLeft && open.dayLeft() < 0.35) return { ok: false, retryLater: true, why: "the open brains' day is kept for people now: the job waits", steps, tokens };
      const msgs = [head].concat(log);
      if (!log.length || log[log.length - 1].role === "assistant") msgs.push({ role: "user", content: "Your next step: call one tool." });
      // (20 Dec: 3 jobs died asking the same broken call 4 times) the reason goes back to the brain, so it can correct it
      if (badWhy) msgs.push({ role: "user", content: "Your last tool call was refused: " + badWhy + "\nCall the tool again with the right arguments: line numbers are whole numbers without quotes, and every required argument is given." });
      let r;
      const left = MAX_STEPS - n + 1;
      if (tokens >= TOKEN_MAX) return { ok: false, why: "token budget used (" + tokens + " of " + TOKEN_MAX + ")" + (staged.size ? " — the change wasn't checked and finished in time" : " before any change: the task was too big or unclear"), steps, tokens };
      const spent = tokens / TOKEN_MAX;
      // (31 Dec night: 11 of 15 jobs burned their WHOLE budget, 9 of them before any change — 2.2M tokens for nothing)
      // nothing changed by 75% even after the 60% warning: stop now and keep the rest of the budget for the next job
      if (spent >= 0.75 && !staged.size) return { ok: false, why: "token budget " + Math.round(spent * 100) + "% used (" + tokens + " of " + TOKEN_MAX + ") before any change: the task was too big or unclear (stopped early, the rest is saved)", steps, tokens };
      const hurry = spent >= 0.85 ? " Your token budget is almost used (" + Math.round(spent * 100) + "%): check and finish now." : spent >= 0.4 && !staged.size ? " You have used " + Math.round(spent * 100) + "% of your token budget and nothing is changed yet: stop reading, make the smallest change that does the task NOW." : left <= 10 && !staged.size ? " Only " + left + " steps left and nothing is changed yet: stop looking, make the change NOW, then check and finish." : left <= 5 ? " Only " + left + " steps left: check and finish now." : "";
      try { r = await open.chatTools({ system: SYS + "\n(Step " + n + " of at most " + MAX_STEPS + ". Searches used " + Math.min(searches, SEARCH_MAX) + " of " + SEARCH_MAX + ".)" + hurry, messages: msgs, tools: TOOLS, maxTokens: big ? 6000 : 900, effort: big ? "medium" : "low" }); badWhy = ""; fails = 0; }
      catch (e) {
        // a job begun in Gemini's big room can't go on in the small one: it waits for the next turn (at most 4 times)
        if (e.tooBig && big) return { ok: false, retryLater: (Number(opts.waits) || 0) < 4, why: "the big brain's share ended in the middle: the job waits", steps, tokens };
        if (e.tooBig && log.length > 2) { log.splice(0, 2); while (log.length && log[0].role === "tool") log.shift(); n--; continue; }
        if (e.tooBig && lean < 2) { lean++; TASK = makeTask(); n--; continue; }       // the start itself is too big: make it leaner
        if (e.tooBig && squeeze < 3) { squeeze++; n--; continue; }
        // (review 10 Dec: 5 of 8 jobs "failed" only because the free brains rested for a minute) a rest is waited out, up to
        // about 10 minutes in all; a long rest (the day's share is used) puts the job back to wait — it is not a failure
        if (e.status === 429) {
          const until = (open.status ? open.status().models || [] : []).map(m => m.restingUntil || 0).filter(Boolean);
          const wait = until.length ? Math.min(...until) - Date.now() : 60000;
          if (wait > 30 * 60e3 || (restWaited += Math.max(20000, Math.min(wait, 180000))) > 10 * 60e3) return { ok: false, retryLater: true, why: "the free brains are resting: the job waits and is tried again later", steps, tokens };
          await new Promise(res => setTimeout(res, Math.max(20000, Math.min(wait, 180000)))); n--; continue;
        }
        if (e.badCall && ++fails <= 4) { badWhy = String(e.message || "").slice(0, 300); n--; continue; }                // a broken tool call: just ask again
        if (++fails > 4) return { ok: false, why: "the brain couldn't answer (" + String(e.message || "").slice(0, 80) + ")", steps, tokens };
        await new Promise(res => setTimeout(res, e.status >= 500 ? 45000 : 20000)); n--; continue;
      }
      tokens += r.tokens;
      if (!r.calls.length) { log.push({ role: "assistant", content: (r.text || "").slice(0, 2000) || "(no tool)" }); log.push({ role: "user", content: "Call one of your tools." }); continue; }
      log.push(r.message);
      for (const c of r.calls) {
        const tool = String(c.name || ""), args = c.args || {};
        let result;
        if (tool === "finish") {
          if (!checked) checked = await checkAll();
          if (!checked.ok) result = "Can't finish yet: the check doesn't pass.\n" + checked.report;
          else {
            let rv = null;
            if (review && reviews < 2) {
              reviews++;
              try { rv = await review({ task: String(task).slice(0, 3000), diff: (await diff()).slice(0, big ? 40000 : 12000), summary: String(args.summary || "").slice(0, 600), notes: notes.join("\n").slice(0, 3000) }); } catch (e) { rv = null; }
              if (rv) { lastReview = rv; steps.push("🧐 senior review " + reviews + ": " + (rv.ok ? "OK" : (rv.problems || []).length + " problem(s)")); if (opts.onStep) try { opts.onStep(steps[steps.length - 1]); } catch (e) { } }
            }
            if (rv && !rv.ok && (rv.problems || []).length) {
              if (!firstProblems.length) firstProblems = rv.problems.slice(0, 4);
              result = "Not finished yet: a senior reviewer read your change and found:\n" + rv.problems.slice(0, 6).map((x, i) => (i + 1) + ". " + String(x).slice(0, 400)).join("\n") +
                "\nFix them (or, if a point is wrong, write in a note why), check again, then finish again.";
              checked = null;
            } else {
              final = { summary: String(args.summary || "").slice(0, 600), cause: String(args.cause || "").slice(0, 600), fix: String(args.fix || "").slice(0, 600), risk: String(args.risk || "low").slice(0, 10),
                review: lastReview ? (lastReview.ok ? "OK" : "still open: " + (lastReview.problems || []).join(" · ").slice(0, 400)) + (lastReview.by ? " (" + lastReview.by + ")" : "") : "" };
              result = "Finished.";
            }
          }
        } else if (tool === "give_up") { steps.push("✖ gave up: " + String(args.why || "").slice(0, 200)); return { ok: false, why: "gave up: " + String(args.why || "").slice(0, 300), steps, tokens }; }
        else if (args._bad) result = "Your arguments weren't valid JSON. Call the tool again.";
        else if (/^(edit|replace_lines|create)$/.test(tool) && !planned && notes.length === 0) {
          planned = true;          // one reminder only
          result = "Plan first (ROUND 1): call note with your plan (what the owner wants, where, what could break, how you will check). Then make this change again.";
        }
        else if (tool === "search" && String(args.query || "").replace(/[^\p{L}\p{N}_]/gu, "").length < 3) result = "Search for a real word or name (3 letters or more), like a function name or a text on the screen.";
        else if (tools[tool]) {
          const key = tool + JSON.stringify(args);
          const seen = /^(search|read|outline)$/.test(tool) ? done.get(key) : null;
          if (seen && seen.times >= 2) result = "You did exactly this " + (seen.times) + " times already (step " + seen.step + "). Stop repeating: use your notebook, then change the code with edit or replace_lines.";
          else { try { result = await tools[tool](args); } catch (e) { result = "That step failed: " + String(e.message || e).slice(0, 200); }
            if (seen) { seen.times++; result = "(You did this before, at step " + seen.step + ". This time call note with what you need from it.)\n" + result; }
            else if (/^(search|read|outline)$/.test(tool)) done.set(key, { step: n, times: 1 }); }
        }
        else result = "Unknown tool: " + tool;
        steps.push(n + ". " + (r.text ? String(r.text).replace(/\s+/g, " ").slice(0, 100) + " → " : "") + tool + (args.file ? " " + rel(args.file) : args.query ? " \"" + String(args.query).slice(0, 40) + "\"" : "") + (tool === "check" ? " → " + (checked && checked.ok ? "passes" : "fails") : ""));
        log.push({ role: "tool", tool_call_id: c.id, content: String(result).slice(0, big ? 60000 : 7000) });
        journal.push(n + ". " + tool + (args.file ? " " + rel(args.file).split("/").pop() : "") + (args.from ? " " + args.from + "–" + (args.to || "") : "") + (args.query ? " \"" + String(args.query).slice(0, 40) + "\"" : "") + " → " + String(result).split("\n")[0].replace(/^[\w./-]+\/(\w+\.\w+)/, "$1").slice(0, 80));
        if (opts.onStep) try { opts.onStep(steps[steps.length - 1]); } catch (e) { }
        if (final) break;
      }
    }
    if (!final && staged.size) {
      try { if (!checked) checked = await checkAll(); } catch (e) { checked = null; }
      if (checked && checked.ok) { final = { summary: "Made the change (the steps ran out before the junior wrote its summary).", cause: "", fix: "See the change.", risk: "medium", review: "" }; steps.push("⏱ steps ran out after the change: kept, because the check passes"); }
    }
    if (!final) return { ok: false, why: "ran out of steps (" + MAX_STEPS + ")" + (staged.size ? " — the change didn't pass the check" : ""), steps, tokens };
    const d = await diff();
    const files = [...staged.keys()];
    return { ok: true, learned: final && /^OK/.test(final.review || "") ? firstProblems : [], diff: d, files, file: files.find(f => f.endsWith(".kt")) || files[0], app: files.some(f => f.startsWith("android/")), ...final, steps, tokens, why: checked ? checked.report.replace(/\n/g, " · ").slice(0, 400) : "" };
  }

  return { work, allowed };
};
