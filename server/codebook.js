// 📚 Habit's code book: Habit reads its own code the way Claude reads it on GitHub, and keeps what it learned.
// For every app page (.kt) and server part (.js): what it is for (its first comment), its functions with line numbers,
// the server paths it answers or calls (/api/...), and the words people see on it (Telugu and English). After every
// update (a new git commit) it reads again and writes down what changed, so the junior and the Lab always plan on the
// app as it is NOW, never on an old picture of it (the owner, 8 Dec: "learn every page by itself, store it, and now and
// then check whether it is the same or was updated").
// No AI and no cost: plain reading. Kept in data/codebook.json.
const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

module.exports = function makeCodeBook({ dataDir, repoDir }) {
  const FILE = path.join(dataDir, "codebook.json");
  const DIRS = [["android/app/src/main/java/com/soulfriend/pet", /\.kt$/], ["server", /\.js$/]];
  let book = { head: "", at: "", files: {}, changes: [] };
  try { book = Object.assign(book, JSON.parse(fs.readFileSync(FILE, "utf8"))); } catch (e) { }
  const save = () => { try { fs.writeFileSync(FILE, JSON.stringify(book)); } catch (e) { } };
  const git = args => { try { return execFileSync("git", ["-C", repoDir].concat(args), { encoding: "utf8", timeout: 8000 }).trim(); } catch (e) { return ""; } };

  function purposeOf(lines) {
    // the first comment block (// or /** */), skipping package/import lines
    const out = [];
    for (const l of lines.slice(0, 60)) {
      const t = l.trim();
      if (/^(package|import|const \w+ = require|"use strict"|$)/.test(t) && !out.length) continue;
      const m = t.match(/^(?:\/\/+|\/\*\*?|\*)\s?(.*?)(?:\*\/)?$/);
      if (m) { if (m[1].trim()) out.push(m[1].trim()); if (out.join(" ").length > 400) break; }
      else if (out.length) break;
    }
    return out.join(" ").replace(/\s+/g, " ").slice(0, 400);
  }
  const FN = /^\s*((private |internal |override |public |open |data |inner |suspend |async |export )*(fun |class |object |interface |function )\s*([\w.]+)|(?:const|let) (\w+) = (?:async )?(?:\([^)]*\)|\w+) =>)/;
  function readFile(rel) {
    let text; try { text = fs.readFileSync(path.join(repoDir, rel), "utf8"); } catch (e) { return null; }
    const lines = text.split("\n");
    const fns = [], apis = new Set(), words = [];
    lines.forEach((l, i) => {
      const m = l.match(FN); if (m && fns.length < 120) { const name = m[4] || m[5]; if (name) fns.push(name + ":" + (i + 1)); }
      for (const a of l.match(/["'`](\/api\/[\w\/-]+)/g) || []) apis.add(a.slice(1));
      // what people see: t("English", "తెలుగు") / tt(…) pairs and Telugu strings
      // (a pair split over two lines, and any Telugu words on the screen)
      if (!/\bt{1,2}\(\s*"[^"]*"\s*,\s*"/.test(l)) {
        const en = l.match(/\bt{1,2}\(\s*"((?:[^"\\]|\\.){3,200})"\s*,\s*$/); if (en && words.length < 300) words.push(en[1].slice(0, 90) + " :" + (i + 1));
        for (const te of l.matchAll(/"((?:[^"\\]|\\.)*[\u0C00-\u0C7F](?:[^"\\]|\\.)*)"/g)) if (words.length < 300) words.push(te[1].slice(0, 90) + " :" + (i + 1));
      }
      for (const w of l.matchAll(/\bt{1,2}\(\s*"((?:[^"\\]|\\.){3,200})"\s*,\s*"((?:[^"\\]|\\.){2,200})"/g)) if (words.length < 300) words.push(w[1].slice(0, 90) + " | " + w[2].slice(0, 90) + " :" + (i + 1));
    });
    return { lines: lines.length, purpose: purposeOf(lines), fns, apis: [...apis].slice(0, 40), words };
  }

  /** Reads the code again when it changed (a new commit) or when asked; writes down what changed. */
  function refresh(force = false) {
    const head = git(["rev-parse", "--short", "HEAD"]);
    if (!force && head && head === book.head && Object.keys(book.files).length) return { same: true, head };
    const files = {};
    for (const [d, re] of DIRS) {
      let names = []; try { names = fs.readdirSync(path.join(repoDir, d)).filter(f => re.test(f)); } catch (e) { }
      for (const f of names) { const r = readFile(d + "/" + f); if (r) files[d + "/" + f] = r; }
    }
    // what changed since the last reading: the commit titles, and the pages added, removed or much changed
    const titles = book.head && head ? git(["log", "--format=%h %s", book.head + ".." + head]).split("\n").filter(Boolean).slice(0, 40) : [];
    const added = Object.keys(files).filter(f => !book.files[f]), removed = Object.keys(book.files).filter(f => !files[f]);
    const grown = Object.keys(files).filter(f => book.files[f] && Math.abs(files[f].lines - book.files[f].lines) >= 25).map(f => f.split("/").pop() + " " + book.files[f].lines + "→" + files[f].lines + " lines");
    if (book.head && (titles.length || added.length || removed.length)) {
      book.changes = [{ at: new Date().toISOString(), from: book.head, to: head, titles, added, removed, grown: grown.slice(0, 20) }].concat(book.changes || []).slice(0, 40);
    }
    Object.assign(book, { head, at: new Date().toISOString(), files });
    save();
    console.log("Code book: read " + Object.keys(files).length + " files" + (titles.length ? ", " + titles.length + " new change(s)" : ""));
    return { head, files: Object.keys(files).length, changes: titles.length };
  }

  /** What the Lab and the junior read before planning: what each part is for, and the latest changes. */
  function summary(max = 9000) {
    const recent = (book.changes || []).slice(0, 6).flatMap(c => c.titles.map(t => "• " + t.replace(/^\w+ /, "").slice(0, 200))).slice(0, 30);
    const parts = Object.entries(book.files).filter(([, f]) => f.purpose).map(([n, f]) => n.split("/").pop() + ": " + f.purpose.slice(0, 160));
    return ("LATEST CHANGES TO THE APP (newest first; plan on these, they are how Habit works now):\n" + (recent.join("\n") || "(none recorded yet)") +
      "\n\nWHAT EACH PART IS FOR (from Habit's code book, read " + (book.at || "").slice(0, 10) + "):\n" + parts.join("\n")).slice(0, max).replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "");   // (a cut emoji breaks the brain's request)
  }

  /** Where a word, a screen text, a server path or a function is. */
  function find(q) {
    q = String(q || "").trim().toLowerCase(); if (q.length < 2) return [];
    const out = [];
    for (const [n, f] of Object.entries(book.files)) {
      if (n.toLowerCase().includes(q) || f.purpose.toLowerCase().includes(q)) out.push(n + " — " + f.purpose.slice(0, 120));
      for (const x of f.fns) if (x.toLowerCase().startsWith(q) || x.toLowerCase().includes(q)) out.push(n + ":" + x.split(":")[1] + " function " + x.split(":")[0]);
      for (const a of f.apis) if (a.toLowerCase().includes(q)) out.push(n + " uses " + a);
      for (const w of f.words) if (w.toLowerCase().includes(q)) out.push(n + ":" + w.split(" :").pop() + " shows \"" + w.split(" :")[0] + "\"");
      if (out.length > 40) break;
    }
    return out.slice(0, 40);
  }

  const stats = () => ({ head: book.head, at: book.at, files: Object.keys(book.files).length, changes: (book.changes || []).length,
    words: Object.values(book.files).reduce((a, f) => a + f.words.length, 0), functions: Object.values(book.files).reduce((a, f) => a + f.fns.length, 0) });

  /** 🎯 High-contrast component styling templates & bleeding prevention for generated models */
  const modelContrastCSS = `
/* High-Contrast WCAG Compliant Model Component Rules & Bleeding Prevention */
.banner, [class*="banner"], header {
  background: var(--brand, #1e293b);
  color: #ffffff;
  border-bottom: 2px solid rgba(255,255,255,0.2);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
  isolation: isolate;
}
.card, [class*="card"], .item, .box {
  background: #ffffff;
  color: #0f172a;
  border: 1px solid rgba(0, 0, 0, 0.12);
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.08);
  border-radius: 16px;
  isolation: isolate;
  background-clip: padding-box;
}
.btn-primary, button.primary, .btn.primary, [class*="btn-primary"], button:not(.ghost):not(.secondary) {
  background: var(--brand, #2563eb);
  color: #ffffff;
  border: 1px solid rgba(0, 0, 0, 0.1);
  box-shadow: 0 2px 8px rgba(37, 99, 235, 0.35);
  font-weight: 600;
  isolation: isolate;
}
.btn-primary:hover, button.primary:hover, .btn.primary:hover {
  filter: brightness(1.1);
}
`;

  // read at start (after every update the server restarts, so a new commit is read at once), and every 6 hours
  setTimeout(() => { try { refresh(); } catch (e) { console.error("Code book:", e.message); } }, 20000);
  setInterval(() => { try { refresh(); } catch (e) { } }, 6 * 3600e3).unref();
  return { refresh, summary, find, stats, changes: () => book.changes || [], modelContrastCSS };
};
