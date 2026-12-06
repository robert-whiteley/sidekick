#!/usr/bin/env bash
# Android emulator checks (.github/workflows/android-emu.yml): installs the x86_64 test build on an
# emulator, gives it the models, and drives the real app through the chat the way a person would
# (typing, tapping, sharing files in), reading the screen with uiautomator and the app's log.
#
#   scripts/android-emu.sh setup <apk> <models dir>   install, push models and made-up test files
#   scripts/android-emu.sh run [<flow> ...]           first_run, then those flows (default: all)
#   scripts/android-emu.sh list                       the flow names
#
# Each flow prints PASS or FAIL into $LOGS/results.txt with a screenshot ($LOGS/<flow>.png); the
# app's log is $LOGS/app.log. Exit 1 if any flow failed or the app crashed. Everything runs on the
# emulator only (ANDROID_SERIAL, default emulator-5554): never point it at a phone.
set -uo pipefail

PKG=app.ondevice.sidekick
LOGS=${LOGS:-$PWD/logs}
SERIAL=${ANDROID_SERIAL:-emulator-5554}
HERE=$(cd "$(dirname "$0")" && pwd)
UI="$HERE/android-ui.py"
EXT=/sdcard/Android/data/$PKG/files
TEST=$EXT/sk-test
# The emulator runs the model on its CPU, so answers take minutes; every wait is generous.
SLOW=${SLOW:-600}
mkdir -p "$LOGS"
DUMP="$LOGS/.ui.xml"
FILES=${FILES:-$PWD/test-files}

# No stdin for adb: it would eat the input of a `while read` loop.
A() { adb -s "$SERIAL" "$@" </dev/null; }
note() { echo "[$(date +%T)] $*"; }

# ---------- the screen ----------
dump() {
  local i
  for i in 1 2 3 4 5; do
    if A shell uiautomator dump /sdcard/sk-ui.xml >/dev/null 2>&1 &&
      A shell cat /sdcard/sk-ui.xml >"$DUMP" 2>/dev/null && grep -q '<hierarchy' "$DUMP"; then
      return 0
    fi
    sleep 1
  done
  : >"$DUMP"
  return 1
}
has() { dump && python3 "$UI" has "$DUMP" "$1"; }
where() { dump && python3 "$UI" find "$DUMP" "$1"; }
texts() { dump && python3 "$UI" texts "$DUMP"; }
tap() {
  local c
  c=$(where "$1") || { note "nothing matching '$1' on screen"; return 1; }
  # shellcheck disable=SC2086
  A shell input tap $c
}
# wait_for <regex> [<seconds>]: until a text or label on screen contains a match.
wait_for() {
  local end=$((SECONDS + ${2:-$SLOW}))
  until has "$1"; do
    [ $SECONDS -ge $end ] && { note "timed out waiting for /$1/"; return 1; }
    not_responding
    sleep 3
  done
}
# not_responding: a slow emulator sometimes shows "<app> isn't responding", most often the
# launcher while it boots, again and again. Sidekick gets Wait (as a user would give it); any
# other app is closed, so the dialog stops coming back and Sidekick can come to the front.
not_responding() {
  local c what
  grep -q 'isn.t responding' "$DUMP" 2>/dev/null || return 0
  what=$(python3 "$UI" texts "$DUMP" | grep -m1 'isn.t responding')
  if [[ $what == Sidekick* ]]; then
    c=$(python3 "$UI" find "$DUMP" '^Wait$') || return 0
  else
    c=$(python3 "$UI" find "$DUMP" '^Close app$') || return 0
  fi
  note "not responding: $what"
  # shellcheck disable=SC2086
  A shell input tap $c
  sleep 2
  [[ $what == Sidekick* ]] || A shell am start -n "$PKG/.MainActivity" >/dev/null 2>&1
}
wait_gone() {
  local end=$((SECONDS + ${2:-60}))
  while has "$1"; do
    [ $SECONDS -ge $end ] && { note "still on screen: /$1/"; return 1; }
    sleep 2
  done
}
shot() { A exec-out screencap -p >"$LOGS/$1.png" 2>/dev/null || true; }
type_text() {
  # adb's input text: spaces as %s, shell characters escaped (as scripts/phone-input.sh does).
  A shell input text "$(printf '%s' "$1" | sed "s/ /%s/g; s/['\"&|;<>()\$\`\\\\?*]/\\\\&/g")"
}
keyboard_down() {
  A shell dumpsys input_method | grep -q 'mInputShown=true' && A shell input keyevent KEYCODE_BACK
  sleep 1
}
home() {
  local i
  for i in 1 2 3 4; do
    # The chat's own header button: other pages have an "Ask Sidekick" bar too.
    has '^Menu$' && return 0
    A shell input keyevent KEYCODE_BACK
    sleep 1.5
  done
  A shell am start -n "$PKG/.MainActivity" >/dev/null 2>&1
  wait_for '^Menu$' 60
}

# ---------- the app's log ----------
answers() {
  local n
  n=$(grep -acE '\[ask\] (text|photo|stopped|failed)' "$LOGS/app.log" 2>/dev/null)
  echo "${n:-0}"
}
# wait_answers <count> [<seconds>]: until that many answers have finished since the run began.
wait_answers() {
  local end=$((SECONDS + ${2:-$SLOW}))
  until [ "$(answers)" -ge "$1" ]; do
    [ $SECONDS -ge $end ] && { note "timed out waiting for answer $1"; return 1; }
    # An approval card (Ask before using other apps) waits for a tap: the flows allow it, as a
    # person would. Only the card with "Allow for this request" (never a send or a delete).
    has '^Allow for this request$' && tap '^Allow$' >/dev/null
    sleep 3
  done
}
logged() { grep -aqE "$1" "$LOGS/app.log"; }
wait_log() {
  local end=$((SECONDS + ${2:-$SLOW}))
  until logged "$1"; do
    [ $SECONDS -ge $end ] && { note "timed out waiting for log /$1/"; return 1; }
    sleep 3
  done
}
# ask <question>: types it into the chat and sends it; then waits for its answer to finish.
send() {
  # While an answer streams, the screen never settles and uiautomator often can't read it, so
  # this reads the screen only when it must: the field is tapped only when the keyboard is down,
  # and the message goes with the Send button (the keyboard's Return is a new line).
  if ! A shell dumpsys input_method | grep -q 'mInputShown=true'; then
    tap '^(Ask Sidekick|Ask about it)$' || { home && tap '^(Ask Sidekick|Ask about it)$'; } || return 1
    sleep 1
  fi
  type_text "$1"
  sleep 2
  # Return is a new line in the field, so only the Send button sends: read a few times (a
  # streaming answer can hide the screen from uiautomator), else tap where Send was last seen.
  local c='' i
  # One look when its place is already known (each failed look costs seconds of the answer).
  for i in 1 ${SEND_AT:+stop} 2 3 4 5 6; do
    [ "$i" = stop ] && break
    c=$(where '^Send$') && break
    c=''
    sleep 1
  done
  [ -n "$c" ] && SEND_AT=$c
  [ -n "${SEND_AT:-}" ] || { note 'no Send button found'; return 1; }
  # shellcheck disable=SC2086
  A shell input tap $SEND_AT
}
# idle: until no answer is running (no Stop button), so each flow starts on a quiet chat.
idle() { wait_gone '^Stop$' "${1:-$SLOW}"; }
ask() {
  local n
  n=$(($(answers) + 1))
  send "$1" || return 1
  wait_answers "$n" "${2:-$SLOW}"
  sleep 3
}
bench() {
  A shell "am start -a android.intent.action.VIEW -d 'sidekick://bench?$1&t=$(date +%s)'" >/dev/null
}
# share <file in sk-test> <mime>: shares a test file into Sidekick, as the share menu does.
share() {
  A shell am start -a android.intent.action.SEND -t "$2" \
    --eu android.intent.extra.STREAM "file://$TEST/$1" -n "$PKG/.MainActivity" >/dev/null
}

# ---------- flows ----------
FLOWS=(first_run interpreter_closed pasted_table file_types recording_play settings_by_voice
  web_no offline_queue folder_search send_queue delete_confirm screens decide)

flow_first_run() {
  local i
  for i in 1 2 3; do
    A shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
    # The rest of the first-run downloads (speech, photo text) come from the internet here.
    wait_for 'Getting Sidekick ready|Ask Sidekick' 120 && break
    [ $i = 3 ] && return 1
  done
  shot first_run_setup
  # Some emulator boots come up on mobile data, not Wi-Fi: then the app asks first, as on a phone.
  sleep 5
  has '^Download now$' && { note 'on mobile data: Download now'; tap '^Download now$'; }
  # The rest of the downloads take a few minutes on a runner; a download error fails at once.
  local end=$((SECONDS + 600))
  until has '^Ask Sidekick$'; do
    grep -q 'could not be downloaded' "$DUMP" && { note "download failed: $(grep -o '[^"]*could not be downloaded[^"]*' "$DUMP" | head -1)"; return 1; }
    [ $SECONDS -ge $end ] && { note 'first-run downloads not done after 10 minutes'; return 1; }
    # The picker of what Sidekick may use holds the chat until it is answered: Not now asks the
    # phone for nothing (a ticked item is asked only when Allow is tapped).
    # The buttons sit under the list, below the screen's edge: scroll down to them.
    if has 'What should Sidekick be able to use'; then
      has '^Not now$' || A shell input swipe 540 1700 540 400 300
      has '^Not now$' && { note 'integration picker: Not now'; tap '^Not now$'; }
    fi
    not_responding
    sleep 5
  done
  wait_for 'Remind me to call Mum at 6' 60 || return 1
  bench 'run=flows&only=db'
  wait_log '\[flows\] \{"step":"db","ok":true' 300 || return 1
  home
}

flow_interpreter_closed() {
  ask 'Stop the interpreter' || return 1
  wait_for "interpreter isn.t open" 60
}

flow_pasted_table() {
  # Shared text goes into the chat box as it is (tabs and lines kept), like a paste.
  A shell "am start -a android.intent.action.SEND -t text/plain -n $PKG/.MainActivity \
    --es android.intent.extra.TEXT \"\$(cat $TEST/sk-test-table.txt)\"" >/dev/null
  wait_for 'What is the total cost for each team' 60 || return 1
  local n=$(($(answers) + 1))
  tap '^Send$' || return 1
  wait_answers "$n" || return 1
  sleep 3
  local t
  t=$(texts)
  local miss=0 v
  for v in '31\.49' '33\.35' '15\.24'; do
    echo "$t" | grep -qE "$v" || { note "no $v in the answer"; miss=1; }
  done
  return $miss
}

flow_file_types() {
  local fail=0 f mime q want
  while IFS='|' read -r f mime q want; do
    note "file $f"
    share "$f" "$mime"
    if ! wait_for '^Ask about it$' 60; then
      fail=1
      continue
    fi
    if ! ask "$q"; then
      fail=1
    elif ! has "$want"; then
      note "$f: no /$want/ in the answer"
      fail=1
    fi
    shot "file_${f##*.}"
    tap '^Stop asking about this$' >/dev/null 2>&1 || true
    sleep 1
  done <<'EOF'
sk-test-letter.docx|application/vnd.openxmlformats-officedocument.wordprocessingml.document|What is the entry fee per rower?|12
sk-test-prices.xlsx|application/vnd.openxmlformats-officedocument.spreadsheetml.sheet|What is the total of the net prices?|195
sk-test-runs.csv|text/csv|How many kilometres did I run in total?|25[.,]8
sk-test-slides.pptx|application/vnd.openxmlformats-officedocument.presentationml.presentation|How much of the budget was spent?|41[ ,.]?300
sk-test-story.epub|application/epub+zip|What is the fox called?|Tobble
sk-test-bundle.zip|application/zip|What is on the packing list?|[Tt]ent
sk-test-data.qzx|application/octet-stream|What is in this file?|qzx|read|open|binary|kind
EOF
  return $fail
}

flow_recording_play() {
  bench 'run=flows&only=heard'
  wait_log '\[flows\] \{"step":"heard","ok":true' 300 || return 1
  home || return 1
  ask 'What did Tom say about the plumber?' || return 1
  has 'Tuesday' || { note 'the answer does not say Tuesday'; return 1; }
  # The play button is added once a short model check has picked the line the answer used.
  wait_for '^Play the recording$' 300
}

flow_settings_by_voice() {
  ask 'Turn on online lookup' || return 1
  wait_for '^Approve$' 30 || { note 'no Approve card: not routed to the setting'; return 1; }
  shot settings_approve_card
  sleep 2 # Approve works only after a short wait
  tap '^Approve$' || return 1
  wait_for 'Done: turn on online lookup|is now on' 60
}

flow_web_no() {
  # With Online off, every question gets an answer from the phone and, when the model thinks it
  # needed the web, the browser link: a question the model sends to the web straight away, or the
  # short WEB/NO check after an answer (it must finish and log its result).
  has '^Online: ' && { tap '^Online: .*' || return 1; }
  wait_for '^Offline: answers come only' 30 || return 1
  local q fail=0 n l end
  for q in 'Who won the 2026 Tour de France?' 'What is 17 times 23?' 'What did I do yesterday?'; do
    n=$(grep -ac 'offline answer' "$LOGS/app.log")
    l=$(grep -ac '\[decide\] answer (' "$LOGS/app.log")
    ask "$q" || { fail=1; continue; }
    if [ "$(grep -ac '\[decide\] answer (' "$LOGS/app.log")" -le "$l" ]; then
      note "$q: $(grep -ao '\[decide\] [a-z:_ ]*' "$LOGS/app.log" | tail -1), not a general answer (a tool, a lookup or memory), so no WEB/NO check"
      continue
    fi
    end=$((SECONDS + 120))
    until [ "$(grep -ac 'offline answer' "$LOGS/app.log")" -gt "$n" ]; do
      [ $SECONDS -ge $end ] && { note "no WEB/NO result after: $q"; fail=1; break; }
      sleep 3
    done
    note "$q: $(grep -ao 'offline answer: .*' "$LOGS/app.log" | tail -1)"
  done
  keyboard_down
  online_on || fail=1
  return $fail
}
# online_on: online lookup on, with the chat's Online button (as a user would).
online_on() {
  has '^Online: ' && return 0
  tap '^Offline: answers come only.*' || return 1
  wait_for '^Online: ' 30
}

flow_offline_queue() {
  # Airplane mode, as on a phone: the app goes by the system's network state. Online lookup on
  # first, or the weather would be answered offline instead of queued.
  online_on || return 1
  A shell cmd connectivity airplane-mode enable
  sleep 5
  local ok=0
  send "What's the weather in Leeds tomorrow?" || ok=1
  if [ $ok = 0 ]; then
    wait_for 'Waiting for the internet' "$SLOW" || ok=1
    shot offline_waiting
    [ $ok = 0 ] && { tap '^Cancel$' || ok=1; }
    [ $ok = 0 ] && { wait_gone 'Waiting for the internet' 30 || ok=1; }
  fi
  A shell cmd connectivity airplane-mode disable
  local end=$((SECONDS + 60))
  until A shell ping -c 1 -W 2 8.8.8.8 >/dev/null 2>&1 || [ $SECONDS -ge $end ]; do sleep 2; done
  return $ok
}

flow_folder_search() {
  A shell mkdir -p /sdcard/Documents
  A push "$FILES/folder/." /sdcard/Documents/ >/dev/null || return 1
  A shell "am start -a android.intent.action.VIEW -d 'sidekick://settings/phone-search'" >/dev/null
  wait_for '^Search folders I choose$' 60 || return 1
  has '^Add Documents$' || tap '^Search folders I choose$' || return 1
  wait_for '^Add Documents$' 30 || return 1
  tap '^Add Documents$' || return 1
  # The phone's own folder picker (DocumentsUI), opened at Documents.
  wait_for '^Use this folder$' 60 || return 1
  shot folder_picker
  tap '^Use this folder$' || return 1
  wait_for '^Allow$' 30 || return 1
  tap '^Allow$' || return 1
  wait_for '[1-9][0-9]* passages read' 300 || return 1
  home || return 1
  ask 'Find my latest invoice from Acme and tell me the total' || return 1
  has '184[.,]5' || { note 'no 184.50 in the answer'; return 1; }
}

flow_send_queue() {
  # Two things, checked apart so the model's answer length can't make them race:
  # 1. a message sent while an answer is being written waits its turn and is answered after it;
  # 2. Stop ends an answer part-way and leaves it marked Stopped.
  local before try look stopped
  before=$(answers)
  send 'Write a 450 word story about a lighthouse keeper named Tamsin' || return 1
  wait_for '^Stop$' 120 || { note 'no Stop while the story was being written'; return 1; }
  send 'What is the capital of France?' || return 1
  wait_answers $((before + 2)) || return 1
  sleep 3
  has 'Paris' || { note 'the queued question was not answered'; return 1; }
  # Stop: tapped as soon as it shows (the composer's, the last on the screen). An answer that ends
  # before the tap lands is asked for again.
  for try in 1 2 3; do
    before=$(answers)
    send 'Write a 600 word story about a baker named Olu' || return 1
    stopped=''
    for look in 1 2 3 4 5 6 7 8 9 10; do
      [ "$(answers)" -gt "$before" ] && break
      local at
      # For the first looks, only once the sent message has left the field (no Send button):
      # until then the row still has Send in it, and as it goes Stop moves right and the
      # paperclip takes its place (a tap there once opened the file picker instead of stopping).
      if dump && { [ "$look" -gt 3 ] || ! python3 "$UI" has "$DUMP" '^Send$'; } &&
        at=$(python3 "$UI" findlast "$DUMP" '^Stop$'); then
        # shellcheck disable=SC2086
        set -- $at
        A shell input tap "$1" "$2"
        note "tapped Stop at $1,$2 (try $try, look $look)"
        stopped=1
        break
      fi
      sleep 1
    done
    wait_answers $((before + 1)) || return 1
    sleep 3
    if [ -n "$stopped" ] && has '^Stopped$'; then return 0; fi
    note "try $try: the answer ended before Stop took effect"
  done
  note 'Stop never ended an answer part-way'
  return 1
}

flow_delete_confirm() {
  ask 'Delete everything from the last hour' || return 1
  wait_for 'Type DELETE to confirm' 30 || { note 'no DELETE sheet: not routed to deleting'; return 1; }
  shot delete_sheet
  tap '^DELETE$' || return 1 # the empty field shows DELETE as its hint
  sleep 1
  type_text 'DELETE'
  sleep 1
  keyboard_down
  # Case matters here: the field now holds DELETE, and a tap on it brings the keyboard back.
  tap '(?-i:Delete)' || return 1
  wait_gone 'Type DELETE to confirm' 60
}

flow_screens() {
  # Every settings and app page, opened by link: a screenshot and the text of each; fails when a
  # page doesn't open in Sidekick or shows nothing.
  local p fail=0
  for p in settings settings/assistant settings/features settings/models settings/phone-search \
    settings/pictures settings/privacy settings/routines settings/camera settings/advanced \
    settings/connections about storage memory whats-new; do
    A shell "am start -a android.intent.action.VIEW -d 'sidekick://$p'" >/dev/null
    sleep 4
    local name=screen-${p//\//-}
    shot "$name"
    texts >"$LOGS/$name.txt" 2>/dev/null
    if ! A shell dumpsys window | grep -a 'mCurrentFocus' | grep -q "$PKG" ||
      [ "$(grep -c . "$LOGS/$name.txt")" -lt 3 ]; then
      note "page $p did not open"
      fail=1
    fi
  done
  home
  return $fail
}

flow_decide() {
  # The decide bench (every routing item in src/engine/decide-bench.ts) with the app's prompt:
  # each item's result goes to decide.jsonl and the score to results.txt. Fails only when the
  # bench doesn't finish; the score is for reading, as on a phone.
  local n
  n=$(grep -ac '\[bench\] decide done' "$LOGS/app.log")
  # DECIDE_PART=k/n: one of n parts of the bench, for jobs side by side (src/engine/bench-part.ts).
  bench "run=decide&variant=app${DECIDE_PART:+&part=$DECIDE_PART}"
  local end=$((SECONDS + 7000))
  until [ "$(grep -ac '\[bench\] decide done' "$LOGS/app.log")" -gt "$n" ]; do
    logged 'decide failed' && { note 'the decide bench failed'; return 1; }
    [ $SECONDS -ge $end ] && { note 'the decide bench did not finish'; return 1; }
    sleep 20
  done
  grep -ao '\[decide\] {.*' "$LOGS/app.log" | cut -c10- >"$LOGS/decide.jsonl"
  grep -ao '\[decide\] summary .*' "$LOGS/app.log" | tail -1 | sed 's/^\[decide\] summary //' |
    python3 -c 'import json, sys; s = json.load(sys.stdin); print("decide %s: %d/%d right, %d ms each" % (sys.argv[1] or "all", s["ok"], s["scored"], s["avgMs"]))' "${DECIDE_PART:-}" |
    tee -a "$LOGS/results.txt"
}

# ---------- commands ----------
case "${1:-}" in
  setup)
    apk=$2 models=$3
    A install -r -g "$apk" || exit 1
    A shell pm grant "$PKG" android.permission.POST_NOTIFICATIONS 2>/dev/null || true
    A shell svc wifi enable 2>/dev/null || true
    # The app's external folder must be made by Android for the app: one adb makes first can be
    # out of the app's reach, so it sees none of the models pushed there and its downloads fail
    # (EACCES). One start in airplane mode (nothing downloads) makes it; then the app is stopped.
    A shell cmd connectivity airplane-mode enable
    A shell am start -n "$PKG/.MainActivity" >/dev/null
    end=$((SECONDS + 120))
    until A shell ls -d "$EXT" >/dev/null 2>&1 || [ $SECONDS -ge $end ]; do sleep 2; done
    sleep 3
    A shell am force-stop "$PKG"
    A shell cmd connectivity airplane-mode disable
    A shell ls -ld "$EXT" || exit 1
    A shell mkdir -p "$EXT/models" "$TEST"
    # The chat model and memory search as a finished download leaves them; the rest of the
    # first-run downloads come from the internet in first_run.
    for f in "$models"/*.litertlm; do A push "$f" "$EXT/models/" >/dev/null || exit 1; done
    python3 "$HERE/android-test-files.py" "$FILES" >/dev/null || exit 1
    for f in "$FILES"/sk-test-*; do A push "$f" "$TEST/" >/dev/null || exit 1; done
    # Bench links run only with this file (src/app/bench.tsx).
    A shell touch "$EXT/bench-links"
    A shell ls -la "$EXT/models" "$TEST"
    ;;
  run)
    shift
    # first_run always comes first: the other flows need a set-up app (SET_UP=1: the app on this
    # emulator is set up already, as on a laptop emulator used before).
    [ $# -gt 0 ] || set -- "${FLOWS[@]:1}"
    [ "$1" = first_run ] || [ "${SET_UP:-}" = 1 ] || set -- first_run "$@"
    A logcat -c
    A logcat -v time ReactNativeJS:V AndroidRuntime:E '*:S' >"$LOGS/app.log" 2>&1 &
    applog=$!
    A logcat -v time '*:W' >"$LOGS/logcat.log" 2>&1 &
    syslog=$!
    : >"$LOGS/results.txt"
    for f in "$@"; do
      note "flow $f"
      t0=$SECONDS
      [ "$f" = first_run ] || idle >/dev/null || true
      if "flow_$f"; then r=PASS; else r=FAIL; fi
      shot "$f"
      texts >"$LOGS/$f-screen.txt" 2>/dev/null || true
      echo "$r $f ($((SECONDS - t0)) s)" | tee -a "$LOGS/results.txt"
      # A failed flow's last app lines and screen text in the job log too (for sessions that
      # can't download the artefact).
      if [ $r = FAIL ]; then
        grep -aE '\[(ask|decide|llm)\]|SidekickLlm' "$LOGS/app.log" | tail -30 | cut -c1-240 | sed "s/^/  $f log: /"
        grep -a 'SidekickLlm' "$LOGS/logcat.log" | tail -12 | cut -c1-240 | sed "s/^/  $f native: /"
        tr '\n' ' ' <"$LOGS/$f-screen.txt" | tail -c 1800 | sed "s/^/  $f screen: /"
        echo
      fi
      [ "$f" = first_run ] && [ $r = FAIL ] && break # nothing else can run without it
      home >/dev/null 2>&1 || true
    done
    kill "$applog" "$syslog" 2>/dev/null
    grep -aE '\[(ask|decide|flows|bench|interpret|download|setup|llm)\]' "$LOGS/app.log" \
      >"$LOGS/summary.log" || true
    fail=0
    grep -q '^FAIL' "$LOGS/results.txt" && fail=1
    # Only Sidekick's own crashes (uiautomator and system services crash on a busy emulator too).
    if { grep -ahA2 'FATAL EXCEPTION' "$LOGS/logcat.log" | grep -a "Process: $PKG"
      grep -ah 'Fatal signal' "$LOGS/logcat.log" | grep -a 'sidekick)'; } | head -5 | grep .; then
      echo "the app crashed" | tee -a "$LOGS/results.txt"
      fail=1
    fi
    cat "$LOGS/results.txt"
    exit $fail
    ;;
  list) printf '%s\n' "${FLOWS[@]}" ;;
  *)
    sed -n '2,12p' "$0"
    exit 2
    ;;
esac
