// 🎨 node server/look.test.js — Habit's look: words for AI prompts, the colour grade for our own videos
const L = require("./look.js")(); let bad = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { bad++; console.log("❌", m); } };
for (const s of ["real", "3d", "2d"]) { const w = L.words(s); ok(w.startsWith("Look: ") && w.length > 40 && w.length < 1400, s + " words: " + w.length); }
ok(/procedural noise/.test(L.words("real")) && /roughness/.test(L.words("real")) && /HDRI/.test(L.words("real")) && /dust particles/.test(L.words("real")) && /depth of field/.test(L.words("real")), "the 5 from the reel are in the real look");
ok(!/pixar|disney|dreamworks/i.test(L.words("3d") + L.words("real") + L.words("2d")), "no studio names in the prompts");
for (const [cat, idea, want] of [["kids", "", "3d"], ["cartoon", "", "2d"], ["devotional", "", "real"], ["health", "", "real"], ["cartoon", "a monkey and a mango, 3D animated film look", "3d"], ["cartoon", "త్రీడీ లో కోతి", "3d"], ["kids", "2D drawn style please", "2d"]]) ok(L.styleFor(cat, idea) === want, `style ${cat} «${idea}» → ${L.styleFor(cat, idea)} (want ${want})`);
ok(L.add("water", "real", "ripples with sky reflections") && /ripples/.test(L.words("real")), "the list grows");
L.ready().then(can => {
  if (can) for (const k of ["news", "story", "toon"]) { const g = L.grade(k); ok(/curves=/.test(g) && !/\[|\]|;/.test(g), k + " grade is one plain chain"); }
  ok(/Look: \d+ groups/.test(L.status()), "status");
  console.log(`${n - bad}/${n} right` + (can ? "" : " (ffmpeg here can't grade, grade not tested)")); process.exitCode = bad ? 1 : 0;
});
