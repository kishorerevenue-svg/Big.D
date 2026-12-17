// 🎬 THE STORY WORKSHOP (the owner, 18 Dec, on Habit's cat-postman story: "imagined wonderfully, but no fun, no excitement, no
// feelings. Add characters, make it cinematic; keep making newer versions by thinking: find where it is boring, where it is
// exciting, which feeling is needed when, and what brings interest").
//   1. flavour()  what kind of story this is (fun, thrill, tender, bedtime, spooky, village, love, courage…): each has its own music
//   2. rule()     how to build it: people with a want and a habit, talk, rising trouble, a quiet moment, a twist that was prepared
//   3. doctor()   the second look: Habit reads its own story like a film editor, marks the dull place, the peak, the missing
//                 feeling and what doesn't hold together — and rewrites it. The better one is told; when no time is left, the first.
//   4. it learns  the weak spots found (and what people ask for: "ఇంకా ఫన్‌గా") are counted — only the kind of weakness, never the
//                 story or who asked — and the commonest go into the next story's instructions. So each version starts better.
const fs = require("fs"), path = require("path");
const bare = t => String(t || "").replace(/[\u200b-\u200d]/g, "");

// [id, words, what leads, how the music goes]      (no limit: add more; the first that fits wins)
const FLAVOURS = [
  ["bedtime", /నిద్ర|జోల|పడుకో|గుడ్ ?నైట్|bedtime|sleep|lullaby|nidra|padukune/i, "calm and wonder", "Small trouble, soft fun, no danger and no loud moments. Each part quieter than the one before; the last lines are slow and warm, and everyone in it is safe and sleepy."],
  ["spooky", /దెయ్యం|భయపెట్టే|హారర్|భూతం|horror|ghost|scary|spooky|deyyam|bhayam ?(ga|puttinche)/i, "a pleasant shiver", "Begin with one ordinary thing that is slightly wrong. Let sounds and waiting do the work, not blood. Three signs, each nearer. Then the turn: what it really was. For children: a funny, harmless answer."],
  ["comedy", /కామెడీ|నవ్వు|ఫన్నీ|సరదా|ఫన్\b|హాస్య|comedy|funny|\bfun\b|laugh|navvu|sarada/i, "laughter", "Someone very serious about something very silly. One running joke that comes back three times, bigger each time, the third time in an unexpected place. Let them misunderstand each other. Nobody is laughed at for their looks, caste, faith, illness or poverty."],
  ["thrill", /థ్రిల్|సస్పెన్స్|యాక్షన్|ఎక్సైట్|సాహస|దొంగ|పోలీస్|డిటెక్టివ్|మిస్టరీ|thrill|suspense|action|excit|adventure|detective|mystery|chase|dongalu?/i, "the racing heart", "Something must be done before a certain moment, and the time is running out. Short sentences when it runs, one long breath before the leap. Every way out closes once. The help comes from something small shown at the start."],
  ["tender", /ఎమోషన్|ఫీలింగ్|బాధ|సెంటిమెంట్|అమ్మ|నాన్న|తాత|కన్నీ|హృదయ|emotion|feeling|sentiment|\bsad\b|touching|mother|father|heart|badha/i, "the lump in the throat", "Show the love by what hands do (a saved piece of food, a mended shoe), never by saying 'he loved her'. One thing left unsaid until late. A quiet scene with almost no words. The end gives hope, not a lecture."],
  ["love", /ప్రేమ|లవ్ స్టోరీ|పెళ్లి|love story|romantic|prema/i, "shy warmth", "Two grown people, a small misunderstanding and a small brave act. Looks, pauses and teasing; clean, as a family can hear it."],
  ["courage", /ధైర్య|స్ఫూర్తి|గెలుపు|మోటివేష|హీరో|మాస్|inspir|motivat|courage|hero|mass|elevation|dhairyam/i, "standing up", "Let them fall first, and truly. Everybody has a reason to say no. The small step they take alone in the dark matters more than the cheering. Build the entry slowly: others talk about them, a sound, a shadow, then they come."],
  ["village", /పల్లె|ఊరి|ఊళ్లో|గ్రామ|రైతు|పొలం|village|farmer|palle|\booru\b/i, "the smell of home", "The well, the tea stall, the bus that is always late, people who know everyone's business. Gentle humour from how people talk. The trouble is small for the world and big for them."],
];
const DEFAULT = ["any", null, "fun, then a racing heart, then warmth", "Let them smile early, worry in the middle, feel something true just before the end, and smile again at the last line."];
/** The flavour asked for: from this message, else from the story talk before it. */
function flavour(messages) {
  const said = (Array.isArray(messages) ? messages : [{ role: "user", content: messages }]).filter(m => m && m.role !== "assistant" && typeof m.content === "string").map(m => bare(m.content));
  for (const t of said.slice(-3).reverse()) { const f = FLAVOURS.find(x => x[1].test(t)); if (f) return f; }
  return DEFAULT;
}

// what can be weak in a story, the words people use for it, and the cure
const WEAK = {
  fun: [/ఫన్|నవ్వు|కామెడీ|సరదా|\bfun|funny|comedy|navvu|sarada/i, "put in one joke that grows out of who they are, and let it come back once"],
  thrill: [/ఎక్సైట్|థ్రిల్|సస్పెన్స్|ఉత్కంఠ|టెన్షన్|excit|thrill|suspense|tension/i, "make the danger last: 4-5 short sentences, a way out that closes, a clock that runs"],
  feeling: [/ఫీలింగ్|ఎమోషన్|బాధ|ప్రేమ|సెంటిమెంట్|feeling|emotion|sentiment|touching/i, "one quiet moment that shows what it means to them, by an action and not by naming the feeling"],
  people: [/క్యారెక్టర్|పాత్ర|character|patra/i, "give each one a want, a habit and a way of talking that nobody else has"],
  talk: [/డైలాగ్|మాటలు|సంభాషణ|dialogue|punch/i, "let them speak: at least 3 lines of talk, each could only be said by that one"],
  picture: [/సినిమాటిక్|సినిమా|విజువల్|సీన్|cinema|visual|scene/i, "write what a camera and a microphone would catch: light, a sound, a close look at one small thing, then the wide view"],
  start: [/మొదలు|ఓపెనింగ్|opening|beginning|starting/i, "begin in the middle of something already going wrong"],
  dull: [/బోర్|సాగదీ|నీరస|boring|\bbore|slow|dull/i, "cut what only explains; every sentence changes something"],
  end: [/ముగింపు|క్లైమాక్స్|ట్విస్ట్|ending|climax|twist|mugimpu/i, "an end that was prepared by a small thing at the start, but not guessed"],
  sense: [/లాజిక్|అర్థం లేదు|logic|sense/i, "what each one does, eats or knows must fit that world; if it is odd on purpose, let someone in the story notice it"],
};
const MOREOF = /(ఇంకా|కొంచెం|మరింత|బాగా|యాడ్|కలుపు|చేర్చు|పెట్టు|మార్చి|మళ్ళీ|గా (చెప్పు|చెయ్యి|చేయి|మార్చు)|లేదు|తక్కువ|more|add|again|better|make it|without|less|inka|konchem|malli|ga cheppu|baaga|baga|ledu)/i;
/** "ఇంకా ఫన్‌గా చెప్పు", "excitement add చేయి", "బోర్ కొట్టింది" right after a story: the weak spots they name ([] = not such a message). */
function wishes(text) {
  const t = bare(text).slice(0, 600); if (t.length < 3) return [];
  const w = Object.entries(WEAK).filter(([, [re]]) => re.test(t)).map(([k]) => k);
  if (w.length && (MOREOF.test(t) || w.includes("dull"))) return w;
  return /^(ఇంకా (బాగా|మంచిగా)|మళ్ళీ (బాగా )?(చెప్పు|రాయి)|better version|inka (baaga|baga|manchiga)|make it better|improve it|కొత్త వెర్షన్|new version|అప్డేట్)/i.test(t.trim()) ? ["dull"] : [];
}

module.exports = function makeStories({ dataDir }) {
  const FILE = path.join(dataDir, "storycraft.json");
  let st = { told: 0, better: 0, kept: 0, weak: {}, asked: {} };
  try { st = Object.assign(st, JSON.parse(fs.readFileSync(FILE, "utf8"))); } catch (e) { }
  const save = () => { try { fs.writeFileSync(FILE, JSON.stringify(st)); } catch (e) { } };
  const count = (box, keys, by = 1) => { for (const k of keys) if (WEAK[k]) box[k] = Math.round(((box[k] || 0) * 0.98 + by) * 100) / 100; };   // (old ones fade: what is mended stops being said)
  /** The weak spots that came most often lately (what people asked for counts three times). */
  const usual = (n = 3) => Object.keys(WEAK).map(k => [k, (st.weak[k] || 0) + 3 * (st.asked[k] || 0)]).filter(([, v]) => v >= 1).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k]) => k);
  const cures = keys => keys.map(k => `${k}: ${WEAK[k][1]}`).join("; ");

  /** How to build this story. [world]: free, mixed or true (a true story keeps its facts; only the telling is crafted). */
  function rule(messages, world) {
    const f = flavour(messages), last = Array.isArray(messages) ? messages[messages.length - 1].content : messages, w = world === "free" || world === "mixed" ? wishes(last) : [];
    if (world === "true") return "TELL IT LIKE A FILM, WITH ONLY THE TRUTH: start at the moment that mattered most, go back to how it came to that, what was at stake, who stood against them; end on what stayed behind. No invented speech.";
    const u = usual().filter(k => !w.includes(k));
    return `BUILD THE STORY LIKE A FILM (think it out silently first; lead with ${f[2]}): ${f[3]} ` +
      "PEOPLE: 2-3, each with something they badly want, one funny or touching habit, and their own way of talking; they speak (3 or more lines of talk). " +
      "SHAPE: a first line that already has a question in it → what they want and what stands in the way → it gets worse twice (not once) → one quiet moment where we feel what it means to them → the big moment, slowed down → an end that a small thing at the start had prepared. " +
      "PICTURES: one sound, one smell or touch, one close look. Never write 'it was exciting' or 'he was sad': make us feel it. The trouble may not be solved in one sentence. Everything must hold together in its own world. 14 to 20 short sentences, good to hear aloud." +
      (u.length ? ` YOUR USUAL WEAK SPOTS (from your last stories; mend them this time): ${cures(u)}.` : "") +
      (w.length ? ` THEY JUST ASKED YOU TO IMPROVE THE STORY ABOVE: keep its people and its idea, and tell the WHOLE story again as a new version with ${cures(w)}. Don't answer with promises or a list of changes: just the new story.` : "");
  }
  /** One line for other story makers (cartoons, reels). */
  const short = () => "Make them care in the first line: someone wants something and something silly or worrying stands in the way; it gets worse once before it gets better; the last line uses a small thing from the first." + (usual(2).length ? " Mend the usual weak spots: " + cures(usual(2)) + "." : "");

  const DOCTOR = (f, world, te) => `You are the story editor of Habit, a pet that tells stories aloud${te ? " in Telugu" : ""}. You get what the person asked and Habit's first version. Read it like a film editor who is easily bored:
1. Where would a listener look away? 2. Where is the peak, and is it over too fast? 3. Which feeling is missing, and exactly where does it belong? 4. Do the people speak, and can you tell them apart with eyes closed? 5. Is there a laugh that comes from who they are? 6. Does anything not hold together? 7. Was the end prepared, or could everyone guess it?
Then write the BETTER version: same idea and same people, ${f[2]} leading. ${f[3]} Cut the dull part, stretch the peak, put the missing feeling where it belongs, let them talk. Not shorter than the first version and never the same text again: at least the peak, the laugh and the end are new. 14 to 22 short sentences, simple spoken ${te ? "Telugu in Telugu script" : "language, the same language as the first version"}, good to hear aloud. Never write 'it was exciting' or name the feeling.${world === "mixed" ? " What the person told about their own life stays exactly so." : ""} Clean for a family; nobody is laughed at for looks, caste, faith, illness or poverty; no real living person; not a known film, book or song.
Reply with only JSON: {"weak":["only from: ${Object.keys(WEAK).join(", ")}"],"reply":"the whole better story","emotion":"the face for its ending","sound":"one of tada, laugh, wow, oops, sad, applause, drumroll, boing, ding, whoosh, or empty"}`;

  const sentences = t => (String(t).match(/[^.!?…।]+[.!?…।]+/g) || []).length, telugu = t => (String(t).match(/[\u0C00-\u0C7F]/g) || []).length;
  /** Is the second version really a whole story in the same language (not cut off, not a comment about the story)? */
  function sound(first, second) {
    const a = String(first || "").trim(), b = String(second || "").trim();
    if (b.length < 200 || sentences(b) < 6 || b.length < Math.min(600, a.length * 0.6) || b.length > 4000) return false;
    if (a.replace(/\s+/g, " ") === b.replace(/\s+/g, " ")) return false;                // (given back unchanged)
    if (telugu(a) > 40 && telugu(b) < b.length * 0.4) return false;
    if (!/[.!?…।"”'’)\]😀-🙏🌀-🗿🚀-🧿]\s*$/u.test(b)) return false;             // (cut in the middle)
    return !/^(ఇదిగో|సరే|here is|sure|better version|the better)/i.test(b) || sentences(b) > 9;
  }
  // (a story told too short needs the second look most of all; a question back, "which story?", is left alone)
  const isStory = t => sentences(t) >= 3 && String(t).length > 120 && !/\?\s*$/.test(String(t));
  /** The second look. [p]: the pet's answer. Gives the better one, or the same when there is no time or it isn't better. */
  async function improve({ p, messages, world, lang, call, parse, until }) {
    const last = messages[messages.length - 1].content;
    if (typeof last !== "string" || (world !== "free" && world !== "mixed") || !p || !isStory(p.reply) || (p.actions || []).length) return p;
    st.told++; const asked = wishes(last); if (asked.length) count(st.asked, asked); save();
    if (until - Date.now() < 12000 || /చిన్న కథ|షార్ట్|short|chinna katha|కవిత|పద్యం|పాట|poem|song|riddle|పొడుపు/i.test(bare(last))) return p;
    try {
      const te = telugu(p.reply) > 40, f = flavour(messages);
      const told = messages.slice(-3, -1).map(m => (m.role === "assistant" ? "Habit told before: " : "They said before: ") + String(typeof m.content === "string" ? m.content : "").slice(0, 1500)).join("\n");
      const r = await call({ system: DOCTOR(f, world, te), messages: [{ role: "user", content: (told ? told + "\n\n" : "") + "THEY ASKED: " + last.slice(0, 600) + (asked.length ? "\n(They want: " + cures(asked) + ")" : "") + "\n\nFIRST VERSION:\n" + p.reply.slice(0, 3500) }], maxTokens: 5000, search: false, patient: true, deadline: until });
      const text = String(r.text || ""), q = parse(text);
      let weak = []; try { weak = (JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)).weak || []).map(String); } catch (e) { }
      if (test && test.busy) { test.first = p.reply; test.weak = weak; }
      count(st.weak, weak.filter(k => WEAK[k]).slice(0, 4));
      if (!q || !sound(p.reply, q.reply)) { st.kept++; save(); if (test && test.busy) test.why = "second version refused: " + (q ? q.reply.length + " letters, " + sentences(q.reply) + " sentences: " + q.reply.slice(0, 1500) : "no story in it"); return p; }
      st.better++; save();
      console.log("Story workshop: a second version was told (weak: " + (weak.join(", ") || "nothing named") + ")");
      return Object.assign({}, p, { reply: q.reply, emotion: q.emotion || p.emotion }, q.sound ? { sound: q.sound } : {});
    } catch (e) { st.kept++; save(); if (test && test.busy) test.why = String(e.message || e).slice(0, 100); console.log("Story workshop: the first version was told (" + String(e.message || e).slice(0, 60) + ")"); return p; }
  }
  const report = () => ({ told: st.told, better: st.better, kept: st.kept, usual: usual(5).map(k => `${k} (${Math.round((st.weak[k] || 0) + (st.asked[k] || 0))})`) });
  // the owner's live check: story-drill:<what to ask> starts one made-up story, story-drill shows both versions (kept in memory only)
  let test = null;
  const drill = ask => q => {   // (several messages: "story request||the story||ఇంకా ఫన్‌గా చెప్పు")
    if (!q) return !test ? "Not run yet: ask with id story-drill:<a story request>." : test.busy ? "Still writing (about a minute)." : test.text;
    test = { busy: true }; const t0 = Date.now(), me = test;
    ask(q).then(p => { me.text = `ASKED: ${q}\nBRAIN: ${p.brain} · ${Math.round((Date.now() - t0) / 1000)} s · face ${p.emotion} · sound ${p.sound || "-"}\n\n--- FIRST ---\n${me.first || "(only one version: no time, or the second look failed)"}\n\n--- TOLD ---\n${p.reply}\n\nweak: ${(me.weak || []).join(", ")} ${me.why || ""}`; }, e => { me.text = "Failed: " + String(e.message || e).slice(0, 200); }).finally(() => { me.busy = false; });
    return "Started: ask with id story-drill in a minute.";
  };
  return { rule, short, improve, drill, report, usual, sound, _st: st };
};
Object.assign(module.exports, { flavour, wishes, FLAVOURS, WEAK });
