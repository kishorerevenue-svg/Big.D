#!/bin/bash
# Free, open (MIT) animation kits Habit learns from and renders with (the owner, 16 Dec 2026: "install them all").
# Cloned at fixed commits into <repo>/kits (not part of our git); each keeps its own LICENSE.
#   animate        cth9191/animate                       story grammar, storyboard, cameras, HTML → MP4
#   anim-skills    artemnovitckii/claude-animation-skills 15 reel styles; zach-d-films = three.js 3D cartoon engine
#   anim-styles    deenukhan/animation-styles            39 styles in Remotion (code only, the sample videos are skipped)
#   social-video   josiahsiegel/claude-plugin-marketplace word-by-word captions with FFmpeg (ffmpeg-* plugins)
REPO_DIR="$(cd "$(dirname "$0")/.." && pwd)"
K="$REPO_DIR/kits"; mkdir -p "$K"
get() {  # name repo commit
  local d="$K/$1"
  if [ "$(git -C "$d" rev-parse HEAD 2>/dev/null)" = "$3" ]; then echo "$1: ok"; return; fi
  rm -rf "$d"; git clone -q --filter=blob:none "https://github.com/$2.git" "$d" && git -C "$d" checkout -q "$3" && echo "$1: installed" || echo "$1: FAILED"
}
get animate      cth9191/animate                        7e5eb56feb2dd573f890e1b7b34748af43d58263
get anim-skills  artemnovitckii/claude-animation-skills e225238a715e5533c0c8f1579eb159a2b849760a
get anim-styles  deenukhan/animation-styles             7f7afbd4c5a216135e51be354cb245dcfabedb3a
get social-video josiahsiegel/claude-plugin-marketplace 5a1b1123b9e50aa9a66a61005ca6fe012cc7442d
rm -rf "$K/anim-styles/media" 2>/dev/null
# the 3D engine's two libraries (three.js + playwright) and its browser
if [ ! -d "$K/anim-skills/kit/node_modules/three" ]; then
  (cd "$K/anim-skills/kit" && npm install --no-audit --no-fund --silent) && echo "3D engine libraries: installed" || echo "3D engine libraries: FAILED"
fi
(cd "$K/anim-skills/kit" && npx playwright install chromium >/dev/null 2>&1) && echo "3D engine browser: ok" || echo "3D engine browser: FAILED"
ln -sfn ../../../kit/node_modules "$K/anim-skills/skills/zach-d-films/engine/node_modules" 2>/dev/null
sha1sum "$REPO_DIR/server/kits.sh" | cut -c1-40 > "$K/.stamp"
echo "kits done"
