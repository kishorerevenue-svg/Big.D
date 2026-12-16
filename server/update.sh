#!/usr/bin/env bash
# Nightly job: get the latest Habit AI code from GitHub, restart if it changed,
# and keep a backup of settings and learned knowledge (last 7 nights).
# Installed by the one-line command in the guide; runs at 3:30 AM server time.
export PATH=/usr/local/bin:/usr/bin:/bin:$PATH
SERVER_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_DIR="$(cd "$SERVER_DIR/.." && pwd)"
BACKUP_DIR=/root/backups

echo "== $(date) =="
mkdir -p "$BACKUP_DIR"
tar czf "$BACKUP_DIR/bigd-$(date +%F).tgz" -C "$SERVER_DIR" --exclude=data/tts --exclude=data/files --exclude=data/letter-papers --exclude=data/piper --exclude=data/cartoons --exclude=data/reels --exclude=data/aivideos --exclude=data/chat-files --exclude=data/habit-gemma .env data 2>/dev/null && echo "backup saved"
ls -1t "$BACKUP_DIR"/bigd-*.tgz 2>/dev/null | tail -n +8 | xargs -r rm -f

# videos in Media need ffmpeg (installed once)
if ! command -v ffmpeg >/dev/null 2>&1 || ! command -v ffprobe >/dev/null 2>&1; then
  echo "installing ffmpeg for videos..."
  DEBIAN_FRONTEND=noninteractive apt-get update -y -q >/dev/null 2>&1
  DEBIAN_FRONTEND=noninteractive apt-get install -y -q ffmpeg >/dev/null 2>&1 && echo "ffmpeg installed" || echo "ffmpeg install failed (will try again next time)"
fi

# our own cartoon maker needs python3 with Pillow (installed once)
if ! python3 -c "import PIL" >/dev/null 2>&1; then
  echo "installing Pillow for the cartoon maker..."
  DEBIAN_FRONTEND=noninteractive apt-get install -y -q python3-pil >/dev/null 2>&1 || { DEBIAN_FRONTEND=noninteractive apt-get update -y -q >/dev/null 2>&1; DEBIAN_FRONTEND=noninteractive apt-get install -y -q python3-pil >/dev/null 2>&1; }
  python3 -c "import PIL" >/dev/null 2>&1 && echo "Pillow installed" || echo "Pillow install failed (will try again next time)"
fi

# the video studio (explainer videos) needs numpy (installed once)
if ! python3 -c "import numpy, scipy" >/dev/null 2>&1; then
  echo "installing numpy for the video studio..."
  DEBIAN_FRONTEND=noninteractive apt-get install -y -q python3-numpy python3-scipy >/dev/null 2>&1 || { DEBIAN_FRONTEND=noninteractive apt-get update -y -q >/dev/null 2>&1; DEBIAN_FRONTEND=noninteractive apt-get install -y -q python3-numpy python3-scipy >/dev/null 2>&1; }
  python3 -c "import numpy, scipy" >/dev/null 2>&1 && echo "numpy and scipy installed" || echo "numpy install failed (will try again next time)"
fi

# reading files for free (no AI): PDFs with text, and Telugu + English OCR for photos and scanned pages (installed once)
if ! command -v pdftotext >/dev/null 2>&1 || ! command -v tesseract >/dev/null 2>&1 || ! tesseract --list-langs 2>/dev/null | grep -qx tel; then
  echo "installing the free file reader (PDF text, Telugu OCR)..."
  DEBIAN_FRONTEND=noninteractive apt-get install -y -q poppler-utils tesseract-ocr tesseract-ocr-eng tesseract-ocr-tel >/dev/null 2>&1 || { DEBIAN_FRONTEND=noninteractive apt-get update -y -q >/dev/null 2>&1; DEBIAN_FRONTEND=noninteractive apt-get install -y -q poppler-utils tesseract-ocr tesseract-ocr-eng tesseract-ocr-tel >/dev/null 2>&1; }
  command -v tesseract >/dev/null 2>&1 && echo "free file reader installed" || echo "free file reader install failed (will try again next time)"
fi
# old Word (.doc) and Excel (.xls) files from office hard disks: read for free
if ! command -v catdoc >/dev/null 2>&1 || ! command -v antiword >/dev/null 2>&1; then
  echo "installing the old Word/Excel reader (catdoc, antiword)…"
  DEBIAN_FRONTEND=noninteractive apt-get install -y -q catdoc antiword >/dev/null 2>&1 || { DEBIAN_FRONTEND=noninteractive apt-get update -y -q >/dev/null 2>&1; DEBIAN_FRONTEND=noninteractive apt-get install -y -q catdoc antiword >/dev/null 2>&1; }
  command -v catdoc >/dev/null 2>&1 && echo "old Word/Excel reader installed" || echo "old Word/Excel reader install failed (will try again next time)"
fi

cd "$REPO_DIR" || exit 1
# the free animation kits (server/kits.sh), in the background: when they are missing or kits.sh (their pinned versions) changed
# (before the pull: quick-update.sh has already pulled, and a failed pull here must not skip it)
if [ "$(cat "$REPO_DIR/kits/.stamp" 2>/dev/null)" != "$(sha1sum "$SERVER_DIR/kits.sh" | cut -c1-40)" ]; then
  (nohup bash "$SERVER_DIR/kits.sh" > "$SERVER_DIR/data/kits.log" 2>&1 &)
fi
old="$(git rev-parse HEAD)"
git pull -q || { echo "git pull failed"; exit 1; }
new="$(git rev-parse HEAD)"
if [ "$old" != "$new" ] && ! git diff --quiet "$old" "$new" -- server/package.json server/package-lock.json; then
  (cd "$SERVER_DIR" && npm install --omit=dev --no-audit --no-fund) && echo "libraries updated"
fi
# The Habit server must always run, also after the server itself restarted: PM2 brings back its saved list, or starts it.
revived=""
if ! pm2 describe soul-friend >/dev/null 2>&1; then
  revived=1
  pm2 resurrect >/dev/null 2>&1
  pm2 describe soul-friend >/dev/null 2>&1 || (cd "$SERVER_DIR" && pm2 start server.js --name soul-friend >/dev/null 2>&1)
  pm2 save >/dev/null 2>&1
  if pm2 describe soul-friend >/dev/null 2>&1; then echo "✅ the Habit server was stopped: it is running again"
  else echo "⚠️ couldn't start the Habit server. Send a screenshot of: pm2 logs soul-friend --lines 30"; fi
elif [ "$old" != "$new" ]; then
  pm2 restart soul-friend --update-env && echo "updated $old -> $new"
else
  echo "already up to date"
fi
# ...and it starts by itself whenever the server restarts (set up again when it had stopped: an old boot setup may point
# to an old Node or PM2 path)
if command -v systemctl >/dev/null 2>&1 && { [ -n "$revived" ] || ! systemctl is-enabled pm2-root >/dev/null 2>&1; }; then
  pm2 startup systemd -u root --hp /root >/dev/null 2>&1 && pm2 save >/dev/null 2>&1 && echo "✅ the Habit server now starts by itself after a server restart"
fi
