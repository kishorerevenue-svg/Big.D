#!/usr/bin/env bash
# The "job box": Claude can't log in to the server, so Claude writes a job into the owner's PRIVATE repo habit-reports
# (file jobs.txt, one job a line: "<id> <job> [number]"), and every 5 minutes the server does it and writes the answer in
# results/<id>.txt. ONLY these jobs exist (nothing else can run, no other commands):
#   report            send a fresh report now
#   logs [lines]      the server's last log lines (errors and output), keys and numbers hidden
#   office-report     office file counts
#   restart           restart the Habit server
#   update            take the newest fixes now (with the same checks as the auto-update)
#   brains            which brains are on
#   disk              disk, memory and load
#   ollama-list       the models on the server's own brain
#   exam              the subject exam now: every brain answers 12 questions (maths, Telugu, science, GK, AP, land, programming, health)
#   mcp-check         is the Claude connector reachable from outside (discovery + /mcp asks for sign-in)
#   junior            the junior programmer looks at the error log now; shows its fix proposals (patches, tested on a copy)
#   junior-mark ID:applied|dropped   mark a junior proposal after Claude's review
#   owner-reports     the problems the owner reported to the pet by talking
#   selftest          run the daily self-test now (every brain + weather, panchangam, news) and show the problem diary
#   open-test         do the big open brains (Groq) answer: the model names Groq has, and one short question each
#   home-link-fix     free port 11435 from an old dead PC link, and make the server drop dead links by itself
#   home-link         is the home PC link (port 11435) open, and does the PC brain answer
#   channels          write today's post in each Habit channel now (news, schemes, farmers, tips)
# It sets itself up: the auto-update (quick-update.sh) adds the 5-minute line to cron when it is missing.
export PATH=/usr/local/bin:/usr/bin:/bin:$PATH
SERVER_DIR="$(cd "$(dirname "$0")" && pwd)"
OUT=/root/habit-reports
REPO="${REPORT_REPO:-kishorerevenue-svg/habit-reports}"
LINE="*/5 * * * * /bin/bash $SERVER_DIR/job-runner.sh >> /root/job-runner.log 2>&1"

if [ "${1:-}" = "--ensure-cron" ]; then
  crontab -l 2>/dev/null | grep -q 'job-runner.sh' || { (crontab -l 2>/dev/null; echo "$LINE") | crontab -; echo "job box: added to cron"; }
  exit 0
fi
if [ "${1:-}" = "--remove" ]; then crontab -l 2>/dev/null | grep -v 'job-runner.sh' | crontab -; echo "Job box is OFF."; exit 0; fi

exec 9>/tmp/habit-reports.lock
flock -w 120 9 || exit 0

val() { grep -E "^$1=" "$SERVER_DIR/.env" 2>/dev/null | tail -1 | cut -d= -f2- | tr -d '"'"'"; }
TOKEN="$(val REPORT_TOKEN)"; [ -z "$TOKEN" ] && exit 0
PORT="$(val PORT)"; PORT="${PORT:-3000}"; URL="http://localhost:$PORT"
ADMIN="$(val ADMIN_PASSWORD)"; TEACH="$(val TEACH_PASSWORD)"
REMOTE="${JOB_REMOTE:-https://x-access-token:${TOKEN}@github.com/${REPO}.git}"
scrub() { sed -E -e 's/(sk-ant-|AIza|AQ\.|hf_|ghp_|github_pat_|gsk_)[A-Za-z0-9_.\-]+/\1***/g' -e 's/\b[0-9]{4}[ -]?[0-9]{4}[ -]?[0-9]{4}\b/#### #### ####/g' -e 's/(\+91[ -]?)?\b[6-9][0-9]{9}\b/##########/g'; }

mkdir -p "$OUT"; cd "$OUT" || exit 1
[ -d .git ] || { git init -q; git checkout -q -b main 2>/dev/null; git config user.name "Habit server"; git config user.email "server@bigdai.tech"; }
git -c credential.helper= fetch -q "$REMOTE" main 2>/dev/null && git reset -q --hard FETCH_HEAD 2>/dev/null
[ -s jobs.txt ] || exit 0

mkdir -p results
did=""
while read -r id job arg; do
  [ -z "$id" ] && continue
  case "$id" in \#*) continue;; esac
  id="$(printf '%s' "$id" | tr -cd 'A-Za-z0-9_-' | cut -c1-40)"; [ -z "$id" ] && continue
  n="$(printf '%s' "${arg:-}" | tr -cd '0-9' | cut -c1-4)"; n="${n:-200}"; [ "$n" -gt 2000 ] && n=2000
  w="$(printf '%s' "${arg:-}" | tr -cd 'a-z0-9:' | cut -c1-40)"      # (a short word argument: letters, numbers, ':')
  f="results/$id.txt"
  {
    echo "Job: $job ${arg:-}   Done: $(date '+%F %T %Z')"
    case "$job" in
      report)        HABIT_LOCKED=1 bash "$SERVER_DIR/report-push.sh" 2>&1 | tail -3; git -c credential.helper= fetch -q "$REMOTE" main 2>/dev/null && git reset -q --soft FETCH_HEAD 2>/dev/null ;;
      logs)          pm2 logs soul-friend --lines "$n" --nostream 2>&1 | scrub ;;
      office-report) node "$SERVER_DIR/office-report.js" 2>&1 ;;
      restart)       pm2 restart soul-friend --update-env 2>&1 | tail -3 ;;
      update)        bash "$SERVER_DIR/quick-update.sh" 2>&1 | tail -10 ;;
      brains)        curl -s -m 20 -H "X-Admin-Key: ${ADMIN:-$TEACH}" "$URL/api/brains" ;;
      mcp-check)     echo "== discovery"; curl -s -m 15 https://bigdai.tech/.well-known/oauth-authorization-server | head -c 400; echo; echo "== /mcp without sign-in (should be 401)"; curl -s -m 15 -o /dev/null -w "%{http_code} %header{www-authenticate}\n" -X POST https://bigdai.tech/mcp ;;
      junior)        curl -s -m 280 -X POST -H "X-Teach-Key: $TEACH" "$URL/api/teach/junior?do=run" | head -c 30000 | scrub ;;
      junior-mark)   curl -s -m 20 -X POST -H "X-Teach-Key: $TEACH" -H "Content-Type: application/json" -d "{\"id\":\"${w%%:*}\"}" "$URL/api/teach/junior?do=${w##*:}" ;;
      school-test)   echo "== course"; curl -s -m 20 "$URL/api/school/track?id=js" | head -c 300; echo; echo "== teacher (Telugu, a wrong answer to lesson 5)"; curl -s -m 90 -X POST -H "Content-Type: application/json" -d '{"track":"js","lesson":"js5","code":"function result(marks) {\n  if (marks > 35) return \"Pass\";\n  return \"Fail\";\n}","output":"Pass\nFail\nFail","lang":"te"}' "$URL/api/school/help" ;;
      owner-reports) curl -s -m 20 -H "X-Teach-Key: $TEACH" "$URL/api/teach/reports" | head -c 20000 | scrub ;;
      selftest)      curl -s -m 150 -X POST -H "X-Admin-Key: ${ADMIN:-$TEACH}" "$URL/api/health-report" ;;
      exam)          curl -s -m 280 -X POST -H "X-Admin-Key: ${ADMIN:-$TEACH}" "$URL/api/health-report?exam=1" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const e=JSON.parse(s).exam;for(const r of e.results)console.log(r.brain,r.right+"/"+r.of,r.ms+"ms/q",r.error?"ERROR "+r.error:"",r.wrong.length?"\n   wrong: "+r.wrong.join(" | "):"")}catch(x){console.log(s.slice(0,400))}})' ;;
      disk)          uptime; free -m; df -h / ;;
      ollama-list)   ollama list 2>&1 ;;
      open-test)     GROQ_API_KEY="$(val GROQ_API_KEY)" GROQ_MODELS="$(val GROQ_MODELS)" node -e '
const k=process.env.GROQ_API_KEY; if(!k){console.log("no GROQ_API_KEY");process.exit(0)}
(async()=>{const r=await fetch("https://api.groq.com/openai/v1/models",{headers:{authorization:"Bearer "+k}}).then(r=>r.json()).catch(e=>({error:e.message}));
console.log("== models Groq has (text):",(r.data||[]).map(m=>m.id).filter(i=>/gpt-oss|qwen|llama|kimi|deepseek|gemma/i.test(i)).join(", ")||JSON.stringify(r).slice(0,200));
const ob=require(process.argv[1]+"/openbrains.js")({});
for(const m of (process.env.GROQ_MODELS||"openai/gpt-oss-120b,qwen/qwen3.8-27b").split(",")){process.env.GROQ_MODELS=m;const t0=Date.now();
 try{const o=await require(process.argv[1]+"/openbrains.js")({}).call({system:"Answer in one short sentence.",messages:[{role:"user",content:"తెలుగులో చెప్పు: వర్షం ఎందుకు పడుతుంది?"}],maxTokens:200,deep:true});console.log("==",m,"OK in",Date.now()-t0,"ms:",o.text.slice(0,160))}
 catch(e){console.log("==",m,"FAILED:",e.status||"",String(e.message).slice(0,160))}}})()' "$SERVER_DIR" 2>&1 | scrub ;;
      home-link-fix) printf 'ClientAliveInterval 30\nClientAliveCountMax 3\n' > /etc/ssh/sshd_config.d/60-habit-alive.conf; (systemctl reload ssh || systemctl reload sshd) 2>&1 | tail -1; echo "dead links are now dropped by the server within ~90 s"; pids="$(ss -tlnpH 'sport = :11435' 2>/dev/null | grep -o 'pid=[0-9]*' | cut -d= -f2 | sort -u)"; if [ -n "$pids" ]; then for p in $pids; do echo "freeing 11435: stopping old link (pid $p)"; kill "$p"; done; else echo "11435 was already free"; fi; sleep 3; ss -tln | grep ":11435 " || echo "11435 is free now; the PC link will take it within 20 s" ;;
      ssh-log)       journalctl -u ssh --since "-${n:-20} min" --no-pager 2>&1 | grep -v "Invalid user\|Connection closed by invalid\|preauth" | tail -60 | scrub; echo "== listeners"; ss -tlnp 2>/dev/null | grep -E "sshd|:1143" | scrub ;;
      home-link)     echo "== port"; ss -tln 2>&1 | grep -E ":1143[45] " || echo "11435 not open (PC link not connected)"; echo "== PC brain"; curl -sS -m 15 -w "\n(http %{http_code}, %{time_total}s)" http://127.0.0.1:11435/api/tags 2>&1 | head -c 700; echo; echo "== setting"; grep -c "^HOME_BRAIN_URL=" "$SERVER_DIR/.env" 2>/dev/null; echo "== sshd"; grep -iE "^(AllowTcpForwarding|GatewayPorts|PermitListen)" /etc/ssh/sshd_config /etc/ssh/sshd_config.d/* 2>/dev/null; journalctl -u ssh --since "-40 min" --no-pager 2>/dev/null | grep -iE "forward|11435|Accepted publickey" | tail -6 | scrub ;;
      channels)      for c in news govt farm tips; do echo "== $c"; curl -s -m 120 -X POST -H "Content-Type: application/json" -H "X-Teach-Key: $TEACH" -d "{\"ch\":\"$c\"}" "$URL/api/teach/channels/write" | head -c 600; echo; sleep 8; done ;;
      *)             echo "Unknown job (not on the safe list): $job" ;;
    esac
  } > "$f" 2>&1
  did="$did $id"
done < jobs.txt
: > jobs.txt
git add -A >/dev/null 2>&1
git commit -q -m "jobs done:$did" >/dev/null 2>&1 || true
git -c credential.helper= push -q "$REMOTE" HEAD:main 2>&1 | sed "s/${TOKEN}/***/g" | head -3
echo "$(date '+%F %T') jobs done:$did"
