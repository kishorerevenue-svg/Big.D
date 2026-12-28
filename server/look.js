// 🎨 HABIT'S LOOK (29 Dec, the owner sent a reel "25+ realistic 3D keywords": procedural noise, normal + roughness,
// HDRI sky + shadows, light + particles, filmic grade + blur — "mana YouTube channel ki pedatava").
// One place for how every Habit video looks, used by everything that makes a video:
//   words(style)   the look words added to every prompt for a video/picture AI (aivideo.js, people's cartoon ideas …)
//   grade(kind)    a cinema colour grade for the videos Habit draws itself with ffmpeg (reels → YouTube channels,
//                  our own cartoons): S-curve, warm light / cool shade, a soft vignette and fine film grain
// The word list is open: data/looks.json can add more words (add()), and every use is counted (status()).
"use strict";
const fs = require("fs");
const path = require("path");
const { execFile } = require("child_process");

// each group: what it does, and its words for each style (real = photo-real, 3d = 3D animation film, 2d = drawn cartoon)
const GROUPS = [
  { key: "surface", what: "ground and walls with real dirt, dust, cracks (procedural noise)",
    real: ["procedural noise on surfaces: uneven dirt road with small stones, dust and tyre marks", "weathered walls with fine cracks and stains"],
    "3d": ["procedural noise textures on the ground and walls (dirt, small stones, worn paint)"], "2d": ["hand-painted texture in the backgrounds"] },
  { key: "material", what: "metal shines, rubber and cloth don't (normal + roughness maps)",
    real: ["physically based materials with normal and roughness maps: metal shines, rubber and cloth stay matte", "fine fabric weave and skin pores"],
    "3d": ["PBR materials with normal and roughness maps: shiny metal, matte rubber, soft cloth"], "2d": [] },
  { key: "sky", what: "a real sky lights the scene, soft natural shadows (HDRI)",
    real: ["lit by a real HDRI sky (warm evening sun)", "soft natural shadows of trees and people on the ground", "ambient occlusion in corners"],
    "3d": ["HDRI sky lighting, warm low sun", "soft realistic shadows and ambient occlusion"], "2d": ["warm sunlight with soft shadows"] },
  { key: "air", what: "light rays through trees, dust floating in the sun",
    real: ["volumetric light rays through the trees", "tiny dust particles floating in the sunlight"],
    "3d": ["volumetric god rays", "floating dust particles catching the sun"], "2d": ["a gentle glow where the sun falls"] },
  { key: "lens", what: "cinema colours, background softly out of focus, motion blur",
    real: ["filmic colour grade", "shallow depth of field, background softly out of focus", "natural motion blur", "shot on a 35mm cinema camera, smooth slow camera move"],
    "3d": ["filmic colour grade", "shallow depth of field", "subtle motion blur", "cinematic animated film look"], "2d": ["rich film colours", "smooth animation"] },
  { key: "life", what: "small living details so the scene doesn't look empty",
    real: ["grass and leaves moving a little in the wind", "small natural details: birds far away, a little smoke from a chimney"],
    "3d": ["leaves and grass moving gently in the wind", "subsurface scattering on skin, expressive eyes"], "2d": ["small background movement (birds, leaves)"] },
];
const STYLES = ["real", "3d", "2d"];

module.exports = function makeLook({ DATA_DIR, FFMPEG } = {}) {
  const BIN = FFMPEG || process.env.FFMPEG_PATH || process.env.FFMPEG || "ffmpeg";
  const F = DATA_DIR ? path.join(DATA_DIR, "looks.json") : "";
  let st = { extra: [], off: [], used: {}, graded: {}, gradeFailed: 0 };
  if (F) try { st = Object.assign(st, JSON.parse(fs.readFileSync(F, "utf8"))); } catch (e) { }
  let saving = null;
  const save = () => { if (!F || saving) return; saving = setTimeout(() => { saving = null; try { fs.writeFileSync(F, JSON.stringify(st, null, 1)); } catch (e) { } }, 2000); if (saving.unref) saving.unref(); };

  const groups = () => GROUPS.map(g => Object.assign({}, g)).concat((st.extra || []).filter(x => x && x.key && !GROUPS.some(g => g.key === x.key)))
    .map(g => { const add = (st.extra || []).find(x => x.key === g.key && GROUPS.some(d => d.key === x.key)); if (add) for (const s of STYLES) g[s] = (g[s] || []).concat(add[s] || []); return g; })
    .filter(g => !(st.off || []).includes(g.key));

  /** The look words for a video/picture AI prompt. style: "real" | "3d" | "2d". */
  function words(style) {
    const s = STYLES.includes(style) ? style : "real";
    const out = [];
    for (const g of groups()) for (const w of (g[s] || [])) if (w && !out.includes(w)) out.push(w);
    st.used[s] = (st.used[s] || 0) + 1; save();
    return out.length ? "Look: " + out.join(", ") + "." : "";
  }
  /** Which style fits a video: its category, and the person's own words when they asked for a look. */
  function styleFor(cat, idea) {
    const t = String(idea || "");
    if (/\b2d\b|2 ?డి|బొమ్మల కార్టూన్|drawn|hand.?drawn/i.test(t)) return "2d";
    if (/\b3d\b|3 ?డి|త్రీడీ|animated film|pixar.?like/i.test(t)) return "3d";
    if (/real|నిజం(గా)? లా|రియల్|photo/i.test(t)) return "real";
    return ({ kids: "3d", cartoon: "2d", stories: "3d", comedy: "2d" })[cat] || "real";
  }
  /** add a word to a group (a new group too); the owner or Claude can grow the list */
  function add(key, style, word) {
    if (!key || !STYLES.includes(style) || !word) return false;
    let g = (st.extra || []).find(x => x.key === key);
    if (!g) { g = { key, what: "" }; st.extra = (st.extra || []).concat(g); }
    g[style] = (g[style] || []).concat(String(word).slice(0, 160)).slice(-20); save(); return true;
  }

  // ---------- the colour grade for our own ffmpeg videos ----------
  // kind "news": gentle (a news picture stays true to what happened) · "story": the full cinema look (photos, AI videos)
  // · "toon": our flat drawn cartoons (warm light, brighter colours, no grain on the flat colours)
  const GRADES = {
    news: "curves=all='0/0.02 0.25/0.235 0.5/0.5 0.75/0.77 1/0.985',colorbalance=rs=-0.015:bs=0.015:rh=0.02:bh=-0.02,eq=saturation=1.04,vignette=angle=PI/12",
    story: "curves=all='0/0.03 0.25/0.22 0.5/0.5 0.75/0.785 1/0.975',colorbalance=rs=-0.03:gs=0.005:bs=0.03:rh=0.035:gh=0.01:bh=-0.035,eq=saturation=1.08,vignette=angle=PI/9,noise=alls=3:allf=t",
    toon: "curves=all='0/0.02 0.5/0.5 0.8/0.83 1/0.99',colorbalance=rh=0.025:bh=-0.025:bs=0.02,eq=saturation=1.1:contrast=1.04,vignette=angle=PI/12",
  };  let can = null;
  /** true when this server's ffmpeg has the filters the grade needs (checked once in a while) */
  function ready() {
    if (can !== null) return Promise.resolve(can);
    return new Promise(res => execFile(BIN, ["-hide_banner", "-filters"], { timeout: 15000, maxBuffer: 8 << 20 }, (e, out) => {
      can = !e && ["curves", "colorbalance", "eq", "vignette", "noise"].every(f => new RegExp("\\s" + f + "\\s").test(String(out)));
      setTimeout(() => { can = null; }, 30 * 60e3).unref();
      res(can);
    }));
  }
  /** The grade as an ffmpeg filter chain ("" when it can't be used). Call ready() once before. */
  function grade(kind) {
    if (can !== true || (st.off || []).includes("grade")) return "";
    const g = GRADES[kind] || GRADES.story;
    st.graded[kind || "story"] = (st.graded[kind || "story"] || 0) + 1; save();
    return g;
  }
  function failed() { st.gradeFailed = (st.gradeFailed || 0) + 1; save(); }

  function status() {
    const g = groups();
    return "🎨 Look: " + g.length + " groups (" + g.map(x => x.key).join(", ") + ") · AI prompts with look words: " +
      STYLES.map(s => s + " " + (st.used[s] || 0)).join(", ") + " · own videos graded: " +
      (Object.keys(st.graded).map(k => k + " " + st.graded[k]).join(", ") || "0") + (st.gradeFailed ? " · grade failed " + st.gradeFailed + " (video made without it)" : "") +
      (can === false ? " · ffmpeg here can't grade" : "");
  }
  return { words, styleFor, add, ready, grade, failed, status, groups, GRADES };
};
module.exports.GROUPS = GROUPS;
// one look for the whole server (every video maker asks for the same one)
let one = null;
module.exports.shared = (DATA_DIR) => one || (one = module.exports({ DATA_DIR }));
