// 📄 WHICH FILE DO THEY WANT? (20 Dec) Reads the person's own words, in Telugu, Tenglish or English, with no AI:
//   wish(text) → { format: "pdf" | "pptx" | "docx" | "xlsx" | "", only }
// only = the words ask for nothing but the kind of file ("దీన్ని PDF చెయ్యి", "ppt ga ivvu"), so the file already made is
// simply given in the new kind, by code. A file they talk ABOUT is not a wish ("ఈ PDF చదివి చెప్పు", "reply to this PDF").
const bare = t => String(t || "").replace(/[\u200b-\u200d\ufeff]/g, "").replace(/\s+/g, " ").trim();
const B = "(?<![\\p{L}\\p{M}])", E = "(?![\\p{L}\\p{M}])";      // whole words, in both scripts
const NAME = {
  pdf: "pdf|p\\.d\\.f\\.?|పీ ?డీ ?ఎఫ్|పి ?డి ?ఎఫ్|పీ ?డి ?ఎఫ్|పిడిఎఫ్",
  pptx: "pptx?|p\\.p\\.t\\.?|power ?point|పవర్ ?పా?యింట్|పీ ?పీ ?టీ|పి ?పి ?టి|slide ?show|slides?|స్లైడ్ ?షో|స్లైడ్(?:స్|్స్|లు|ల)?|స్లయిడ్(?:స్|లు|ల)?|presentation|ప్రె?జ?ెంటేషన్|ప్రజంటేషన్|ప్రెజెంటేషన్",
  docx: "word|docx?|వర్డ్",
  xlsx: "excel|xlsx?|ఎక్సెల్|ఎక్సల్",
};
const TAIL = "(?: ?(?:file|ఫైల్|ఫైలు|format|ఫార్మాట్|ఫార్మేట్|version|copy|కాపీ|document|డాక్యుమెంట్|presentation|ప్రజెంటేషన్|ప్రెజెంటేషన్|slides?|స్లైడ్స్))?";
const AS = "(?: ?(?:గా|లాగా|లా|లో|లోకి|లోనే|రూపంలో|ని|ను|కి|కు|ga|gaa|laga|lo|loki|ni|nu|kuda|కూడా|ఒకటి|okati))*";
const MAKE_TE = "చెయ్|చేయ|చేసి|చేసే|చేస్తా|చెయ్యి|ఇవ్వ|ఇవ్వు|ఇచ్చె|ఇస్తా|ఇయ్యి|కావాలి|కావలి|కావాల|తయారు|రెడీ|మార్చ|పంపు|పంపించ|పంపండి|తియ్|తీసి|పెట్టు|సిద్ధం|క్రియేట్|కన్వర్ట్|సేవ్|రూపొంది|రాయి|రాసి|వేసి";
const MAKE_LAT = "chey|cheyi|chesi|cheyyi|chei|ivv|ivu|icch|isthav|istava|iyyi|kaval|kavaal|tayar|thayar|ready|marchu|marchi|maarch|pampu|pampi|create|convert|make|prepare|save|give|send|want|need|please|rayi";
const AFTER = new RegExp(`^${TAIL}${AS} ?(?:నాకు |మాకు |ఒక |naku |maaku )?(?:(?:${MAKE_TE})|(?:${MAKE_LAT})|[.!]?$)`, "iu");
const BEFORE = new RegExp(`(?:\\b(?:make|create|prepare|give|send|want|need|convert|turn|change|export|save|generate|build|get|design|draft|write|as|into|to|in)\\b)(?: (?!read|reply|from)[a-z\\d]+){0,4} $`, "i");
const GIVE = /\b(?:make|create|prepare|give|send|want|need|get|export|save)(?: (?:me|us|it|a|an|the|as|in))* $/i;      // ("give me the pdf version")
// "this / the attached PDF", "in the PDF there is", "read the PDF": a file they have, not one they want
const HAVE_BEFORE = /(?:ఈ|ఆ|నా|జత ?చేసిన|పంపిన|వచ్చిన|పైన ఉన్న|పైన|అటాచ్ ?చేసిన|\b(?:this|that|the|attached|above|my|ee|aa|na|from|read|reply to)) ?$/iu;
const READ = /^(?: ?(?:file|ఫైల్|ఫైలు|document|డాక్యుమెంట్))?(?: ?(?:ని|ను|లో|లోని|కి|కు|ni|nu|lo|loni|ki|ku))? ?(?:చదివి|చదువు|చదవ|చూసి|చూడు|చూడండి|చూశావా|ఉన్న|ఏముంది|ఏమి|రాసిన|తెరువు|ఓపెన్|ప్రకారం|రిప్లై|జవాబు|నుంచి|నుండి|ఆధారంగా|చెప్పు|వచ్చింది|సారాంశం|chadiv|chadhiv|chusi|choosi|chudu|unna|emundi|open|prakaram|reply|nunchi|nundi|cheppu|rasina|and (?:write|reply|tell|explain|summari)|attached|says|said|summary)/iu;
const ASK = /(?:ఎలా|ఏమిటి|ఏంటి|అంటే|ఎందుకు|ఎక్కడ|అవుతుందా)|\b(?:how (?:to|do|can|does)|what(?:'s| is| are)|why|where|which app|ela|ante|enti|emiti|enduku)\b/i;

/** Which kind of file the words ask to be given ("" = none named). */
function format(text) {
  const t = bare(text); if (!t || t.length > 9000) return "";
  let best = "", at = -1;
  for (const [f, names] of Object.entries(NAME)) {
    for (const m of t.matchAll(new RegExp(B + "(?:" + names + ")", "giu"))) {
      const before = t.slice(0, m.index), after = t.slice(m.index + m[0].length);
      if (/^[a-z]/i.test(after) && /[a-z]$/i.test(m[0])) { if (!/^(?:ga|gaa|lo|loki|ni|la)\b/i.test(after)) continue; }   // ("wordings", "sliding"; "pdfga" is fine)
      // "ఈ Word ఫైల్‌ని PDF చెయ్యి": the first is what they have, the second what they want
      if (READ.test(after)) continue;
      const mine = HAVE_BEFORE.test(before), make = AFTER.test(after), en = BEFORE.test(before);
      if (mine && !GIVE.test(before) && !/^(?:[^.!?\n]{0,12}) ?(?:కావాలి|kavali)/iu.test(after)) continue;
      if (/^(?: ?(?:file|ఫైల్|ఫైలు))? ?(?:ని|ను|ni|nu|to|into|నుంచి|నుండి) /iu.test(after) && Object.entries(NAME).some(([g, n]) => g !== f && new RegExp(B + "(?:" + n + ")", "iu").test(after))) continue;   // "word ni pdf cheyyi"
      if (f === "pptx" && /^presentation$|^ప్ర/i.test(m[0]) && /(?:bill|petition|award|certificate|బిల్లు|అర్జీ)\s*$/iu.test(before)) continue;
      // Word is also just a word: "in one word", "word meaning"
      if (f === "docx" && /^word$/i.test(m[0]) && before && !/^ ?(?:file|ఫైల్|format|document|doc|ఫార్మాట్|copy|ga|lo|గా|లో|కావాలి|kavali|చె|చే|chey)/iu.test(after)) continue;
      if (f === "docx" && /\b(?:one|each|every|this|that|a|the|single|new) $/i.test(before) && /^word$/i.test(m[0]) && !/^ ?(?:file|document|doc|format|copy)/i.test(after)) continue;
      if (!make && !en) continue;
      if (m.index > at) { at = m.index; best = f; }
    }
  }
  return best;
}
const FILL = new RegExp("^(?:" + [
  "habit", "హ్యాబిట్", "హాబిట్", "please", "ప్లీజ్", "ok", "okay", "ఓకే", "సరే", "sare", "now", "ఇప్పుడు", "ippudu", "just", "also", "too", "కూడా", "kuda", "and", "then", "మళ్ళీ", "malli",
  "it", "this", "that", "these", "same", "the", "a", "an", "to", "into", "in", "as", "of", "me", "for", "my", "can", "could", "you", "i", "is", "one", "version",
  "ఇది", "అది", "దీన్ని", "దాన్ని", "దీనిని", "దానిని", "వీటిని", "ఇదే", "అదే", "ఈ", "ఆ", "నా", "నాకు", "మాకు", "ఒక", "ఒకటి", "idi", "adi", "dini", "dinni", "deenni", "dani", "danni", "daanni", "ide", "ade", "ee", "aa", "na", "naku", "maku", "oka", "okati", "inko", "ఇంకో",
  "file", "files", "ఫైల్", "ఫైలు", "ఫైల్ని", "ఫైల్ను", "ఫైల్గా", "letter", "లెటర్", "లెటర్ని", "లెటర్ను", "లేఖ", "లేఖని", "లేఖను", "report", "రిపోర్ట్", "రిపోర్టు", "రిపోర్ట్ని", "document", "డాక్యుమెంట్", "డాక్యుమెంట్ని", "format", "ఫార్మాట్", "ఫార్మాట్లో", "formatlo", "copy", "కాపీ", "final", "ఫైనల్",
  "గా", "లో", "లోకి", "లా", "లాగా", "ని", "ను", "కి", "కు", "రూపంలో", "ga", "gaa", "lo", "loki", "la", "laga", "ni", "nu",
  "make", "create", "convert", "change", "turn", "give", "send", "save", "want", "need", "get", "export", "prepare", "ready", "do",
  "చెయ్యి", "చేయి", "చెయ్", "చేయండి", "చెయ్యండి", "చేసి", "చేసివ్వు", "చేసిపెట్టు", "చేయవా", "చేస్తావా", "చేయగలవా", "ఇవ్వు", "ఇవ్వండి", "ఇవ్వవా", "ఇస్తావా", "ఇయ్యి", "కావాలి", "కావాలండి", "తయారు", "రెడీ", "మార్చు", "మార్చి", "మార్చండి", "మార్చవా", "పంపు", "పంపించు", "పంపండి", "పెట్టు", "సేవ్", "కన్వర్ట్", "సిద్ధం",
  "cheyyi", "cheyi", "chey", "cheyandi", "cheyyandi", "chesi", "chei", "chestava", "cheyava", "ivvu", "ivvandi", "ivu", "istava", "isthava", "iyyi", "kavali", "kavaali", "tayaru", "thayaru", "marchu", "maarchu", "marchi", "marchandi", "pampu", "pampinchu", "pampandi", "pettu",
].join("|") + ")$", "iu");

function wish(text) {
  const t = bare(text), f = format(t);
  if (!f) return { format: "", only: false };
  const rest = t.replace(new RegExp(B + "(?:" + NAME[f] + ")", "giu"), " ").replace(/[.,!?;:"'()“”‘’\-–—]/g, " ").split(/\s+/).filter(Boolean);
  // ("ఈ Word ఫైల్‌ని PDF చెయ్యి": the other kind named is the file they have)
  const other = new RegExp("^(?:" + Object.entries(NAME).filter(([g]) => g !== f).map(([, n]) => n).join("|") + ")(?:ని|ను|ni|nu)?$", "iu");
  return { format: f, only: !ASK.test(t) && rest.every(w => FILL.test(w) || other.test(w)) };
}
/** For the pet: a clear order to make a file (not a question about files). */
const order = text => { const t = bare(text); return !!format(t) && !ASK.test(t); };

module.exports = { wish, format, order, bare, filler: w => FILL.test(w) };
