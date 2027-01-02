// 🔍 THE CROSS-CHECK (31 Dec, the owner: "in the court case you checked the survey number, then the documents, then the papers
// I gave — and without being told you found that the 22A list has a different survey number than the one he claims. Habit
// must think like that"). That kind of finding is not luck: it is a METHOD, so Habit does it in code, the same way every time:
//   1. every paper is read on its own and its facts are taken out as they are written (survey numbers with village, extent and
//      whose; people with their role; lists such as the 22A / prohibited list; dates; reference numbers; what is claimed/ordered);
//   2. the CODE then puts all papers side by side and looks for what does not match — a claimed survey number that is not the
//      one in the list, one person tied to different numbers, different extents or villages for the same number, a number only
//      one paper mentions, dates out of order;
//   3. the brain writes its answer with those findings in front of it (it is told they were checked by code).
// The small brains can't be trusted to "notice"; the checking is done for them. Extraction is cached per paper.
const fs = require("fs");
const path = require("path");

module.exports = function makeCrossCheck({ DATA_DIR, learn }) {
  const F = path.join(DATA_DIR, "crosscheck.json");
  let st = { cache: {}, runs: [] };
  try { st = Object.assign(st, JSON.parse(fs.readFileSync(F, "utf8"))); } catch (e) { }
  const save = () => { try { fs.writeFileSync(F + ".tmp", JSON.stringify(st)); fs.renameSync(F + ".tmp", F); } catch (e) { } };

  const EXTRACT = "You read ONE paper (an office or court paper, a land record, a list, a petition). Take out ONLY what is written in it — never guess, never add. " +
    "Answer JSON only: {\"kind\": \"what paper this is\", \"date\": \"its date as written or empty\", \"refs\": [\"reference / case / file numbers\"], " +
    "\"people\": [{\"name\": \"as written\", \"role\": \"petitioner / respondent / owner / claimant / officer / buyer / seller / other\"}], " +
    "\"survey\": [{\"no\": \"survey number with sub-division as written\", \"village\": \"\", \"extent\": \"with its unit, as written\", \"whose\": \"the name tied to it, or empty\", \"what\": \"claimed / owned / in list / sold / ordered / mentioned\"}], " +
    "\"lists\": [{\"name\": \"e.g. 22A prohibited list, assignment register\", \"survey\": [\"numbers in that list\"]}], " +
    "\"claims\": [\"what someone asks for or says, one line each\"], \"orders\": [\"what was ordered or decided, one line each\"]}";

  const norm = s => String(s || "").toLowerCase().replace(/sy\.?\s*no\.?|survey\s*(no\.?|number)|సర్వే\s*(నెం\.?|నంబర్|నెంబర్)?/gi, "").replace(/\s+/g, "").replace(/[–—]/g, "-").replace(/^[^0-9a-z]+|[^0-9a-z/.-]+$/g, "");
  const nname = s => String(s || "").toLowerCase().replace(/\b(sri|smt|shri|kum|late|s\/o|w\/o|d\/o)\b\.?/g, "").replace(/[^\p{L}\p{M}\s]/gu, " ").replace(/\s+/g, " ").trim();
  const extentNum = s => { const m = String(s || "").replace(/,/g, "").match(/(\d+(?:\.\d+)?)/); return m ? Number(m[1]) : null; };

  // without a free brain (all busy) the papers are still read — by rules: survey numbers, their extents, a pattadar/Sri name,
  // and a 22A / prohibited list or a petition's claim from the paper's own words
  function byRules(doc) {
    const t = String(doc.text || "");
    const isClaim = /petition|petitioner|prays|claims?|w\.?p\.?\s*no|\bwrits?\b|పిటిషన్|కోరుతున్న|క్లెయిమ్/i.test(t);
    const isList = !isClaim && /22\s*-?\s*\(?a\)?|prohibited|నిషేధ|prohibitory/i.test(t);   // a petition ABOUT the list is not the list
    const survey = [];
    const RE = /(?:sy\.?\s*no\.?|(?<!o\.?\s*)s\.\s*no\.?|survey\s*(?:no\.?|number)|సర్వే\s*(?:నెం\.?|నంబర్|నెంబర్)?)\s*:?\s*((?:\d+[A-Za-z]?(?:\s*\/\s*[0-9A-Za-z]+)*)(?:\s*(?:,|and|&|మరియు)\s*\d+[A-Za-z]?(?:\s*\/\s*[0-9A-Za-z]+)*)*)/gi;
    let m;
    while ((m = RE.exec(t))) {
      const rest = t.slice(m.index + m[0].length), nextSy = rest.search(/sy\.?\s*no|survey\s*no|సర్వే/i);
      const after = t.slice(m.index, m.index + m[0].length + (nextSy >= 0 ? Math.min(nextSy, 160) : 160));   // only up to the next survey number
      // (2 Jan, the hard paper exam: "Ac.1.20 cents in Sy.No.210/1A" — the extent stood BEFORE the number and was missed, so
      // 1.20 claimed against 0.80 in the adangal was never compared) the 40 letters before the number are read too
      const EXT = /ac\.?\s*\d+(?:\.\d+)?|\d+(?:\.\d+)?\s*(?:acres?|ఎకరాలు|ఎకరం|cents|సెంట్లు|guntas|గుంటలు|sq\.?\s*(?:yds?|yards|ft))/i;
      const ext = (after.match(EXT) || t.slice(Math.max(0, m.index - 40), m.index).match(new RegExp("(" + EXT.source + ")[^.;\\n]{0,20}$", "i")) || [""])[0].replace(/\s+in\s*$/i, "");
      const who = (after.match(/pattadar\s*[:\s-]\s*([A-Z][A-Za-z. ]{2,30}?)(?=[.,;(—]|\s—|$)/) || t.slice(Math.max(0, m.index - 160), m.index).match(/(?:Sri|Smt|Shri)\.?\s+([A-Z][A-Za-z. ]{2,30}?)(?=[,;]| who| is| claims|$)/) || [, ""])[1].trim();
      for (const no of m[1].split(/\s*(?:,|and|&|మరియు)\s*/)) survey.push({ no: no.replace(/\s+/g, ""), village: "", extent: ext, whose: /govern|poramboke|ప్రభుత్వ/i.test(after) ? "Government" : who, what: isList ? "in list" : isClaim ? "claimed" : "mentioned" });
    }
    return { kind: isList ? "22A prohibited list" : isClaim ? "petition / claim" : "record", date: (t.match(/\b\d{1,2}[./-]\d{1,2}[./-]\d{4}\b/) || [""])[0], refs: [], people: [], survey,
      lists: isList ? [{ name: "22A prohibited list", survey: survey.map(x => x.no) }] : [], claims: [], orders: [], byRules: true };
  }
  async function extract(doc) {
    try { return await extractBrain(doc); } catch (e) { return Object.assign({ title: doc.title }, byRules(doc)); }
  }
  async function extractBrain(doc) {
    const key = doc.id ? "k:" + doc.id : "t:" + require("crypto").createHash("sha1").update(String(doc.text).slice(0, 20000)).digest("hex");
    if (st.cache[key]) return Object.assign({ title: doc.title }, st.cache[key]);
    const out = await learn.callClaude({ bulk: true, patient: true, search: false, maxTokens: 1800, system: EXTRACT,
      messages: [{ role: "user", content: "PAPER: " + doc.title + "\n\n" + String(doc.text).slice(0, 14000) }] });
    const t = String((out && out.text) || ""); let j = null;
    try { j = JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1)); } catch (e) { }
    if (!j) throw new Error("couldn't read " + doc.title);
    st.cache[key] = j; const ks = Object.keys(st.cache); if (ks.length > 400) for (const k of ks.slice(0, ks.length - 400)) delete st.cache[k];
    save();
    return Object.assign({ title: doc.title }, j);
  }

  /** The side-by-side comparison, done by code. */
  function compare(papers) {
    const flags = [], rows = [];
    const bySy = new Map();                                   // survey no -> [{paper, village, extent, whose, what}]
    const byPerson = new Map();                               // person -> Set(survey nos) per paper
    const lists = [];
    papers.forEach((p, pi) => {
      for (const s of p.survey || []) {
        const no = norm(s.no); if (!no) continue;
        if (!bySy.has(no)) bySy.set(no, []);
        bySy.get(no).push({ pi, raw: String(s.no).replace(/^\s*(sy\.?\s*no\.?|survey\s*(no\.?|number)|సర్వే\s*(నెం\.?|నంబర్|నెంబర్)?)\s*/i, "").trim(), village: String(s.village || "").trim(), extent: String(s.extent || "").trim(), whose: String(s.whose || "").trim(), what: String(s.what || "").trim() });
        if (s.whose) { const n = nname(s.whose); if (n) { if (!byPerson.has(n)) byPerson.set(n, { raw: s.whose, by: new Map() }); const m = byPerson.get(n).by; if (!m.has(pi)) m.set(pi, new Set()); m.get(pi).add(no); } }
      }
      for (const l of p.lists || []) lists.push({ pi, name: String(l.name || "a list"), nos: (l.survey || []).map(norm).filter(Boolean), raw: l.survey || [] });
    });
    const P = i => "“" + papers[i].title + "”";
    // 1) a claimed / owned number that is not in the list the papers point to (the 22A kind of finding)
    for (const l of lists) {
      for (const [no, uses] of bySy) {
        const claimed = uses.filter(u => u.pi !== l.pi && /claim|own|sold|petition|ask|కోరు|క్లెయిమ్/i.test(u.what + " " + papers[u.pi].kind));
        if (claimed.length && !l.nos.includes(no)) {
          const near = l.nos.filter(x => x.split("/")[0] === no.split("/")[0] || x.replace(/\D/g, "").split("").sort().join("") === no.replace(/\D/g, "").split("").sort().join(""));
          flags.push(`Sy.No ${claimed[0].raw} is claimed in ${P(claimed[0].pi)}, but the ${l.name} in ${P(l.pi)} has ${l.raw.join(", ") || "no such number"}${near.length ? " — a similar number (" + near.join(", ") + ") is there: check whether it is the same land or a different one" : ""}.`);
        }
      }
    }
    // 2) one person tied to different survey numbers in different papers
    for (const [, v] of byPerson) {
      if (v.by.size < 2) continue;
      const sets = [...v.by.entries()];
      const all = new Set(sets.flatMap(([, s]) => [...s]));
      const common = [...all].filter(no => sets.every(([, s]) => s.has(no)));
      if (!common.length) flags.push(`${v.raw} is tied to different survey numbers: ` + sets.map(([pi, s]) => P(pi) + " → " + [...s].join(", ")).join("; ") + ".");
    }
    // 3) the same survey number with a different extent or village
    for (const [no, uses] of bySy) {
      const ex = [...new Set(uses.map(u => extentNum(u.extent)).filter(x => x !== null))];
      if (ex.length > 1) { const fl = `Sy.No ${uses[0].raw}: the extent is not the same in every paper — ` + uses.filter(u => u.extent).map(u => P(u.pi) + " " + u.extent).join("; ") + "."; flags.push(fl);
        // (2 Jan, the hard paper exam: our brain left the 0.80 out) the GP sentence for it, written by code
        const cl = uses.find(u => u.extent && /claim|own|petition|assign|ask|కోరు|క్లెయిమ్/i.test(String(u.what || "") + " " + String(papers[u.pi].kind || "") + " " + String(papers[u.pi].title || ""))), rec = uses.filter(u => u.extent && u !== cl && extentNum(u.extent) !== extentNum(cl && cl.extent));
        if (cl && rec.length) factOf.set(fl, `The petitioner claims ${cl.extent} in Sy.No ${uses[0].raw}, but as per ${rec.map(u => P(u.pi).replace(/[“”]/g, "") + " the extent is " + u.extent).join(" and ")}; the claim is not supported by the record.`); }
      const vi = [...new Set(uses.map(u => u.village.toLowerCase()).filter(Boolean))];
      if (vi.length > 1) flags.push(`Sy.No ${uses[0].raw} is in different villages in different papers: ` + uses.filter(u => u.village).map(u => P(u.pi) + " " + u.village).join("; ") + ".");
      const whose = [...new Set(uses.map(u => nname(u.whose)).filter(Boolean))];
      if (whose.length > 1) flags.push(`Sy.No ${uses[0].raw} is tied to different people: ` + uses.filter(u => u.whose).map(u => P(u.pi) + " " + u.whose).join("; ") + ".");
      rows.push(`Sy.No ${uses[0].raw}: ` + uses.map(u => P(u.pi) + (u.what ? " (" + u.what + ")" : "") + (u.extent ? " " + u.extent : "") + (u.whose ? " · " + u.whose : "")).join(" | "));
    }
    // 4) a number only one paper speaks of (when there are 3+ papers)
    if (papers.length >= 3) for (const [, uses] of bySy) if (new Set(uses.map(u => u.pi)).size === 1 && !lists.some(l => l.pi === uses[0].pi)) flags.push(`Sy.No ${uses[0].raw} appears only in ${P(uses[0].pi)} — no other paper supports it.`);
    // 5) dates
    const now = Date.now();
    for (const p of papers) { const d = Date.parse(String(p.date || "").replace(/(\d{1,2})[./-](\d{1,2})[./-](\d{4})/, "$3-$2-$1")); if (d && d > now + 86400e3) flags.push(`${"“" + p.title + "”"} has a date in the future (${p.date}).`); }
    return { flags: [...new Set(flags)].slice(0, 20), rows: rows.slice(0, 30) };
  }

  // ---- the CHALLENGED PAPER (31 Dec, the exam with Shaik Bibi's case: the petition says the notice is about their houses
  // in Sy.No.349/1, but the notice itself is about a mutton shop in the tank bed of Sy.No.362 — the code compared lists and
  // extents, and missed it). A petition attacks a paper (a notice, an order, proceedings) by its number; when that paper is
  // among their papers, what it REALLY says is set beside what the petition SAYS it says: its land, the person it is
  // addressed to, the land's classification. Also: a petitioner who wrote that they never agreed to the case. Done on the
  // raw text by rules: no brain needed, so it works even when every brain is busy.
  const REF = /\b(?:Rc|R\.C|Roc|Proc|Lr|Ref|File|Endt|D\.Dis|C\.No|O\.A|Notice)\.?\s*No\.?\s*[:.]?\s*([A-Z0-9][A-Z0-9\/\-.()]{2,30}[A-Z0-9)])/gi;
  const SY = /(?:Sy\.?\s*No\.?|(?<!O\.?\s*)S\.\s*No\.?|R\.?S\.?\s*No\.?|survey\s*(?:no\.?|number)|సర్వే\s*(?:నెం\.?|నంబరు|నంబర్|నెంబర్)?)\s*[:.]?\s*(\d{1,4}(?:\s*\/\s*[0-9A-Z]{1,4}){0,3})/gi;
  const normRef = r => String(r).toUpperCase().replace(/[^A-Z0-9\/]/g, "").replace(/\/+$/, "");
  const sysOf = t => [...new Set([...String(t).matchAll(SY)].map(m => m[1].replace(/\s+/g, "")))];
  const PETN = /writ petition|petitioner|affidavit|పిటిషనర్|రిట్ పిటిషన్|అఫిడవిట్/i;
  const WATER = /\b(tank|cheruvu|kunta|vagu|vanka|canal|river|stream|water ?body|lake|poramboke|government land|kancha|gayalu|forest)\b|చెరువు|కుంట|వాగు|వంక|కాలువ|పోరంబోకు|ప్రభుత్వ భూమి|అటవీ/i;
  const NOCONSENT = /never (gave|given|signed)[^.]{0,40}(consent|vakalat|authori)|without (our|my|his|her) (knowledge|consent)|not authori[sz]ed|did not (sign|authori)|names were included|మాకు తెలియకుండా|సంతకం చేయలేదు|అనుమతి ఇవ్వలేదు/i;
  function petitionersOf(t) { const head = String(t).split(/\.{2,}\s*Petitioners|Petitioner\(s\)|…\s*Petitioners/i)[0];
    return [...head.matchAll(/^\s*\d{1,2}[.)]\s*((?:Smt|Sri|Kum|Shri|Mr|Mrs|Ms)\.?\s*[A-Z][A-Za-z. ]{2,40}?|[A-Z][A-Za-z. ]{2,40}?)\s*,\s*(?:W\/o|S\/o|D\/o|H\/o|aged)/gim)].map(m => m[1].replace(/^(Smt|Sri|Kum|Shri|Mr|Mrs|Ms)\.?\s*/i, "").trim()); }
  const short = n => String(n).toLowerCase().replace(/[^a-z ]/g, " ").split(/\s+/).filter(w => w.length > 2);
  // (1 Jan) each finding also has its GP-ready sentence, written by code — a small brain rewording the findings put the
  // tank on the petition's land and dropped "only to Shaik Jani"; code's sentence can't
  const factOf = new Map();
  function challenged(docs) {
    const flags = []; const F = (flag, fact) => { flags.push(flag); if (fact) factOf.set(flag, fact); };
    const doneP = new Set();
    // (2 Jan, a real-case exam: the Tahsildar's para-wise remarks say "the petitioner" too and were taken as a second petition,
    // so the petition itself became "the attacked paper") a petition is a paper that reads like one at its head, and an office
    // letter (OFFICE OF / PROCEEDINGS OF / Lr.No at its head) is never one
    const isPet = d => { const h = String(d.text).slice(0, 1500); return PETN.test(String(d.text).slice(0, 3000)) && !/^\s*(OFFICE OF|PROCEEDINGS OF|GOVERNMENT OF|Lr\.?\s*No|Rc\.?\s*No|ENDORSEMENT|OFFICE NOTE)/i.test(h) && /HIGH COURT|AFFIDAVIT|WRIT PETITION|\.{2,}\s*Petitioner|Petitioner\(s\)|petition(?:er)?s? (?:pray|submit|state)/i.test(h); };
    const petitions = docs.filter(isPet).length ? docs.filter(isPet) : docs.filter(d => PETN.test(d.text.slice(0, 3000)));
    for (const pt of petitions) {
      const claimed = sysOf(pt.text), names = petitionersOf(pt.text);
      for (const m of pt.text.matchAll(REF)) {
        const ref = normRef(m[1]); if (ref.length < 4 || !/\d/.test(ref)) continue;
        // (2 Jan) only a paper the petition ATTACKS: its number stands near "quash / set aside / illegal / impugned / notice …
        // directing" — not one the petitioner relies on (his own conversion order was called "3 years late")
        const around = pt.text.slice(Math.max(0, m.index - 220), m.index + 260);
        if (!/quash|set aside|illegal|arbitrar|impugned|challeng|without (?:notice|hearing|jurisdiction)|notice|eviction|order of|passed an order|cancel|resum|demolish|direct(?:ing|ed) (?:him|her|them|the petitioner)|pray/i.test(around)) continue;
        for (const d of docs) {
          if (d === pt) continue;
          const at = d.text.toUpperCase().replace(/[^A-Z0-9\/\n]/g, "").indexOf(ref); if (at < 0) continue;
          // the challenged paper's own part (a file can hold more than one paper: stop at the next heading)
          const i0 = Math.max(0, d.text.search(new RegExp(m[1].replace(/[.*+?^${}()|[\]\\]/g, "\\$&").slice(0, 8), "i")) - 300);
          let seg = d.text.slice(i0, i0 + 2500); const cut = seg.slice(250).search(/\n\s*(LETTER|FROM\s*:|ORDER|PROCEEDINGS OF|ENDORSEMENT|REPRESENTATION)\b/i); if (cut > 0) seg = seg.slice(0, 250 + cut);
          const its = sysOf(seg);
          // (2 Jan, the paper exam: our brain left out the notice's date) the GP sentences carry the paper's own date
          const dt = (seg.match(/Dated?\s*[:.]?\s*(\d{1,2}[.\/-]\d{1,2}[.\/-](?:19|20)\d\d)/i) || [])[1], refTxt = m[0].trim() + (dt && !m[0].includes(dt) ? " dated " + dt : ""); const kindW = /\bnotice\b/i.test(seg.slice(0, 600)) ? "notice" : "proceedings";
          const tag = "“" + d.title + "” (" + m[0].trim() + ", the paper the petition attacks)";
          if (its.length && claimed.length && !its.some(x => claimed.includes(x)))
            F(`THE ATTACKED PAPER IS ABOUT OTHER LAND: the petition claims Sy.No ${claimed.join(", ")} and says ${m[0].trim()} is against it, but ${tag} itself speaks only of Sy.No ${its.join(", ")} — so the paper is not about the petitioners' claimed land at all. Say this first: no action was taken against the land they claim.`,
              `The impugned ${kindW} ${refTxt} relates only to Sy.No ${its.join(", ")}, whereas the petitioners claim Sy.No ${claimed.join(", ")}. No action has been taken under this notice against the land claimed by the petitioners; the writ petition is based on a wrong connection between the notice and their land.`);
          // (2 Jan, hard cases round 3) the SAME survey number in a DIFFERENT village (a look-alike name: Chintalapalem /
          // Chintalapalli) — the notice is not about the land the petition describes
          { const vil = x => [...new Set([...String(x).matchAll(/\b(?:of|in)\s+([A-Z][a-z]{3,}(?:\s[A-Z][a-z]{3,})?)\s+village/g)].map(v => v[1]))];
            const pv = vil(pt.text), av = vil(seg);
            if (pv.length && av.length && !av.some(v => pv.includes(v)) && !doneP.has("vil|" + ref) && doneP.add("vil|" + ref))
              F(`${tag} is about land in ${av.join(", ")} village${its.length ? " (Sy.No " + its.join(", ") + ")" : ""}, while the petition speaks of ${pv.join(", ")} village — a different village with a similar name: say which village the land really is in, and that the petition mixes them up.`,
                `The impugned ${kindW} ${refTxt} relates to ${its.length ? "Sy.No " + its.join(", ") + " of " : ""}${av.join(", ")} village, whereas the petitioner describes his land as situated in ${pv.join(", ")} village. The petitioner has wrongly described the village; the property covered by the ${kindW} is in ${av.join(", ")} village.`); }
          const to = (seg.match(/\bTo\b\s*[:,]?\s*\n?\s*((?:Sri|Smt|Kum|Shri|M\/s)\.?\s*[A-Z][A-Za-z. ]{2,50})/) || [])[1];
          if (to && names.length > 1) { const tw = short(to); const hit = names.filter(n => short(n).some(w => tw.includes(w)) && short(n).filter(w => tw.includes(w)).length >= Math.min(2, short(n).length));
            const others = names.filter(n => !hit.includes(n));
            if (others.length) F(`${tag} is addressed only to ${to.trim()}; it is not addressed to ${others.join(", ")} — they are not affected by it and have no cause of action on it.`,
              `The impugned ${kindW} ${refTxt} is addressed only to ${to.trim().replace(/[,.]\s*$/, "")}; it is not addressed to ${others.join(", ")}. They are not affected by it and have no cause of action to challenge it.`); }
          // (2 Jan, the HARD paper exams) what the attacked paper really is, against what the petition says it is:
          // a show-cause notice is not an order (the petition is premature); who passed it (a respondent or not); what the
          // paper records about notice and hearing; and how old it is (delay)
          if (!doneP.has(pt.title + "|" + ref + "|" + d.title)) { doneP.add(pt.title + "|" + ref + "|" + d.title);
            const isSC = /show[\s-]*cause|why\s+(?:you\s+)?should\s+not|explanation[^.]{0,40}within|షోకాజ్/i.test(seg) && !/\bit is (?:hereby )?ordered\b|(?<!before (?:any |an )?)orders? (?:is|are) (?:hereby )?passed|hereby evicted|is (?:therefore )?cancelled|are cancelled/i.test(seg);
            if (isSC && /\border\b|quash|set aside/i.test(pt.text)) F(`${tag} is only a SHOW-CAUSE notice — it asks for an explanation and promises a hearing; no order has been passed. The petition calls it an order: say the writ petition is premature.`,
              `The impugned ${m[0].trim()}${dt ? " dated " + dt : ""} is only a show-cause notice calling for an explanation; no final order has been passed. The writ petition is premature and is liable to be dismissed; the petitioners may submit their explanation before the authority.`);
            const by = (seg.match(/PROCEEDINGS OF THE\s+([A-Z][A-Za-z ,.]{3,60}?)(?:,|\n|$)/i) || [])[1];
            const resp = (pt.text.split(/\bAND\b/)[1] || "").split(/Respondents/i)[0] || "";
            if (by && !/tahsildar|mandal revenue/i.test(by) && !new RegExp(by.trim().split(/\s+/).slice(-2).join("\\s+"), "i").test(resp)) F(`${tag} was passed by the ${by.trim()}, who is NOT a respondent in the petition (it blames the Tahsildar): say who passed it and that the proper authority is not made a party.`,
              `The impugned proceedings ${m[0].trim()}${dt ? " dated " + dt : ""} were passed by the ${by.trim()}, not by the Tahsildar; the ${by.trim()} is not arrayed as a respondent.`);
            if (!isSC && /without (?:any )?(?:notice|hearing|giving (?:any )?opportunity|enquiry)/i.test(pt.text) && /after (?:issuing )?notice|notice to both|hearing both|heard both|were heard|was heard|after hearing|after (?:an? )?enquiry|enquiry (?:on|dated|held)|in the presence of/i.test(seg)) { const when = (seg.match(/(?:enquiry|hearing|heard)[^.]{0,40}?(\d{1,2}[.\/-]\d{1,2}[.\/-](?:19|20)\d\d)/i) || [])[1];
              F(`${tag} itself records notice / an enquiry / a hearing${when ? " on " + when : ""}, though the petition says it was done without it: say so.`,
              `Contrary to the petition, the impugned proceedings ${m[0].trim()} record that ${/enquiry|presence/i.test(seg) ? "an enquiry was held" + (when ? " on " + when : "") + " in the presence of the party" : "notice was given and the parties were heard" + (when ? " on " + when : "")} before the order was passed.`); }
            const yr = Number((dt || "").slice(-4)), wpY = Number((pt.text.match(/W\.?\s*P\.?\s*No\.?[^\n]{0,20}?of\s*((?:19|20)\d\d)/i) || [])[1]) || new Date().getFullYear();
            if (yr && wpY - yr >= 3 && !doneP.has("delay|" + pt.title + "|" + ref) && doneP.add("delay|" + pt.title + "|" + ref)) F(`${tag} is of ${dt}: the petition comes ${wpY - yr} years later — say there is delay and laches.`,
              `The impugned proceedings are dated ${dt}; the writ petition is filed about ${wpY - yr} years later, and it is liable to be dismissed on the ground of delay and laches.`);
          }
          // (2 Jan, the paper exam: a "Poramboke (Road)" notice was called "a water body") the classification as the paper
          // writes it (with its bracket: "Poramboke (Road)"), and its KIND said rightly — water body, road, burial ground, hill…
          const cls = seg.match(WATER); if (cls) { const full = (seg.slice(Math.max(0, cls.index - 40), cls.index + 60).match(/[“"']([^”"']{3,50})[”"']/) || [])[1] || cls[0];
            const kind = /tank|cheruvu|kunta|vagu|vanka|canal|river|stream|water|lake|చెరువు|కుంట|వాగు|వంక|కాలువ/i.test(full) ? "a water body and Government land"
              : /road|bata|dari|cart|రోడ్డు|బాట|దారి/i.test(full) ? "a road (communal Government land)" : /burial|smasan|grave|శ్మశాన/i.test(full) ? "a burial ground (communal Government land)"
              : /hill|konda|gutta|కొండ|గుట్ట/i.test(full) ? "a hill (Government land)" : /forest|అటవీ/i.test(full) ? "forest land" : "Government land";
            F(`${tag} says the land in it is “${full}” — ${kind}: say its classification and that it cannot be regularised or claimed.`,
              `As per the impugned ${kindW} ${refTxt}, ${its.length ? "Sy.No " + its.join(", ") : "the land in it"} is classified as “${full}” — ${kind} — which cannot be regularised or claimed by any private person.`); }
        }
      }
    }
    // (2 Jan, a new hard case) the petition rests on a patta / assignment number, but the REGISTER shows that number is of
    // another person or another survey number, or says there is no assignment in the claimed land
    for (const pt of petitions) { const claimed = sysOf(pt.text), names = petitionersOf(pt.text);
      for (const pm of pt.text.matchAll(/(?:D\.?\s*Form\s*)?patta\s*(?:No\.?|number)\s*([\d]+\/\d{2,4})/gi)) { const no = pm[1];
        for (const d of docs) { if (d === pt || !d.text.includes(no)) continue; const seg = d.text.slice(Math.max(0, d.text.indexOf(no) - 80), d.text.indexOf(no) + 260);
          const who = (seg.match(/Assignee\s*[:\-]\s*(?:Sri|Smt|Kum)?\.?\s*([A-Z][A-Za-z. ]{2,40}?)(?=[,;(—]|\s+S\/o|\s+W\/o|$)/i) || [])[1], sys = sysOf(seg.replace(/no assignment in\s*Sy\.?\s*No\.?\s*[\d\/A-Z]+/gi, " ")), none = (d.text.match(/no assignment in\s*Sy\.?\s*No\.?\s*([\d\/A-Z]+)/i) || [])[1];
          const otherMan = who && names.length && !names.some(n => short(n).filter(w => short(who).includes(w)).length >= 2), otherLand = sys.length && claimed.length && !sys.some(x => claimed.includes(x));
          if (otherMan || otherLand || none) F(`“${d.title}” shows patta No.${no} ${who ? "is of " + who.trim() : ""}${sys.length ? " for Sy.No " + sys.join(", ") : ""}${none ? " and that there is NO assignment in Sy.No " + none : ""} — not the petitioner's claimed Sy.No ${claimed.join(", ")}: say the claimed patta does not relate to this land.`,
            `As per ${d.title}, patta No.${no}${who ? " stands in the name of " + who.trim() : ""}${sys.length ? " for Sy.No " + sys.join(", ") : ""}${none ? "; there is no assignment in Sy.No " + none : ""}. It does not relate to Sy.No ${claimed.join(", ")} claimed by the petitioners, and their claim of assignment is not supported by the record.`);
          break; } } }
    // (2 Jan, the HARD paper exam) the affidavit says no other case is pending, but another paper shows a suit on the same
    // survey number — suppression of a material fact; and the land record shows ANOTHER (or a deceased) pattadar
    for (const pt of petitions) { const claimed = sysOf(pt.text); if (!claimed.length) continue;
      for (const d of docs) { if (d === pt) continue; const same = sysOf(d.text).filter(x => claimed.includes(x)); if (!same.length) continue;
        const suit = d.text.match(/\b(O\.?\s*S\.?\s*No\.?\s*\d+\/\d{4}|A\.?\s*S\.?\s*No\.?\s*\d+\/\d{4}|suit\s+No\.?\s*\d+\/\d{4})[^.\n]{0,120}?(pending|filed)/i);
        if (suit && /no (?:other )?(?:proceeding|suit|case|litigation)s?[^.]{0,40}pending|not filed any/i.test(pt.text) && !pt.text.includes(suit[1].replace(/\s+/g, "")) && !pt.text.includes(suit[1]))
          F(`“${d.title}” shows ${suit[1]} ${suit[2]} on Sy.No ${same.join(", ")}, but the affidavit says no other case is pending — suppression of a material fact: say so.`,
            `The petitioner has suppressed that ${suit[1]} is ${suit[2]} in respect of Sy.No ${same.join(", ")} (as per ${d.title}), while stating in the affidavit that no other proceeding is pending. The writ petition is liable to be dismissed for suppression of material facts.`);
        const pd = d.text.match(/Pattadar\s*[:\-]\s*([A-Z][A-Za-z. ]{2,40}?)\s*(\((?:deceased|late|died)\)|—|,|\n)/i);
        if (pd && /pattadar|passbook/i.test(pt.text)) { const names = petitionersOf(pt.text); const nm = pd[1].trim();
          if (names.length && !names.some(n => short(n).filter(w => short(nm).includes(w)).length >= 2)) F(`“${d.title}” shows the pattadar of Sy.No ${same.join(", ")} as ${nm}${/deceased|late|died/i.test(pd[2]) ? " (deceased)" : ""}, not the petitioner who claims to be pattadar: say so.`,
            `As per ${d.title}, the pattadar of Sy.No ${same.join(", ")} is ${nm}${/deceased|late|died/i.test(pd[2]) ? " (deceased)" : ""}, and not the petitioner; the petitioner's claim to be the pattadar is not supported by the revenue record.`); }
      }
    }
    // (2 Jan, the 22-A paper exam) the petition calls it private / bought land, but a Government record on the SAME survey
    // number says it is ASSIGNED land (D.Form patta / DKT, non-alienation): a sale or gift of it is not valid — say so
    const ASSIGNED = /\b(assigned|D\.?\s*Form|DKT|non-alienation|inalienable|లావణి|డీకేటీ|అసైన్)/i;
    // (2 Jan, a new hard case: a petition that ITSELF claims an assignment was told "the register shows assigned land, not
    // private" — wrong) only a petition calling it private / bought land, against a paper that says it IS assigned
    for (const pt of petitions) { const claimed = sysOf(pt.text); if (!claimed.length || !/private|purchased|sale deed|gift deed|own land|absolute owner|పట్టా భూమి|కొన్న/i.test(pt.text) || /assigned|D\.?\s*Form|DKT|assignment/i.test(pt.text)) continue;
      for (const d of docs) { if (d === pt || PETN.test(d.text.slice(0, 1500))) continue; const a2 = d.text.match(ASSIGNED); if (!a2 || /no assignment in/i.test(d.text)) continue;
        const same = sysOf(d.text).filter(x => claimed.includes(x)); if (!same.length) continue;
        const dkt = (d.text.match(/(?:DKT|D\.?\s*Form)[^.\n]{0,40}?No\.?\s*([\d\/]+)/i) || [])[1], non = /non-alienation|inalienable/i.test(d.text);
        F(`“${d.title}” shows Sy.No ${same.join(", ")} is ASSIGNED Government land${dkt ? " (D.Form patta / DKT No." + dkt + ")" : ""}${non ? " with the condition of non-alienation" : ""}, while the petition calls it private land: say this — a sale or gift of it is not valid.`,
          `As per ${d.title.replace(/\s+/g, " ").trim()}, Sy.No ${same.join(", ")} is Government land assigned${dkt ? " under D.Form patta (DKT) No." + dkt : ""}${non ? " with the condition of non-alienation" : ""}. It is not private patta land as claimed; any sale or gift of it is void${/22[\s-]*\(?A\)?/i.test(pt.text + d.text) ? ", and it is rightly placed in the prohibited list under Section 22-A of the Registration Act" : ""}.`); }
    }
    // (2 Jan, hard cases round 2) what the petition's story leaves out, read from the other papers by code: a petitioner
    // who is DEAD (and a petition sworn in his name after that), a dispute already SETTLED (Lok Adalat award, compromise,
    // decree), COMPENSATION already received for land said to be taken for nothing, and an earlier court order already
    // COMPLIED with while the petition says nothing was done. Each is general: any name, any number, any paper.
    const DT1 = /(\d{1,2})[./-](\d{1,2})[./-]((?:19|20)\d\d)/, DTG = new RegExp(DT1.source, "g");
    const toT = x => { const m = String(x).match(DT1); return m ? Date.UTC(+m[3], +m[2] - 1, +m[1]) : 0; };
    const headNames = t => { const n = petitionersOf(t); if (n.length) return n; const m = String(t).slice(0, 1500).match(/(?:Sri|Smt|Kum|Shri)\.?\s*([A-Z][A-Za-z. ]{2,40}?)\s*,\s*(?:S\/o|W\/o|D\/o|H\/o)/); return m ? [m[1].trim()] : []; };
    const sameMan = (a, b) => { const x = short(a), y = short(b); return x.length && x.filter(w => y.includes(w)).length >= Math.min(2, x.length); };
    const near = (t, i, re, back = 80, fwd = 200) => (t.slice(Math.max(0, i - back), i + fwd).match(re) || []);
    // a sentence cut at "Smt." or "Regn.No" is no sentence: the usual short forms keep their full stop while a piece is cut out
    const ABR = /\b(Smt|Sri|Kum|Shri|Dr|Mr|Mrs|Ms|Regn|No|Rc|Sy|Ac|Rs|S\/o|W\/o|D\/o)\./g, cutS = (t, re) => { const m = String(t).replace(ABR, "$1\u00a7").replace(/(\d)\.(?=\d)/g, "$1\u00a7").match(re); return m ? [m[0], ...m.slice(1)].map(x => x == null ? x : x.replace(/\u00a7/g, ".")) : null; };
    for (const pt of petitions) { const names = headNames(pt.text), claimed = sysOf(pt.text); if (!names.length) continue;
      const sworn = [...pt.text.matchAll(DTG)].filter(m => /sworn|affirmed|verified|signed|filed on/i.test(pt.text.slice(Math.max(0, m.index - 40), m.index))).map(m => m[0]);
      const ptExt = (pt.text.match(/Ac\.?\s*(\d+\.\d+)/i) || [])[1];
      for (const d of docs) { if (d === pt) continue; const t = d.text, same = sysOf(t).filter(x => claimed.includes(x));
        // 1. dead petitioner
        for (const m of t.matchAll(/(?:(?:Sri|Smt|Kum|Shri)\.?\s*)?([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,3})[^.\n]{0,60}?\b(?:died|expired|passed away)\b[^.\n]{0,15}?(?:on\s*)?(\d{1,2}[./-]\d{1,2}[./-](?:19|20)\d\d)/g)) {
          const nm = names.find(n => sameMan(n, m[1])); if (!nm || doneP.has("dead|" + nm)) continue; doneP.add("dead|" + nm);
          const dd = m[2], after = sworn.filter(x => toT(x) > toT(dd)), cert = (cutS(t, /death certificate[^.\n]{0,70}/i) || [])[0];
          const heirs = (cutS(t, /survived by\s+([^.\n]{5,160})/i) || [])[1], fight = /dispute (?:between|among) (?:them|the (?:sons|heirs|legal heirs))/i.test(t);
          F(`“${d.title}” says the petitioner ${nm} DIED on ${dd}${cert ? " (" + cert.trim() + ")" : ""}${after.length ? ", but the affidavit in his name is sworn on " + after[0] + " — after his death" : ""}. Say it: the writ petition ${after.length ? "is filed in the name of a dead person and is not maintainable" : "abates unless his legal heirs are brought on record"}${heirs ? "; his legal heirs (" + heirs.trim() + ") are not on record" : ""}${fight ? ", and they dispute the land among themselves" : ""}.`,
            `As per ${d.title}, the petitioner Sri ${nm} died on ${dd}${cert ? " (" + cert.trim().replace(/\s*\(copy enclosed\)/i, "") + ")" : ""}. ${after.length ? "The affidavit in support of the writ petition is shown as sworn by him on " + after[0] + ", after his death; the writ petition filed in the name of a deceased person is not maintainable, and his legal heirs are not on record." : "His legal heirs have not been brought on record, and the writ petition is liable to be dismissed as abated."}${heirs ? " He is survived by " + heirs.trim() + ", who are not parties to the writ petition" + (fight ? " and who have a dispute among themselves over the land" : "") + "." : ""}`); }
        if (!same.length) continue;
        // 2. already settled: a Lok Adalat award, a compromise or a decree on the same land, with a petitioner a party to it
        const st = t.match(/Lok\s*Adalat|compromise (?:decree|memo)|\bdecree\b|judgment/i);
        if (st && !/land acquisition|LA\)/i.test(t.slice(0, 400)) && names.some(n => sameMan(n, t)) && !doneP.has("settled|" + d.title)) { doneP.add("settled|" + d.title);
          const suit = (t.match(/\b(O\.?\s*S\.?\s*No\.?\s*\d+\s*(?:of|\/)\s*\d{4}|A\.?\s*S\.?\s*No\.?\s*\d+\s*(?:of|\/)\s*\d{4})/i) || [])[1], held = (t.match(/(?:held on|dated?)\s*[:.]?\s*(\d{1,2}[./-]\d{1,2}[./-](?:19|20)\d\d)/i) || [])[1];
          let got = ""; for (const m of t.matchAll(/Ac\.?\s*(\d+\.\d+)[^.;\n]{0,50}?\bto\s+(?:the\s+)?(?:plaintiff|defendant|petitioner|respondent)?\s*((?:Sri|Smt)?\.?\s*[A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,3})/g)) if (names.some(n => sameMan(n, m[2]))) { got = m[1]; break; }
          const says = /no dispute|not (?:filed|pending)|no (?:other )?(?:suit|case|proceeding)/i.test(pt.text) ? " — the affidavit says there is no dispute / no other case" : "", inPt = suit && pt.text.replace(/\s+/g, "").includes(suit.replace(/\s+/g, ""));
          if (!inPt) F(`“${d.title}” is a ${/Lok\s*Adalat/i.test(st[0]) ? "Lok Adalat award" : st[0].toLowerCase().trim()}${suit ? " in " + suit : ""}${held ? " of " + held : ""} on Sy.No ${same.join(", ")} with the petitioner a party${got ? ": it gave him only Ac." + got + (ptExt && ptExt !== got ? ", not the Ac." + ptExt + " he claims" : "") : ""}${says}. Say it: the matter is already settled${/Lok\s*Adalat/i.test(st[0]) ? " — a Lok Adalat award is final and binding (no appeal)" : ""}, and it is suppressed.`,
            `The petitioner has suppressed that the dispute over Sy.No ${same.join(", ")} was already settled${/Lok\s*Adalat/i.test(st[0]) ? " before the Lok Adalat" : ""}${suit ? " in " + suit : ""}${held ? " on " + held : ""} (as per ${d.title})${got ? ", under which he was allotted only Ac." + got + (ptExt && ptExt !== got ? " and not Ac." + ptExt + " as now claimed" : "") : ""}. ${/Lok\s*Adalat/i.test(st[0]) ? "The Lok Adalat award is final and binding on the parties and no appeal lies against it; " : ""}the writ petition is liable to be dismissed for suppression of material facts.`); }
        // 3. compensation already received for the land said to be taken for nothing
        const rc = t.match(/(?:received|paid|disbursed|deposited)[^.\n]{0,40}compensation|compensation[^.\n]{0,60}?(?:was |has been )?(?:received|paid|disbursed|deposited)/i);
        if (rc && /without[^.]{0,40}compensation|no compensation|compensation[^.]{0,20}not (?:been )?paid|not (?:been )?paid[^.]{0,20}compensation|single rupee/i.test(pt.text) && !doneP.has("comp|" + pt.title)) { doneP.add("comp|" + pt.title);
          const amt = (t.match(/Rs\.?\s*([\d,]+(?:\.\d+)?)\s*\/?-?/i) || [])[1], aw = (t.match(/Award\s*No\.?\s*(\d+\s*(?:of|\/)\s*\d{4})/i) || [])[1], awd = aw ? (t.match(/Award\s*No[^\n]{0,60}?Dated?\s*[:.]?\s*(\d{1,2}[./-]\d{1,2}[./-](?:19|20)\d\d)/i) || [])[1] : "";
          const on = near(t, rc.index, /\bon\s*(\d{1,2}[./-]\d{1,2}[./-](?:19|20)\d\d)/i, 0, 160)[1] || (t.match(/received[^\n]{0,120}?\bon\s*(\d{1,2}[./-]\d{1,2}[./-](?:19|20)\d\d)/i) || [])[1], chq = (t.match(/cheque\s*No\.?\s*(\d+)/i) || [])[1];
          F(`“${d.title}” shows the land in Sy.No ${same.join(", ")} was acquired${aw ? " under Award No." + aw + (awd ? " dated " + awd : "") : ""} and compensation${amt ? " of Rs." + amt + "/-" : ""} was received${on ? " on " + on : ""}${chq ? " (cheque No." + chq + ")" : ""} — the petition says no compensation was paid: say it is false.`,
            `The land in Sy.No ${same.join(", ")} was acquired${aw ? " under Award No." + aw + (awd ? " dated " + awd : "") : ""} following the due procedure, and the petitioner received the compensation${amt ? " of Rs." + amt + "/-" : ""}${chq ? " by cheque No." + chq : ""}${on ? " on " + on : ""} (as per ${d.title}). His averment that no compensation was paid is false; if he is not satisfied with the amount, his remedy is a reference under the land acquisition law, not a writ petition.`); }
      }
      // 5. the petition rests on a G.O. that another paper says was WITHDRAWN / cancelled / superseded
      for (const g of pt.text.matchAll(/G\.?\s*O\.?\s*(Ms|Rt|P)\.?\s*No\.?\s*(\d+)/gi)) { const no = g[2], kind = g[1]; if (doneP.has("go|" + no)) continue;
        for (const d of docs) { if (d === pt) continue; const t = d.text, re = new RegExp("G\\.?\\s*O\\.?\\s*" + kind + "\\.?\\s*No\\.?\\s*" + no + "(?!\\d)", "i"), at = t.search(re); if (at < 0) continue;
          const w = t.match(/\b(withdr[ae]wn?|withdraw|cancell?ed|rescinded|superseded|revoked)\b/i); if (!w) continue; doneP.add("go|" + no);
          const own = t.match(/G\.?\s*O\.?\s*(?:Ms|Rt|P)\.?\s*No\.?\s*(\d+)[^\n]{0,60}?Dated?\s*[:.]?\s*(\d{1,2}[./-]\d{1,2}[./-](?:19|20)\d\d)/i), newNo = own && own[1] !== no ? own[1] : "", newD = newNo ? own[2] : "";
          const ptD = (pt.text.match(new RegExp("(?:applied|application)[^.\\n]{0,30}?(?:on|dated)\\s*(\\d{1,2}[./-]\\d{1,2}[./-](?:19|20)\\d\\d)", "i")) || [])[1], late = ptD && newD && toT(ptD) > toT(newD);
          F(`The petition relies on G.O.${kind}.No.${no}, but “${d.title}” shows it was ${w[1].toUpperCase()}${newNo ? " by G.O." + kind + ".No." + newNo + (newD ? " dated " + newD : "") : ""}${late ? " — before the petitioner's application of " + ptD : ""}: say no right arises under a withdrawn G.O.`,
            `The petitioner relies on G.O.${kind}.No.${no}; the said G.O. was ${w[1].toLowerCase()}${newNo ? " by G.O." + kind + ".No." + newNo + (newD ? " dated " + newD : "") : ""} (as per ${d.title})${late ? ", much before his application dated " + ptD : ""}. No right accrues to the petitioner under a G.O. that is no longer in force.`); } }
      // 6. the 22-A prohibition is OLDER than the petitioner's sale deed, while the petition says the land was put in the list later
      if (/22[\s-]*\(?A\)?/i.test(pt.text) && /later|after (?:his|the|my) purchase|subsequently|without (?:any )?notice|free from (?:all )?encumbrance/i.test(pt.text)) {
        const sd = pt.text.match(/(?:sale deed|Doc(?:ument)?\.?\s*No\.?)[^.\n]{0,60}?dated\s*(\d{1,2}[./-]\d{1,2}[./-](?:19|20)\d\d)/i);
        if (sd) for (const d of docs) { if (d === pt || doneP.has("22a-date|" + pt.title)) continue; const t = d.text; if (!/22[\s-]*\(?A\)?|prohibited (?:properties|list)/i.test(t)) continue;
          const nd = t.match(/(?:notified|published|included|placed)[^.\n]{0,40}?(?:on|dated)\s*(\d{1,2}[./-]\d{1,2}[./-](?:19|20)\d\d)/i); if (!nd || !(toT(nd[1]) < toT(sd[1]))) continue;
          const sameL = sysOf(t).filter(x => claimed.includes(x)); if (claimed.length && !sameL.length) continue; doneP.add("22a-date|" + pt.title);
          const yrs = ((toT(sd[1]) - toT(nd[1])) / (365.25 * 864e5)).toFixed(1);
          F(`“${d.title}” shows the land${sameL.length ? " (Sy.No " + sameL.join(", ") + ")" : ""} was put in the 22-A prohibited list on ${nd[1]} — ${yrs} years BEFORE the petitioner's sale deed dated ${sd[1]}. The petition says it was listed after his purchase: say it is false; the sale itself was made against the prohibition.`,
            `The land${sameL.length ? " in Sy.No " + sameL.join(", ") : ""} was notified in the prohibited list under Section 22-A of the Registration Act on ${nd[1]} (as per ${d.title}), i.e. about ${yrs} years before the sale deed dated ${sd[1]} relied on by the petitioner. His averment that the land was included in the list after his purchase is false; the sale was registered in violation of the prohibition and confers no valid title.`); } }
      // 4. an earlier court order already complied with, while the petition says nothing was done
      for (const w of pt.text.matchAll(/W\.?\s*P\.?\s*(?:No\.?)?\s*(\d+)\s*(?:of|\/)\s*(\d{4})/gi)) { const no = w[1] + "/" + w[2];
        if (!/not (?:done|taken|considered|complied|passed)|no action|nothing so far|not (?:yet )?(?:been )?(?:obeyed|implemented)/i.test(pt.text)) break;
        for (const d of docs) { if (d === pt || doneP.has("comply|" + no)) continue; const t = d.text, at = t.search(new RegExp("W\\.?\\s*P\\.?\\s*(?:No\\.?)?\\s*" + w[1] + "\\s*(?:of|\\/)\\s*" + w[2], "i")); if (at < 0) continue;
          if (!/in obedience|in compliance|pursuant to the (?:orders|directions)|as directed by the Hon|complied/i.test(t)) continue; doneP.add("comply|" + no);
          const ref = (t.match(REF) || [])[0], dd = (t.match(/Dated?\s*[:.]?\s*(\d{1,2}[./-]\d{1,2}[./-](?:19|20)\d\d)/i) || [])[1], heard = (t.match(/hearing (?:him|her|them|the petitioners?)[^.\n]{0,20}?on\s*(\d{1,2}[./-]\d{1,2}[./-](?:19|20)\d\d)/i) || [])[1], served = (t.match(/served[^.\n]{0,40}?on\s*(\d{1,2}[./-]\d{1,2}[./-](?:19|20)\d\d)/i) || [])[1];
          const res = /rejected/i.test(t) ? "rejected" : /accepted|allowed|granted/i.test(t) ? "accepted" : "disposed of";
          F(`“${d.title}”${ref ? " (" + ref.trim() + (dd ? " dated " + dd : "") + ")" : ""} shows the order in W.P.No.${no} was already COMPLIED with: the representation was considered${heard ? " after hearing him on " + heard : ""} and ${res}${served ? "; served on him on " + served : ""}. The petition says nothing was done — say it is false and suppressed.`,
            `In obedience to the orders in W.P.No.${no}, the representation of the petitioner was considered${heard ? " after hearing him on " + heard : ""} and ${res} by ${ref ? ref.trim() : "the endorsement"}${dd ? " dated " + dd : ""}${served ? ", which was served on him on " + served : ""}. The order of the Hon'ble Court has been complied with; the petitioner's averment that nothing was done is false, and he has suppressed this endorsement.`); } }
    }
    // 7-11 (2 Jan, real A.P. High Court patterns — a repealed Act's notice later corrected, the encroachment on poramboke
    // NEXT to the patta land, an explanation still under examination, an assignment reported suspicious with another man in
    // possession and a confirmation awaited): the office's OWN papers answer the petition; each such sentence becomes a point.
    // The sentence is found on a copy where "Sy." / "Rc." / "18.08" keep their dots hidden, so it is never cut at them.
    const hide = t => String(t).replace(ABR, "$1\u00a7").replace(/(\d)\.(?=\d)/g, "$1\u00a7").replace(/\b([A-Z])\.(?=\s?[A-Z(])/g, "$1\u00a7");   // "A.P." / "O.S.No" too
    const sentAt = (t, re) => { const p = hide(t), m = re.exec(t); if (!m) return ""; let a = m.index; while (a > 0 && !/[.\n]/.test(p[a - 1])) a--; let b = m.index + m[0].length; while (b < p.length && !/[.\n]/.test(p[b])) b++; return t.slice(a, b + 1).replace(/\s+/g, " ").replace(/^\s*\d+\.\s*/, "").trim(); };
    const D8 = "(\\d{1,2}[./-]\\d{1,2}[./-](?:19|20)\\d\\d)";
    for (const pt of petitions) { const claimed = sysOf(pt.text), names = headNames(pt.text);
      for (const d of docs) { if (d === pt || isPet(d)) continue; const t = String(d.text || ""), tag = "“" + d.title + "”";
        // 7. a corrected / revised notice already issued, while the petition attacks the first one
        if (/notice|order|proceedings/i.test(pt.text)) { const re = new RegExp("(?:revised|fresh|corrected|rectified|amended|modified)\\s+(?:notice|order|proceedings)[^.\\n]{0,160}?(?:served|issued|passed|sent|dated|on)\\s*(?:on\\s*)?" + D8, "i"), m = t.match(re);
          if (m && !doneP.has("rev|" + d.title)) { doneP.add("rev|" + d.title); const inad = sentAt(t, /inadvertent|by mistake|clerical|typographical|wrongly (?:mentioned|quoted|cited)/i), s7 = sentAt(t, re);
            F(`${tag}: ${inad && inad !== s7 ? inad + " " : ""}${s7} — concede the first mistake frankly as inadvertent and say it is already cured: the revised notice of ${m[1]} holds the field, so the challenge to the first notice does not survive.`,
              `${inad && inad !== s7 ? inad + " " : ""}${s7} Hence the defect, if any, in the earlier notice stands cured by the revised notice dated ${m[1]}.`); } }
        // 8. the land proceeded against is a DIFFERENT survey number (poramboke next to his patta), his patta land untouched
        { const un = sentAt(t, /(?:patta|own|petitioner'?s?)\s+land[^.\n]{0,60}?(?:is|was)\s+not\s+(?:touched|affected|disturbed|included|involved|proceeded against)/i);
          const other = sysOf(t).filter(x => !claimed.includes(x)), PW = "poramboke|Government land|tank bed|\\bdrain\\b|canal|vagu|Dhari|kunta";
          // the sentence that names the OTHER survey number with its classification first, else any poramboke sentence
          const pm = (other.length && sentAt(t, new RegExp("Sy\\.?\\s*No\\.?\\s*" + other[0].replace(/[.*+?^${}()|[\]\\/]/g, "\\$&") + "\\b[^.\\n]{0,160}?(?:" + PW + ")", "i"))) || sentAt(t, new RegExp(PW, "i"));
          if ((un || (claimed.length && other.length && pm && /encroach|occupied|compound wall|construct/i.test(pm))) && !doneP.has("oth|" + d.title) && !flags.some(f => /ABOUT OTHER LAND/.test(f))) { doneP.add("oth|" + d.title);
            F(`${tag}: ${[pm, un].filter(Boolean).join(" ")} — the action is about ${other.length ? "Sy.No " + other.join(", ") : "other land"}, NOT the petitioner's land${claimed.length ? " in Sy.No " + claimed.join(", ") : ""}: say so first, with the classification.`,
              `${[pm, un].filter(Boolean).join(" ")} The action is confined to the Government land${other.length ? " in Sy.No " + other.join(", ") : ""} and the petitioner's land${claimed.length ? " in Sy.No " + claimed.join(", ") : ""} is not proceeded against.`); } }
        // 9. his explanation / representation is still under examination: it will be considered and an order passed after a hearing
        { const re = new RegExp("(?:explanation|representation|objections?|reply|application|Mee-?Seva application)[^.\\n]{0,80}?" + D8 + "[^.\\n]{0,160}?(?:under (?:examination|consideration|process|enquiry)|no (?:final )?order|not yet (?:been )?(?:considered|disposed|decided|passed)|pending)", "i"), m = t.match(re);
          if (m && !doneP.has("expl|" + d.title)) { doneP.add("expl|" + d.title);
            F(`${tag}: ${sentAt(t, re)} — tell the Court it will be considered and a speaking order passed after hearing the petitioner, within a time the Court may fix (the usual direction), and that no coercive step is taken meanwhile if that is the office's stand.`,
              `${sentAt(t, re)} The respondents will consider it on merits and pass a speaking order after giving the petitioner an opportunity of hearing.`); } }
        // 10. someone else is in possession / the petitioner is not in possession
        { const pos = sentAt(t, /(?:found|is|are|was)\s+in\s+(?:the\s+)?(?:actual\s+|physical\s+)?possession\s+of\s+(?:Sri|Smt|Kum|Shri)\.?\s*[A-Z][A-Za-z]+(?:\s[A-Z][A-Za-z]+)?|petitioner\s+is\s+not\s+in\s+possession/i);
          const who = (pos.match(/possession\s+of\s+(?:Sri|Smt|Kum|Shri)\.?\s*([A-Z][A-Za-z]+(?:\s[A-Z][A-Za-z]+)?)/i) || [])[1];
          if (pos && (!who || !names.some(n => sameMan(n, who))) && !doneP.has("pos|" + d.title)) { doneP.add("pos|" + d.title);
            F(`${tag}: ${pos} — the petitioner is not in possession${who ? " (" + who + " is)" : ""}: state it, with the date of the local enquiry.`, pos); } }
        // 11. the grant itself is doubted (suspicious, file not traceable, special enquiry) or a confirmation is still awaited
        { const sus = sentAt(t, /suspicious|not traceable|fabricated|bogus|forged|special (?:enquiry )?team|doubtful genuineness/i), aw = sentAt(t, /(?:confirmation|verification|report|certificate|status)[^.\n]{0,120}?(?:is|are|still)?\s*(?:awaited|pending|not yet received)|awaited/i);
          if ((sus || aw) && !doneP.has("sus|" + d.title)) { doneP.add("sus|" + d.title);
            F(`${tag}: ${[sus, aw].filter(Boolean).join(" ")} — say the claim cannot be accepted until this enquiry / confirmation is complete; the application will then be decided by a speaking order after hearing the petitioner.`,
              `${[sus, aw].filter(Boolean).join(" ")} The matter will be decided on completion of the enquiry, by a speaking order after hearing the petitioner.`); } }
        // 12. an appeal the law gives was not filed: the writ is not the first remedy (e.g. Section 5(5) of the 1971 ROR Act, 60 days)
        { const ap = sentAt(t, /(?:not|never)\s+(?:filed|preferred|availed)[^.\n]{0,40}?(?:an?\s+)?(?:appeal|revision)[^.\n]{0,160}|(?:appeal|revision)[^.\n]{0,80}?(?:lies|is available|provided)[^.\n]{0,120}/i);
          if (ap && !/\bno (?:appeal|revision)|not appealable|final and binding/i.test(ap) && !doneP.has("alt|" + d.title)) { doneP.add("alt|" + d.title);
            F(`${tag}: ${ap} — raise the ALTERNATIVE REMEDY first: the writ is not maintainable while the statutory appeal/revision is available; the petitioner may be relegated to it.`,
              `${ap} The petitioner has an effective alternative remedy and the writ petition is not maintainable.`); } }
        // 13. the petition says a pending civil suit bars the revenue action, the office says the suit is only for an injunction /
        // no interim order — a pending suit does not by itself bar mutation (A.P. High Court, W.A. 536/2025, Aug 2026); the result
        // of the suit governs in the end
        if (/suit|O\.?\s*S\.?\s*No/i.test(pt.text) && /pending/i.test(pt.text)) { const cs = sentAt(t, /(?:bare|permanent|mere)\s+injunction|not (?:a suit )?for declaration|no (?:interim|interlocutory|stay) order|no order (?:restraining|of stay)/i), sub = sentAt(t, /subject to (?:the )?(?:result|outcome|final decision)/i);
          if ((cs || sub) && !doneP.has("suit|" + d.title)) { doneP.add("suit|" + d.title);
            F(`${tag}: ${[cs, sub].filter(Boolean).join(" ")} — answer the 'suit pending' ground: mere pendency of a civil suit does not bar the revenue authorities' statutory mutation powers when no court has restrained them; the entry stays subject to the civil court's decree.`,
              `${[cs, sub].filter(Boolean).join(" ")} Mere pendency of the civil suit does not bar the mutation proceedings, and the entry will abide by the result of the suit.`); } }
      } }
    for (const d of docs) { const n = d.text.match(NOCONSENT); if (n) { const fm = [...d.text.slice(Math.max(0, n.index - 600), n.index).matchAll(/(?:^|\n)\s*From\s*:?\s*([^\n]{4,90})/gi)].pop(), from = fm ? fm[1] : "";
      const dt = (d.text.slice(Math.max(0, n.index - 700), n.index).match(/dt\.?\s*(\d{1,2}[./-]\d{1,2}[./-]\d{2,4})/i) || [])[1];
      F(`In “${d.title}”${from ? " " + from.trim() : " some petitioners"} wrote: “${d.text.slice(n.index, n.index + 110).replace(/\s+/g, " ").trim()}…” — they did not authorise the case: point it out (the petition is not maintainable for them; ask the GP to bring it to the Court's notice).`,
        `${from ? from.trim().replace(/,\s*[A-Z][a-z]+\s*$/, "") : "Some of the petitioners"} have informed the Tahsildar in writing${dt ? " (letter dated " + dt + ")" : ""} that they never gave consent or signed any vakalat to file this writ petition; the writ petition is not maintainable as far as they are concerned, and this may be brought to the notice of the Hon'ble Court.`); } }
    return [...new Set(flags)];
  }

  /** Reads the papers, compares them and gives the findings as text for the brain (and the numbers for the monitor). */
  // 📅👪 (1 Jan, blueprint skill 4 "dates and people's relations") the SAME reference number with a different date in two
  // papers, and the SAME person written with a different father/husband (S/o, W/o, D/o) — both said by code
  const DATE = "(\\d{1,2}[./-]\\d{1,2}[./-](?:\\d{4}|\\d{2}))";
  const normD = d => { const m = String(d).match(/(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})/); if (!m) return ""; const y = m[3].length === 2 ? "20" + m[3] : m[3]; return [m[1].padStart(2, "0"), m[2].padStart(2, "0"), y].join("."); };
  function datesAndRelations(docs) {
    const flags = [], refDates = new Map(), rel = new Map();
    for (const d of docs) {
      const t = String(d.text || "");
      for (const m of t.matchAll(REF)) {
        const ref = normRef(m[1]); if (ref.length < 4 || !/\d/.test(ref)) continue;
        const near = t.slice(m.index, m.index + 160).match(new RegExp("(?:dt\\.?|dated|date\\s*:?)\\s*" + DATE, "i")) || t.slice(m.index, m.index + 120).match(new RegExp(DATE));
        if (!near) continue; const dd = normD(near[1]); if (!dd) continue;
        const l = refDates.get(ref) || []; if (!l.some(x => x.dd === dd && x.title === d.title)) l.push({ dd, title: d.title, as: m[0].trim() }); refDates.set(ref, l);
      }
      for (const m of t.matchAll(/((?:Smt|Sri|Kum|Shri)\.?\s*)?([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,3})\s*,\s*(S\/o|W\/o|D\/o|H\/o)\.?\s*((?:Late\s+)?[A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,3})/g)) {
        // (2 Jan, the hard paper exam: "To\nSri Gorle Apparao" was read as the person "To Sri Gorle Apparao", so his father's
        // different name in the notice was never compared) words before the name — To, From, Sri, Smt — are taken off
        const who = m[2].trim().replace(/^(?:(?:To|From|Sri|Smt|Kum|Shri|Mr|Mrs|Ms|Dr)\.?\s+)+/, ""), k = who.toLowerCase(), r = (m[3] + " " + m[4]).replace(/\s+/g, " ").trim();
        if (who.split(/\s+/).length < 2) continue;
        const l = rel.get(k) || []; if (!l.some(x => x.r.toLowerCase() === r.toLowerCase())) l.push({ who, r, title: d.title }); rel.set(k, l);
      }
    }
    // (2 Jan, the hard paper exam: our brain left out "Ramulu") both kinds also get their GP sentence, written by code
    for (const [ref, l] of refDates) { const ds = [...new Set(l.map(x => x.dd))]; if (ds.length > 1) { const fl = `THE SAME PAPER WITH DIFFERENT DATES: ${l[0].as} is dated ${l.map(x => x.dd + " in “" + x.title + "”").join(" but ")} — check which date is right before writing it.`; flags.push(fl);
      factOf.set(fl, `${l[0].as} is dated ${l.map(x => x.dd + " in " + x.title).join(", whereas it is dated ")}; the date given in the petition is not correct.`); } }
    for (const [, l] of rel) if (l.length > 1 && new Set(l.map(x => x.title)).size > 1) { const fl = `THE SAME PERSON, A DIFFERENT RELATION: ${l[0].who} is written ${l.map(x => "“" + x.r + "” in “" + x.title + "”").join(" but ")} — is it the same person? Check before relying on it.`; flags.push(fl);
      factOf.set(fl, `${l[0].who} is described as ${l.map(x => x.r + " in " + x.title).join(" but as ")}; the identity of the person is to be verified.`); }
    return flags;
  }
  async function run(docs, why = "") {
    const t0 = Date.now();
    const papers = [];
    const res = await Promise.allSettled(docs.slice(0, 8).map(d => extract(d)));
    res.forEach(r => { if (r.status === "fulfilled") papers.push(r.value); });
    if (papers.length < 1) return null;
    const c = compare(papers);
    try { c.flags = challenged(docs.slice(0, 8).filter(d => d && d.text)).concat(c.flags); } catch (e) { console.error("Cross-check (attacked paper):", e.message); }
    try { c.flags = c.flags.concat(datesAndRelations(docs.slice(0, 8).filter(d => d && d.text))); } catch (e) { console.error("Cross-check (dates, relations):", e.message); }
    const text = "CROSS-CHECK OF THEIR PAPERS (done by code, side by side — these findings are exact; say them first, plainly, even if they did not ask):\n" +
      (c.flags.length ? c.flags.map((f, i) => (i + 1) + ". " + f).join("\n") : "No mismatch found between the papers in survey numbers, people, extents or lists.") +
      "\n\nTHE SURVEY NUMBERS IN EACH PAPER:\n" + (c.rows.join("\n") || "(none found)") +
      "\n\nPapers read: " + papers.map(p => "“" + p.title + "” (" + (p.kind || "?") + (p.date ? ", " + p.date : "") + ")").join("; ") +
      keyLines(docs.slice(0, 8).filter(d => d && d.text));
    st.runs.unshift({ at: Date.now(), why: String(why).slice(0, 80), papers: papers.length, flags: c.flags.length, ms: Date.now() - t0 }); st.runs = st.runs.slice(0, 100); save();
    console.log("Cross-check: " + papers.length + " paper(s), " + c.flags.length + " finding(s) in " + Math.round((Date.now() - t0) / 1000) + " s");
    return { text, flags: c.flags, facts: c.flags.map(f => factOf.get(f)).filter(Boolean), rows: c.rows, papers: papers.length };
  }

  // ---- the test that proves the method (a made-up case with a planted mismatch, like the 22A one) ----
  const TEST = [
    { title: "Writ petition (test)", text: "IN THE HIGH COURT. W.P.No. 1234 of 2026. Sri K. Ramana, petitioner, claims that he is the owner of land in Sy.No. 45/2, extent Ac.2.00, of Chinnapuram village, and prays that the land be removed from the prohibited list under Section 22A." },
    { title: "22A prohibited list (test)", text: "Prohibited properties list under Section 22A of the Registration Act, Chinnapuram village: Sy.No. 54/2 extent Ac.2.00 (Government land), Sy.No. 101 extent Ac.5.10." },
    { title: "Adangal extract (test)", text: "Adangal 1-B, Chinnapuram village. Sy.No. 45/2, extent Ac.1.50, pattadar K. Ramana. Sy.No. 54/2, Ac.2.00, Government (poramboke)." }];
  async function selfTest() {
    const r = await run(TEST, "self-test");
    const ok = r && r.flags.some(f => /45\/2/.test(f) && /54\/2|22A/i.test(f)) && r.flags.some(f => /extent/i.test(f));
    return { ok: !!ok, flags: r ? r.flags : [], note: ok ? "found the planted 22A mismatch and the extent difference" : "MISSED the planted mismatch" };
  }
  const stats = () => ({ runs: st.runs.length, last: st.runs.slice(0, 5) });
  // (2 Jan, the PGRS paper exam: the reply said only "objections/pending issues have been raised" — it left out WHO objected,
  // the date, the pending suit O.S.No.214/2025 and the hearing on 25.09.2025, all written in the office note) every sentence
  // of their papers that carries a reference number or a date is handed over word for word, so a reply gives the real reason
  function keyLines(docs) {
    // (2 Jan, the RDO report exam: "cultivation … up to 2022-23" and "FMB sketch — NOT yet received" were left out) a crop
    // year (2022-23) and a line saying what is still pending / not received count too
    const out = [], REFD = /\b(?:(?:Rc|O\.?S|W\.?P|C\.?C|Doc|Application|Token|G\.?O|Ms|Crl|File|Case|Sy|Proc)\.?\s*No\.?|MUT\/|PGRS\/)|\b\d{1,2}[.\/-]\d{1,2}[.\/-](?:19|20)\d\d\b|\b(?:19|20)\d\d-\d\d\b|\bnot yet (?:received|done|sent)|\bawaited\b|\bpending\b|\bSection\s*\d|\bRs\.?\s*\d|^\s*Item\s*\d/i;
    for (const d of docs) for (const sn of String(d.text).replace(/\s+/g, " ").split(/(?<=[.!?])(?<!\b(?:No|Sy|Rc|Sri|Smt|Dr|Ac|Doc|Ms|Mr|Mrs|vs|Dt|dt|Kum|Sh)\.)\s+(?=[A-Z(])/)) { const t = sn.trim(); if (t.length > 25 && t.length < 400 && REFD.test(t)) out.push("• “" + String(d.title).slice(0, 50) + "”: " + t); if (out.length >= 16) break; }
    return out.length ? "\n\nWHAT THEIR PAPERS SAY, WORD FOR WORD (the sentences with a number or a date — use the ones that answer the request, with who, when and why; never a vague \"under process\" when the reason is here):\n" + out.join("\n") : "";
  }
  return { run, compare, challenged, selfTest, stats, keyLines };
};
