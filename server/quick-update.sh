#!/usr/bin/env bash
# Every 30 minutes: takes Claude's newest server fixes from GitHub by itself (the owner no longer types update.sh each time).
# Safe: every changed server file is checked first; if a check fails, or the server doesn't answer after the restart,
# it goes back to the code that worked and stays there.
# Install once (as root):   bash /root/Big.D/server/quick-update.sh --install
# Remove:                   bash /root/Big.D/server/quick-update.sh --remove
export PATH=/usr/local/bin:/usr/bin:/bin:$PATH
SERVER_DIR="$(cd "$(dirname "$0")" && pwd)"
REPO_DIR="$(cd "$SERVER_DIR/.." && pwd)"
LOG=/root/quick-update.log
LINE="*/30 * * * * /bin/bash $SERVER_DIR/quick-update.sh >> $LOG 2>&1"

if [ "${1:-}" = "--install" ]; then
  (crontab -l 2>/dev/null | grep -v 'quick-update.sh'; echo "$LINE") | crontab -
  echo "✅ Auto-update is ON: every 30 minutes the server takes the newest fixes by itself (log: $LOG)"
  exec /bin/bash "$SERVER_DIR/quick-update.sh"
fi
if [ "${1:-}" = "--remove" ]; then
  crontab -l 2>/dev/null | grep -v 'quick-update.sh' | crontab -
  echo "Auto-update is OFF."; exit 0
fi

# only one at a time
exec 9>/tmp/habit-quick-update.lock
flock -n 9 || exit 0

# the job box (job-runner.sh) sets itself up here: Claude's on-demand jobs, every 5 minutes
[ -f "$SERVER_DIR/job-runner.sh" ] && /bin/bash "$SERVER_DIR/job-runner.sh" --ensure-cron

# what the server's own tools need and update.sh would install (10 Dec: the video studio failed 24 times without numpy,
# because quick updates never ran update.sh): installed once, tried again at most once a day
if ! python3 -c "import numpy, scipy, PIL" >/dev/null 2>&1 && [ "$(cat /root/.habit-pydeps-day 2>/dev/null)" != "$(date +%F)" ]; then
  date +%F > /root/.habit-pydeps-day
  ( DEBIAN_FRONTEND=noninteractive apt-get install -y -q python3-numpy python3-scipy python3-pil >/dev/null 2>&1 || { DEBIAN_FRONTEND=noninteractive apt-get update -y -q >/dev/null 2>&1; DEBIAN_FRONTEND=noninteractive apt-get install -y -q python3-numpy python3-scipy python3-pil >/dev/null 2>&1; }
    python3 -c "import numpy, scipy, PIL" >/dev/null 2>&1 && echo "$(date '+%F %T') numpy, scipy and Pillow installed" || echo "$(date '+%F %T') numpy/scipy install failed (tomorrow again)" ) &
fi

cd "$REPO_DIR" || exit 1
git fetch -q origin main 2>/dev/null || { echo "$(date '+%F %T') fetch failed"; exit 0; }
old="$(git rev-parse HEAD)"; new="$(git rev-parse origin/main)"
GOOD=/root/.habit-good-commit
port="$(grep -E '^PORT=' "$SERVER_DIR/.env" 2>/dev/null | tail -1 | cut -d= -f2)"
answers() { for i in 1 2 3 4 5 6; do sleep 5; curl -sf "http://localhost:${port:-3000}/health" >/dev/null 2>&1 && return 0; done; return 1; }
if [ "$old" = "$new" ]; then
  # nothing new: but if the server isn't answering (an update was stopped halfway), go back to the last code that worked
  if ! curl -sf -m 10 "http://localhost:${port:-3000}/health" >/dev/null 2>&1 && ! answers; then
    good="$(cat $GOOD 2>/dev/null)"
    if [ -n "$good" ] && [ "$good" != "$old" ]; then
      echo "== $(date '+%F %T') ❌ the server isn't answering on ${old:0:7}: going back to ${good:0:7}"
      echo "$old" > /root/.habit-bad-update
      git reset -q --hard "$good"; pm2 restart soul-friend --update-env >/dev/null 2>&1
    else
      echo "== $(date '+%F %T') ❌ the server isn't answering: restarting it"; pm2 restart soul-friend --update-env >/dev/null 2>&1
    fi
  else
    echo "$old" > $GOOD
  fi
  exit 0
fi
BAD=/root/.habit-bad-update
[ "$(cat $BAD 2>/dev/null)" = "$new" ] && exit 0          # this one failed before: wait for Claude's next fix
# (2 Jan) a long job (a video, a paper exam) is running: wait for it — a restart now would lose it. The mark is kept fresh
# every minute by the server; a mark older than 3 minutes is a dead one, and after an hour the update goes ahead anyway.
BUSY=/tmp/habit-busy.json
if [ -f "$BUSY" ] && [ -z "${HABIT_FORCE:-}" ]; then
  age=$(( $(date +%s) - $(stat -c %Y "$BUSY") ))
  since=$(node -e 'try{console.log(Math.round((Date.now()-JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).since)/1000))}catch(e){console.log(0)}' "$BUSY" 2>/dev/null)
  if [ "$age" -lt 180 ] && [ "${since:-0}" -lt 3600 ]; then
    echo "== $(date '+%F %T') new fixes ${old:0:7} -> ${new:0:7} wait: the server is busy ($(node -e 'try{console.log(JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).what)}catch(e){}' "$BUSY" 2>/dev/null)); next try in 4 minutes"
    # one retry waiting at a time (the 30-minute timer alone would leave the new fixes waiting long)
    if [ ! -f /tmp/habit-update-retry ] || [ $(( $(date +%s) - $(stat -c %Y /tmp/habit-update-retry) )) -gt 300 ]; then
      touch /tmp/habit-update-retry; exec 9>&-
      setsid bash -c "sleep 240; rm -f /tmp/habit-update-retry; /bin/bash '$SERVER_DIR/quick-update.sh' >> $LOG 2>&1" < /dev/null > /dev/null 2>&1 &
    fi
    exit 0
  fi
fi
echo "== $(date '+%F %T') new fixes: ${old:0:7} -> ${new:0:7}"

# check every changed server .js file of the new code before using it
bad=""
for f in $(git diff --name-only "$old" "$new" -- 'server/*.js'); do
  [ -f "$f" ] || continue
  tmp="$(mktemp --suffix=.js)"
  git show "$new:$f" > "$tmp" 2>/dev/null && node --check "$tmp" >/dev/null 2>&1 || bad="$bad $f"
  rm -f "$tmp"
done
if [ -n "$bad" ]; then echo "⚠️ not taken (a file doesn't check):$bad"; echo "$new" > $BAD; exit 0; fi

# the full update (backup, tools, libraries, restart) as before
/bin/bash "$SERVER_DIR/update.sh" >/dev/null 2>&1

# does it answer?
ok=""; answers && ok=1
if [ -n "$ok" ]; then
  echo "$new" > $GOOD
  echo "✅ updated to ${new:0:7}, server answers"
else
  echo "❌ server didn't answer after ${new:0:7}: going back to ${old:0:7}"
  echo "$new" > $BAD
  git reset -q --hard "$old"
  pm2 restart soul-friend --update-env >/dev/null 2>&1
fi
