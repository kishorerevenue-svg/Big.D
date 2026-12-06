#!/bin/bash
# Habit AI - the home brain link for a Linux machine (e.g. the free Oracle Cloud server). Same as habit-helper.ps1:
# no open ports; it asks the Habit server "any work for me?" over HTTPS, runs it on this machine's Ollama and sends the answer back.
# The pairing key is kept only here, in /etc/habit/home.key (readable only by its owner).
SERVER="${HABIT_SERVER:-https://bigdai.tech}"
OLLAMA="http://127.0.0.1:11434"
KEYF="${HABIT_KEY_FILE:-/etc/habit/home.key}"
NAME="$(hostname | cut -c1-40)"
say() { echo "[$(date +%H:%M:%S)] $*"; }
[ -s "$KEYF" ] || { say "No pairing key in $KEYF. Run the setup again with a new code."; sleep 300; exit 1; }
KEY="$(tr -d '\r\n ' < "$KEYF")"
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
first=1
while true; do
  curl -s -m 5 -o "$T/tags" "$OLLAMA/api/tags" || : > "$T/tags"
  code=$(curl -s -m 40 -o "$T/job" -D "$T/hdr" -w '%{http_code}' -X POST \
    -H "X-Home-Key: $KEY" -H "X-PC-Name: $NAME" -H "Content-Type: application/json" \
    --data-binary @"$T/tags" "$SERVER/api/home/next")
  if [ "$code" = "401" ]; then say "The server asks to pair again: run the setup with a new code."; sleep 120; continue; fi
  if [ "$code" = "204" ]; then [ $first = 1 ] && { say "Connected to the Habit server."; first=0; }; continue; fi
  if [ "$code" != "200" ]; then say "No connection to the server ($code); trying again in 10 s."; sleep 10; continue; fi
  [ $first = 1 ] && { say "Connected to the Habit server."; first=0; }
  h() { grep -i "^$1:" "$T/hdr" | head -1 | cut -d' ' -f2- | tr -d '\r'; }
  id="$(h x-job-id)"; p="$(h x-job-path)"; m="$(h x-job-method)"
  [ -n "$id" ] || continue
  case "$p" in /api/*) ;; *) continue ;; esac            # only Ollama's own API
  t0=$(date +%s)
  if [ "$m" = "GET" ]; then st=$(curl -s -m 300 -o "$T/out" -w '%{http_code}' "$OLLAMA$p")
  else st=$(curl -s -m 300 -o "$T/out" -w '%{http_code}' -H "Content-Type: application/json" --data-binary @"$T/job" "$OLLAMA$p"); fi
  if [ "$st" = "000" ]; then st=502; echo '{"error":"Ollama on this machine did not answer"}' > "$T/out"; fi
  say "answered $p in $(( $(date +%s) - t0 )) s"
  curl -s -m 30 -o /dev/null -X POST -H "X-Home-Key: $KEY" -H "X-Status: $st" -H "Content-Type: application/json" \
    --data-binary @"$T/out" "$SERVER/api/home/done?id=$id" || say "couldn't send the answer back"
done
