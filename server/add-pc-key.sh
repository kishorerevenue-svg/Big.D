#!/usr/bin/env bash
# Lets the owner's home PC reach this server with its SSH key (for the home brain link), with no typing of long lines:
#   bash /root/Big.D/server/add-pc-key.sh     → paste the PC's key line when asked → Enter
# Only a public key line ("ssh-ed25519 …" or "ssh-rsa …") is taken; a key already there isn't added twice.
echo "Paste the PC's key now (it starts with ssh-ed25519) and press Enter:"
IFS= read -r line
# browser terminals add paste markers: drop them, and spaces at the ends
line="$(printf '%s' "$line" | sed -e 's/\x1b\[20[01]~//g' -e 's/\^\[\[20[01]~//g' -e 's/\[20[01]~//g' -e 's/^[[:space:]]*//' -e 's/[[:space:]]*$//')"
case "$line" in
  ssh-ed25519\ *|ssh-rsa\ *|ecdsa-sha2-*) ;;
  *) echo "❌ That isn't a PC key line (it must start with ssh-ed25519). Nothing was added."
     echo "   On the PC run:  type %USERPROFILE%\\.ssh\\id_ed25519.pub | clip   then try again."; exit 1 ;;
esac
mkdir -p /root/.ssh && chmod 700 /root/.ssh
touch /root/.ssh/authorized_keys && chmod 600 /root/.ssh/authorized_keys
if grep -qF "$(printf '%s' "$line" | awk '{print $2}')" /root/.ssh/authorized_keys; then
  echo "✅ ADDED (this key was already there)"
else
  printf '%s\n' "$line" >> /root/.ssh/authorized_keys
  echo "✅ ADDED. Now on the PC run:  ssh root@bigdai.tech echo OK"
fi
