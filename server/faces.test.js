// 😌 node server/faces.test.js — the pet's new faces, voice colours and story beats (made-up stories only)
const F = require("./faces.js");
let n = 0, bad = 0; const ok = (name, v, got) => { n++; if (!v) { bad++; console.log("❌", name, got === undefined ? "" : JSON.stringify(got).slice(0, 600)); } };
const eq = (name, a, b) => ok(name, JSON.stringify(a) === JSON.stringify(b), a);

// ---- faces: new ones only for an app that draws them
eq("seven new faces", F.NEW, ["calm", "namaste", "sorry", "curious", "determined", "relieved", "storyteller"]);
for (const e of F.NEW) { ok("old app gets an old face for " + e, F.OLD.includes(F.fit(e, undefined)), F.fit(e)); eq("new app keeps " + e, F.fit(e, 2), e); }
eq("sorry is sad on an old app", F.fit("sorry", 1), "sad");
eq("unknown face is happy", [F.fit("zzz", 2), F.fit(undefined)], ["happy", "happy"]);
eq("old faces stay", F.OLD.map(e => F.fit(e)), F.OLD);
ok("the rule names every new face", F.NEW.every(e => F.RULE.includes(e)));

// ---- voice colours
eq("lullaby is slow with long pauses", F.voice("sleepy"), { manner: "lullaby", speed: 0.85, pause: 600 });
ok("sorry is soft and slower", F.voice("sorry").manner === "soft" && F.voice("sorry").speed < 1);
ok("excited is lively and quick", F.voice("excited").manner === "lively" && F.voice("excited").speed > 1 && F.voice("excited").pause < F.voice("calm").pause);
eq("an unknown face sounds usual", F.voice("zzz"), { manner: "usual", speed: 1, pause: 200 });

// ---- sentences: nothing lost
const te = "ఒక అడవిలో చిన్న కుందేలు ఉండేది. ఒక రోజు చీకటి పడింది, కుందేలుకు చాలా భయం వేసింది! అప్పుడు ఒక మిణుగురు పురుగు వచ్చి వెలుగు చూపించింది. కుందేలు హమ్మయ్య అని ఊపిరి పీల్చుకుంది. ఇద్దరూ కలిసి కిలకిలా నవ్వారు. నీతి: కష్టంలో సాయం చేసేవాడే నిజమైన స్నేహితుడు.";
eq("sentences join back", F.sentences(te).join(""), te);
eq("six sentences", F.sentences(te).length, 6);
const en = "Once upon a time a little fox lived near a river. One night he heard a loud roar and was very scared! Suddenly a kind elephant appeared. \"Don't worry,\" said the elephant. The fox was relieved and safe at last. They laughed together all the way home. Good night, little one.";
eq("English sentences join back", F.sentences(en).join(""), en);

// ---- story beats: the face follows the story
let b = F.beats(te, "ఒక కథ చెప్పు", "storyteller");
ok("Telugu beats", b && b.map(x => x.t).join("") === te, b);
eq("Telugu faces in order", b && b.map(x => x.emotion), ["storyteller", "scared", "relieved", "laughing", "calm"]);
ok("every beat has a pause", b.every(x => x.pause >= 100));
b = F.beats(en, "tell me a bedtime story", "happy");
eq("English faces in order", b && b.map(x => x.emotion), ["storyteller", "scared", "surprised", "curious", "relieved", "laughing", "sleepy"]);
ok("English beats keep every word", b.map(x => x.t).join("") === en);
const tg = "Oka chinna ammayi ki school ante bhayam undedi. Kani amma cheppindi, dhairyam ga undu ani. Next day ammayi dhairyam ga school ki vellindi. Teacher navvuthu welcome chesindi. Ammayi chala santosham ga intiki vachindi.";
b = F.beats(tg, "katha cheppu", "happy");
eq("Tenglish faces", b && b.map(x => x.emotion), ["scared", "determined", "laughing", "excited"]);

// ---- no beats where it isn't a story, and words inside other words don't trick it
ok("not a story", !F.beats(te, "what is the weather", "happy"));
ok("short answer", !F.beats("ఒక కథ. అంతే. సరే. బై.", "కథ చెప్పు", "storyteller"));
eq("బాధ్యత is not sad", F.faceOf("ఇది నా బాధ్యత."), "");
eq("ఏడు (seven) is not crying", F.faceOf("అతనికి ఏడు గొర్రెలు ఉన్నాయి."), "");
eq("అభయం is not fear", F.faceOf("దేవుడు అభయం ఇచ్చాడు."), "");
eq("బాధ is sad", F.faceOf("రాముకి చాలా బాధ వేసింది."), "sad");
const long = Array.from({ length: 30 }, (_, i) => (i % 2 ? "He laughed. " : "He was scared. ")).join("");
b = F.beats(long, "story", "storyteller");
ok("at most 12 beats, nothing lost", b && b.length <= 12 && b.map(x => x.t).join("") === long, b && b.length);

// ---- dress: what the phone gets
let o = F.dress({ reply: te, emotion: "storyteller" }, 2, "కథ చెప్పు");
ok("new app: face and beats", o.emotion === "storyteller" && Array.isArray(o.beats) && o.beats.length === 5, o);
o = F.dress({ reply: te, emotion: "storyteller" }, undefined, "కథ చెప్పు");
ok("old app: an old face, no beats", o.emotion === "wink" && !o.beats, o);
o = F.dress({ reply: "క్షమించండి, అది నేను చేయలేను.", emotion: "sorry" }, 2, "ఫ్లైట్ బుక్ చెయ్యి");
ok("new app: sorry, no beats", o.emotion === "sorry" && !o.beats, o);
o = F.dress({ reply: "x", emotion: "happy", beats: [{ t: "a", emotion: "relieved" }] }, 0, "");
ok("old app: beats from elsewhere are taken off", o.emotion === "happy" && !o.beats, o);
o = F.dress({ reply: "x", emotion: "bogus" }, 2, "");
eq("a made-up face becomes happy", o.emotion, "happy");

console.log(bad ? `❌ ${bad} of ${n} failed` : `✅ all ${n} faces checks passed`);
process.exit(bad ? 1 : 0);
