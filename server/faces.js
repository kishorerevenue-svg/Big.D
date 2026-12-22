// 😌 The pet's new faces and voice colours (card c-new-faces, 22 Dec).
// Seven new faces for the new manners: calm, namaste (respectful), sorry, curious, determined, relieved, storyteller.
// An app that doesn't draw them yet gets the nearest old face (it sends no "faces" number), so nobody sees a wrong face.
// A story told by the pet gets "beats": its sentences, each with the face it should show (fear, a laugh, relief…), found
// by code from the words (no AI, Telugu, Tenglish and English); the new app changes the face and the voice line by line.

const OLD = ["happy", "excited", "thinking", "sad", "surprised", "love", "sleepy", "confused",
  "laughing", "angry", "crying", "shy", "cool", "wink", "proud", "scared", "yawning", "dizzy"];
const NEW = ["calm", "namaste", "sorry", "curious", "determined", "relieved", "storyteller"];
const ALL = OLD.concat(NEW);
// the nearest face an older app can draw
const NEAR = { calm: "happy", namaste: "shy", sorry: "sad", curious: "thinking", determined: "proud", relieved: "happy", storyteller: "wink" };
const FACES_VERSION = 2;   // the app sends "faces": 2 when it draws the new faces

/** The face to send: a new face only to an app that draws it. */
function fit(emotion, faces) {
  const e = ALL.includes(emotion) ? emotion : "happy";
  return Number(faces) >= FACES_VERSION ? e : (NEAR[e] || e);
}

// how each face sounds: a manner (soft, steady, lullaby, lively), the speed of the natural voice, and the pause after a line
const VOICE = {
  calm: ["soft", 0.94, 320], namaste: ["steady", 0.95, 300], sorry: ["soft", 0.9, 380], curious: ["lively", 1.02, 200],
  determined: ["steady", 1.0, 220], relieved: ["soft", 0.95, 360], storyteller: ["steady", 0.96, 300],
  sleepy: ["lullaby", 0.85, 600], yawning: ["lullaby", 0.85, 600], sad: ["soft", 0.9, 380], crying: ["soft", 0.9, 400],
  excited: ["lively", 1.06, 120], laughing: ["lively", 1.06, 150], scared: ["lively", 1.06, 180], surprised: ["lively", 1.08, 200],
  love: ["soft", 1.02, 250], proud: ["steady", 1.04, 200]
};
/** { manner, speed, pause } for a face. */
function voice(emotion) {
  const v = VOICE[emotion] || ["usual", 1, 200];
  return { manner: v[0], speed: v[1], pause: v[2] };
}

// ---- story beats: the face of each sentence, from its words
// (Telugu by word stems, never a word inside another: బాధ but not బాధ్యత, ఏడ్చ / ఏడుపు but not ఏడు = seven)
const CUES = [
  ["relieved", /హమ్మయ్య|ఊపిరి పీల్చుకు|ఊపిరి తీసుకు|బతికి బయటపడ|బ్రతికి బయటపడ|ప్రమాదం తప్పింది|క్షేమంగా|సురక్షితంగా|\b(phew|relieved|relief|safe at last|safe and sound|hammayya|kshemanga)\b/i],
  ["scared", /(?<!అ)భయ|వణికి|వణుకు|గజగజ|చీకటి|దెయ్య|భూతం|గర్జ|బుస|\b(scared|afraid|frightened|terrified|fear|trembl\w*|ghost|dark forest|roar\w*|hiss\w*|bhayam|bayam)\b/i],
  ["crying", /ఏడ్చ|ఏడుస్త|ఏడుపు|కన్నీ|వెక్కి|\b(cried|crying|wept|weep\w*|tears|sobb\w*|edchindi|edchadu)\b/i],
  ["sad", /బాధ(?!్య)|దిగులు|దుఃఖ|విచారం|ఒంటరి|\b(sad|sadly|lonely|unhappy|heartbroken|sorrow|badha|digulu)\b/i],
  ["laughing", /నవ్వ|హహ|హాహా|కిలకిల|ఫక్కున|\b(laugh\w*|haha\w*|giggl\w*|chuckl\w*|navv\w*|navvu)\b/i],
  ["angry", /కోప|మండిప|అరిచాడు|అరిచింది|గద్దించ|\b(angry|angrily|furious|shouted|scolded|kopam|kopanga)\b/i],
  ["surprised", /ఆశ్చర్య|అకస్మాత్తుగా|ఒక్కసారిగా|హఠాత్తుగా|అవాక్క|\b(suddenly|surprised|amazed|astonished|all of a sudden|ascharyam|okkasariga)\b/i],
  ["determined", /ధైర్య|పట్టుదల|వదలకుండా|మళ్ళీ ప్రయత్నిం|మళ్లీ ప్రయత్నిం|నిశ్చయించ|\b(brave\w*|courage\w*|never gave up|tried again|determined|made up (his|her|their) mind|dhairyam)\b/i],
  ["curious", /ఏమిటో చూద్దాం|ఏముందో|ఆసక్తి|తెలుసుకోవాల|ఆలోచించ|\b(curious|wondered|what could it be|wanted to know|peeked|alochinch\w*)\b/i],
  ["love", /ప్రేమ|కౌగిలి|హత్తుకు|ముద్దు|\b(love[ds]?|hugg?\w*|cuddl\w*|kissed|prema)\b/i],
  ["excited", /సంతోష|ఆనంద|ఎగిరి గంతే|గంతులు|సంబర|\b(happy|happily|joy\w*|cheer\w*|celebrat\w*|delight\w*|hurray|santosham|anandam)\b/i],
  ["sleepy", /నిద్ర|జోల|ఆవలి|\b(sleep\w*|yawn\w*|good night|lullaby|nidra)\b/i],
  ["calm", /నీతి|శాంత|నెమ్మదిగా|ప్రశాంత|\b(moral|calm\w*|peaceful\w*|quiet\w*|gently|neethi)\b/i]
];
const STORY_ASK = /\b(story|stories|katha|kadha|kathalu|bedtime|fairy tale|tale)\b|కథ|కధ|కతలు|కథలు/i;

/** The sentences of a text, nothing lost: joining them gives the text back. */
function sentences(text) {
  const out = [];
  const re = /[^.!?।\n]*(?:[.!?।]+["”’']?|\n+|$)\s*/g;
  let m;
  while ((m = re.exec(text)) && m[0]) out.push(m[0]);
  return out;
}

/** The face of one sentence (or "" when its words show none). */
function faceOf(s) {
  for (const [face, re] of CUES) if (re.test(s)) return face;
  return "";
}

/** For a story reply: [{ t, emotion }] (consecutive sentences with the same face are one beat), else null.
 *  [q] = what they asked; [emotion] = the face the brain chose for the whole reply. */
function beats(reply, q, emotion) {
  const text = String(reply || "");
  const story = emotion === "storyteller" || STORY_ASK.test(String(q || ""));
  if (!story || text.length < 160) return null;
  const parts = sentences(text);
  if (parts.length < 4) return null;
  const out = [];
  let last = "storyteller";
  parts.forEach((s, i) => {
    let f = faceOf(s);
    if (!f) f = /^\s*["“'‘]/.test(s) ? "curious" : (i === 0 ? "storyteller" : last === "crying" || last === "laughing" || last === "surprised" ? "storyteller" : last);
    last = f;
    const prev = out[out.length - 1];
    if (prev && prev.emotion === f) prev.t += s; else out.push({ t: s, emotion: f });
  });
  // at most 12 beats: the shortest ones join the beat before them
  while (out.length > 12) {
    let k = 1; for (let i = 2; i < out.length; i++) if (out[i].t.length < out[k].t.length) k = i;
    out[k - 1].t += out[k].t; out.splice(k, 1);
  }
  if (out.length < 2) return null;
  return out.map(b => ({ t: b.t, emotion: b.emotion, pause: voice(b.emotion).pause }));
}

/** Fit an answer for the phone that asked: its face (and the faces of its beats), and story beats for a new app. */
function dress(out, faces, q) {
  if (!out || typeof out !== "object") return out;
  const chosen = ALL.includes(out.emotion) ? out.emotion : "happy";
  if (Number(faces) >= FACES_VERSION && typeof out.reply === "string" && !out.beats) {
    const b = beats(out.reply, q, chosen);
    if (b) out.beats = b;
  }
  if (Array.isArray(out.beats)) {
    if (Number(faces) >= FACES_VERSION) out.beats = out.beats.map(b => ({ ...b, emotion: fit(b.emotion, faces) }));
    else delete out.beats;
  }
  out.emotion = fit(chosen, faces);
  return out;
}

const RULE = "Pick the emotion that fits: laughing for jokes, proud when you finished many tasks, shy when praised, sad or crying for bad news, scared for danger, cool when relaxed, wink when playful, yawning or sleepy late at night, dizzy when confused by too much, angry only playfully; calm when explaining something serious or comforting someone, namaste when greeting an elder or thanking someone respectfully, sorry when you apologise or could not do something, curious when you ask them a question or find something interesting, determined when they are working hard for a goal (an exam, a job, a habit), relieved when a worry is over or a problem got solved, storyteller while you tell a story.";

module.exports = { OLD, NEW, ALL, NEAR, FACES_VERSION, fit, voice, beats, sentences, faceOf, dress, RULE };
