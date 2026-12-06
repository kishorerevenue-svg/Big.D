#!/bin/bash
# Habit AI - make a Linux cloud machine (Oracle Cloud "Always Free", Ubuntu) into Habit's home brain, in one go:
#   1. pair with the Habit server (the 6-digit code from bigdai.tech/teach > Home PC brain > Pair this PC, in HABIT_CODE)
#   2. install Ollama   3. get habit-gemma (through the Habit server, from the owner's private Hugging Face)
#   4. a small backup brain (gemma3:1b)   5. the link runs always (a system service), also after restarts
# Progress: /var/log/habit-setup.log   (the Teach page shows "connected" and the brains when it is done)
set -u
SERVER="${HABIT_SERVER:-https://bigdai.tech}"
RAW="https://raw.githubusercontent.com/kishorerevenue-svg/Big.D/main/pc"
LOG=/var/log/habit-setup.log
exec > >(tee -a "$LOG") 2>&1
say() { echo "[$(date '+%d %b %H:%M:%S')] $*"; }
[ "$(id -u)" = 0 ] || { echo "Run as root (sudo)."; exit 1; }
mkdir -p /etc/habit /opt/habit && chmod 700 /etc/habit

# 1. pairing (first, while the code is fresh: it lasts 10 minutes)
if [ ! -s /etc/habit/home.key ]; then
  CODE="${HABIT_CODE:-}"
  [ -n "$CODE" ] || { read -r -p "6-digit code from the Teach page: " CODE < /dev/tty; }
  for i in 1 2 3 4 5 6; do
    r=$(curl -s -m 20 -X POST -H "Content-Type: application/json" -d "{\"code\":\"$CODE\",\"name\":\"$(hostname | cut -c1-30)\"}" "$SERVER/api/home/pair")
    key=$(echo "$r" | sed -n 's/.*"key":"\([0-9a-f]*\)".*/\1/p')
    if [ -n "$key" ]; then (umask 077; printf '%s' "$key" > /etc/habit/home.key); say "1/5 Paired with Habit ✓"; break; fi
    say "Pairing didn't work yet ($r); trying again in 20 s"; sleep 20
  done
  [ -s /etc/habit/home.key ] || { say "❌ Pairing failed: make a NEW code on the Teach page and run this setup again."; exit 1; }
fi

# 5 (early). the link, so the Teach page shows this machine at once
curl -fsSL "$RAW/habit-helper.sh" -o /opt/habit/habit-helper.sh && chmod 755 /opt/habit/habit-helper.sh
cat > /etc/systemd/system/habit-link.service <<UNIT
[Unit]
Description=Habit AI home brain link
After=network-online.target ollama.service
Wants=network-online.target
[Service]
ExecStart=/opt/habit/habit-helper.sh
Restart=always
RestartSec=10
[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload && systemctl enable --now habit-link && say "Link to Habit is running ✓"

# 2. Ollama
if ! command -v ollama >/dev/null; then
  say "2/5 Installing Ollama..."
  curl -fsSL https://ollama.com/install.sh | sh || { say "❌ Ollama didn't install"; exit 1; }
fi
mkdir -p /etc/systemd/system/ollama.service.d
printf '[Service]\nEnvironment="OLLAMA_KEEP_ALIVE=30m"\nEnvironment="OLLAMA_NUM_PARALLEL=1"\n' > /etc/systemd/system/ollama.service.d/habit.conf
systemctl daemon-reload; systemctl enable --now ollama; systemctl restart ollama; sleep 5
say "2/5 Ollama ✓"

# 3. habit-gemma, through the Habit server (the owner's Hugging Face stays private; no token on this machine)
KEY="$(cat /etc/habit/home.key)"
if ! ollama list | grep -q '^habit-gemma'; then
  say "3/5 Getting habit-gemma (about 3.3 GB; a few minutes)..."
  cd /opt/habit
  curl -fsS -m 60 -H "X-Home-Key: $KEY" "$SERVER/api/home/model?f=modelfile" -o Modelfile || { say "❌ The server couldn't give the Modelfile (is HF_TOKEN saved on the server?)"; }
  curl -fS --retry 5 -C - -H "X-Home-Key: $KEY" "$SERVER/api/home/model?f=gguf" -o habit-gemma.gguf || say "❌ The model download stopped"
  if [ -s habit-gemma.gguf ] && [ -s Modelfile ]; then
    ollama create habit-gemma -f Modelfile && say "3/5 habit-gemma ✓" && rm -f habit-gemma.gguf
  fi
fi

# 4. a small backup brain
ollama pull gemma3:1b >/dev/null 2>&1 && say "4/5 backup brain gemma3:1b ✓"

# a first answer, so it is warm
curl -s -m 300 http://127.0.0.1:11434/api/generate -d '{"model":"habit-gemma","prompt":"నమస్కారం! ఒక్క వాక్యంలో మీరు ఎవరు?","stream":false}' | sed -n 's/.*"response":"\([^"]*\)".*/   habit-gemma says: \1/p'
systemctl restart habit-link
say "5/5 ✅ Done. Habit's own brain runs on this machine. (Log: $LOG)"
