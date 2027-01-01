// 🤲 Own hands: when our own brains answer (the self brain or habit-gemma, while Claude, Gemini and the open brains are
// out), they give only words — they were never taught the "actions" JSON. The owner (8 Dec): "when the brain switches, all
// the work must switch, not only the talking". So the clear, everyday commands are read here from the person's own words
// and turned into the same phone actions the big brains give: call, alarm, timer, reminder, open an app or a Habit page,
// a game, play a song, a to-do, a note.
// Careful by design: a question ("how do I call 108?", "అలారం ఎలా పెట్టాలి?") is never a command, so nothing happens.

const QUESTION = /\?|\b(how|what|why|when|where|which|can i|should i|is it)\b|ఎలా|ఏమిటి|ఎందుకు|ఎప్పుడు|ఎక్కడ|ఏది|ఎవరు|ఏంటి|చెప్పు ఎలా/i;
const PAGES = [
  [/habit chat|చాట్స్?/i, "chats"], [/files?|ఫైల్స్?|ఫైళ్ళు/i, "files"], [/office|ఆఫీస్/i, "office"],
  [/tasks?|to-?do|టాస్క్|పనుల/i, "tasks"], [/vault|వాల్ట్|లాకర్/i, "vault"], [/media|మీడియా/i, "media"],
  [/translat|అనువాద/i, "translate"], [/family|sos|కుటుంబ/i, "family"], [/govt|government|ప్రభుత్వ/i, "govt"],
  [/safety|సేఫ్టీ|భద్రత/i, "safety"], [/pet settings|పెట్ సెట్టింగ్/i, "pet"], [/code school|school|స్కూల్/i, "school"]];
const NUM_TE = { "ఒకటి": 1, "ఒక": 1, "రెండు": 2, "మూడు": 3, "నాలుగు": 4, "ఐదు": 5, "అయిదు": 5, "ఆరు": 6, "ఏడు": 7, "ఎనిమిది": 8, "తొమ్మిది": 9, "పది": 10, "పదిహేను": 15, "ఇరవై": 20, "ముప్పై": 30, "నలభై": 40, "యాభై": 50, "అరవై": 60 };

function num(s) {
  const m = String(s).match(/\d+/);
  if (m) return +m[0];
  for (const [w, n] of Object.entries(NUM_TE)) if (String(s).includes(w)) return n;
  return 0;
}

// "6", "6:30", "6.30 am", "సాయంత్రం 5 గంటలకు" → {h, m} in 24 h, or null
function clock(t) {
  const m = String(t).match(/(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?/i);
  if (!m) return null;
  const teMin = String(t).match(/గంటల?\s*(\d{1,2})\s*నిమిష/);   // "5 గంటల 30 నిమిషాలకు": the minutes were dropped before
  let h = +m[1]; const mi = +(m[2] || (teMin && teMin[1]) || 0); const ap = (m[3] || "").toLowerCase();
  if (h > 23 || mi > 59) return null;
  const pm = ap.startsWith("p") || /సాయంత్రం|రాత్రి|మధ్యాహ్నం|evening|night|afternoon/i.test(t);
  const am = ap.startsWith("a") || /ఉదయం|పొద్దున|తెల్లవారు|morning/i.test(t);
  if (pm && h < 12) h += 12;
  if (am && h === 12) h = 0;
  if (!pm && !am && h >= 1 && h <= 6 && /సాయంత్రం|evening/i.test(t)) h += 12;
  return { h, m: mi };
}

// a time today (or tomorrow when it has passed / they said tomorrow), as ISO with +05:30
function istAt(c, tomorrow) {
  const now = new Date(Date.now() + 5.5 * 3600e3);
  let d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), c.h, c.m));
  if (tomorrow || d <= now) d = new Date(d.getTime() + 86400e3);
  return d.toISOString().slice(0, 16) + ":00+05:30";
}

// "in 30 minutes", "for 1 hour 20 minutes from now", "5 నిమిషాల తర్వాత", "2 గంటల్లో" → minutes from now (under a day), or 0
function minutesFromNow(t) {
  const U = "(?:hours?|hrs?|minutes?|mins?)";
  const en = new RegExp("\\b(?:in|after|for)\\s+(?:about\\s+)?\\d+\\s*" + U + "\\b(?!\\s+before)|\\b\\d+\\s*" + U + "\\s+(?:from now|later)\\b", "i").test(t);
  const te = /(?:నిమిషాల|నిమిషం|గంటల|గంట)\S*\s*(?:తర్వాత|తరువాత)|నిమిషాల్లో|నిమిషాలలో|గంటల్లో|గంటలలో/.test(t);
  if (!en && !te) return 0;
  const W = Object.keys(NUM_TE).sort((a, b) => b.length - a.length).join("|");
  const val = x => x ? (/\d/.test(x) ? +x : NUM_TE[x] || 0) : 0;
  const h = String(t).match(new RegExp("(\\d+|" + W + ")\\s*(?:hours?|hrs?|గంట)", "i")), m = String(t).match(new RegExp("(\\d+|" + W + ")\\s*(?:minutes?|mins?|నిమిష)", "i"));
  const n = val(h && h[1]) * 60 + val(m && m[1]);
  return n > 0 && n < 1440 ? n : 0;
}

const clean = s => String(s || "").replace(/\s+/g, " ").trim();

function read(text) {
  const q = clean(text);
  if (!q || q.length > 200 || QUESTION.test(q)) return [];
  const low = q.toLowerCase();

  // ⏱ timer: "5 నిమిషాలు టైమర్ పెట్టు", "timer for 10 minutes"
  if (/timer|టైమర్/i.test(q)) {
    const n = num(q); if (!n) return [];
    const sec = /గంట|hour/i.test(q) ? n * 3600 : /సెకన|second/i.test(q) ? n : n * 60;
    return [{ type: "timer", seconds: sec, label: "Habit" }];
  }
  // ⏰ alarm: "6 గంటలకు అలారం పెట్టు", "set alarm for 5:30 am"
  if (/alarm|అలారం|అలారమ్/i.test(q)) {
    // "cancel the 6 am alarm", "అలారం ఆపు" must never set a new one
    if (/\b(cancel|delete|remove|stop|turn off|switch off|turn it off)\b|రద్దు|ఆపు|ఆపెయ్|తీసెయ్|తీసేయ్|క్యాన్సిల్|కాన్సిల్/i.test(q)) return [];
    // "alarm for 30 minutes from now", "10 నిమిషాల తర్వాత అలారం పెట్టు": counted from now (drill miss, 17 Dec; "10 minutes" had become 10 o'clock)
    const wait = minutesFromNow(q);
    if (wait) { const d = new Date(Date.now() + wait * 60e3 + 5.5 * 3600e3); return [{ type: "alarm", hour: d.getUTCHours(), minute: d.getUTCMinutes(), label: "Habit" }]; }
    if (/\d+\s*(minutes?|mins?|hours?|hrs?)\s+before|(నిమిషాల|గంటల?)\S*\s*ముందు/i.test(q)) return [];   // "10 minutes before 6": not clear enough for code
    const c = clock(q); if (!c) return [];
    return [{ type: "alarm", hour: c.h, minute: c.m, label: "Habit" }];
  }
  // 🔔 reminder after a while: "3 నిమిషాల తర్వాత గుర్తు చెయ్యి", "remind me in 10 minutes to call mom"
  if (/remind|గుర్తు చెయ్|గుర్తు చేయ|గుర్తుచెయ్|గుర్తు పెట్టు|రిమైండర్/i.test(q) && /(నిమిషాల|నిమిషా|గంటల|గంట)\S*\s*(తర్వాత|తరువాత)|(నిమిషాల|గంటల)్?లో|\b(in|after)\s+\S+\s*(minutes?|mins?|hours?|hrs?)\b/i.test(q)) {
    const n = num(q); if (!n) return [];
    const ms = (/గంట|hour|hr/i.test(q) ? 3600e3 : 60e3) * n;
    const at = new Date(Date.now() + ms + 5.5 * 3600e3).toISOString().slice(0, 16) + ":00+05:30";
    const what = clean(q.replace(/(please )?remind me|\bin\s+\d+\s*(minutes?|mins?|hours?)|\bafter\s+\d+\s*(minutes?|mins?|hours?)|^\s*to\s+/gi, " ")
      .replace(/(\d+|[\u0C00-\u0C7F]+)\s*(నిమిషాల|నిమిషా|గంటల|గంట)\S*\s*(తర్వాత|తరువాత|లో)?|నాకు|అని|మని|గుర్తు\s*(చెయ్యి|చేయి|చెయ్|చేయండి|పెట్టు)|రిమైండర్\s*(పెట్టు)?/g, " ")).replace(/^to\s+/i, "");
    return [{ type: "reminder", at, text: what || "Habit reminder" }];
  }
  // 🔔 reminder with a clear time: "remind me at 7 pm to take tablets", "రాత్రి 9 గంటలకు మందులు వేసుకోమని గుర్తు చెయ్యి"
  if (/remind|గుర్తు చెయ్|గుర్తు చేయ|గుర్తుచెయ్|గుర్తు పెట్టు|రిమైండర్/i.test(q)) {
    const c = clock(q); if (!c) return [];
    const what = clean(q.replace(/(please )?remind me( to)?|set a reminder( to)?|reminder|at \d{1,2}([:.]\d{2})?\s*(am|pm)?|tomorrow|today/gi, " ")
      .replace(/రేపు|ఈరోజు|ఉదయం|పొద్దున్నే|పొద్దున|సాయంత్రం|రాత్రి|మధ్యాహ్నం|\d{1,2}([:.]\d{2})?\s*(గంటలకు|గంటలకి|కి|కు)?|అని|అనీ|మని|గుర్తు\s*(చెయ్యి|చేయి|చెయ్|చేయండి|పెట్టు)|రిమైండర్\s*(పెట్టు)?/g, " "));
    return [{ type: "reminder", at: istAt(c, /tomorrow|రేపు/i.test(q)), text: clean(what.replace(/^to\s+/i, "")) || q }];
  }
  // 📞 call: "call Roja", "రోజాకి కాల్ చెయ్యి", "అమ్మకి ఫోన్ చెయ్యి"
  let m = q.match(/^(?:please\s+)?call\s+(?:to\s+)?([A-Za-z][A-Za-z .]{0,30}|\+?\d[\d -]{2,14})$/i);
  if (m) { const who = clean(m[1]); return [/\d/.test(who) ? { type: "call", number: who.replace(/[^\d+]/g, "") } : { type: "call", contact: who, alt: who }]; }
  // a time said first ("సాయంత్రం 8 గంటలకు అమ్మను కాల్ చెయ్యి") is skipped; "అమ్మను" / "అన్నకు … కలపండి" are common too (drill misses, 12 Dec)
  const qc = q.replace(/^(?:(?:ఇప్పుడే|ఇప్పుడు|రేపు|ఈరోజు|ఉదయం|పొద్దున్నే|పొద్దున|సాయంత్రం|రాత్రి|మధ్యాహ్నం)\s*)*(?:\d{1,2}(?:[:.]\d{2})?\s*(?:గంటలకు|గంటలకి)\s*)?/, "");
  m = qc.match(/^(\S{2,20}?)(?:కి|కు|గారికి|ను|ని)\s*(?:కాల్|ఫోన్)\s*(?:చెయ్యి|చేయి|చెయ్|చేయండి|చెయ్యండి|కలుపు|కలపండి|కలుపండి|కొట్టు)/);
  if (m && !/habit|హ్యాబిట్/i.test(q)) return [{ type: "call", contact: m[1], alt: m[1] }];
  // "అన్నయ్యకు ఫోన్ కనెక్ట్ చెయ్యి" (drill miss, 17 Dec): only for family words, as "వైఫైకి ఫోన్ కనెక్ట్ చెయ్యి" is not a call
  m = qc.match(/^((?:మా\s+)?(?:అమ్మ|నాన్న|అన్న|అన్నయ్య|అక్క|అక్కయ్య|తమ్ముడి|చెల్లి|చెల్లెలి|తాతయ్య|తాత|అమ్మమ్మ|నానమ్మ|మామయ్య|అత్తయ్య|బాబాయి|పిన్ని|వదిన|బావ))(?:కి|కు|గారికి)\s*(?:కాల్|ఫోన్)\s*కనెక్ట్\s*(?:చెయ్యి|చేయి|చెయ్|చేయండి|చెయ్యండి)/);
  if (m) { const who = m[1].replace(/^మా\s+/, ""); return [{ type: "call", contact: who, alt: who }]; }
  // 🎮 game
  if (/^(let'?s play( a game)?|play a game|ఆట ఆడదాం|ఆడుకుందాం|గేమ్ ఆడదాం|quiz ఆడదాం|క్విజ్ ఆడదాం)(?=$|[\s!.,])/i.test(q)) return [{ type: "game", name: /quiz|క్విజ్/i.test(q) ? "quiz" : "any" }];
  // 📝 to-do and notes
  // ("add clean the balcony to my todo list", "కరెంట్ బిల్ కట్టాలని లిస్ట్‌లో యాడ్ చేయి": drill misses, 24-26 Dec)
  m = q.match(/^add (.+?) to (?:my |the )?(?:to-?do(?: list)?|list|tasks?(?: list)?)$/i) || q.match(/^(.+?)\s*(?:ని|ను)?\s*(?:లిస్ట్‌లో|లిస్టులో|పనుల్లో|టుడూలో)\s*(?:పెట్టు|చేర్చు|రాయి|జోడించు|యాడ్ (?:చెయ్యి|చేయి|చెయ్|చేయండి|చెయ్యండి))$/);
  if (m) return [{ type: "todo_add", text: clean(m[1]) }];
  // ("ఒక కొత్త అడ్రస్ నా నోట్లలో పెట్టు", "save this address in my notes": drill misses, 27-29 Dec)
  m = q.match(/^(?:note|note down|save a note)[: ]+(.+)$/i) || q.match(/^(.+?)\s*(?:అని)?\s*(?:నోట్ చేసుకో|నోట్ చెయ్యి|రాసుకో|రాసి పెట్టు)$/) ||
    q.match(/^(?:save|put|add|write)\s+(.+?)\s+(?:in|into|to)\s+(?:my\s+|the\s+)?notes?$/i) ||
    q.match(/^(.+?)\s*(?:ని|ను)?\s*(?:నా\s+)?(?:నోట్లలో|నోట్స్‌లో|నోట్సులో|నోట్‌లో|నోటులో|నోట్స్ లో)\s*(?:పెట్టు|రాయి|రాసి పెట్టు|సేవ్ (?:చెయ్యి|చేయి|చెయ్|చేయండి)|యాడ్ (?:చెయ్యి|చేయి|చెయ్|చేయండి)|చేర్చు)$/);
  if (m) return [{ type: "note_save", text: clean(m[1]) }];
  // 📱 open an app or a Habit page: "open YouTube", "కెమెరా ఓపెన్ చెయ్యి", "ఆఫీస్ పేజీ తెరువు"
  m = q.match(/^(?:please\s+)?open\s+(.{2,30})$/i) || q.match(/^(.{2,30}?)\s*(?:ని|ను)?\s*(?:ఓపెన్ చెయ్యి|ఓపెన్ చేయి|ఓపెన్ చెయ్|తెరువు|తెరవు|తియ్యి|ఓపెన్)$/);
  if (m) {
    const name = clean(m[1].replace(/\b(app|page)\b|యాప్|పేజీ|పేజ్/gi, " "));
    if (!name) return [];
    // "open home page", "హోమ్ పేజీ తెరువు": Habit's own first page (a drill miss, 15 Dec: it went out as an app called "home")
    if (/page|పేజ/i.test(q) && /^(?:(?:the|my|habit|హ్యాబిట్)\s+)*(?:home|హోమ్)$/i.test(name)) return [{ type: "open_page", page: "home" }];
    const page = PAGES.find(([re]) => re.test(name));
    if (page && /habit|హ్యాబిట్|page|పేజ/i.test(q + " " + name) || (page && name.length < 14 && !/youtube|camera|whatsapp|phonepe|gpay/i.test(low)))
      return [{ type: "open_page", page: page[1] }];
    // "open the movie tickets page", "open my subscription details page" (drill misses, 29-31 Dec): Habit has no such page,
    // and an "app" called "the movie tickets" opens nothing — so no fake action; the brain's words say what Habit has
    // (1 Jan drill: "open history page" still went out as an app called "history": the check wanted two words) — any
    // "… page" that is neither a Habit page nor a known app opens nothing
    if (!page && /\bpage\b|పేజ/i.test(q) && (/\s/.test(name) || !/youtube|camera|whatsapp|phonepe|gpay|gallery|maps|calculator|settings|facebook|instagram|chrome|gmail|contacts|clock|play ?store|యూట్యూబ్|కెమెరా|వాట్సాప్|ఫోన్ ?‌?పే|గ్యాలరీ|మ్యాప్స్|కాలిక్యులేటర్|సెట్టింగ్స్|ఫేస్‌బుక్|ఇన్‌స్టాగ్రామ్|జీపే|గూగుల్ పే/i.test(name))) return [];
    const APP_TE = { "యూట్యూబ్": "YouTube", "కెమెరా": "Camera", "వాట్సాప్": "WhatsApp", "ఫోన్ పే": "PhonePe", "ఫోన్‌పే": "PhonePe", "గ్యాలరీ": "Gallery", "మ్యాప్స్": "Maps", "కాలిక్యులేటర్": "Calculator", "సెట్టింగ్స్": "Settings", "ఫేస్‌బుక్": "Facebook", "ఇన్‌స్టాగ్రామ్": "Instagram", "జీపే": "GPay", "గూగుల్ పే": "GPay" };
    return [{ type: "open_app", name: APP_TE[name] || name }];
  }
  // 🎵 play: "play Rathinamo song", "వెంకటేశ్వర స్వామి పాటలు పెట్టు"
  m = q.match(/^(?:please\s+)?play\s+(.{2,60})$/i) || q.match(/^(.{2,60}?)\s*(?:ప్లే చెయ్యి|ప్లే చేయి|పెట్టు|వినిపించు|చూపించు|ఆడించు|వేయి|వెయ్యి|మోగించు)$/);
  if (m && (/^(?:please\s+)?play\s/i.test(q) && !/\b(game|quiz|cricket|chess|with me)\b/i.test(q) || /song|beats|music|playlist|lo-?fi|radio|podcast|video|trailer|teaser|comedy|bhajan|speech|music|పాట|వీడియో|ట్రైలర్|టీజర్|కామెడీ|భజన|కీర్తన|ప్రసంగ|సంగీత|మ్యూజిక్/i.test(q))) {
    return [{ type: "play", q: clean(m[1].replace(/ట్రైలర్/g, "trailer").replace(/టీజర్/g, "teaser")), short: /shorts?|reels?|షార్ట్స్|రీల్స్/i.test(q) }];
  }
  return [];
}

/** Adds the phone actions to a reply from our own brains when it has none and the words were a clear command. */
function give(q, p) {
  if (!p || (Array.isArray(p.actions) && p.actions.length)) return p;
  const a = read(q);
  if (a.length) { p.actions = a; p.hands = true; console.log("Own hands: our own brain's reply got the phone action " + a.map(x => x.type).join(", ")); }
  return p;
}

module.exports = { read, give, PAGES };
