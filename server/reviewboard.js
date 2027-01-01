// 🧑‍⚖️ THE REVIEW BOARD (31 Dec, the owner: "compare with the papers we gave, check the sections, did the reply come in full shape,
// is anything missed, which Act applies — only when different brains think in these styles will it work. When will you put the
// other skills?"). Serious work (a case, a letter, a reply, a report) is not answered in one go: the draft goes through a
// board of separate CHECKS — some done by code (exact), some by different brains each with ONE job — and their findings
// change the answer before it goes out. The checks are an open list that grows (lists "check-methods"); every run is
// counted, so the nightly Learning Monitor sees which checks find things and which waste effort.
const fs = require("fs");
const path = require("path");

module.exports = function makeReviewBoard({ DATA_DIR, learn, lists }) {
  const F = path.join(DATA_DIR, "reviewboard.json");
  let st = { runs: [], byCheck: {} };
  try { st = Object.assign(st, JSON.parse(fs.readFileSync(F, "utf8"))); } catch (e) { }
  const save = () => { try { fs.writeFileSync(F + ".tmp", JSON.stringify(st)); fs.renameSync(F + ".tmp", F); } catch (e) { } };
  const count = (name, found) => { const c = st.byCheck[name] = st.byCheck[name] || { runs: 0, found: 0 }; c.runs++; if (found) c.found++; };

  // the open list of ways to check serious work (the brains pick the ones that fit; new ones may be added at any time)
  if (lists) lists.seed("check-methods", [
    "papers side by side: every survey number, name, extent and list compared across the papers (code)",
    "numbers in the draft that are in no paper (code)",
    "every point asked is answered, in the order asked (code + brain)",
    "the shape of this kind of document: its required parts are all there (code)",
    "dates in order, and every deadline or time limit worked out (code)",
    "which Act, Rule, Section or G.O. applies — only named when sure, and marked to verify in the latest copy (brain)",
    "every claim in the draft is supported by a paper — or says it is not (brain)",
    "the other side's strongest point, and whether the draft answers it (brain)",
    "what the officer reading it must decide, said in the first lines (brain)",
    "anything private (Aadhaar, phone, account numbers) that should be masked (code)",
    "tone: respectful, no blame, no opinion where a fact is needed (brain)"],
    "ways the review board checks serious work (a case, a letter, a reply, a report) before it goes out — each a separate pass");

  const SERIOUS = /కేసు|కోర్టు|రిట్|కౌంటర్|అఫిడవిట్|పిటిషన్|లేఖ|లెటర్|రిపోర్ట్|నివేదిక|రిప్లై|జవాబు రాయి|ఆర్‌టీఐ|ప్రొసీడింగ్స్|ఎండార్స్‌మెంట్|సర్వే|22 ?ఎ|22a|para[ -]?wise|(?<![a-z])(?:instructions|cases?|courts?|writs?|counter|affidavits?|petitions?|letters?|reports?|reply|rti|proceedings|endorsements?|survey)(?![a-z])/i;
  // (1 Jan, the exam: "Death Certificate" has "rti" inside it and "write" has "writ" — a plain question about a file was
  // taken as an RTI reply and got "appellate authority missing". English words are matched as WHOLE words only.)

  // ---- the checks done by code ----
  const NUMS = /\b\d{1,4}(?:\s*\/\s*[0-9A-Za-z]{1,4}){1,3}\b|\b\d{1,2}[./-]\d{1,2}[./-]\d{2,4}\b|(?:rs\.?|₹)\s*[\d,]+(?:\.\d+)?|\bac\.?\s*\d+(?:\.\d+)?\b|\b\d+(?:\.\d+)?\s*(?:acres?|cents|guntas|ఎకరాలు|సెంట్లు|గుంటలు)\b/gi;
  const squash = s => String(s || "").toLowerCase().replace(/\s+/g, "").replace(/,/g, "");
  function numbersNotInPapers(draft, papersText) {
    if (!papersText || papersText.length < 50) return [];
    const P = squash(papersText);
    const found = [...new Set((String(draft).match(NUMS) || []).map(x => x.trim()))];
    return found.filter(x => !P.includes(squash(x).replace(/^(rs\.?|₹)/, ""))).slice(0, 8).map(x => `“${x}” is in the draft but in none of their papers — check it or remove it.`);
  }
  function askedPoints(q) {
    const t = String(q || "");
    let parts = t.split(/\n+|(?:^|\s)(?:\d+[.)]|[-•])\s+|\?\s+|(?:,?\s+(?:and also|also|అలాగే|ఇంకా|మరియు|తర్వాత)\s+)/i).map(s => s.trim()).filter(s => s.length > 12);
    if (parts.length < 2) parts = [];
    return parts.slice(0, 10);
  }
  function missingPoints(q, draft) {
    const D = String(draft || "").toLowerCase();
    return askedPoints(q).filter(p => { const words = (p.toLowerCase().match(/[\p{L}\p{M}\d]{4,}/gu) || []).filter(w => !/^(please|kindly|దయచేసి|చేయండి|చెప్పండి|write|give)$/.test(w)); const hit = words.filter(w => D.includes(w.slice(0, Math.max(4, w.length - 2)))).length; return words.length >= 2 && hit / words.length < 0.34; })
      .map(p => `This part of the request may not be answered: “${p.slice(0, 120)}”.`);
  }
  const SHAPES = [
    { kind: "office letter", when: /విషయం|sub\s*:|subject\s*:|లేఖ|letter/i, need: [["From / To", /from|to\s*[,:\n]|నుండి|కు,|గారికి/i], ["Subject", /sub(ject)?\s*:|విషయం/i], ["Reference", /ref(erence)?\s*[:.]|సూచిక|సూచన\s*:|ఉల్లేఖన/i], ["Signature / designation", /tahsildar|officer|తహసీల్దార్|అధికారి|yours faithfully|signature|సంతకం/i]] },
    { kind: "court instructions / para-wise remarks", when: /para[ -]?wise|పేరా ?వారీ|instructions|counter|affidavit/i, need: [["facts with dates", /\d{1,2}[./-]\d{1,2}[./-]\d{2,4}|\b(19|20)\d{2}\b/], ["para numbers answered", /para\s*\d|పేరా\s*\d|\b\d+\.\s/i], ["the prayer answered", /prayer|ప్రార్థన|prays|relief/i]] },
    { kind: "RTI reply", when: /\brti\b|సమాచార హక్కు|right to information/i, need: [["application number/date", /\d{1,2}[./-]\d{1,2}[./-]\d{2,4}|no\.?\s*\d/i], ["each point answered", /\b1[.)]|point\s*1|అంశం/i], ["appellate authority", /appell|అప్పీల్/i]] }];
  function shapeGaps(q, draft) {
    // the request decides the kind first (an RTI reply is not just "a letter"); only then the draft's own look
    const s = SHAPES.slice().reverse().find(x => x.when.test(q)) || SHAPES.find(x => x.when.test(String(draft).slice(0, 400))); if (!s) return [];
    return s.need.filter(([, re]) => !re.test(draft)).map(([n]) => `A ${s.kind} usually has “${n}” — it is missing.`);
  }
  const PRIVATE = /\b\d{4}\s?\d{4}\s?\d{4}\b|\b[6-9]\d{9}\b|\b\d{11,18}\b/g;
  const privacy = draft => (String(draft).match(PRIVATE) || []).length ? [`The draft has what looks like an Aadhaar, phone or account number — mask it (e.g. XXXX XXXX 1234) unless it must be there.`] : [];

  // ---- the checks done by brains (each with ONE job; different brains when free) ----
  const BRAIN = "You are one member of a review board. You check a DRAFT against the REQUEST and the PAPERS' FINDINGS. Do only your own job, be strict and short, never invent facts, Acts or G.O. numbers. Answer JSON only: {\"found\": [\"one line each, what to change and why\"]} — an empty list if nothing is wrong.";
  const JOBS = [
    ["law", "Your job: which Act, Rule, Section or G.O. this matter falls under, ONLY if you are sure; say each must be verified in the latest official copy; say if the draft uses a wrong or missing one."],
    ["support", "Your job: find every statement of fact in the draft that is NOT supported by the papers' findings, and every important finding from the papers the draft leaves out."],
    ["other side", "Your job: the strongest point the other side (petitioner / applicant / objector) will raise, and whether the draft already answers it — if not, what to add."],
    ["complete", "Your job: list every point the request asks for and say which ones the draft misses or answers only half."]];

  async function brainPass([name, job], q, draft, papers) {
    const out = await learn.callClaude({ bulk: true, patient: true, search: false, maxTokens: 700, system: BRAIN + "\n\n" + job,
      messages: [{ role: "user", content: "REQUEST:\n" + String(q).slice(0, 2500) + "\n\nPAPERS' FINDINGS:\n" + String(papers || "(none given)").slice(0, 5000) + "\n\nDRAFT:\n" + String(draft).slice(0, 7000) }] });
    const t = String((out && out.text) || ""); let j = null; try { j = JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1)); } catch (e) { }
    if (!j) console.log("Review board: the " + name + " check gave no answer (" + t.slice(0, 60).replace(/\s+/g, " ") + ")");
    return (j && Array.isArray(j.found) ? j.found : []).map(String).filter(x => x.length > 5).slice(0, 4).map(x => `[${name}] ${x}`);
  }

  /** Reviews a serious draft; gives back the findings and a revised draft (when there was time to revise). */
  async function review({ q, draft, papers = "", part = false, deadline = Date.now() + 40000 }) {
    if (!SERIOUS.test(q) || String(draft || "").length < 200) return null;
    // a PART of a document (only the Sub/Ref lines, only the prayer) is not checked for the whole document's shape
    if (part) q = "(ONLY A PART of a document is asked — judge that part only; never ask for the rest of the document)\n" + q;
    const t0 = Date.now(), findings = [], checks = [];
    const code = [["numbers", numbersNotInPapers(draft, papers)], ["asked", missingPoints(q, draft)], ["shape", part ? [] : shapeGaps(q, draft)], ["private", privacy(draft)]];
    for (const [n, f] of code) { checks.push(n); count(n, f.length); findings.push(...f); }
    // brains, in parallel, while time allows (2 at most at once — the free brains' per-minute limits)
    const left = () => deadline - Date.now();
    // (31 Dec, the exam: 4 brain checks + a revise = 5 calls for one request, and the free minute (12 calls) ran out
    // for everyone — the owner: "how much effort does it waste?") ONE board member now does all the jobs in ONE call
    if (left() > 15000) {
      const pick = papers ? JOBS : JOBS.filter(j => j[0] !== "support");
      try {
        const out = await Promise.race([learn.callClaude({ patient: true, search: false, maxTokens: 1400, deadline: Date.now() + Math.max(6000, left() - 9000),
          system: BRAIN.replace(/Do only your own job[^.]*\./, "Do each job below, strictly and briefly.").replace(/Answer JSON only:.*$/, "") + "\n\nYOUR JOBS:\n" + pick.map(([n, j]) => "- \"" + n + "\": " + j.replace(/^Your job: /, "")).join("\n") +
            "\n\nAnswer JSON only: {" + pick.map(([n]) => "\"" + n + "\": [\"one line each, what to change and why\"]").join(", ") + "} — empty lists where nothing is wrong.",
          messages: [{ role: "user", content: "REQUEST:\n" + String(q).slice(0, 2500) + "\n\nPAPERS' FINDINGS:\n" + String(papers || "(none given)").slice(0, 5000) + "\n\nDRAFT:\n" + String(draft).slice(0, 7000) }] }),
          new Promise(r => setTimeout(() => r(null), Math.max(6000, left() - 8000)))]);
        const t = String((out && out.text) || ""); let j = null; try { j = JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1)); } catch (e) { }
        if (!j) console.log("Review board: the brain checks gave no answer (" + t.slice(0, 60).replace(/\s+/g, " ") + ")");
        for (const [n] of pick) { checks.push(n); const f = (j && Array.isArray(j[n]) ? j[n] : []).map(String).filter(x => x.length > 5).slice(0, 4).map(x => `[${n}] ${x}`); count(n, f.length); findings.push(...f); }
      } catch (e) { console.log("Review board: the brain checks failed: " + String(e.message || e).slice(0, 100)); }
    }
    let revised = "";
    if (findings.length && left() > 12000) {
      try {
        const out = await Promise.race([learn.callClaude({ patient: true, search: false, maxTokens: 3500,
          system: "Revise the DRAFT so that every finding of the review board is dealt with. Keep everything in the draft that was right, same language, same shape. Where a finding says something must be verified, keep it but mark it '(verify)'. Never invent facts. Give only the revised text.",
          messages: [{ role: "user", content: "REQUEST:\n" + String(q).slice(0, 2500) + "\n\nREVIEW BOARD FINDINGS:\n" + findings.map((f, i) => (i + 1) + ". " + f).join("\n") + "\n\nDRAFT:\n" + String(draft).slice(0, 8000) }] }),
          new Promise(r => setTimeout(() => r(null), left() - 4000))]);
        revised = String((out && out.text) || "").trim();
        if (revised.length < String(draft).length * 0.5) revised = "";
      } catch (e) { revised = ""; }
    }
    st.runs.unshift({ at: Date.now(), ms: Date.now() - t0, checks, found: findings.length, revised: !!revised }); st.runs = st.runs.slice(0, 200); save();
    console.log("Review board: " + checks.length + " checks, " + findings.length + " finding(s)" + (revised ? ", revised" : "") + " in " + Math.round((Date.now() - t0) / 1000) + " s");
    return { findings, checks, revised };
  }
  const stats = () => ({ runs: st.runs.length, byCheck: st.byCheck, last: st.runs.slice(0, 5) });
  return { review, stats, SERIOUS };
};
