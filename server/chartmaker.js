// 📊 Where charts are asked for (20 Dec): the pet's talk, and the letter / office page. charts.js reads the numbers and draws;
// here it is worked out WHICH numbers are meant: in the message, in the file made just before, in the paper attached, or in
// the talk. Numbers nobody gave are never drawn: the person is asked for them.
const C = require("./charts.js"), fileWish = require("./filewish.js");
const count = t => (String(t || "").match(/\d[\d,.]*/g) || []).length;
const PICTURE = /ఫోటో|బొమ్మ|ఇమేజ్|పిక్చర్|\b(?:photo|picture|image|png|jpe?g)\b/iu;
const NAMES = { png: ["ఫోటోగా", "as a picture"], xlsx: ["Excel ఫైల్‌గా", "as an Excel file"], docx: ["Word ఫైల్‌గా", "as a Word file"], pdf: ["PDF గా", "as a PDF"], pptx: ["PowerPoint గా", "as PowerPoint"] };
const NEED = { te: "ఏ అంకెలతో చార్ట్ చేయాలో చెప్పండి. ఉదాహరణకు: \"అద్దె 5000, కూరగాయలు 3200, కరెంట్ 1450\". Excel ఫైల్ నుంచి కావాలంటే పని పేజీలో (Office letters) ఆ ఫైల్‌ని 📎 తో జత చేసి \"దీనికి చార్ట్ చెయ్యి\" అనండి.",
  en: "Tell me which numbers the chart should show. For example: \"rent 5000, vegetables 3200, power 1450\". For an Excel file, attach it with 📎 on the Work page (Office letters) and say \"make a chart of this\"." };
const ASKED = /ఏ అంకెలతో చార్ట్|which numbers the chart should show/i;

/** The best table in a text: the one that gives a chart (with the column they named first, then the longest). */
function tableIn(text, w) {
  const ok = C.grids(text).map(grid => ({ grid, k: C.plan(grid, { ask: w.said, type: w.type }) })).filter(x => x.k.length && x.k[0].labels.length > 1);
  return ok.sort((a, b) => b.grid.length - a.grid.length)[0] || null;
}
const biggest = (c, te) => { if (c.series.length !== 1 || c.type === "line") return ""; const v = c.series[0].values; let i = 0; v.forEach((x, k) => { if (x != null && (v[i] == null || x > v[i])) i = k; }); return te ? ` అన్నిటికంటే పెద్దది: ${c.labels[i]} (${C.say(v[i], c.unit)}).` : ` The largest: ${c.labels[i]} (${C.say(v[i], c.unit)}).`; };
function told(content, title, format, te) {
  const k = C.all(content), c = k[0]; if (!c) return "";
  return te ? `ఇదిగో మీ ${C.nameOf(c.type, true)}${title ? ": " + title : ""}. ${NAMES[format][0]} Downloads లో Habit AI ఫోల్డర్‌లో ఉంటుంది.${biggest(c, te)}${c.note ? ` (${c.note}.)` : ""} వేరే రకం కావాలంటే "${c.type === "pie" ? "బార్" : "పై"} చార్ట్ చెయ్యి" అనండి; "దీన్ని ${format === "xlsx" ? "PDF" : "Excel"} చెయ్యి" అన్నా ఇస్తాను.`
    : `Here is your ${C.nameOf(c.type, false)}${title ? ": " + title : ""}, ${NAMES[format][1]}. It is in Downloads, in the Habit AI folder.${biggest(c, te)}${c.note ? ` (${c.note}.)` : ""} Say "make it a ${c.type === "pie" ? "bar" : "pie"} chart" for another kind, or "make it ${format === "xlsx" ? "a PDF" : "an Excel"}".`;
}

/** The pet. o: { q, messages, te, last: { title, content } | null, call, model, canCall, deadline } → { reply, file: { format, title, content } } | null (not about a chart) */
async function pet(o) {
  const q = String(o.q || ""), te = !!o.te, msgs = o.messages || [], text = m => m && typeof m.content === "string" ? m.content : "", before = msgs.slice(0, -1), prev = before[before.length - 1];
  const asked = !!prev && prev.role !== "user" && ASKED.test(text(prev)) && count(q) > 1, here = !!o.last && C.has(o.last.content);
  let w = C.wish(q); const change = here && (C.retype(q) || (PICTURE.test(q) && q.length < 50 && !fileWish.format(q) && /^(?:ఇది|దీన్ని|అది|దాన్ని|this|it|that|ee|ఈ|make|give|send|dini|dinni)/iu.test(C.bare(q).trim()) ? { only: true, said: "" } : null));
  if (!w && !change && !asked) return null;
  if (!w) w = change || Object.assign({ only: false }, C.wish(text(before[before.length - 2])) || {}, { said: text(before[before.length - 2]) });
  const want = fileWish.format(q), many = count(q) > 1, out = (content, title, own) => { const format = want || own || "png", r = told(content, title, format, te); return r ? { reply: r, file: { format, title: title || (te ? "చార్ట్" : "Chart"), content } } : null; };
  // 1) the numbers are in what they just said
  if (many && !w.remove) {
    const t = tableIn(q, w); if (t) { const title = C.subject(q.split("\n").find(l => C.wish(l)) || "").slice(0, 80), b = C.book(t.grid, { title, ask: w.said, type: w.type, colour: w.colour }); return out(b, b.sheets[0].title); }
    const v = C.words(q), got = g => { const b = C.book(g.grid, { title: g.title, ask: "", type: w.type, colour: w.colour, unit: g.unit }); return C.all(b).length ? out(b, g.title) : null; };
    if (v && v.sure) { const r = got(v); if (r) return r; }
    if (want === "pptx" && !w.only) return null;                       // (slides about a subject: the slides' own brain, which may put charts in)
    if (o.canCall) try { const a = await C.ask({ call: o.call, text: (asked ? text(before[before.length - 2]) + "\n" : "") + q, type: w.type, colour: w.colour, model: o.model, deadline: o.deadline }); const r = a && got(a); if (r) return r; } catch (e) { console.error("Chart: no brain to read the numbers (" + String(e.message || e).slice(0, 80) + ")"); }
    if (v) { const r = got(v); if (r) return r; }
  }
  // 2) the file made just before ("దీనికి చార్ట్ పెట్టు", "పై చార్ట్ లా మార్చు")
  if (o.last && !many && (w.only || /దీన్ని|దీనికి|దాన్ని|దానికి|దీంట్లో|అందులో|ఇందులో|\b(?:this|it|that|dini|dinni|daniki|diniki|andulo)\b/iu.test(q))) {
    const had = C.has(o.last.content), own = Array.isArray(o.last.content.slides) ? "pptx" : Array.isArray(o.last.content.sheets) ? "xlsx" : "docx", r = C.add(o.last.content, w);
    if (w.remove) return r.n ? { reply: te ? "చార్ట్ తీసేసి ఫైల్ మళ్ళీ ఇచ్చాను." : "I took the chart out and made the file again.", file: { format: want || own, title: o.last.title, content: r.content } } : null;
    const into = !had && /పెట్ట|పెట్టు|జోడించ|కలుపు|యాడ్|\b(?:add|put|insert|include|pett\w*)\b/iu.test(q);
    if (r.n && C.all(r.content).length) return out(r.content, o.last.title, into ? own : "png");
  }
  if (w.remove) return null;
  // 3) numbers in the talk just before ("వీటికి చార్ట్ చెయ్యి")
  if (!many && w.only) {
    const talk = before.slice(-4).map(text).filter(x => count(x) > 1);
    for (const x of talk.slice().reverse()) { const t = tableIn(x, w); if (t) { const b = C.book(t.grid, { ask: w.said, type: w.type, colour: w.colour }); return out(b, b.sheets[0].title); } }
    if (talk.length && o.canCall) try { const a = await C.ask({ call: o.call, text: talk.join("\n"), type: w.type, colour: w.colour, model: o.model, deadline: o.deadline }); if (a) { const b = C.book(a.grid, { title: a.title, type: w.type, colour: w.colour, unit: a.unit }); if (C.all(b).length) return out(b, a.title); } } catch (e) { }
  }
  if (want && !w.only) return null;                                     // ("ఖర్చుల Excel చార్ట్ తో": the file's own way, the chart is added to it after)
  return { reply: NEED[te ? "te" : "en"], file: null };
}

const WRITE = /రాయి|రాయండి|రాసి|రాయవా|లేఖ|లెటర్|నివేదిక|రిపోర్ట్|నోటీస|మెమో|అర్జీ|ప్రొసీడింగ్స్|రిప్లై|జవాబు|\b(?:write|letter|report|reply|memo|notice|draft|petition|proceedings|rayi|rasi|minutes)\b/iu;
/** The letter / office page, with no brain. o: { body, draft, te, request, change, papers: [{ name, text }], scans } →
 *  { title, format, content, say } | null (a brain writes it; after() puts the charts in) | { error } */
function letter(o) {
  const te = o.te, b = o.body, pic = t => PICTURE.test(t) ? "png" : "";
  const done = (content, title, format, extra) => { const k = C.all(content); return { title: title || (te ? "చార్ట్" : "Chart"), format, content, say: (te ? `📊 ${C.nameOf(k[0].type, true)} సిద్ధం${k.length > 1 ? ` (${k.length} చార్టులు)` : ""}. చివరి కాపీ నొక్కితే ఫైల్‌లో కనిపిస్తుంది.` : `📊 The ${C.nameOf(k[0].type, false)} is ready${k.length > 1 ? ` (${k.length} charts)` : ""}. Tap Final copy to see it in the file.`) + (k[0].note ? ` (${k[0].note})` : "") + (extra || (te ? ` మార్పులో "పై చార్ట్", "లైన్ చార్ట్", "Excel ఇవ్వు", "PDF ఇవ్వు" అని చెప్పవచ్చు.` : ` As a change you can say "pie chart", "line chart", "give Excel" or "give PDF".`)) }; };
  if (o.draft) {
    const w = C.wish(o.request); if (!w || w.remove || WRITE.test(o.request) && !w.only || o.request.length > 6000) return null;
    const want = fileWish.format(o.request) || pic(o.request) || "docx"; let best = null;
    for (const p of o.papers) { const t = tableIn(p.text, w); if (t && (!best || t.grid.length > best.grid.length)) best = Object.assign(t, { name: p.name }); }
    if (best) { const s = C.subject(o.request), x = C.book(best.grid, { ask: w.said, type: w.type, colour: w.colour }); if (!x.sheets[0].title) x.sheets[0].title = s && s.length < 60 && s.split(" ").length < 8 && !/ఫైల్|ఎక్సెల్|excel|file/iu.test(s) ? s : String(best.name || "").replace(/\.[a-z]+$/i, "").replace(/[_-]+/g, " ").slice(0, 80); return done(x, x.sheets[0].title, want); }
    const t = !o.papers.length && !o.scans ? tableIn(o.request, w) : null; if (t) { const x = C.book(t.grid, { title: C.subject(o.request.split("\n").find(l => C.wish(l)) || ""), ask: w.said, type: w.type, colour: w.colour }); return done(x, x.sheets[0].title, want); }
    const v = !o.papers.length && !o.scans ? C.words(o.request) : null; if (v && v.sure) { const x = C.book(v.grid, { title: v.title, type: w.type, colour: w.colour, unit: v.unit }); if (C.all(x).length) return done(x, v.title, want); }
    if (o.papers.length && w.only && !o.scans) return { error: te ? "ఆ ఫైల్‌లో చార్ట్ చేయడానికి అంకెల పట్టిక దొరకలేదు. పేర్లు ఒక వరుసలో, అంకెలు ఇంకో వరుసలో ఉన్న Excel ఫైల్ జత చేయండి." : "I couldn't find a table of numbers in that file. Attach an Excel file that has names in one column and numbers in another." };
    if (w.only && !o.scans && count(o.request) < 2) return { error: te ? "ఏ అంకెలతో చార్ట్ చేయాలి? Excel ఫైల్‌ని 📎 తో జత చేయండి, లేదా ఇలా రాయండి: \"అద్దె 5000, కూరగాయలు 3200, కరెంట్ 1450 బార్ చార్ట్ చెయ్యి\"." : "Which numbers should the chart show? Attach the Excel file with 📎, or write them: \"rent 5000, vegetables 3200, power 1450, bar chart\"." };
    return null;
  }
  const c = b.content, had = C.has(c), w = had ? C.retype(o.change) : C.wish(o.change); if (!w || !w.only || (Array.isArray(c.slides) && !had)) return null;
  if (c.inplace) return { error: te ? "మీ సొంత Word ఫైల్‌ లోపల చార్ట్ పెట్టడం నాకు ఇంకా రాదు. కొత్తగా మొదలుపెట్టి ఆ ఫైల్ జత చేసి \"చార్ట్ చెయ్యి\" అనండి: చార్ట్ వేరే ఫైల్‌గా ఇస్తాను." : "I can't yet put a chart inside your own Word file. Start again, attach it and say \"make a chart\": I'll give the chart as its own file." };
  if (c.photos) return null;
  const r = C.add(c, w), format = fileWish.format(o.change) || pic(o.change) || b.format || (Array.isArray(c.slides) ? "pptx" : "docx"), title = String(b.title || "").slice(0, 80);
  if (w.remove) return r.n ? { title, format: b.format || "docx", content: r.content, say: te ? "చార్ట్ తీసేశాను." : "The chart is taken out." } : { error: te ? "ఇందులో చార్ట్ లేదు." : "There is no chart in it." };
  if (r.n && C.all(r.content).length) return done(r.content, title, format);
  return { error: te ? "ఇందులో చార్ట్ చేయడానికి అంకెల పట్టిక లేదు. ముందు పట్టిక పెట్టించండి (\"ఈ వివరాలు పట్టికలో పెట్టు\"), తర్వాత \"చార్ట్ పెట్టు\" అనండి." : "There is no table of numbers in it to draw. First ask for a table, then say \"add a chart\"." };
}
/** What a brain writing the document is told when a chart was asked (one typed a "chart" out of ███ blocks in a Collector's report). */
const RULE = 'A CHART: never draw or type a chart yourself (no ███ blocks, no "bar chart" section or description, no note about it). Put the numbers in a {"table":[[...]]} with one heading row; the real chart is drawn from that table and placed under it automatically. Keep every {"chart":{...}} block that is already there exactly as it is.';
const TYPED = /[\u2580-\u259f\u25a0\u25ac\u25ae]{3,}|[|:]\s*[=#*]{6,}/;
/** Charts typed with letters are taken out. */
function untyped(c) {
  if (!Array.isArray(c.blocks) || !c.blocks.some(b => b && (TYPED.test(b.p || "") || (Array.isArray(b.list) && b.list.some(x => TYPED.test(String(x))))))) return c;
  return Object.assign({}, c, { blocks: c.blocks.map(b => { if (!b || typeof b !== "object") return b; if (typeof b.p === "string" && TYPED.test(b.p)) return Object.assign({}, b, { p: b.p.split("\n").filter(l => !TYPED.test(l)).join("\n").trim() }); return Array.isArray(b.list) ? Object.assign({}, b, { list: b.list.filter(x => !TYPED.test(String(x))) }) : b; }).filter(b => b && !(b.p === "" || (Array.isArray(b.list) && !b.list.length))) });
}
/** After a brain wrote or changed a document: the chart they asked for is put in, the ones they had are kept. */
function after(o) {
  const ask = o.draft ? o.request : o.change, w = C.wish(ask); let c = o.content;
  if (!c || c.inplace || c.photos || Array.isArray(c.slides)) return { content: c, say: "" };
  if (w || C.has(c) || C.has(o.before)) c = untyped(c);
  if (!o.draft) c = w && w.remove ? C.add(c, w).content : C.keep(o.before, c);
  if (!w || w.remove || (o.draft && w.type === "" && !/\d|పట్టిక|టేబుల్|table|excel|ఎక్సెల్|చార్ట్|గ్రాఫ్|chart|graph/iu.test(ask))) return { content: c, say: "" };
  if (C.has(c) && (o.draft || !w.type)) return { content: c, say: "" };
  let r = C.add(c, w);
  if (!r.n && o.draft && Array.isArray(c.blocks)) for (const p of o.papers || []) {          // the letter has no such table: the paper's own one goes in, before the signature
    const t = tableIn(p.text, w); if (!t || t.grid.length > 60) continue;
    const x = JSON.parse(JSON.stringify(c)), s = x.blocks.findIndex(b => b && b.sign), n = Math.max(...t.grid.map(q => q.length)), table = t.grid.filter(q => q.filter(Boolean).length > 1).map(q => Array.from({ length: n }, (_, j) => String(q[j] == null ? "" : q[j])));
    x.blocks.splice(s < 0 ? x.blocks.length : s, 0, { table }, { chart: { ask: w.said.slice(0, 300), ...(w.type ? { type: w.type } : {}), ...(w.colour ? { colour: w.colour } : {}) } }); r = { content: x, n: 1 }; break;
  }
  if (r.n && C.all(r.content).length) return { content: r.content, say: o.te ? "📊 చార్ట్ పెట్టాను; చివరి కాపీలో కనిపిస్తుంది." : "📊 The chart is in; you will see it in the final copy." };
  return { content: c, say: o.te ? "⚠️ చార్ట్ పెట్టలేదు: ఇందులో అంకెల పట్టిక లేదు." : "⚠️ No chart: there is no table of numbers in it." };
}
module.exports = { pet, letter, after, NEED, RULE };
