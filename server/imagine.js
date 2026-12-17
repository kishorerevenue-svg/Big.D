// 🌈 FACT OR IMAGINATION? (the owner, 17 Dec night: "in letters it writes only what is there, that's fine. But a story has to
// be imagined — what will it do then?") Habit's rule "never make up a name or a number" is right for letters, news and
// advice, and wrong for a story. This file decides, from the person's words, which of the two worlds they are in:
//   free    a story, poem, skit, riddle, role-play, "imagine…"      → invent freely (and say so when asked)
//   true    a real person's life, history, "true story", puranas     → facts stay facts; only the scene may be painted
//   mixed   "a story about my village / from my life"                → what they told stays; the gaps are imagined
//   sample  "a sample letter", "for example"                         → made-up details, plainly marked as a sample
//   ""      everything else                                          → facts only, as before
const { wishes } = require("./storycraft.js");   // "ఇంకా ఫన్‌గా చెప్పు" after a story asks for a new version of it
const bare = t => String(t || "").replace(/[\u200b-\u200d]/g, "").replace(/^\[Your eyes:[^\]]*\]\s*/, "");
const MAKE = "(?:చెప్ప|రాయ|రాసి|అల్ల|కల్పించ|కావాలి|వినిపించ|తయారు|cheppu|cheppava|cheppandi|rayi|raayi|kavali|vinipinchu|tell|write|make|create|want|narrate|give)";
const STORY = "(?:కథ|కధ|కథలు|స్టోరీ|కవిత|పద్యం|పాట|నాటిక|నాటకం|స్కిట్|పొడుపు|జోల|సీన్|డైలాగ్|నవల|\\bkatha|\\bkadha|\\bstory|\\bstories|\\bpoem|\\bskit|\\bdrama|\\bscreenplay|\\bscene|\\bsong|\\blyrics|\\briddle|\\bnovel|\\bfairy ?tale|\\bkavitha|\\bpadyam)";
const FREE = new RegExp(`${STORY}[^\\n]{0,60}${MAKE}|${MAKE}[^\\n]{0,40}${STORY}|^\\s*(?:ఒక|ఏదైనా|మంచి|oka|edaina|manchi|a)?\\s*(?:\\S+\\s+){0,3}${STORY}\\s*[.!?]*\\s*$`, "iu");
const FANCY = /ఊహించ|ఊహించుకో|కల్పన|కల్పించి|అనుకుందాం|అనుకో\b|లాగా (మాట్లాడు|నటించు)|\boohinchu|\buhinchu|\banukundam|\bimagine|\bpretend|\brole ?play|\bact (as|like)|\bwhat if (i|we|you|animals|there|the)\b|\bmake (it|something) up\b/i;
const REAL = /నిజమైన (కథ|సంఘటన)|నిజ(ంగా|మే) జరిగిన|జీవిత (కథ|చరిత్ర)|చరిత్ర|వాస్తవ|రామాయణ|మహాభారత|భాగవత|పురాణ|బైబిల్|ఖురాన్|స్వాతంత్ర్య|\btrue story|\breal (story|incident|life)|\bbiograph|\bhistory|\bramayan|\bmahabharat|\bbhagavat|\bpurana|\bbible|\bquran|\bnijamaina katha|\bjeevitha katha|\bcharitra/i;
const MINE = /(నా|మా) (జీవిత|ఊరి|ఊరు|కుటుంబ|చిన్నప్పటి|పాప|బాబు|అమ్మ|నాన్న|తాత|కుక్క|పిల్లి)|నాకు జరిగిన|ఆధారంగా|\b(my|our) (life|village|family|childhood|son|daughter|dog|cat|grand\w+)|\bbased on\b|\bnaa (life|jeevitham)|\bmaa (ooru|oori|uru|family)/i;
const SAMPLE = /నమూనా|మచ్చుకి|శాంపిల్|\bsample\b|\bdummy\b|\btemplate\b|\bnamuna\b/i;
const MORE = /^(ఇంకా|తర్వాత|తరువాత|ఆ తర్వాత|మళ్ళీ|కొనసాగించు|ఇంకోటి|ఇంకొకటి|వేరే|అప్పుడు|ముగింపు|పెద్దది|చిన్నది|inka|tarvata|taruvata|next|then|continue|go on|more|another|inkoti|and then|malli|ending|mugimpu|longer|shorter)(?![\p{L}\p{M}]*\?)/iu;
// work papers are never imagination, whatever other word is in them ("case history", "కథనం" in a report)
const WORK = /లేఖ|లెటర్|రిపోర్ట్|నివేదిక|అర్జీ|దరఖాస్తు|మెమో|నోటీసు|ఫిర్యాదు|\bletter|\breport|\bmemo|\bnotice|\bpetition|\bapplication|\baffidavit|\bcomplaint|\bcase history|\blekha|\bdarakhastu/i;

// "play a song", "open YouTube", "పాట పెట్టు": a thing to do on the phone, not a thing to make up
const DO = /^\s*(?:habit[, ]+)?(?:open|play|search|call|download)\b|పెట్టు|ప్లే|ఓపెన్|తెరువు|\b(?:pettu|play chey|open chey)\b/i;

/** Which world this one message is in. */
function one(text) {
  const t = bare(text).slice(0, 900); if (t.trim().length < 2 || DO.test(t)) return "";
  if (WORK.test(t)) return SAMPLE.test(t) ? "sample" : "";
  const story = FREE.test(t), fancy = FANCY.test(t);
  if (REAL.test(t)) return story || /కథ|story|చెప్పు|cheppu|tell/i.test(t) ? "true" : "";
  if (story || fancy) return MINE.test(t) ? "mixed" : "free";
  return SAMPLE.test(t) ? "sample" : "";
}
/** The world of the talk now: "ఇంకా చెప్పు" after a story is still the story. */
function mode(messages) {
  const said = (Array.isArray(messages) ? messages : [{ role: "user", content: messages }]).filter(m => m && m.role !== "assistant").map(m => typeof m.content === "string" ? m.content : "");
  const last = said[said.length - 1] || "", m = one(last); if (m) return m;
  // what they say about the story just told: "more", or "add fun, it was boring" (any length; a talk about the story is still the story)
  const wish = wishes(last).length > 0 && !WORK.test(last);
  if (wish || (MORE.test(bare(last).trim()) && bare(last).length < 60 && !WORK.test(last))) for (const s of said.slice(-4, -1).reverse()) { const k = one(s); if (k) return k === "sample" ? "" : k; if (!MORE.test(bare(s).trim()) && !wishes(s).length) break; }
  return "";
}
const ALWAYS = " Even inside it, never give a medicine dose, a law, a price, a phone number or a date as if it were real, and never remember anything from it as a fact about the person.";
const RULES = {
  free: "IMAGINATION IS ON (this message only; it goes before the rule about never making things up): they asked for something imagined, so invent freely — people, names, places, talk, weather, what happens, even animals that speak. That is not lying: you both know it is a story. Be exact and alive (a name, a smell, one small odd detail), give someone a want and a trouble, and an end they didn't see coming. Tell the whole of it, unless they asked for a short one (a poem or riddle: as long as it needs). Use your own new story, not a known film, book or song. Make up the names; no real living person, party, office or company does anything in it. If they ask 'is it true?', say plainly that you imagined it." + ALWAYS,
  true: "A TRUE STORY WAS ASKED (a real person, history, or a sacred or old tradition): who, when, where and what happened must be what is really known. You may paint the scene (the heat, the crowd, what one may have felt), but say 'బహుశా' / 'we can imagine' for that part. An old epic is told as the well-known telling goes; say that versions differ when they do. If you don't know enough, say so, and offer an imagined story instead. Never fill a gap with an invented date, number or quotation.",
  mixed: "A STORY FROM THEIR OWN LIFE: what they told you (people, places, what happened) stays exactly so; imagine only what they didn't say, kindly and never to anyone's shame. At the end say in one short line what you imagined, so they can change it. If one thing from them would make it much better, ask it." + ALWAYS,
  sample: "A SAMPLE WAS ASKED: use made-up details that can't be mistaken for real ones (రామారావు, సర్వే నం. 00/0, 0000-000000) and mark it clearly '(నమూనా / SAMPLE)'. Say which places they must change.",
};
module.exports = { mode, one, rule: m => RULES[m] || "", free: m => m === "free" || m === "mixed" };
