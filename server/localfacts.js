// 📍 Habit's local facts: things big brains often get wrong about our area (they mix up the 2022 AP districts and
// emergency numbers). Given to EVERY brain (Claude, Groq, Gemini, our own) when a question touches them, marked as
// Habit's own knowledge, to trust over the brain's memory. The owner's lessons (teach page) go with them the same way.
// Add a fact: one line here { when: words that must appear, fact: the sentence }. Keep each fact short and certain.
const FACTS = [
  { when: /pendurthi|పెందుర్తి/i, fact: "Pendurthi mandal is in Visakhapatnam district, Andhra Pradesh (since the 2022 district reorganisation too). Its office is the O/o Tahsildar, Pendurthi." },
  { when: /visakhapatnam|vizag|విశాఖ|వైజాగ్/i, fact: "Visakhapatnam district (AP) after the 2022 reorganisation is mostly the city area; Anakapalli and Alluri Sitharama Raju became separate districts." },
  { when: /ambulance|అంబులెన్స్|108|emergency|ఎమర్జెన్సీ|అత్యవసర/i, fact: "In Andhra Pradesh: 108 = ambulance (free), 112 = all emergencies (police, fire, ambulance), 100 = police, 101 = fire, 104 = health advice, 181 = women's helpline, 1098 = child helpline, 1930 = cyber-crime." },
  { when: /\bror\b|ఆర్‌ఓఆర్|ఆర్ ఓ ఆర్|record of rights|1-?b|అడంగల్|adangal|పహాణీ|pahani/i, fact: "In AP land records: ROR = Record of Rights (ROR-1B lists the owner and extent of each survey number); Adangal (Pahani) is the village record of each survey number's cultivation and owner; both are seen on the Meebhoomi website." },
  { when: /meebhoomi|మీభూమి|మీ భూమి|land record|భూమి రికార్డ|survey number|సర్వే నంబర్/i, fact: "AP land records (Adangal, ROR-1B, village maps) are seen free on the official Meebhoomi website (meebhoomi.ap.gov.in)." },
];

const calc = require("./calc.js");   // 🧮 numbers are worked out, not guessed

module.exports = function makeLocalFacts({ ownerLesson } = {}) {
  /** Habit's own knowledge for this question ("" when none): matching local facts and the owner's lesson. */
  function block(q) {
    const s = String(q || "");
    const out = FACTS.filter(f => f.when.test(s)).map(f => "- " + f.fact);
    let lesson = null;
    try { lesson = ownerLesson ? ownerLesson(s) : null; } catch (e) { }
    if (lesson) out.push("- The app owner's own answer to this question: " + String(lesson.a).slice(0, 700));
    const facts = out.length ? "Habit's own knowledge (checked; trust this over your memory, and use it naturally):\n" + out.join("\n") : "";
    // 🏞️ (2 Jan) a land question also gets Habit's land guide: every route (what is barred, what IS possible, where, who, appeal)
    let land = ""; try { land = require("./landlaw.js").block(s); } catch (e) { }
    return [facts, land, calc.block(s)].filter(Boolean).join("\n\n");
  }
  return { block, FACTS };
};
