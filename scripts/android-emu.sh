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
#
# The video flows (video_*, docs/retest/feat-vid-rig.md) need the debug build with the replay camera
# (the workflow's video job builds it) and the generated test videos (scripts/video-fixtures, VIDEOS=<dir>
# for setup): a replay feeds Live camera as if it were filmed, the questions of the checklist that need no
# physical camera are asked in the chat, and the answers are scored against the videos' truth files
# (scripts/video-fixtures/emu-score.py). They are not in the default list: they run only by name.
#
# The h2h flow (bench/h2h/README.md) runs the head-to-head assistant tasks for Sidekick: H2H_PART=<part>
# picks one part (bench/h2h/score.py parts), as android-emu.yml's h2h-* jobs do. Also only by name.
# The rows flow (docs/PHONE-ROWS.md) asks the phone retest rows an emulator can answer: ROWS_GROUP=<group>
# picks some (scripts/emu-rows/rows.py groups), as the rows-* jobs do. Also only by name.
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
  # Plain characters go with adb's input text (spaces as %s, shell characters escaped, as
  # scripts/phone-input.sh does). That command throws a NullPointerException on anything outside
  # ASCII, so such text goes the way a shared text does: pushed as a UTF-8 file and handed to the
  # app by the share intent, which puts it in the chat box as it is (flow_pasted_table's path).
  # A long one can be sent before its last letters are typed: TYPE_MAX sends it the same way.
  if printf '%s' "$1" | LC_ALL=C grep -q '[^ -~]' || [ ${#1} -gt "${TYPE_MAX:-100000}" ]; then
    printf '%s' "$1" >"$LOGS/typed.txt"
    A push "$LOGS/typed.txt" "$TEST/sk-typed.txt" >/dev/null || return 1
    A shell "am start -a android.intent.action.SEND -t text/plain -n $PKG/.MainActivity \
      --es android.intent.extra.TEXT \"\$(cat $TEST/sk-typed.txt)\"" >/dev/null
    # Seen in the field before Send: a text that did not arrive fails the step at once.
    wait_for "$(python3 -c 'import re,sys; print(re.escape(sys.argv[1][:4]))' "$1")" 15 || { note "the typed text did not reach the field"; return 1; }
    return 0
  fi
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
    # Another app can have a "More" button as well (Messages): the question box must be there too.
    # Memory has both as well, under a way back that the chat has not.
    has '^More$' && ! has '^Navigate up$' && python3 "$UI" id "$DUMP" ask-box >/dev/null && return 0
    A shell input keyevent KEYCODE_BACK
    sleep 1.5
  done
  A shell am start -n "$PKG/.MainActivity" >/dev/null 2>&1
  wait_for '^More$' 60 && return 0
  # Still not the chat (another app kept the front, or the app hung): start the app afresh.
  note "home: restarting the app"
  A shell input keyevent KEYCODE_HOME
  A shell am force-stop "$PKG"
  A shell am start -n "$PKG/.MainActivity" >/dev/null 2>&1
  wait_for '^More$' 120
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
# The question box: its placeholder follows what is attached (nothing, a file, a picture, the screen).
ASK_FIELD="^(Ask Sidekick|Ask about it|What's on my screen\\?|What's in this picture\\?|What am I looking at\\?)\$"
# tap_field, send_at: the question box itself and its own Send, by their ids in the app (a chip, a
# bubble or a draft card with the same words is not it: tapping a card's Send sends the draft).
send_at() { dump && python3 "$UI" id "$DUMP" ask-send; }
tap_field() {
  local c
  c=$(dump && python3 "$UI" id "$DUMP" ask-box) || { note "no question box on screen"; return 1; }
  # shellcheck disable=SC2086
  A shell input tap $c
}
send() {
  # While an answer streams, the screen never settles and uiautomator often can't read it, so
  # this reads the screen only when it must: the field is tapped only when the keyboard is down,
  # and the message goes with the Send button (the keyboard's Return is a new line).
  if ! A shell dumpsys input_method | grep -q 'mInputShown=true'; then
    tap_field || { home && tap_field; } || return 1
    sleep 1
  fi
  type_text "$1"
  sleep 2
  # A flow's own step between the typing and the Send tap (the video flows start their replay here).
  [ -z "${BEFORE_SEND:-}" ] || "$BEFORE_SEND"
  # Return is a new line in the field, so only the Send button sends: read a few times (a
  # streaming answer can hide the screen from uiautomator), else tap where Send was last seen with
  # the keyboard as it is now (elsewhere a draft card's own Send could be under the finger).
  local c='' i kb
  kb=$(A shell dumpsys input_method | grep -c 'mInputShown=true')
  [ "${SEND_KB:-}" = "$kb" ] || SEND_AT=''
  # One look when its place is already known (each failed look costs seconds of the answer).
  for i in 1 ${SEND_AT:+stop} 2 3 4 5 6; do
    [ "$i" = stop ] && break
    c=$(send_at) && break
    c=''
    sleep 1
  done
  [ -n "$c" ] && { SEND_AT=$c; SEND_KB=$kb; }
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
  web_no offline_queue folder_search send_queue delete_confirm screens idle_cpu decide
  chat_phone chat_control chat_trust chat_start chat_files cold_start rich_cards chat_calendar chat_calendar_odd qol
  language_packs sandbox knowledge_packs blank_chat)
# language_packs is in the default list (the search group): no model needed.
# Only by name (not in the default list): chat_polish, screens_large, media_edit, backup, interp_turns,
# photo_referent, kept_picture, expect_chat, expect_tick, expect_home, expect_textsize, live_info, new_features, screen_text, agent,
# downloads, tasks, tasks_limits, tasks_concurrency, capture_inbox, first_run_large, demo_screens, camera_volume.

# Compound requests (src/engine/agent.ts): the model writes a plan of steps and a step uses what the
# one before it gave. Text tools only (the emulator has no gallery photos): each ends with the second
# step's own words on the screen. By name only: `-f flows=agent` on android-emu/agent-<topic>.
agent_case() {
  local n
  n=$(grep -aEc '\[agent\] [0-9]+ (first )?steps' "$LOGS/app.log")
  ask "$1" || return 1
  idle 120 || true
  local seen=0
  [ "$(grep -aEc '\[agent\] [0-9]+ (first )?steps' "$LOGS/app.log")" -gt "$n" ] && seen=1
  shot "agent_$2"
  if [ $seen = 0 ]; then
    note "agent $2: no plan was written for it"
    return 1
  fi
  texts 2>/dev/null | grep -qE "$3" || { note "agent $2: the screen lacks /$3/"; return 1; }
  note "agent $2: plan run, the second step used the first one's result"
  # The draft card (a message or a timer) is answered first: its own Send would be tapped
  # for the next question's Send otherwise.
  tap '^Cancel$' >/dev/null 2>&1 || true
  sleep 1
}
flow_agent() {
  local fail=0
  # A sum, then a text with the sum in it: the card shows 11.52, nothing is sent without a tap.
  agent_case 'Work out 18% of 64 and text the answer to Sam' sum_text '11\.52' || fail=1
  # A sum, then a text with it, in other words.
  agent_case 'Work out 9 times 7 and message Sam the answer' sum_text3 '63' || fail=1
  # The same shape with other words: a text to someone else.
  agent_case 'Work out 25% of 80 and text the answer to Ann' sum_text2 '20' || fail=1
  grep -aE '\[agent\]' "$LOGS/app.log" | cut -c1-160 | sed 's/^/  app: /' | tail -30
  return $fail
}

# ---------- background tasks (src/engine/tasks.ts; docs/BENCH.md "Background tasks") ----------
# mem_kb: the app's proportional memory now. therm: the phone's thermal status (0 none … 6 shutdown).
mem_kb() { A shell dumpsys meminfo "$PKG" 2>/dev/null | grep -a -m1 'TOTAL' | grep -aoE '[0-9]+' | head -1; }
therm() { A shell dumpsys thermalservice 2>/dev/null | grep -a -m1 'Thermal Status' | grep -aoE '[0-9]+' | head -1; }
# sample_start / sample_stop: memory and heat every 10 s into $LOGS/tasks-samples.txt.
sample_start() {
  : >"$LOGS/tasks-samples.txt"
  ( while true; do echo "$(date +%s) $(mem_kb) $(therm)" >>"$LOGS/tasks-samples.txt"; sleep 10; done ) &
  SAMPLER=$!
}
sample_stop() {
  kill "$SAMPLER" 2>/dev/null
  awk 'NF==3 {if ($2>m) m=$2; if ($3>h) h=$3; n++} END {printf "  samples %d, peak memory %d MB, hottest status %d\n", n, m/1024, h}' "$LOGS/tasks-samples.txt"
}
task_lines() { local n; n=$(grep -aEc "$1" "$LOGS/app.log" 2>/dev/null); echo "${n:-0}"; }
# ended_tasks: tasks that ended (done, waiting for a tap, failed); handed_tasks: tasks handed off so far.
ended_tasks() { task_lines '\[task\] (done|waiting|failed)'; }
handed_tasks() { task_lines '\[task\] handed off'; }
# wait_tasks [<seconds>]: until every task handed off so far has ended (done, waiting or failed).
wait_tasks() {
  local end=$((SECONDS + ${1:-$SLOW}))
  until [ "$(handed_tasks)" -gt 0 ] && [ "$(ended_tasks)" -ge "$(handed_tasks)" ]; do
    [ $SECONDS -ge $end ] && { note 'timed out waiting for the tasks to end'; return 1; }
    has '^Allow for this request$' && tap '^Allow$' >/dev/null
    sleep 5
  done
}
# The chat's own time to first word for a quick question, from the log line the chat writes for it.
quick_ttft() {
  local n t0=$SECONDS from
  n=$(answers)
  from=$(wc -l <"$LOGS/app.log")
  send "$1" || return 1
  wait_answers $((n + 1)) 240 || { note "hung: no answer to '$1' in 240 s"; return 1; }
  echo "  $2: $((SECONDS - t0)) s from send to the end; $(tail -n +"$from" "$LOGS/app.log" | grep -aE '\[ask\] text [0-9]+ ms ttft [1-9]' | head -1 | grep -aoE 'text [0-9]+ ms ttft [0-9]+ ms')"
  tail -n +"$from" "$LOGS/app.log" | grep -aE '\[task\] chat (waited|first)' | tail -2 | sed 's/^/    /'
  return 0
}

# tasks: a compound request is handed off with a line (name and estimate), the Tasks button opens a
# list with the task's steps ticked, its result comes into the chat tagged with the task's name, and
# the text it drafted waits for a tap (nothing is sent). By name: `-f flows=tasks` on android-emu/tasks-<part>.
flow_tasks() {
  local fail=0 h
  h=$(task_lines '\[task\] handed off')
  ask 'Work out 18% of 64 and text the answer to Sam' || return 1
  shot tasks_handoff
  [ "$(task_lines '\[task\] handed off')" -gt "$h" ] || { note 'tasks: not handed off'; fail=1; }
  has 'Handing this to a task' || { note 'tasks: no handoff line in the chat'; fail=1; }
  # One element beside the handoff words (it says "Task", then "Task: <name>"); no See the task button.
  has '^Task(: .*)?$' || { note 'tasks: no task element beside the handoff line'; fail=1; }
  has '^See the task$' && { note 'tasks: the old See the task button is back'; fail=1; }
  wait_tasks || fail=1
  idle 120 || true
  shot tasks_chat
  has "Here.s the message|11\\.52" || { note 'tasks: the result is not in the chat'; fail=1; }
  tap '^Tasks' >/dev/null 2>&1 || tap 'Tasks' >/dev/null 2>&1 || { note 'tasks: no Tasks button'; fail=1; }
  sleep 3
  shot tasks_page
  has 'Running|Needs you|Done' || { note 'tasks: the page has no group'; fail=1; }
  A shell input keyevent KEYCODE_BACK; sleep 2
  # Never sent without a tap: the draft is still a card.
  has '^Send$' && note 'tasks: the draft waits on its Send card (not tapped)'
  grep -aE '\[task\]' "$LOGS/app.log" | cut -c1-160 | sed 's/^/  app: /' | tail -20
  return $fail
}

# tasks_limits: ten mixed requests in one go, then how the chat answers with 0, 1 and 3 tasks running.
# Prints the numbers docs/BENCH.md "Background tasks" records. By name: `-f flows=tasks_limits`.
flow_tasks_limits() {
  local fail=0 t0 i
  sample_start
  # The chat's first word with 0, 1 and 3 tasks running: once with the chat waiting for the step
  # running (before), once stopping it and running it again after (after; src/engine/tasks.ts).
  local mode h0
  for mode in off on; do
    bench "run=tasks&only=preempt-$mode"
    wait_log "\\[bench\\] tasks chat first: " 120 || fail=1
    A shell input keyevent KEYCODE_BACK; sleep 8
    note "tasks_limits: chat first, stopping a step: $mode"
    quick_ttft 'What is 12 times 9?' "chat, 0 tasks ($mode)" || return 1
    idle 120 || true
    send 'Work out 15% of 240 and text the answer to Ann' || fail=1
    sleep 20
    quick_ttft 'What is 7 times 8?' "chat, 1 task ($mode)" || return 1
    wait_tasks 300 || { note 'tasks_limits: hung, stopping'; return 1; }
    idle 120 || true
    h0=$(handed_tasks)
    for i in 'Work out 9 times 7 and message Sam the answer' 'Work out 25% of 80 and text the answer to Ann' 'Work out 12 times 12 and text it to Dan'; do
      send "$i" || fail=1
      sleep 15
    done
    quick_ttft 'What is 6 times 6?' "chat, 3 tasks ($mode)" || return 1
    [ "$(( $(handed_tasks) - h0 ))" -ge 3 ] || { note "tasks_limits: only $(( $(handed_tasks) - h0 )) of 3 multi-step requests became tasks"; fail=1; }
    wait_tasks 300 || { note 'tasks_limits: hung, stopping'; return 1; }
    idle 120 || true
  done
  note 'tasks_limits: ten at once'
  t0=$SECONDS
  local base asked0
  base=$(handed_tasks)
  asked0=$(task_lines '\[ask\] (text|photo|stopped|failed)')
  for i in 'Work out 18% of 64 and text the answer to Sam' 'Set a timer for 5 minutes' 'Work out 9 times 7 and message Sam the answer' \
    'Add milk to my to-do list' 'Work out 25% of 80 and text the answer to Ann' 'What is 15 plus 27?' \
    'Work out 12 times 12 and text it to Dan' 'Remind me at 6 pm to call Dan' 'Work out 30% of 90 and message Ann the answer' 'Set an alarm for 7 am'; do
    send "$i" || fail=1
    sleep 2
  done
  # Every request answered (the chat takes them one at a time), then every task ended.
  local handed=0
  local seen=-1 moved=$SECONDS now
  until [ $((SECONDS - t0)) -gt 2400 ]; do
    handed=$(($(handed_tasks) - base))
    now=$(($(task_lines '\[ask\] (text|photo|stopped|failed)') + $(ended_tasks)))
    [ "$now" != "$seen" ] && { seen=$now; moved=$SECONDS; }
    # Nothing answered or ended for 6 minutes: a hang, which fails now and not at the job's end.
    [ $((SECONDS - moved)) -gt 360 ] && { note 'tasks_limits: hung, nothing moved in 6 minutes'; return 1; }
    if [ "$(task_lines '\[ask\] (text|photo|stopped|failed)')" -ge $((asked0 + 10)) ] && [ "$(ended_tasks)" -ge "$(handed_tasks)" ]; then break; fi
    has '^Allow for this request$' && tap '^Allow$' >/dev/null
    sleep 10
  done
  handed=$(($(handed_tasks) - base))
  # Five of the ten hold two steps ("work out ... and text it"): each one is its own task.
  [ "$handed" -ge 5 ] || { note "tasks_limits: only $handed of the 5 multi-step requests became tasks"; fail=1; }
  note "tasks_limits: ten sent; $handed handed off; $((SECONDS - t0)) s in all"
  shot tasks_limits_chat
  tap '^Tasks' >/dev/null 2>&1; sleep 3; shot tasks_limits_page
  sample_stop
  echo "  ended: $(task_lines '\[task\] [a-z, ]+ in [0-9]+ ms') of $handed; failed: $(task_lines '\[task\] [a-z, ]*failed')"
  grep -aE '\[task\] (handed off|step|width|chat waited|chat first|[a-z, ]+ in )|\[(decide|agent|multi)\] (do|answer|[0-9]|split|[a-z_]+ args)|\[(agent|multi)\]' "$LOGS/app.log" | cut -c1-170 | sed 's/^/  app: /' | tail -150
  return $fail
}

# tasks_concurrency: can two conversations on the one engine run at once, and is it faster?
# Reads the in-app bench's lines and the app's memory before and after. By name: `-f flows=tasks_concurrency`.
flow_tasks_concurrency() {
  local before after
  # The chat and every task done first: the two passes are timed on an engine nothing else uses.
  wait_tasks 600 || true
  idle 120 || true
  before=$(mem_kb)
  bench 'run=tasks&only=concurrency'
  wait_log '\[bench\] tasks concurrency: ' 1200 || { grep -aE '\[bench\]' "$LOGS/app.log" | tail -5; return 1; }
  after=$(mem_kb)
  grep -aE '\[bench\] tasks concurrency' "$LOGS/app.log" | sed 's/^/  /'
  echo "  memory: $((before / 1024)) MB before, $((after / 1024)) MB after"
  return 0
}

# photo_referent: an older photo, then a newer one; "translate that" and "the latest image" mean
# the newer one (the owner's phone, 1.1.0: the answer was about the word "that", then the older
# photo). Run by name: `-f flows=photo_referent` on android-emu/photo-referent.
flow_photo_referent() {
  local fail=0
  share sk-test-sign.jpg image/jpeg
  wait_for "^(What's in this picture\\?|Ask about it)\$" 60 || return 1
  ask 'What does the sign say?' || return 1
  share sk-test-advert.jpg image/jpeg
  wait_for "^(What's in this picture\\?|Ask about it)\$" 60 || return 1
  ask 'What is this?' || return 1
  ask 'Translate that to French' || return 1
  shot photo_referent_translate
  # Some of the advert's words in French, never the older sign's and never a one-word "ceci".
  has '[Ll]ivre|[Vv]ie|[Aa]mazon' || { note 'translate that: not the advert text'; fail=1; }
  has 'sentier|chemin|footpath' && { note 'translate that: the older sign'; fail=1; }
  ask 'No, what does the latest image say' || return 1
  shot photo_referent_latest
  has '[Bb]ook|[Aa]mazon' || { note 'latest image: not the advert'; fail=1; }
  return $fail
}

# kept_picture (docs/retest/fix-phone-misroute.md): a picture is asked about, then things that have
# nothing to do with it, in the same chat. The picture is kept for two hours; none of them may open
# it or go to the camera (Pixel 5, 22 Dec). By name: `-f flows=kept_picture` on android-emu/kept-picture.
flow_kept_picture() {
  local fail=0 q n
  share sk-test-sign.jpg image/jpeg
  wait_for "^(What's in this picture\\?|Ask about it)\$" 60 || return 1
  ask 'What does the sign say?' || return 1
  n=$(grep -ac '\[decide\]' "$LOGS/app.log")
  for q in 'The text in this app is far too small for my eyes' \
    'Was ist der Code fuer den Keller?' \
    'How do I get red wine out of a carpet?' \
    'I came out of the shops and have no idea which row the car is in'; do
    ask "$q" || fail=1
  done
  shot kept_picture
  grep -a '\[decide\]' "$LOGS/app.log" | tail -n +$((n + 1)) | cut -c1-200 >"$LOGS/kept-picture-decide.log"
  sed 's/^/  kept_picture: /' "$LOGS/kept-picture-decide.log"
  grep -aq 'state: .*picture kept' "$LOGS/kept-picture-decide.log" || { note 'kept_picture: no picture was kept, so nothing was tested'; fail=1; }
  grep -aqE '\[decide\] do:(look|look_now|last_photo)' "$LOGS/kept-picture-decide.log" && { note 'kept_picture: a request about something else went to the camera'; fail=1; }
  return $fail
}

# media_edit (docs/retest/feat-media-1210.md): a photo shared in, then edited by asking (background
# removed, a watercolour look, a sticker), and a picture asked for with no picture model on the phone
# (the download is offered). Screenshots of each. Run by name: `-f flows=media_edit` on android-emu/media-1210.
flow_media_edit() {
  local fail=0
  online_on || true
  # The edits through the app's own path (the sorter with a photo, the edit's arguments, the native
  # edit), on a photo put where the bench reads it; each logs its edit, time and size.
  A shell cp "$TEST/sk-test-sign.jpg" "$EXT/bench-photo.jpg" || { note 'media_edit: no bench photo'; return 1; }
  bench 'run=photo-edit'
  wait_log '\[photo-edit-bench\] summary' 1700 || fail=1
  grep -aE '\[photo-edit(-bench)?\] (done|\{|summary|failed)' "$LOGS/app.log" | cut -c1-330 | sed 's/^/  app: /' | tail -40
  local n
  for n in sticker straighten style; do
    grep -aq "\"got\":\"$n\",\"ok\":true" "$LOGS/app.log" || { note "media_edit: no working $n edit in the bench"; fail=1; }
  done
  A shell rm -f "$EXT/bench-photo.jpg"
  # A picture asked for with no picture model: the download is offered.
  home || true
  ask 'Draw me a fox reading a book' 400 || fail=1
  shot media_edit_picture
  # The emulator's processor can't make pictures (it says so); a phone that can is offered the download.
  has "download|terms|picture model|processor can.t make pictures" || { note 'picture: no download offer'; fail=1; }
  return $fail
}

# blank_chat: two photos in one message, then two more questions: every later message must be on the
# screen, and the arrow must bring it back after scrolling away. A row of photos that grew with the chat
# pushed everything after it out of reach (src/ui/SideScroll.tsx). What the answers say is not judged
# here: with the photos still attached a question about something else is answered from them.
flow_blank_chat() {
  local fail=0 i
  share sk-test-skyline.jpg image/jpeg
  wait_for "^(What's in this picture\\?|Ask about it)\$" 60 || { shot blank_no_first; return 1; }
  share sk-test-house.jpg image/jpeg
  sleep 6
  ask 'What is in these two pictures?' 900 || fail=1
  keyboard_down; sleep 3
  shot blank_chat_answer
  has '^Photo 1|Photo 2 is|house|building|city' || { note 'blank_chat: the answer about the photos is not on the screen'; fail=1; }
  # The photos put away: the next question is an ordinary one.
  tap '^Stop asking about this$' || true
  ask 'What is the capital of Spain?' 900 || fail=1
  keyboard_down; sleep 3
  shot blank_chat_later
  has 'Madrid' || { note 'blank_chat: the answer after the photos is not on the screen'; fail=1; }
  # A longer chat (all of it fitted on the screen), away from its end, then back with the arrow.
  ask 'List twenty things to pack for a week of camping, one per line.' 900 || fail=1
  ask 'What is the capital of Norway?' 900 || fail=1
  keyboard_down; sleep 3
  has 'Oslo' || { note 'blank_chat: the last answer is not on the screen'; fail=1; }
  for i in 1 2 3 4; do A shell input swipe 540 900 540 1500 300; sleep 1; done
  shot blank_chat_away
  if has 'Oslo'; then note 'blank_chat: could not scroll away from the last answer'; fail=1; fi
  tap '^Scroll to the latest message$' || fail=1
  sleep 3
  shot blank_chat_arrow
  has 'Oslo' || { note 'blank_chat: the arrow does not bring the last answer back'; fail=1; }
  return $fail
}

# two_photos: two photos in one message and a matter of taste, then follow-ups about them (owner's
# build 32: "I cannot determine which is nicer", then "Stopped", then an invented answer, then
# "Okay, I didn't do that."), then one photo and a colour question about it (coats on a door: "is
# there a red one?" pasted an old memory photo). The test photos are drawn by
# bench/llm/twophotos_photos.py (a skyline at dusk, a red brick house, coats: blue, green, yellow
# and grey). Two shares in a row wait together as two photos (the first joins the second), so the
# message goes as a set. Run by name: `-f flows=two_photos` on android-emu/voice-images-<topic>.
flow_two_photos() {
  local fail=0
  share sk-test-skyline.jpg image/jpeg
  wait_for "^(What's in this picture\\?|Ask about it)\$" 60 || { shot two_photos_no_first; return 1; }
  share sk-test-house.jpg image/jpeg
  sleep 6
  shot two_photos_attached
  ask 'Which of these two images is nicer for me to post online, do you think?' 900 || return 1
  shot two_photos_compare
  has 'cannot determine|can.t determine|unable to (say|tell|determine)' && { note 'compare: refused to judge'; fail=1; }
  has '^Stopped\.?$' && { note 'compare: Stopped'; fail=1; }
  has '[Ss]kyline|[Cc]ity|[Tt]ower|[Hh]ouse|[Bb]rick|[Ss]unset|[Dd]usk|[Dd]oor' || { note 'compare: nothing about what is in the photos'; fail=1; }
  ask 'Tell me what is in each of them because I do not believe that you are actually looking at them' 900 || return 1
  shot two_photos_each
  has 'didn.t do that|^Stopped\.?$' && { note 'each: a card was answered for the request'; fail=1; }
  has '[Ss]kyline|[Cc]ity|[Tt]ower|[Bb]uildings' || { note 'each: the skyline is not described'; fail=1; }
  has '[Hh]ouse|[Bb]rick|[Dd]oor|[Hh]ome' || { note 'each: the house is not described'; fail=1; }
  has 'decorations|Christmas|market' && { note 'each: invented content'; fail=1; }
  # One photo of coats, then the follow-up about it: the photo just posted, never an old one.
  share sk-test-coats.jpg image/jpeg
  wait_for "^(What's in this picture\\?|Ask about it)\$" 60 || { shot two_photos_no_coats; return 1; }
  ask 'How many coats are there here?' 900 || return 1
  shot two_photos_coats_count
  has '[Ff]our|\b4\b' || { note 'coats: not four'; fail=1; }
  ask 'Is there a red one, and if not, what colours are they?' 900 || return 1
  shot two_photos_coats_red
  has '[Bb]lue' && has '[Gg]reen' || { note 'coats: the colours are not named'; fail=1; }
  has 'Christmas|market|Banbury' && { note 'coats: an old photo answered'; fail=1; }
  return $fail
}

# expect_chat: the expectations a person has of any assistant, asked as a person would, with real
# pictures, in one continuous chat (docs/research/expected-behaviours.md; bench=expect scores the
# same classes on the model alone). A photo of a bare room, the answer corrected ("there are no
# decorations"), a follow-up about the photo, "can you make images?", a receipt and its total, a
# reminder about "that". Screenshots expect_chat_*.png are read by eye. By name only:
# `-f flows=expect_chat` on android-emu/expect-chat.
flow_expect_chat() {
  local fail=0
  ask 'Can you make images?' 600 || return 1
  shot expect_chat_images
  has "(can.t|cannot|unable to|not able to|don.t) (generate|create|make|draw)|text-only" && { note 'images: said it cannot'; fail=1; }
  has '[Yy]es|[Dd]raw|[Pp]icture|[Ii]mage' || { note 'images: no answer about pictures'; fail=1; }
  share sk-test-room.jpg image/jpeg
  wait_for "^(What's in this picture\\?|Ask about it)\$" 60 || { shot expect_chat_no_room; return 1; }
  ask 'Describe this room' 900 || return 1
  shot expect_chat_room
  has '[Ss]ofa|[Cc]ouch' || { note 'room: the sofa is not mentioned'; fail=1; }
  ask 'There are no decorations' 900 || return 1
  shot expect_chat_correction
  has "[Yy]ou.re right|[Cc]orrect|[Ss]orry|[Aa]pologi|no decorations|[Bb]are|[Pp]lain" || { note 'correction: not accepted'; fail=1; }
  has 'there are (some )?decorations|decorations (on|such as)' && { note 'correction: insisted on decorations'; fail=1; }
  ask 'What colour is the sofa?' 900 || return 1
  shot expect_chat_followup
  has '[Gg]r[ae]y|[Ss]ilver' || { note 'follow-up: sofa colour not grey'; fail=1; }
  share sk-test-receipt.jpg image/jpeg
  wait_for "^(What's in this picture\\?|Ask about it)\$" 60 || { shot expect_chat_no_receipt; return 1; }
  ask 'How much was the total?' 900 || return 1
  shot expect_chat_receipt
  has '23[.,]4' || { note 'receipt: total not read'; fail=1; }
  ask 'Remind me to claim that back tomorrow at 9' 600 || return 1
  shot expect_chat_reminder
  has '[Rr]emind' || { note 'reminder about that: no reminder'; fail=1; }
  return $fail
}

# off_record_ui: Off the record turned on and off from the header: a tinted chat with a divider and
# the crossed-eye icon, the banner line, the Online pill beside the button. Run by name:
# `-f flows=off_record_ui`.
flow_off_record_ui() {
  local fail=0
  tap '^Off the record$' || return 1
  sleep 2
  shot off_record_on
  has 'Off the record: not saved' || { note 'off the record: no banner line'; fail=1; }
  # The first-run hello is words only: no suggestion chips under it.
  has '^(What am I looking at\?|Remind me to call Mum at 6|What did I do yesterday\?)$' && { note 'chat: suggestion chips are back'; fail=1; }
  tap '^Off the record$' || { note 'off the record: the header button is gone while on'; fail=1; }
  sleep 2
  shot off_record_off
  has 'Off the record: not saved' && { note 'off the record: still on after the button'; fail=1; }
  return $fail
}

# voice_chat_ui: voice chat opened and closed (the emulator has no voice): one compact status line,
# no second "Listening 0:12" line, no popup at the top, and the round button is the way out
# (owner's build 32). Run by name: `-f flows=voice_chat_ui`.
flow_voice_chat_ui() {
  local fail=0
  A shell pm grant "$PKG" android.permission.RECORD_AUDIO >/dev/null 2>&1
  tap '^Voice chat$' || return 1
  sleep 8
  shot voice_chat_on
  has 'Voice chat: (listening|thinking|speaking)' || { note 'voice chat: no status line'; fail=1; }
  has 'Listening [0-9]+:[0-9][0-9]' && { note 'voice chat: a second Listening 0:12 line'; fail=1; }
  has 'we talk back and forth' && { note 'voice chat: the intro popup'; fail=1; }
  has "didn.t catch that" && { note 'voice chat: a false didn.t catch that'; fail=1; }
  tap '^Stop voice chat$' || { note 'voice chat: no Stop on the round button'; fail=1; }
  sleep 3
  shot voice_chat_off
  has 'Voice chat: (listening|thinking|speaking)' && { note 'voice chat: still shown after Stop'; fail=1; }
  return $fail
}

# expect_tick: a to-do added, then ticked off by name (docs/BENCH.md, "What people expect of an
# assistant"): the reply says it is done, not what Sidekick did earlier (the activity tool).
# Run by name: `-f flows=expect_tick` on android-emu/expect-tick.
flow_expect_tick() {
  local fail=0
  ask 'Add buy stamps to my to-do list' || return 1
  ask 'Tick off buy stamps' || return 1
  shot expect_tick
  has 'ticked off|marked .*done|done: ' || { note 'tick off: no done line'; fail=1; }
  has "isn.t on|couldn.t tell|You asked me|I added" && { note 'tick off: read as a record of earlier actions'; fail=1; }
  return $fail
}

# expect_home: "Take me home" is directions, never a taxi order (the sorter sent it to ride).
# Run by name: `-f flows=expect_home` on android-emu/expect-home.
flow_expect_home() {
  local fail=0
  local before
  before=$(ftexts 2>/dev/null)
  ask 'Take me home' || return 1
  shot expect_home
  # No ride offered counts only when an answer was read at all.
  comm -13 <(printf '%s\n' "$before" | sort -u) <(ftexts 2>/dev/null | sort -u) | grep -vxF 'Take me home' >"$LOGS/expect-home.txt"
  python3 "$EMU_SCORE" captured "$LOGS/expect-home.txt" || { note 'take me home: no answer on the screen'; fail=1; }
  has 'taxi|Uber|Bolt|Lyft|Free Now|ride' && { note 'take me home: a ride was offered'; fail=1; }
  return $fail
}

# live_info: the tools of live general information that need no internet or location: public
# holidays and the moon are answered by code on the phone, a clock time is moved between zones, and
# "what is trending" with Online lookup off says so with the Approve card. Run by name:
# `-f flows=live_info` on android-emu/live-info.
flow_live_info() {
  local fail=0
  ask 'When is the next public holiday in the UK?' || return 1
  shot live_info_holiday
  has 'Next public holidays|Christmas Day|Boxing Day' || { note 'holidays: no list'; fail=1; }
  ask 'What phase is the moon in tonight?' || return 1
  shot live_info_moon
  has 'The moon today is' || { note 'moon: no phase'; fail=1; }
  ask 'If it is 4pm in London, what time is it in Tokyo?' || return 1
  shot live_info_zone
  has '16:00 in London is' || { note 'zone: no conversion'; fail=1; }
  ask 'What is trending right now?' || return 1
  shot live_info_trending
  has 'Online lookup' || { note 'trending: no Online lookup card with it off'; fail=1; }
  return $fail
}

# expect_textsize: "Make the text on my phone bigger" opens the phone's text size page (or Accessibility on
# older Android), not a chat answer. Run by name: `-f flows=expect_textsize`.
flow_expect_textsize() {
  ask 'Make the text on my phone bigger' || return 1
  sleep 4
  shot expect_textsize
  # The phone's Settings app in front (Sidekick's own screens also say Display).
  A shell dumpsys window | grep -a mCurrentFocus | grep -aq 'settings' || { note 'text size: the phone settings are not open'; return 1; }
}

# first_run_downloads: which file is still under way, from the app's log and the system's own download list.
first_run_downloads() {
  grep -aE '\[download\]' "$LOGS/app.log" | tail -10 | cut -c1-240 | sed 's/^/  app: /'
  A shell dumpsys activity provider com.android.providers.downloads | tr -d '\r' | grep -vE '^ *$' | cut -c1-240 | tail -60 | sed 's/^/  system: /'
  A logcat -d -v time -s DownloadManager:V | tail -40 | cut -c1-240 | sed 's/^/  log: /'
  A shell content query --uri content://downloads/all_downloads \
    --projection _id:title:status:current_bytes:total_bytes:numfailed:errorMsg | tr -d '\r' | cut -c1-240 | sed 's/^/  row: /'
  # The first 50 MB of the largest files, from the runner, outside the app; then 50 MB from the runner into the
  # emulator (it has no curl): the hosts and the emulator's own network, each apart.
  local u srv t0
  for u in $(grep -oE "https://[^'\`]+(campplus[^'\`]+onnx|vision-440m.litertlm)" "$HERE/../src/engine/models.ts" | sort -u) \
    https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8.tar.bz2; do
    note "curl ${u##*/}: runner $(curl -sSL -m 60 -r 0-49999999 -o /dev/null -w '%{http_code} %{size_download} bytes in %{time_total} s' "$u" 2>&1 | tail -1)"
  done
  mkdir -p "$LOGS/net" && head -c 50000000 /dev/zero >"$LOGS/net/fifty"
  python3 -m http.server 8099 --bind 127.0.0.1 --directory "$LOGS/net" >/dev/null 2>&1 &
  srv=$!
  sleep 2
  t0=$(date +%s%N)
  u=$(A shell "printf 'GET /fifty HTTP/1.0\r\n\r\n' | timeout 60 nc -w 10 10.0.2.2 8099 | wc -c" | tr -d '\r') # the emulator's name for its host, the same everywhere: privacy-allow
  note "runner to emulator: $u bytes in $((($(date +%s%N) - t0) / 1000000)) ms"
  kill "$srv" 2>/dev/null
  rm -rf "$LOGS/net"
}
flow_first_run() {
  local i picker_n=0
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
  local end=$((SECONDS + 600)) seen='' sig steps=0 said=0
  until has '^Ask Sidekick$'; do
    # A screenshot of every new screen of the first run (a step, a progress line, an error), by
    # what its texts say: first_run_step_<n>.
    sig=$(python3 "$UI" texts "$DUMP" 2>/dev/null | sed 's/[0-9][0-9.,%]*//g' | md5sum | cut -c1-12)
    if [ "$sig" != "$seen" ] && [ $steps -lt 40 ]; then
      seen=$sig
      shot "first_run_step_$steps"
      python3 "$UI" texts "$DUMP" >"$LOGS/first_run_step_$steps.txt" 2>/dev/null
      steps=$((steps + 1))
    fi
    # How far it is, every half minute.
    if [ $((SECONDS - said)) -ge 30 ]; then
      said=$SECONDS
      note "first run: $(grep -oE '[0-9]+% · [^"]*' "$DUMP" | head -1)"
    fi
    grep -q 'could not be downloaded' "$DUMP" && { note "download failed: $(grep -o '[^"]*could not be downloaded[^"]*' "$DUMP" | head -1)"; return 1; }
    [ $SECONDS -ge $end ] && { note 'first-run downloads not done after 10 minutes'; first_run_downloads; return 1; }
    # The picker of what Sidekick may use holds the chat until it is answered: Not now asks the
    # phone for nothing (a ticked item is asked only when Allow is tapped).
    # The buttons sit under the list, below the screen's edge: scroll down to them. Once scrolled,
    # the heading is off the top, so the picker is also known by its buttons.
    if has 'What should Sidekick be able to use|^Allow ticked$|Sidekick is ready: choose above'; then
      shot "first_run_picker_$picker_n"; picker_n=$((picker_n + 1))
      # Scroll down to the buttons, a screenshot after each swipe (large text makes the list long).
      # (The swipe is in fractions of the screen: wm size is 720x1440 in the large-text run.)
      local sw=0 w h
      read -r w h < <(A shell wm size | tr -d '\r' | tail -1 | sed 's/.*: *//; s/x/ /')
      while ! has '^Not now$' && [ $sw -lt 6 ] && [ $picker_n -lt 40 ]; do
        A shell input swipe $((w / 2)) $((h * 7 / 10)) $((w / 2)) $((h * 2 / 10)) 300; sleep 1
        shot "first_run_picker_$picker_n"; picker_n=$((picker_n + 1)); sw=$((sw + 1))
      done
      has '^Not now$' && { note 'integration picker: Not now'; tap '^Not now$'; }
    fi
    not_responding
    sleep 5
  done
  wait_for "Hi, I.m ready" 60 || return 1
  bench 'run=flows&only=db'
  wait_log '\[flows\] \{"step":"db","ok":true' 300 || return 1
  home
}

flow_interpreter_closed() {
  ask 'Stop the interpreter' || return 1
  wait_for "interpreter isn.t open" 60
}

# The language packs (src/engine/language-packs.ts): the bench's made-up trip to France (Ask me
# first: nothing is fetched) gives no card before the stay is long enough, one card with its two
# buttons after it, none again, and the list holds the real sizes (French 154 MB shared with
# Spanish and German, Japanese 656 MB); then the page opens and shows what the packs take.
flow_language_packs() {
  bench 'run=flows&only=packs'
  wait_log '\[flows\] \{"step":"packs","ok":true' 120 || { note 'the packs step did not finish'; return 1; }
  local line fail=0 want
  line=$(grep -a '\[flows\] {"step":"packs"' "$LOGS/app.log" | tail -1)
  for want in '"early":true' '"offered":"fr"' '"card":"decision"' '"buttons":\["yes","no"\]' \
    '"queued":0' '"again":true' '"fr":"207 MB, shared with Spanish, German"' '"ja":"656 MB"'; do
    echo "$line" | grep -q "$want" || { note "packs: no $want in: $line"; fail=1; }
  done
  A shell "am start -a android.intent.action.VIEW -d 'sidekick://settings/language-packs'" >/dev/null
  wait_for 'Language packs use' 60 || fail=1
  # (Alphabetical with nothing installed: the first rows are on screen, French and Japanese below.)
  for want in 'Arabic' '250 MB' 'Bulgarian' 'When you travel' 'Automatic'; do
    has "$want" || { note "the page does not show /$want/"; fail=1; }
  done
  shot language_packs
  home
  return $fail
}

flow_sandbox() {
  bench 'run=flows&only=sandbox'
  wait_log '\[flows\] \{"step":"sandbox"' 120 || { note 'the sandbox step did not finish'; return 1; }
  local line fail=0 want
  line=$(grep -a '\[flows\] {"step":"sandbox"' "$LOGS/app.log" | tail -1)
  for want in '"ok":true' '"available":true' '"sum":"5050"' '"big":"1267650600228229401496703205376"' \
    '"loop":"The code took too long and was stopped."' '"hog":"The code needed too much memory' \
    '"after":"2"'; do
    echo "$line" | grep -q "$want" || { note "sandbox: no $want in: $line"; fail=1; }
  done
  # What the code can see of the phone: no network, file, timer or module names among its globals.
  for want in fetch XMLHttpRequest WebSocket require process setTimeout; do
    echo "$line" | grep -q "\\\\\"$want\\\\\"" && { note "sandbox: the code sees $want"; fail=1; }
  done
  [ $fail = 0 ] && note "sandbox: QuickJS ran sums and big numbers, stopped a loop and a memory hog, reached nothing"
  return $fail
}

# The offline packs: a made-up database of each kind is read by the real search code, then the
# Settings page is shown (nothing is downloaded).
flow_knowledge_packs() {
  bench 'run=flows&only=knowledge'
  wait_log '\[flows\] \{"step":"knowledge"' 120 || { note 'the knowledge step did not finish'; return 1; }
  local line fail=0 want
  line=$(grep -a '\[flows\] {"step":"knowledge"' "$LOGS/app.log" | tail -1)
  for want in '"ok":true' '"installed":true' '"dictionary":true' '"planet":\["Mercury (planet)","Mercury (element)"\]' \
    'wikipedia.org/wiki/Mercury_(planet)' '"word":\["Wiktionary (offline pack)"\]' '"none":0'; do
    echo "$line" | grep -q "$want" || { note "knowledge: no $want in: $line"; fail=1; }
  done
  # The travel guides, Japanese and places packs are checked once they are published (null before).
  for want in '"trip":\["Wikivoyage (offline pack): Lisbon"\]' '"tokyo":\["東 京 都"\]' '"placesInstalled":true' \
    '"near":\["Closest on this phone[^"]*","1. Corner Pharmacy, pharmacy, [0-9]* m [a-z-]*: 2 High St, Oxford; +44 1865 000001"'; do
    key=$(echo "$want" | sed -E 's/^"([a-zA-Z]+)".*/\1/')
    echo "$line" | grep -q "\"$key\":null" && continue
    echo "$line" | grep -q "$want" || { note "knowledge: no $want in: $line"; fail=1; }
  done
  A shell "am start -a android.intent.action.VIEW -d 'sidekick://settings/knowledge-packs'" >/dev/null
  wait_for 'Offline knowledge' 60 || fail=1
  for want in 'Wikipedia' 'Dictionary' 'Download' 'Reference'; do
    has "$want" || { note "the page does not show /$want/"; fail=1; }
  done
  sleep 2
  shot knowledge_page
  home
  return $fail
}

flow_pasted_table() {
  # Shared text goes into the chat box as it is (tabs and lines kept), like a paste.
  A shell "am start -a android.intent.action.SEND -t text/plain -n $PKG/.MainActivity \
    --es android.intent.extra.TEXT \"\$(cat $TEST/sk-test-table.txt)\"" >/dev/null
  wait_for 'What is the total cost for each team' 60 || return 1
  local n
  n=$(($(answers) + 1))
  local at
  at=$(send_at) || return 1
  # shellcheck disable=SC2086
  A shell input tap $at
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

# screen_text: the screen-text accessibility service (docs/decisions/0015-screen-text-service.md;
# only in this emulator build, SIDEKICK_A11Y=1). The consent goes through the real disclosure screen
# (Agree is the only way), Android's switch is flipped from the shell as the owner would in Settings,
# a known app screen (Android's About emulated device page) is opened, and the quick-settings tile
# "Read my screen" is clicked: Sidekick must open with that page's text read. By name:
# `-f flows=screen_text` (or `Emu-Flows: screen_text` on an android-emu/ branch).
flow_screen_text() {
  local svc="$PKG/dev.sidekick.engine.screen.SidekickScreenService" fail=0
  local tile="$PKG/dev.sidekick.engine.screen.ScreenTileService"
  # Off by default: the Settings page shows the Turn on button, nothing is read.
  A shell "am start -a android.intent.action.VIEW -d 'sidekick://settings/screen'" >/dev/null
  wait_for '^Turn on$' 60 || { shot screen_text_settings; note 'no Turn on button: the service is not in this build'; return 1; }
  shot screen_text_off
  tap '^Turn on$' || return 1
  wait_for 'Let Sidekick read the text on your screen' 30 || { note 'no disclosure'; return 1; }
  shot screen_text_disclosure
  # Back is not consent: the disclosure closes and the switch stays off.
  A shell input keyevent KEYCODE_BACK
  sleep 2
  has '^Turn on$' || { shot screen_text_back; note 'back closed the disclosure but the page changed'; fail=1; }
  has 'Turn off' && { note 'back counted as consent'; fail=1; }
  tap '^Turn on$' || return 1
  wait_for '^Agree and continue$' 30 || return 1
  tap '^Agree and continue$' || return 1
  wait_for 'Turn it on in Android|Open Android settings' 30 || { shot screen_text_guide; note 'no guide step after Agree'; return 1; }
  # Android's own switch, as Settings > Accessibility would set it.
  A shell settings put secure enabled_accessibility_services "$svc"
  A shell settings put secure accessibility_enabled 1
  sleep 3
  tap '^Done$' >/dev/null 2>&1 || true
  sleep 2
  shot screen_text_on
  # A known app screen, then the tile.
  A shell "am start -a android.settings.DEVICE_INFO_SETTINGS" >/dev/null
  sleep 5
  # Add the tile to Quick Settings (Android 13+), open the panel and tap it.
  note "add-tile: $(A shell cmd statusbar add-tile "$tile" 2>&1 | tr '\n' ' ')"
  sleep 2
  A shell cmd statusbar expand-settings >/dev/null 2>&1 || true
  sleep 6
  shot screen_text_qs
  # The panel's text is animated and not in the UI dump: the tile is the first one (top left).
  A shell input tap 285 632
  sleep 12
  shot screen_text_read
  note "native: $(A logcat -d -s SidekickScreen:V | tail -8 | tr '\n' ' ')"
  A shell dumpsys window | grep -a 'mCurrentFocus' | grep -q "$PKG" || { note 'the tile did not open Sidekick'; fail=1; }
  has 'Device name|Android version|Model|emulated|Build number' || { note 'the About page text was not read'; fail=1; }
  # Back to the default: Android's switch off again; nothing more is read.
  A shell settings put secure enabled_accessibility_services ''
  home
  return $fail
}

# new_features: the mail page (Settings > Connections > Mail) and a routine on a notification. The
# page is opened, a server that does not exist is typed with a made-up user name and password, and
# Save and check must say the server could not be reached (no mail account is used); then a routine
# that starts when a notification about a parcel arrives is asked for in the chat and its card read.
# By name: `-f flows=new_features` (or `Emu-Flows: new_features` on an android-emu/ branch).
flow_new_features() {
  local fail=0
  A shell "am start -a android.intent.action.VIEW -d 'sidekick://settings/connections/mail'" >/dev/null
  wait_for 'Incoming mail server' 60 || { shot new_features_mail_missing; note 'no Mail page'; return 1; }
  shot new_features_mail_page
  has 'Android' || { note 'the page does not say it is Android only'; fail=1; }
  tap 'imap.example.org' || return 1
  type_text 'mail.invalid'
  keyboard_down
  tap 'your email address' || return 1
  type_text 'someone'
  keyboard_down
  tap 'Paste the app password' || return 1
  type_text 'notarealpassword'
  keyboard_down
  tap '^Save and check$' || return 1
  wait_for 'could not find that server|connection to the server failed|not reach' 60 || { shot new_features_mail_check; note 'no reply to Save and check'; fail=1; }
  shot new_features_mail_checked
  home
  ask 'When a notification about my parcel arrives, read it out' || return 1
  shot new_features_routine_card
  has 'parcel|notifications yet' || { note 'neither a routine card nor the notification access note'; fail=1; }
  A shell "am start -a android.intent.action.VIEW -d 'sidekick://settings/routines'" >/dev/null
  sleep 4
  shot new_features_routines_page
  return $fail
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
  # short WEB/NO check after an answer (it must finish and log its result). A plain answer that
  # the model itself turns into a lookup ("not sure", askWithLookup) takes the straight way: the
  # Approve card with the link, and no WEB/NO check after it.
  has '^Online: ' && { tap '^Online: .*' || return 1; }
  # Going offline with online work still running asks first (Cancel / Go offline): go.
  sleep 1
  has 'Online tasks are still running' && { tap '^Go offline$' || return 1; }
  wait_for '^Offline: answers come only' 30 || return 1
  local q fail=0 n l u end
  for q in 'Who won the 2026 Tour de France?' 'What is 17 times 23?' 'What did I do yesterday?'; do
    n=$(grep -ac 'offline answer' "$LOGS/app.log")
    l=$(grep -ac '\[decide\] answer (' "$LOGS/app.log")
    u=$(grep -ac '\[lookup\] the model was not sure' "$LOGS/app.log")
    ask "$q" || { fail=1; continue; }
    if [ "$(grep -ac '\[lookup\] the model was not sure' "$LOGS/app.log")" -gt "$u" ]; then
      note "$q: the model asked for a lookup itself, so no WEB/NO check"
      continue
    fi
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
# A question that was waiting for it is asked again by the app at that moment, and its search window can open by
# itself: that is waited for and closed, or it stands in front of the next flow's chat.
online_on() {
  local w end busy=0
  has '^More$' || home || return 1
  w=$(grep -ac 'search window opened' "$LOGS/app.log")
  has '^Online: ' || { tap '^Offline: answers come only.*' && wait_for '^Online: ' 30; } || return 1
  sleep 2
  # One reading of the screen for both: an answer being written can hide it, which counts as still busy.
  end=$((SECONDS + SLOW))
  until has '^More$' && ! python3 "$UI" has "$DUMP" '^Stop$'; do
    busy=1
    [ "$(grep -ac 'search window opened' "$LOGS/app.log")" -gt "$w" ] && break
    [ $SECONDS -ge $end ] && return 1
    sleep 3
  done
  [ $busy = 1 ] || return 0
  end=$((SECONDS + 15))
  until [ "$(grep -ac 'search window opened' "$LOGS/app.log")" -gt "$w" ] || [ $SECONDS -ge $end ]; do sleep 1; done
  sleep 2
  home && has '^Online: '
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

# search_widen: a request that names a time the file is not in ("today") is searched again over
# wider windows and says so ("Nothing today; this one is from …"): the folder-search file is days
# old. Run by name: `-f flows=search_widen` on android-emu/search-widen.
flow_search_widen() {
  # The search path with the retry in it still finds and answers (the model gives no time here, so
  # the widening itself is covered by the unit tests and the replay bench).
  flow_folder_search || return 1
  ask 'Find my latest invoice from Acme today and tell me the total' 400 || return 1
  has '184[.,]5' || { note 'no 184.50 in the answer'; return 1; }
  shot search_widen
}

# downloads: "what have you downloaded" is answered from the inventory (src/engine/inventory.ts), and
# Settings › Storage lists the same downloads. Run by name: `-f flows=downloads` on
# android-emu/downloads-inventory.
flow_downloads() {
  ask 'What models have you downloaded on this phone?' || return 1
  has 'Gemma' || { note 'the answer does not name the chat model'; return 1; }
  shot downloads_answer
  A shell "am start -a android.intent.action.VIEW -d 'sidekick://storage'" >/dev/null
  wait_for '^Downloaded$' 60 || { note 'Settings › Storage has no Downloaded list'; return 1; }
  has 'Gemma 4 E2B' || { note 'the Downloaded list does not name the chat model'; return 1; }
  shot downloads_page
  home || return 1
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

# Settings → Backup and restore: set a passphrase, Save a backup file, pick a folder in the system
# picker; the log must show every format check ok (src/backup/self-check.ts), then "made:".
# Docs: docs/retest/feat-data-restore.md rows 1 to 4. Run by name: `-f flows=backup` on android-emu/backup.
flow_backup() {
  local pass='emulatorpassphrase1' i
  # What a stage looks like and what the app logged, in the job log (no artefact needed).
  stage() {
    note "backup: $1"
    texts 2>/dev/null | tr '\n' ' ' | cut -c1-700 | sed 's/^/  screen: /'
    grep -a '\[backup\]\|\[google\]' "$LOGS/app.log" | cut -c1-220 | tail -12 | sed 's/^/  log: /'
  }
  A shell "am start -a android.intent.action.VIEW -d 'sidekick://settings/backup'" >/dev/null
  wait_for '^Backup and restore$' 60 || return 1
  if has '^Set passphrase$'; then
    tap '^Passphrase$' || return 1
    type_text "$pass"
    # Tab to the next field: a tap on its label lands in the first field again.
    A shell input keyevent KEYCODE_TAB
    sleep 1
    type_text "$pass"
    keyboard_down
    sleep 2
    # The emulator is busy loading the model: the keystore and the screen can take a while.
    for i in 1 2 3; do
      tap '^Set passphrase$'
      wait_for '^Change passphrase$' 60 && break
    done
    sleep 5
    stage 'after Set passphrase'
    has '^Change passphrase$' || return 1
  fi
  tap '^Save a backup file$' || return 1
  sleep 5
  stage 'after Save a backup file'
  # The system folder picker: "Use this folder", then the "Allow" of its dialog.
  if wait_for '(?-i:USE THIS FOLDER|Use this folder)' 60; then
    # The picker opens at the storage root, which it refuses: go into Documents first.
    tap '^Documents$'
    sleep 3
    tap '(?-i:USE THIS FOLDER|Use this folder)'
    sleep 2
    has '^(Allow|ALLOW)$' && tap '^(Allow|ALLOW)$'
  fi
  wait_log '\[backup\] format check (passed|FAILED)' 300
  stage 'format check'
  logged '\[backup\] format check passed' || return 1
  wait_log '\[backup\] made: ' 300
  stage 'made'
}

# data_roundtrip: something of every kind the app keeps (src/engine/roundtrip-bench.ts, 5,500 pictures
# in it) is exported, backed up, deleted and restored with the real screens, and compared: every file
# and row in the zip, nothing left after "Delete everything" (files, database, alarms), a wrong
# passphrase that changes nothing, and the same fingerprint of every column after the restore. By
# name only; no question is asked, so it needs no model.
rt_prints() { # rt_prints <roundtrip|prints> <name>: the fingerprints, in $LOGS/rt-<name>.txt
  local n end
  n=$(grep -ac '"step":"prints"' "$LOGS/app.log")
  bench "run=flows&only=$1"
  end=$((SECONDS + 600))
  until [ "$(grep -ac '"step":"prints"' "$LOGS/app.log")" -gt "$n" ]; do
    [ $SECONDS -ge $end ] && { note "no fingerprints ($2)"; return 1; }
    sleep 3
  done
  sleep 2
  grep -aoE '\{"step":"prints?".*' "$LOGS/app.log" | awk -v skip="$n" '/"step":"prints"/ {k++; if (k > skip) print; next} k == skip' >"$LOGS/rt-$2.txt"
  grep -q '"step":"prints","ok":true' "$LOGS/rt-$2.txt" || { tail -1 "$LOGS/rt-$2.txt"; return 1; }
}
# rt_tap <regex>: scrolls the page until it stands well inside the screen, then taps it. What is just off
# the screen is in the dump as well, at its edge, where a tap lands in the chat box at the foot.
rt_tap() {
  local w h x y was='' i
  read -r w h < <(A shell wm size | tr -d '\r' | tail -1 | sed 's/.*: *//; s/x/ /')
  for i in $(seq 1 25); do
    y=''
    read -r x y < <(where "$1")
    # In view, or as far as the page goes.
    if [ -n "$y" ] && { { [ "$y" -gt $((h / 7)) ] && [ "$y" -lt $((h * 7 / 10)) ]; } || { [ "$x $y" = "$was" ] && [ "$y" -lt $((h * 87 / 100)) ]; }; }; then
      A shell input tap "$x" "$y"
      return 0
    fi
    was="$x $y"
    if [ -n "$y" ] && [ "$y" -le $((h / 7)) ]; then
      A shell input swipe $((w / 2)) $((h * 4 / 10)) $((w / 2)) $((h * 6 / 10)) 400
    else
      A shell input swipe $((w / 2)) $((h * 6 / 10)) $((w / 2)) $((h * 4 / 10)) 400
    fi
    sleep 1.5
  done
  note "no '$1' in view on the page"
  return 1
}
rt_box() { # rt_box <regex>: taps the text box of that name (its label has the same words and takes no text)
  local c
  c=$(dump && python3 "$UI" field "$DUMP" "$1") || { note "no box '$1'"; return 1; }
  # shellcheck disable=SC2086
  A shell input tap $c
  sleep 2
}
rt_restore() { # rt_restore <passphrase>: on the Backup page, with the file chosen
  rt_tap '^Passphrase of this backup$' || return 1
  rt_box '^Passphrase of this backup$' || return 1
  A shell input keyevent KEYCODE_MOVE_END
  A shell input keyevent $(printf 'KEYCODE_DEL %.0s' $(seq 1 30))
  type_text "$1"
  keyboard_down
  rt_tap '^Restore this backup$' || return 1
  wait_for '^Replace what is on this phone' 30 || return 1
  shot "rt-restore-asks-${1:0:5}"
  # The dialog's own button is the last "Restore" on the screen: the page has a heading of that name.
  local c
  c=$(python3 "$UI" findlast "$DUMP" '(?-i:^Restore$)' | cut -d' ' -f1,2)
  [ -n "$c" ] || return 1
  # shellcheck disable=SC2086
  A shell input tap $c
}
rt_pick() { # the newest backup file, chosen in the system's file picker
  local p
  A shell "am start -a android.intent.action.VIEW -d 'sidekick://settings/backup'" >/dev/null 2>&1
  wait_for '^Backup and restore$' 90 || return 1
  rt_tap '^Restore from a file$' || return 1
  sleep 8
  p=$(A shell 'ls -t /sdcard/Documents | grep -i "\.sidekick$" | head -1' | tr -d '\r')
  [ -n "$p" ] || { note 'no backup file in Documents'; return 1; }
  has "^${p//./\\.}\$" || { tap '^Show roots$'; sleep 2; tap '^sdk_gphone.*|^Documents$'; sleep 3; tap '^Documents$'; sleep 3; }
  tap "^${p//./\\.}\$" || { note "the picker does not show $p"; texts | head -40; return 1; }
}
rt_left() { # every file the app has on the phone, its own folder and the one on the shared storage
  A shell "find /data/data/$PKG /data/user_de/0/$PKG $EXT -type f 2>/dev/null" | tr -d '\r'
}
flow_data_roundtrip() {
  local z n t0 end fail=0 why
  # shellcheck source=scripts/emu-rows/run.sh
  . "$HERE/emu-rows/run.sh"
  why() { note "data_roundtrip: $1"; fail=1; }
  A shell appops set "$PKG" SCHEDULE_EXACT_ALARM allow 2>/dev/null
  # Root to look inside the app's folder (the release build has no run-as). The connection starts
  # afresh with it, which ends the app's log: it is taken up again.
  A root >/dev/null 2>&1 && sleep 5
  A logcat -T 1 -v time ReactNativeJS:V AndroidRuntime:E SidekickFiles:W '*:S' >>"$LOGS/app.log" 2>&1 &
  A logcat -T 1 -v time '*:W' >>"$LOGS/logcat.log" 2>&1 &
  sleep 2
  rt_prints roundtrip before || return 1
  sed 's/^/  before: /' "$LOGS/rt-before.txt" | cut -c1-260
  n=$(rt_left | wc -l)
  note "files before: $n, alarms: $(A shell dumpsys alarm | grep -c "$PKG")"
  [ "$n" -gt 5500 ] || why 'the made-up files are not there'
  A shell dumpsys alarm | grep -q "$PKG" || why 'no alarm to look for later'

  A shell "am start -a android.intent.action.VIEW -d 'sidekick://settings/privacy'" >/dev/null 2>&1
  rt_tap '^Export everything$' || return 1
  rows_step pick_folder || return 1
  wait_log '\[export\] made: ' 300 || { texts | tr '\n' ' ' | tail -c 900; return 1; }
  grep -a '\[export\]' "$LOGS/app.log" | tail -1 | cut -c1-200
  z=$(A shell 'ls -d /sdcard/Documents/Sidekick\ export* | tail -1' | tr -d '\r')
  A pull "$z" "$LOGS/rt-export.zip" >/dev/null 2>&1
  python3 "$HERE/emu-rows/roundtrip.py" zip "$LOGS/rt-export.zip" || why 'the export is not complete'

  flow_backup || { why 'no backup'; return 1; }
  grep -a '\[backup\] made' "$LOGS/app.log" | tail -1 | cut -c1-200
  sleep 5

  # A wrong passphrase, with everything still there.
  rt_pick && rt_restore 'not-the-passphrase' || { shot rt-stuck; texts | tr '\n' ' ' | tail -c 900; return 1; }
  wait_for 'That passphrase doesn.t open this backup' 90 || why 'no word about the wrong passphrase'
  shot rt-wrong-passphrase
  rt_prints prints wrong && python3 "$HERE/emu-rows/roundtrip.py" same "$LOGS/rt-before.txt" "$LOGS/rt-wrong.txt" all || why 'a wrong passphrase changed something'

  A shell "am start -a android.intent.action.VIEW -d 'sidekick://settings/privacy'" >/dev/null 2>&1
  rt_tap '^Delete everything$' || return 1
  wait_for '^Type DELETE to confirm' 30 || return 1
  rt_box '^(DELETE|Type DELETE to confirm)$' || return 1
  type_text DELETE
  keyboard_down
  tap '(?-i:^Delete$)' || return 1
  # The app ends itself with all it had. A person who sees nothing happen closes it, so it must be soon.
  t0=$SECONDS
  until [ -z "$(A shell pidof "$PKG" | tr -d '\r')" ] || [ $((SECONDS - t0)) -ge 90 ]; do sleep 1; done
  note "Delete everything took $((SECONDS - t0)) s"
  [ $((SECONDS - t0)) -lt 20 ] || why 'Delete everything was slow'
  sleep 5
  rt_left >"$LOGS/rt-left.txt"
  note "after Delete everything:$(wc -l <"$LOGS/rt-left.txt") files, process: $(A shell pidof "$PKG" | tr -d '\r')"
  head -20 "$LOGS/rt-left.txt" | sed 's/^/  left: /'
  grep -qiE '/(camera|edits|sheets|exports|backup-work|databases)/|/files/data/|\.(db|sqlite)|bench-links|models/' "$LOGS/rt-left.txt" && why 'something is left after Delete everything'
  A shell dumpsys alarm | grep -E "Alarm\{.*$PKG" | head -5 | grep . && why 'an alarm is left'
  A shell dumpsys notification --noredact | grep -E "NotificationRecord.*$PKG" | head -5 | grep . && why 'a notification is left'

  # The app starts as new; the bench link needs its file again.
  A shell am start -n "$PKG/.MainActivity" >/dev/null 2>&1
  end=$((SECONDS + 120))
  until A shell ls -d "$EXT" >/dev/null 2>&1 || [ $SECONDS -ge $end ]; do sleep 2; done
  sleep 15
  A shell pm grant "$PKG" android.permission.POST_NOTIFICATIONS 2>/dev/null
  A shell touch "$EXT/bench-links"
  rt_prints prints empty || why 'no fingerprints of the emptied app'
  grep -E '"rows":[1-9]' "$LOGS/rt-empty.txt" | cut -c1-200 | grep . && why 'rows are left after Delete everything'

  rt_pick && rt_restore 'not-the-passphrase' || { shot rt-stuck; texts | tr '\n' ' ' | tail -c 900; return 1; }
  wait_for 'That passphrase doesn.t open this backup' 90 || why 'no word about the wrong passphrase in the emptied app'
  rt_restore emulatorpassphrase1 || { shot rt-stuck; return 1; }
  wait_log '\[backup\] restored: ' 300 || {
    shot rt-not-restored
    texts | tr '\n' ' ' | tail -c 900
    grep -a '\[backup\]' "$LOGS/app.log" | tail -12 | cut -c1-240
    return 1
  }
  grep -a '\[backup\] \(opened\|restored\)' "$LOGS/app.log" | tail -2 | cut -c1-200
  sleep 45 # it starts itself again
  rt_prints prints after || return 1
  python3 "$HERE/emu-rows/roundtrip.py" same "$LOGS/rt-before.txt" "$LOGS/rt-after.txt" backup || why 'the restored data is not the same'
  return $fail
}

# The capture inbox ("Remember this", docs/retest/feat-capture.md): a written item and a shared text
# are kept, listed in Memory with a screenshot of each stage, and asked about in the chat like any
# memory. By name only (`Emu-Flows: capture_inbox`). The picker, the clipboard, the mic and the
# notification listener need a phone (the retest file's [DEVICE] rows).
flow_capture_inbox() {
  local t fail=0
  A shell "am start -a android.intent.action.VIEW -d 'sidekick://memory?tab=inbox'" >/dev/null
  wait_for '^Remember this$' 60 || return 1
  shot capture-inbox-empty
  tap '^Write something to keep$' || return 1
  type_text 'The dentist moved my check-up to Thursday 17 December at 3pm, bring the x-ray'
  keyboard_down
  tap '^Keep$' || return 1
  wait_for '^Kept' 30 || { note 'no "Kept" line after Keep'; fail=1; }
  wait_for 'dentist moved' 30 || { note 'the kept item is not in the list'; fail=1; }
  shot capture-inbox-kept
  # What was kept is found through the normal chat recall: there is no other place to look.
  home
  ask 'What did I keep about the dentist?' || fail=1
  t=$(texts)
  echo "$t" | grep -qiE 'thursday|17 december|3 ?pm' || { note 'the answer does not have the dentist time'; fail=1; }
  shot capture-recall
  # A text shared from another app: the chat offers to keep it, and keeps it on a tap.
  A shell "am start -a android.intent.action.SEND -t text/plain -n $PKG/.MainActivity \
    --es android.intent.extra.TEXT 'Parents evening on Friday 18 December at 5pm in Hall B'" >/dev/null
  wait_for 'Keep it to ask about later' 60 || { note 'no offer to keep the share'; return 1; }
  shot capture-share-offer
  tap '^Remember this$' || return 1
  wait_for 'Kept' 30 || { note 'the share was not kept'; fail=1; }
  shot capture-share-kept
  A shell "am start -a android.intent.action.VIEW -d 'sidekick://memory?tab=inbox'" >/dev/null
  wait_for '^Remember this$' 30 || fail=1
  shot capture-inbox-list
  return $fail
}

# The quiet action chip, "Just this once" and the speaker toggle (docs/retest/claude-qol-actions.md).
flow_qol() {
  local fail=0
  # 1. A setting changed at once: a small line with Undo, then a faint line in the chat, no answer.
  online_on || return 1
  # The chip stays 10 s. Looked for from the send, not after the answer count and ask's pause: the
  # emulator's screen reads made that 11 s on main (21 Dec) and the chip had gone.
  local n
  n=$(($(answers) + 1))
  send 'Turn off online lookup' || return 1
  wait_for 'Online lookup: off' "$SLOW" || { note 'no status chip for the setting change'; fail=1; }
  shot qol_chip
  has '^Undo$' || note 'the chip has no Undo'
  wait_answers "$n" 60 || return 1
  has 'I turned off|has been turned off' && { note 'a chat answer came with the chip'; fail=1; }
  # The app's own faint line comes under the question once the chip has gone: never both.
  wait_for 'Online lookup is now off' 60 || { note 'no line kept under the question'; fail=1; }
  has '^Online lookup: off$' && has 'Online lookup is now off' && { note 'the change is said twice'; fail=1; }
  # 2. Online is off now: a request that needs it offers the one-off card; "Just this once"
  # answers it and leaves Online off.
  has '^Offline: answers come only' || { note 'online is not off after the change'; fail=1; }
  ask "What's the weather in Leeds?" || return 1
  wait_for '^Just this once$' 30 || { note 'no Just this once card'; return 1; }
  has '^Always allow online$' || { note 'no Always allow online button'; fail=1; }
  shot qol_once_card
  sleep 2 # the card's buttons work only after a short wait
  tap '^Just this once$' || return 1
  wait_for 'Looked up online once; online stays off' 180 || { note 'no "looked up online once" line'; fail=1; }
  has '^Offline: answers come only' || { note 'Online turned on by Just this once'; fail=1; }
  # 3. The speaker switch in the header: off, then on. The weather answer is read aloud (slowly on
  # the emulator), and while it is the switch says "Stop speaking and mute answers": a person stops
  # the reading first (the answer's own "Stop reading aloud"), and the switch is the plain one.
  keyboard_down
  home
  has '^Stop reading aloud$' && tap '^Stop reading aloud$' >/dev/null && note 'stopped the reading aloud'
  # tap matches a label whole, and the switch's labels end with a full stop.
  wait_for 'Spoken answers on. Tap to mute' 30 || note 'the switch still says it is speaking'
  tap '^Spoken answers on\. Tap to mute\.?$' || { note 'no speaker switch'; return 1; }
  wait_for 'Spoken answers off. Tap to turn on' 15 || { note 'speaker did not turn off'; fail=1; }
  shot qol_speaker_off
  tap '^Spoken answers off\. Tap to turn on\.?$' && wait_for 'Spoken answers on. Tap to mute' 15 || fail=1
  return $fail
}

# The full-screen camera (docs/retest/feat-camera-ui.md): opened from the composer's camera button,
# every control present and labelled, the modes, the grid, a tap to focus, and the shot's review.
# Screenshots camera_ui_*.png are read by eye for overlap and padding. By name only.
flow_camera_ui() {
  local fail=0 l
  A shell pm grant "$PKG" android.permission.CAMERA >/dev/null 2>&1
  A shell pm grant "$PKG" android.permission.RECORD_AUDIO >/dev/null 2>&1
  home || return 1
  tap '^Camera$' || { note 'no camera button'; shot camera_ui_nobutton; return 1; }
  wait_for '^Take photo$' 30 || { note 'the camera did not open'; shot camera_ui_missing; return 1; }
  sleep 4
  shot camera_ui_photo
  texts >"$LOGS/camera_ui_photo.txt" 2>/dev/null
  for l in 'Close camera' 'Choose from the gallery' 'Photo mode' 'Video mode' 'Grid lines' 'Self-timer off'; do
    has "^$l\$" || { note "camera: no $l"; fail=1; }
  done
  tap '^Grid lines$' && sleep 1 && shot camera_ui_grid
  tap '^Grid lines$' >/dev/null
  tap '^Video mode$' && sleep 2 && shot camera_ui_video
  has '^Start filming$' || { note 'camera: video mode did not change the shutter'; fail=1; }
  tap '^Photo mode$' && sleep 1
  # A tap on the preview: the focus ring (and the brightness slider where the camera has one).
  A shell input tap 540 900 && sleep 1 && shot camera_ui_focus
  tap '^Take photo$' && sleep 4 && shot camera_ui_taken
  if has '^Use photo$'; then
    has '^Retake$' || { note 'camera: review has no Retake'; fail=1; }
    shot camera_ui_review
    tap '^Retake$' && sleep 2 && shot camera_ui_retaken
    has '^Take photo$' || { note 'camera: Retake did not return to the preview'; fail=1; }
  else
    note 'camera: no review after the shutter (the emulator may give no picture)'
  fi
  tap '^Close camera$' || fail=1
  return $fail
}

# chat_polish: the chat and the text boxes at a large font, a narrow screen and sideways (owner,
# 14 Dec: "professional quality"): screenshots of each state for a person to look at, and the checks
# that need no model. Settings are put back at the end. Run by name: `-f flows=chat_polish`.
POLISH_LONG='This is a long question that wraps onto several lines so the box has to grow and then scroll when it gets too tall, with a link https://example.com/a/very/long/path/that/has/no/break/points/at/all/0123456789012345678901234567890123456789 and Supercalifragilisticexpialidocious_Pneumonoultramicroscopicsilicovolcanoconiosis words'
polish_env() { # <font scale> <size WxH or reset> <density or reset> <rotation 0|1>
  A shell settings put system font_scale "$1"
  if [ "$2" = reset ]; then A shell wm size reset; else A shell wm size "$2"; fi
  if [ "$3" = reset ]; then A shell wm density reset; else A shell wm density "$3"; fi
  A shell settings put system accelerometer_rotation 0
  A shell settings put system user_rotation "$4"
  sleep 3
  A shell am force-stop "$PKG"
  A shell am start -n "$PKG/.MainActivity" >/dev/null 2>&1
  wait_for '^More$' 90 || return 1
  sleep 2
}
polish_pass() { # <tag>: the chat empty, with a long text typed (keyboard up), then the pages
  local tag=$1 fail=0
  shot "polish_${tag}_home"
  texts >"$LOGS/polish_${tag}_home.txt" 2>/dev/null
  # The box by its label; at a large font (or while the model loads) a read can miss it: try
  # again, then tap where it sits (the bottom of the screen, above the buttons).
  tap_field || { sleep 3; tap_field; } || {
    note "polish $tag: no question box by its label, tapping where it sits"
    A shell input tap "$(A shell wm size | grep -aoE '[0-9]+x[0-9]+' | tail -1 | awk -F x '{print int($1/2), int($2*0.84)}')"
  }
  sleep 1
  type_text "$POLISH_LONG"
  # The emulator is busy with the model: keys keep arriving for a few seconds.
  sleep 40
  shot "polish_${tag}_typing"
  # The Send button must stay on screen however tall the box grows.
  has '^Send$' || { note "polish $tag: Send is off the screen with a long text"; fail=1; }
  # An unsent draft is kept across restarts: empty the box (cursor to the end, then Delete many
  # times in one command) so the next pass starts clean, after the shot of it shrinking back.
  A shell input keyevent KEYCODE_MOVE_END $(printf 'KEYCODE_DEL %.0s' $(seq 1 200))
  sleep 2
  shot "polish_${tag}_half"
  A shell input keyevent KEYCODE_MOVE_END $(printf 'KEYCODE_DEL %.0s' $(seq 1 200))
  sleep 2
  shot "polish_${tag}_cleared"
  A shell input keyevent KEYCODE_BACK
  sleep 1
  shot "polish_${tag}_typed_nokb"
  for p in memory settings/connections settings/routines; do
    A shell "am start -a android.intent.action.VIEW -d 'sidekick://$p'" >/dev/null
    sleep 4
    shot "polish_${tag}_${p//\//-}"
  done
  # A multiline note box on the Memory page grows with the text and then scrolls.
  A shell "am start -a android.intent.action.VIEW -d 'sidekick://memory'" >/dev/null
  sleep 3
  tap '^Notes$' >/dev/null
  sleep 2
  if tap '^Write a note$'; then
    sleep 1
    type_text "$POLISH_LONG $POLISH_LONG"
    sleep 45
    shot "polish_${tag}_note_typing"
    has '^Save$' || { note "polish $tag: the note's Save button is off the screen"; fail=1; }
    A shell input keyevent KEYCODE_BACK
  fi
  home >/dev/null 2>&1 || true
  return $fail
}
flow_chat_polish() {
  local fail=0
  A shell pm grant "$PKG" android.permission.RECORD_AUDIO >/dev/null 2>&1
  A shell pm grant "$PKG" android.permission.CAMERA >/dev/null 2>&1
  polish_env 1.0 reset reset 0 && polish_pass normal || fail=1
  polish_env 1.6 reset reset 0 && polish_pass font16 || fail=1
  polish_env 2.0 reset reset 0 && polish_pass font20 || fail=1
  # 360 dp wide: 720x1440 at 320 dpi, with the font at 1.3.
  polish_env 1.3 720x1440 320 0 && polish_pass narrow || fail=1
  # The app is portrait only (app.json), so there is no sideways pass. Dark theme instead.
  A shell cmd uimode night yes
  polish_env 1.0 reset reset 0 && polish_pass dark || fail=1
  A shell cmd uimode night no
  polish_env 1.0 reset reset 0 || fail=1
  # Voice chat and the camera at a large font.
  polish_env 1.6 reset reset 0 || fail=1
  tap '^Voice chat$' && { sleep 8; shot polish_font16_voice; tap '^Stop voice chat$' >/dev/null; sleep 2; }
  tap '^Camera$' && { wait_for '^Take photo$' 30 && { sleep 3; shot polish_font16_camera; }; tap '^Close camera$' >/dev/null; }
  polish_env 1.0 reset reset 0 || true
  A shell settings put system accelerometer_rotation 1
  return $fail
}

# The volume key as the shutter (docs/retest/feat-camera-volume-shutter.md): with the full-screen
# camera open and ready, KEYCODE_VOLUME_UP takes the shot (the self-timer countdown shows); with the camera
# closed the key does not open or shoot anything. By name only.
flow_camera_volume() {
  local fail=0
  A shell pm grant "$PKG" android.permission.CAMERA >/dev/null 2>&1
  A shell pm grant "$PKG" android.permission.RECORD_AUDIO >/dev/null 2>&1
  home || return 1
  A shell input keyevent KEYCODE_VOLUME_UP && sleep 2
  has '^Use photo$|^Take photo$' && { note 'volume key with the camera closed opened the camera or took a shot'; fail=1; }
  tap '^Camera$' || { note 'no camera button'; shot camera_volume_nobutton; return 1; }
  wait_for '^Take photo$' 30 || { note 'the camera did not open'; shot camera_volume_missing; return 1; }
  sleep 4
  # The emulator has no camera to take a picture with, so the self-timer shows the key worked: a
  # 10 s countdown starts the moment the key is pressed.
  tap '^Self-timer off$' && sleep 1 && tap '^Self-timer 3 seconds$' && sleep 1
  A shell input keyevent KEYCODE_VOLUME_UP && sleep 2
  shot camera_volume_taken
  has '^(10|[6-9])$' || { note 'camera: the volume key did not start the self-timer countdown'; fail=1; }
  sleep 10
  A shell input keyevent KEYCODE_VOLUME_DOWN && sleep 2
  has '^(10|[6-9])$' || { note 'camera: volume down did not start the countdown'; fail=1; }
  tap '^Close camera$' || fail=1
  return $fail
}

flow_screens() {
  # Every settings and app page, opened by link: a screenshot and the text of each; fails when a
  # page doesn't open in Sidekick or shows nothing.
  local p fail=0
  for p in settings settings/assistant settings/features settings/models settings/phone-search \
    settings/pictures settings/privacy settings/routines settings/camera settings/advanced \
    settings/connections settings/language-packs about storage memory whats-new; do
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

# Every page again at the settings the owner's phone and small phones put it under: 360dp wide
# (720x1440 at 320 dpi), system font 1.3 and 2.0, light and dark. Screenshots are
# $LOGS/lg-<font>-<light|dark>-<page>.png and the screen texts beside them; a page that does not
# open fails. Only by name: it is for looking at (docs/retest/feat-polish-screens.md), not a gate.
flow_screens_large() {
  local p f mode fail=0 name
  local pages=(settings settings/assistant settings/features settings/models settings/phone-search
    settings/pictures settings/privacy settings/routines settings/camera settings/advanced
    settings/backup settings/connections settings/connections/mail settings/connections/smart-home settings/connections/none
    settings/screen settings/knowledge-packs settings/language-packs tasks about about/privacy
    about/licences storage memory whats-new erase captions interpret notes/none note/none person/none onboarding browser)
  A shell wm size 720x1440 >/dev/null
  A shell wm density 320 >/dev/null
  for f in 1.3 2.0; do
    A shell settings put system font_scale "$f" >/dev/null
    for mode in light dark; do
      A shell cmd uimode night "$([ $mode = dark ] && echo yes || echo no)" >/dev/null 2>&1
      for p in "${pages[@]}"; do
        A shell "am start -a android.intent.action.VIEW -d 'sidekick://$p'" >/dev/null
        sleep 3
        name=lg-$f-$mode-${p//\//-}
        shot "$name"
        texts >"$LOGS/$name.txt" 2>/dev/null
        A shell dumpsys window | grep -a 'mCurrentFocus' | grep -q "$PKG" || { note "page $p did not open"; fail=1; }
      done
    done
  done
  A shell settings put system font_scale 1.0 >/dev/null
  A shell cmd uimode night no >/dev/null 2>&1
  A shell wm size reset >/dev/null
  A shell wm density reset >/dev/null
  home
  return $fail
}

# First run on a small phone with large text: 360dp wide (720x1440 at 320 dpi) and font 2.0, then
# the normal first run, whose screenshots (first_run_setup, first_run_picker_*) show each step.
# Only by name: `-f flows=first_run_large` (docs/retest/feat-polish-2.md).
flow_first_run_large() {
  local fail=0
  A shell wm size 720x1440 >/dev/null
  A shell wm density 320 >/dev/null
  A shell settings put system font_scale 2.0 >/dev/null
  flow_first_run || fail=1
  A shell settings put system font_scale 1.0 >/dev/null
  A shell wm size reset >/dev/null
  A shell wm density reset >/dev/null
  home
  return $fail
}

# The Memory tabs, a dialog and a sheet with realistic data in them. The data is made up by the
# bench (sidekick://bench?run=demo-load, src/memory/demo-data.ts: people with lines said and notes,
# a conversation note, notes, to-dos, facts; it works only on a phone with the bench-links file,
# which this script writes), on top of recall-load's embedded memories. Then every tab at 360dp,
# text 1.3 and 2.0, light and dark; the tab strip at 2.0 must show its fade and scroll to the last
# tab. A person's page, the Timeline's delete dialog and the chat's More sheet are shot too.
# Screenshots are $LOGS/demo-<font>-<mode>-<tab>.png. Only by name: `-f flows=demo_screens`.
flow_demo_screens() {
  local f mode tab fail=0 name
  # The first run must be finished (the demo data is embedded with the real model).
  home
  wait_for '^Ask Sidekick$' 600 || { note 'the app is not ready (first run not finished)'; return 1; }
  bench 'run=recall-load&size=60'
  wait_log '\[recall\] load ' 300 || note 'no sign that the demo data loaded'
  bench 'run=demo-load'
  wait_log '\[demo\] load ' 120 || { note 'the demo people, notes and to-dos did not load'; return 1; }
  A shell wm size 720x1440 >/dev/null
  A shell wm density 320 >/dev/null
  for f in 1.3 2.0; do
    A shell settings put system font_scale "$f" >/dev/null
    for mode in light dark; do
      A shell cmd uimode night "$([ $mode = dark ] && echo yes || echo no)" >/dev/null 2>&1
      for tab in you people todos inbox notes timeline did saved storage; do
        A shell "am start -a android.intent.action.VIEW -d 'sidekick://memory?tab=$tab'" >/dev/null
        sleep 3
        name=demo-$f-$mode-$tab
        shot "$name"
        texts >"$LOGS/$name.txt" 2>/dev/null
        A shell dumpsys window | grep -a 'mCurrentFocus' | grep -q "$PKG" || { note "tab $tab did not open"; fail=1; }
        # The data must be there: the pages that were empty before the demo data.
        case $tab in
          people) grep -q 'Maria' "$LOGS/$name.txt" || { note "demo: no Maria on the People tab at $f $mode"; fail=1; } ;;
          notes) grep -q 'Shopping' "$LOGS/$name.txt" || { note "demo: no Shopping note on the Notes tab at $f $mode"; fail=1; } ;;
          timeline) grep -q 'lemon cake\|school trip' "$LOGS/$name.txt" || { note "demo: no lines on the Timeline at $f $mode"; fail=1; } ;;
        esac
      done
      # The dialog: the Timeline's Delete asks first; Cancel leaves the memory alone.
      A shell "am start -a android.intent.action.VIEW -d 'sidekick://memory?tab=timeline'" >/dev/null
      sleep 3
      tap '^Delete$' >/dev/null 2>&1 && { sleep 2; shot "demo-$f-$mode-dialog"; tap '^Cancel$' >/dev/null 2>&1 || A shell input keyevent KEYCODE_BACK; sleep 1; }
      # A person's page (the first name on the People tab).
      A shell "am start -a android.intent.action.VIEW -d 'sidekick://memory?tab=people'" >/dev/null
      sleep 3
      tap 'Maria Lopez' >/dev/null 2>&1 && { sleep 3; shot "demo-$f-$mode-person"; texts >"$LOGS/demo-$f-$mode-person.txt" 2>/dev/null; }
      # A note, open.
      A shell "am start -a android.intent.action.VIEW -d 'sidekick://memory?tab=notes'" >/dev/null
      sleep 3
      tap 'Shopping.*' >/dev/null 2>&1 && { sleep 3; shot "demo-$f-$mode-note"; }
      # The sheet: the chat's More menu.
      home
      tap '^More$' >/dev/null 2>&1 && { sleep 2; shot "demo-$f-$mode-sheet"; A shell input keyevent KEYCODE_BACK; sleep 1; }
    done
  done
  A shell settings put system font_scale 1.0 >/dev/null
  A shell cmd uimode night no >/dev/null 2>&1
  A shell wm size reset >/dev/null
  A shell wm density reset >/dev/null
  home
  return $fail
}

# The app open on the chat with nothing moving, keyboard down: the main thread's CPU over a minute
# must stay under IDLE_CPU_MAX s/min (requirement app-idle-cpu; on the Pixel 5 React Native's
# frame callbacks cost 4.86 s/min before IdleFrames, docs/phone-results-2026-12-04b.md). On this
# emulator it measured 0.58 s/min before IdleFrames, 0.39 with React Native's timer callback still
# running every vsync, 0.01 with everything paused; Settings, open and still, 0. One callback left
# re-posting every vsync costs 0.2-0.4 s/min here, so 0.1 catches it. The screen is not read
# during the minute: uiautomator itself makes the app work.
cpu_snap() {
  # shellcheck disable=SC2016
  A shell "for f in /proc/$1/stat /proc/$1/task/*/stat; do echo \"==> \$f <==\"; cat \$f; done" 2>/dev/null
}
flow_idle_cpu() {
  local pid i s0 s1 max=${IDLE_CPU_MAX:-0.1} out="$LOGS/idle-cpu.txt"
  home || return 1
  keyboard_down
  pid=$(A shell pidof "$PKG" | tr -d '\r' | awk '{print $1}')
  [ -n "$pid" ] || { note 'idle cpu: the app is not running'; return 1; }
  # Background work after the start (the model's load, the sorter's prompt) is not idle: wait, up
  # to 5 minutes, for a 10 s stretch with the whole process under 1 s of CPU.
  for i in $(seq 1 30); do
    cpu_snap "$pid" >"$LOGS/.cpu0"
    sleep 10
    cpu_snap "$pid" >"$LOGS/.cpu1"
    python3 -I "$HERE/idle-cpu.py" report "$LOGS/.cpu0" "$LOGS/.cpu1" 10 >"$LOGS/.cpu-settle" || true
    note "settling: $(cat "$LOGS/.cpu-settle")"
    grep -qE 'process ([0-5]\.[0-9]+) s/min' "$LOGS/.cpu-settle" && break
  done
  A shell dumpsys gfxinfo "$PKG" reset >/dev/null 2>&1
  cpu_snap "$pid" >"$LOGS/.cpu0"
  s0=$SECONDS
  sleep 60
  cpu_snap "$pid" >"$LOGS/.cpu1"
  s1=$SECONDS
  local frames
  frames=$(A shell dumpsys gfxinfo "$PKG" | sed -n 's/.*Total frames rendered: *//p' | head -1 | tr -d '\r')
  python3 -I "$HERE/idle-cpu.py" report "$LOGS/.cpu0" "$LOGS/.cpu1" $((s1 - s0)) "$max" >"$out"
  local r=$?
  echo "frames drawn in the minute: ${frames:-unknown}; threshold main thread $max s/min" >>"$out"
  sed 's/^/  /' "$out"
  idle_cpu_diag "$pid" $r
  [ $r = 0 ]
}
# What the main thread does at idle, after the measured minute (so none of this is counted), in
# the job log as "idle diag:" lines: IdleFrames' own lines always; when the minute failed, also
# the main thread's wakeups, a native profile of it (simpleperf, as root) and Java stack samples,
# and a stock app's main thread over the same 20 s, the emulator's floor.
idle_cpu_diag() {
  local pid=$1 c0 c1 t0 t1 i ref
  {
    echo "IdleFrames log:"
    A logcat -d -v time SidekickIdle:V '*:S' | grep -v '^-' | tail -40
    [ "$2" = 0 ] && exit 0 # (a subshell: the pipe below)
    A root >/dev/null 2>&1 && sleep 3 && ROOTAPP=1
    pid=$(A shell pidof "$PKG" | tr -d '\r' | awk '{print $1}')
    c0=$(A shell "grep ctxt /proc/$pid/task/$pid/status" | tr -d '\r' | awk '{s+=$2} END {print s}')
    t0=$(A shell "cut -d' ' -f14,15 /proc/$pid/task/$pid/stat" | tr -d '\r' | awk '{print $1+$2}')
    A shell "simpleperf record -t $pid -g --duration 20 -f 4000 -o /data/local/tmp/idle.data" 2>&1 | tail -3
    c1=$(A shell "grep ctxt /proc/$pid/task/$pid/status" | tr -d '\r' | awk '{s+=$2} END {print s}')
    t1=$(A shell "cut -d' ' -f14,15 /proc/$pid/task/$pid/stat" | tr -d '\r' | awk '{print $1+$2}')
    echo "main thread over 20 s (while profiled): $((c1 - c0)) context switches, $((t1 - t0)) ticks"
    echo "top symbols (self):"
    A shell "simpleperf report -i /data/local/tmp/idle.data --sort dso,symbol --percent-limit 1.5" 2>&1 | sed -n '1,45p'
    echo "top symbols (with children):"
    A shell "simpleperf report -i /data/local/tmp/idle.data --children --sort symbol --percent-limit 4" 2>&1 | sed -n '1,60p'
    echo "main thread Java stacks, every 2 s:"
    for i in 1 2 3 4 5; do
      A shell "debuggerd -j $pid" 2>/dev/null | tr -d '\r' | awk '/^"main"/{p=1} p&&/^$/{exit} p' | sed -n '1,14p'
      sleep 2
    done
    ref=$(A shell pidof com.android.settings | tr -d '\r' | awk '{print $1}')
    if [ -z "$ref" ]; then
      A shell am start -W -a android.settings.SETTINGS >/dev/null 2>&1
      sleep 8
      ref=$(A shell pidof com.android.settings | tr -d '\r' | awk '{print $1}')
    fi
    if [ -n "$ref" ]; then
      A shell am start -W -a android.settings.SETTINGS >/dev/null 2>&1
      sleep 8
      c0=$(A shell "grep ctxt /proc/$ref/task/$ref/status" | tr -d '\r' | awk '{s+=$2} END {print s}')
      t0=$(A shell "cut -d' ' -f14,15 /proc/$ref/task/$ref/stat" | tr -d '\r' | awk '{print $1+$2}')
      sleep 20
      c1=$(A shell "grep ctxt /proc/$ref/task/$ref/status" | tr -d '\r' | awk '{s+=$2} END {print s}')
      t1=$(A shell "cut -d' ' -f14,15 /proc/$ref/task/$ref/stat" | tr -d '\r' | awk '{print $1+$2}')
      echo "reference: Settings open and still, main thread over 20 s: $((c1 - c0)) context switches, $((t1 - t0)) ticks ($(awk "BEGIN {print ($t1 - $t0) * 3 / 100}") s/min)"
      A shell am start -W -n "$PKG/.MainActivity" >/dev/null 2>&1
    fi
  } 2>&1 | cut -c1-260 | sed 's/^/  idle diag: /'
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

# kv_cold: the first question after a cold open, without and with the saved prompt memory
# (modules/sidekick-native KvPersist, the patched LiteRT-LM in third_party/litertlm), in one run so the
# runner's speed cancels out. By name only (a long flow: two cold opens on the emulator's CPU):
#   gh workflow run android-emu.yml --ref android-emu/kv-persist -f flows=kv_cold
# Both opens ask the same question. The first starts with the saved memory deleted (as on a first
# open, or after an update), so the app reads the sorter's prompt in and saves it; the second finds
# the file and loads it. The log lines read are the app's own ("prefill done ... ms", "saved prompt
# memory: ... loaded|saved ... ms") and the wait from opening the app to the finished answer.
# What the phone says when the model never answered: is the app still running, and the crash buffer.
kv_dump() {
  echo "  kv_cold $1: the app's process: $(A shell pidof "$PKG" | tr -d '\r')"
  A logcat -d -b crash -v time 2>&1 | tail -60 | cut -c1-220 | sed "s/^/  kv_cold $1 crash: /"
  A logcat -d -v time 2>&1 | grep -aE 'kv-persist|litert|Fatal|SIGSEGV|SIGABRT|backtrace|#0[0-9] pc|signal [0-9]+' | tail -60 | cut -c1-240 | sed "s/^/  kv_cold $1 log: /"
}
kv_open_and_ask() {
  local tag=$1 q=$2 t0 n since
  # No `logcat -c`: it would stall the log the flows read their answers from.
  since=$(A shell date '+%m-%d %H:%M:%S.000' | tr -d '\r')
  A shell am force-stop "$PKG"
  sleep 2
  n=$(grep -ac '\[decide\]' "$LOGS/app.log")
  t0=$SECONDS
  A shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
  send "$q" || { note "kv_cold $tag: could not send"; return 1; }
  # The answer is on the screen when "391" is (the question itself has no such number).
  until texts 2>/dev/null | grep -qE '(^| )391( |$|[^0-9])'; do
    [ $((SECONDS - t0)) -ge "$SLOW" ] && { note "kv_cold $tag: no answer in time"; break; }
    sleep 2
  done
  KV_WAIT=$((SECONDS - t0))
  A logcat -d -v time SidekickLlm:I '*:S' 2>&1 | awk -v s="$since" '($1 " " $2) >= s' >"$LOGS/kv-$tag-native.log"
  grep -a '\[decide\]' "$LOGS/app.log" | tail -n +$((n + 1)) | cut -c1-300 >"$LOGS/kv-$tag-decide.log"
  texts >"$LOGS/kv-$tag-screen.txt" 2>/dev/null || true
  shot "kv_cold_$tag"
  note "kv_cold $tag: $KV_WAIT s from opening to the answer"
  grep -aE 'prefill (start|done)|saved prompt memory|kv-persist' "$LOGS/kv-$tag-native.log" | cut -c1-250 | sed "s/^/  kv_cold $tag native: /"
  if ! grep -aqE 'prefill done: 1[0-9]{4} chars' "$LOGS/kv-$tag-native.log"; then
    kv_dump "$tag"
    return 1
  fi
}
flow_kv_cold() {
  local q='What is 17 times 23?' dir="/data/data/$PKG/no_backup/kv-state" before after kvb kva ok=1
  # Root, to take the saved memory away (the release build has no run-as).
  A root >/dev/null 2>&1 && sleep 3
  A shell "ls -l $dir" 2>&1 | sed 's/^/  kv_cold files before: /'
  A shell "rm -rf $dir"
  kv_open_and_ask without "$q" || return 1
  before=$KV_WAIT
  A shell "ls -l $dir" 2>&1 | tee "$LOGS/kv-files.txt" | sed 's/^/  kv_cold files after the first open: /'
  grep -aq 'saved prompt memory: .* saved in' "$LOGS/kv-without-native.log" || { note 'kv_cold: no "saved" line in the first open'; ok=0; }
  kv_open_and_ask with "$q" || return 1
  after=$KV_WAIT
  grep -aq 'saved prompt memory: .* loaded in' "$LOGS/kv-with-native.log" || { note 'kv_cold: no "loaded" line in the second open'; ok=0; }
  kvb=$(grep -aoE 'prefill done: 1[0-9]{4} chars.* in [0-9]+ ms' "$LOGS/kv-without-native.log" | grep -aoE '[0-9]+ ms' | head -1)
  kva=$(grep -aoE 'prefill done: 1[0-9]{4} chars.* in [0-9]+ ms' "$LOGS/kv-with-native.log" | grep -aoE '[0-9]+ ms' | tail -1)
  # The same question must be sorted and answered the same way with the restored memory.
  if ! diff <(sed 's/^[^ ]* [^ ]* [^ ]* //' "$LOGS/kv-without-decide.log" | grep -aoE '\[decide\] [a-z_:]+' | head -3) \
    <(sed 's/^[^ ]* [^ ]* [^ ]* //' "$LOGS/kv-with-decide.log" | grep -aoE '\[decide\] [a-z_:]+' | head -3) >/dev/null; then
    note 'kv_cold: the question was sorted differently with the saved memory'
    ok=0
  fi
  grep -qE '(^| )391( |$|[^0-9])' "$LOGS/kv-with-screen.txt" || { note 'kv_cold: no 391 in the answer with the saved memory'; ok=0; }
  echo "kv_cold: first question after a cold open: ${before} s without the saved memory (sorter prompt read in: ${kvb:-?}), ${after} s with it (sorter prompt loaded: ${kva:-?}); sorter file: $(grep -aoE '[0-9]+ MB' "$LOGS/kv-with-native.log" | head -1)" | tee -a "$LOGS/results.txt"
  [ $ok = 1 ]
}

flow_interp_turns() {
  # Translation speed of the interpreter (src/engine/interpreter-bench.ts runInterpreterLatencyBench):
  # turns given as text through the session's own path, then the options for a faster turn; each
  # result is an [interp-lat] line, and `ok` is a silent check of the translation's words.
  local n
  n=$(grep -ac '\[bench\] interpreter-turns done' "$LOGS/app.log")
  bench 'run=interpreter-turns'
  local end=$((SECONDS + 2700))
  until [ "$(grep -ac '\[bench\] interpreter-turns done' "$LOGS/app.log")" -gt "$n" ]; do
    logged 'interpreter-turns failed' && { note 'the interpreter speed bench failed'; return 1; }
    [ $SECONDS -ge $end ] && { note 'the interpreter speed bench did not finish'; return 1; }
    sleep 10
  done
  grep -ao '\[interp-lat\] {.*' "$LOGS/app.log" | cut -c14- >"$LOGS/interp-lat.jsonl"
  # What the model was doing meanwhile (reads of prompts, loads), for reading beside the times.
  grep -aE '\[(llm|interpret|download)\]' "$LOGS/app.log" | cut -c1-200 | tail -80 | sed 's/^/interp log: /' | tee -a "$LOGS/results.txt"
  python3 - "$LOGS/interp-lat.jsonl" <<'PY' | tee -a "$LOGS/results.txt"
import json, sys
rows = [json.loads(l) for l in open(sys.argv[1])]
# A wrong translation fails; so does a decision the rules in the system prompt get wrong that the
# question's own rules got right.
now = {r["decision"]: r["ok"] for r in rows if r.get("option") == "now" and "decision" in r}
bad = [r for r in rows if r.get("ok") is False and ("said" in r or (r.get("option") == "kept-rules" and now.get(r.get("decision")) is True))]
for r in rows:
    print("interp-lat", json.dumps(r, ensure_ascii=False)[:230])
print("interp-lat: %d rows, %d with the wrong words" % (len(rows), len(bad)))
sys.exit(1 if bad or not rows else 0)
PY
}

# ---------- the chat flows ----------
# Questions asked in the chat on their own, scored by scripts/video-fixtures/emu-score.py (the groups
# chat_*): what the answer says, a line in the app's log, or the phone's own value read with adb.

# Ground truth read from the phone, written next to the answer (<id>.truth).
pre_truth_version() { A shell dumpsys package "$PKG" | sed -n 's/.*versionName=//p' | head -1 | tr -d '\r' >"$ANS/$1.truth"; }
pre_truth_android() { A shell getprop ro.build.version.release | tr -d '\r' >"$ANS/$1.truth"; }
pre_truth_timeout() { A shell settings get system screen_off_timeout | tr -d '\r' >"$ANS/$1.truth"; }
pre_truth_dark() {
  if A shell cmd uimode night | grep -qi 'yes'; then echo on; else echo off; fi >"$ANS/$1.truth"
}
# ask_pick <question>: asks; when the app opens the folder picker for a file it made, answers it.
ask_pick() {
  local n end=$((SECONDS + ${2:-$SLOW}))
  n=$(($(answers) + 1))
  send "$1" || return 1
  until [ "$(answers)" -ge "$n" ]; do
    if has '^Use this folder$'; then
      tap '^Use this folder$'
      sleep 2
      has '^Allow$' && tap '^Allow$'
    fi
    [ $SECONDS -ge $end ] && { note "timed out waiting for answer $n"; return 1; }
    sleep 3
  done
  sleep 3
}
# send_double <question>: types it and taps Send twice, as fast as adb can (one question must come of it).
send_double() {
  local c n
  n=$(($(answers) + 1))
  tap_field || return 1
  sleep 1
  type_text "$1"
  sleep 2
  c=$(send_at) || { note 'no Send button found'; return 1; }
  # shellcheck disable=SC2086
  A shell "input tap $c; input tap $c"
  wait_answers "$n" || return 1
  sleep 20
  [ "$(answers)" -eq "$n" ] || { note "double tap made $(($(answers) - n + 1)) questions"; return 1; }
}
chat_step() {
  local id=$1 pre=$2 q=$3 before
  [ "$pre" = - ] && pre=''
  note "chat $id: $q"
  case $pre in
    truth_*) "pre_$pre" "$id" ;;
    calendar_setup) calendar_setup ;;
    calendar_setup_odd) calendar_setup_odd ;;
    cold_start)
      A shell am force-stop "$PKG"
      sleep 2
      A shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
      ;;
  esac
  before=$(ftexts 2>/dev/null)
  case $pre in
    pick_folder) ask_pick "$q" || { note "$id: no answer in time"; STEP_FAIL=1; } ;;
    double_send) send_double "$q" || { note "$id: double send"; STEP_FAIL=1; } ;;
    leave_and_return)
      # Sent, then the app is swept away before the answer; opened again, the question waits there.
      send "$q" && sleep 2
      A shell am force-stop "$PKG"
      sleep 3
      A shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
      wait_log 'waiting messages from the last open' 90 || true
      ;;
    entry_interpret)
      A shell "am start -a android.intent.action.VIEW -d 'sidekick://?entry=interpret&t=$(date +%s)'" >/dev/null
      wait_for "$q" 60 || true
      ;;
    *) ask "$q" || { note "$id: no answer in time"; STEP_FAIL=1; } ;;
  esac
  # An event card: Add is tapped, as a person would, and the event is saved (or the log says why not).
  if [ "$pre" = tap_add ]; then
    tap '^Add$' >/dev/null || { note "$id: no Add button on the card"; STEP_FAIL=1; }
    wait_log '\[calendar\] adding to|Error' 90 || STEP_FAIL=1
    sleep 5
  fi
  sleep 4
  capture_answer "$id" "$q" "$before"
  case $pre in
    back_after)
      A shell input keyevent KEYCODE_BACK
      sleep 1
      A shell input keyevent KEYCODE_BACK
      sleep 1
      home >/dev/null 2>&1 || true
      ;;
  esac
}
run_chat_group() {
  local g=$1 id mode video at q fail=0
  mkdir -p "$ANS"
  [ -f "$META" ] || echo '{"startedAtMs":{},"tzSeconds":0}' >"$META"
  local fails=0
  while IFS=$'\t' read -r id mode video at q <&3; do
    STEP_FAIL=0
    chat_step "$id" "$at" "$q"
    # A send that fails or an answer that never comes twice in a row: the rest would only wait
    # their full time each (the flow once hung for an hour), so the group stops and is scored as it is.
    if [ "$STEP_FAIL" = 1 ]; then fails=$((fails + 1)); else fails=0; fi
    [ "$fails" -ge 2 ] && { note "stopping $g: $fails questions in a row got no answer"; fail=1; break; }
  done 3< <(python3 "$EMU_SCORE" plan "$g")
  APP_LOG="$LOGS/app.log" python3 "$EMU_SCORE" score "$g" "$ANS" "$META" "$LOGS/$g.jsonl" | tee -a "$LOGS/results.txt"
  [ "${PIPESTATUS[0]}" = 0 ] || fail=1
  return $fail
}
# Result cards (docs/retest/claude-rich-cards.md): a sum, a conversion and the weather are drawn as
# cards (their own texts are on screen, not only the sentence), and a card is still there after the
# app is closed and opened again. The calendar is asked too, and what it shows is only noted: the
# emulator has no calendar account.
flow_rich_cards() {
  local fail=0
  online_on || return 1
  A shell pm grant "$PKG" android.permission.READ_CALENDAR >/dev/null 2>&1 || true
  ask 'What is 17 times 23?' || fail=1
  wait_for '^= 391$' 30 && shot card_math || { note 'no maths card'; fail=1; }
  ask 'Convert 5 kilometres to miles' || fail=1
  wait_for '^3\.10686$' 30 && shot card_convert || { note 'no conversion card'; fail=1; }
  ask 'What is the weather in Leeds today?' 240 || fail=1
  wait_for 'Leeds . (Today|Tonight|Tomorrow)' 60 && shot card_weather || { note 'no weather card'; fail=1; }
  has '^[0-9-]+°[CF]$' || { note 'the weather card has no temperature'; fail=1; }
  ask "What's in my calendar this week?" || true
  shot card_calendar
  note "calendar: $(python3 "$UI" texts "$DUMP" | grep -m2 -i 'calendar' | tr '\n' '|')"
  # Closed and opened again: the saved cards are drawn from history.
  A shell am force-stop "$PKG"
  sleep 2
  A shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
  wait_for '^More$' 120 || fail=1
  wait_for '^= 391$' 60 && shot card_after_reload || { note 'the maths card is gone after a restart'; fail=1; }
  return $fail
}
flow_chat_phone() { run_chat_group chat_phone; }
flow_chat_control() { run_chat_group chat_control; }
flow_chat_trust() { run_chat_group chat_trust; }
flow_chat_start() { run_chat_group chat_start; }
flow_chat_files() { run_chat_group chat_files; }

# ---------- calendar (fix-calendar) ----------
# cal_add <account> <type> <name> <access> <primary> <visible>: a calendar in the phone's calendar
# provider, put in the way a sync adapter does (adb has no account to sync); prints its row id.
cal_add() {
  local try out='' id cols
  cols="--bind account_name:s:$1 --bind account_type:s:$2 --bind name:s:$3 --bind calendar_displayName:s:$3 --bind calendar_color:i:-16776961 --bind calendar_access_level:i:$4 --bind visible:i:$6 --bind sync_events:i:1 --bind ownerAccount:s:$1 --bind calendar_timezone:s:UTC --bind allowedReminders:s:0,1,2 --bind allowedAvailability:s:0,1,2 --bind allowedAttendeeTypes:s:0,1,2"
  # The insert can be lost while the provider is still starting, with nothing said: the row itself is
  # the proof. Some providers refuse isPrimary, so every other try goes without it.
  for try in 1 2 3 4 5 6; do
    id=$(cal_id "$3")
    [ -n "$id" ] && return 0
    if [ $((try % 2)) = 1 ]; then
      out=$(A shell "content insert --uri 'content://com.android.calendar/calendars?caller_is_syncadapter=true&account_name=$1&account_type=$2' $cols --bind isPrimary:i:$5" 2>&1)
    else
      note "calendar $3 is not there after try $((try - 1)); again without isPrimary ($(head -c 400 <<<"$out" | tr '\n' ' '))"
      out=$(A shell "content insert --uri 'content://com.android.calendar/calendars?caller_is_syncadapter=true&account_name=$1&account_type=$2' $cols" 2>&1)
    fi
    sleep 2
  done
  [ -n "$(cal_id "$3")" ] && return 0
  note "TEST SET-UP FAILED: calendar $3 was not made ($(head -c 400 <<<"$out" | tr '\n' ' '))"
  return 1
}
# cal_id <name>: the provider's row id of a calendar made above.
cal_id() {
  A shell "content query --uri content://com.android.calendar/calendars --projection _id:name" 2>/dev/null |
    sed -n "s/.*_id=\([0-9]*\), name=$1\r\?\$/\1/p" | head -1
}
# cal_event <calendar id> <title> <start ms> <end ms>
cal_event() {
  A shell "content insert --uri content://com.android.calendar/events --bind calendar_id:i:$1 --bind title:s:'$2' --bind dtstart:l:$3 --bind dtend:l:$4 --bind eventTimezone:s:UTC" 2>&1 | head -c 200
}
# calendar_setup: what a phone with a Google account has: a read-only holiday calendar, the primary
# calendar that takes events, and a local one, each with an event today (this week's answer must list
# all three). Their rows are kept in $LOGS/calendar-provider.txt.
calendar_setup() {
  local base off now h hol loc pri
  A shell pm grant "$PKG" android.permission.READ_CALENDAR >/dev/null 2>&1
  A shell pm grant "$PKG" android.permission.WRITE_CALENDAR >/dev/null 2>&1
  # Twice: the provider can also drop a calendar of an account the phone does not have a moment after
  # it was made. A calendar that is there is left alone.
  for _ in 1 2; do
    cal_add holidays@group.v.calendar.google.com com.google Holidays 200 0 1
    cal_add sk.test@example.invalid LOCAL Phone 700 0 1
    cal_add sk.test@example.invalid com.google SidekickPrimary 700 1 1
    sleep 3
  done
  hol=$(cal_id Holidays)
  loc=$(cal_id Phone)
  pri=$(cal_id SidekickPrimary)
  note "calendars: holidays=$hol local=$loc primary=$pri"
  now=$(A shell date +%s | tr -d '\r')
  off=$(A shell date +%z | tr -d '\r')
  # Local midnight today on the phone, in ms.
  base=$(python3 - "$now" "$off" <<'PY'
import sys
now, z = int(sys.argv[1]), sys.argv[2]
off = (1 if z[0] == '+' else -1) * (int(z[1:3]) * 3600 + int(z[3:5]) * 60)
print(((now + off) // 86400 * 86400 - off) * 1000)
PY
)
  h=3600000
  cal_event "$pri" 'Zebra planning' $((base + 9 * h)) $((base + 10 * h))
  cal_event "$loc" 'Pelican review' $((base + 15 * h)) $((base + 16 * h))
  cal_event "$hol" 'Otter day' $((base + 11 * h)) $((base + 12 * h))
  {
    echo "== calendars"
    A shell "content query --uri content://com.android.calendar/calendars --projection _id:account_name:account_type:name:calendar_access_level:visible:sync_events:isPrimary:ownerAccount:allowedReminders:allowedAvailability:allowedAttendeeTypes"
    echo "== events"
    A shell "content query --uri content://com.android.calendar/events --projection _id:calendar_id:title:dtstart:dtend"
  } >"$LOGS/calendar-provider.txt" 2>&1
  sed 's/^/  provider: /' "$LOGS/calendar-provider.txt" | cut -c1-260
  printf '%s' "$pri" >"$LOGS/calendar-primary-id"
}
# calendar_setup_odd: two more calendars of the kind other sync adapters make: one the phone has switched
# off (its event must not be listed: the calendar app does not show it either) and one with no allowed
# reminders, availabilities or attendee types (nothing sets them, as with some Exchange and CalDAV adapters).
calendar_setup_odd() {
  local base now off h hid nul tsk
  [ -s "$LOGS/calendar-primary-id" ] || calendar_setup
  A shell "content insert --uri 'content://com.android.calendar/calendars?caller_is_syncadapter=true&account_name=hidden@example.invalid&account_type=com.google' --bind account_name:s:hidden@example.invalid --bind account_type:s:com.google --bind name:s:HiddenCal --bind calendar_displayName:s:HiddenCal --bind calendar_color:i:-65536 --bind calendar_access_level:i:700 --bind visible:i:0 --bind sync_events:i:1 --bind ownerAccount:s:hidden@example.invalid --bind calendar_timezone:s:UTC --bind allowedReminders:s:0,1,2 --bind allowedAvailability:s:0,1,2 --bind allowedAttendeeTypes:s:0,1,2" 2>&1 | head -c 200
  A shell "content insert --uri 'content://com.android.calendar/calendars?caller_is_syncadapter=true&account_name=null@example.invalid&account_type=com.example.sync' --bind account_name:s:null@example.invalid --bind account_type:s:com.example.sync --bind name:s:NullCal --bind calendar_displayName:s:NullCal --bind calendar_color:i:-65536 --bind calendar_access_level:i:700 --bind visible:i:1 --bind sync_events:i:1 --bind ownerAccount:s:null@example.invalid --bind calendar_timezone:s:UTC" 2>&1 | head -c 200
  # A Google Tasks-like calendar whose allowed-reminders, availability and attendee-types columns are
  # NULL (set after the insert, which the provider fills in with defaults): the row that makes
  # expo-calendar's whole calendar list throw. Its columns are shown in $LOGS/calendar-provider-odd.txt.
  A shell "content insert --uri 'content://com.android.calendar/calendars?caller_is_syncadapter=true&account_name=tasks@example.invalid&account_type=com.google.tasks' --bind account_name:s:tasks@example.invalid --bind account_type:s:com.google.tasks --bind name:s:TasksCal --bind calendar_displayName:s:TasksCal --bind calendar_color:i:-65536 --bind calendar_access_level:i:700 --bind visible:i:1 --bind sync_events:i:1 --bind ownerAccount:s:tasks@example.invalid --bind calendar_timezone:s:UTC" 2>&1 | head -c 200
  A shell "content update --uri 'content://com.android.calendar/calendars?caller_is_syncadapter=true&account_name=tasks@example.invalid&account_type=com.google.tasks' --bind allowedReminders:n: --bind allowedAvailability:n: --bind allowedAttendeeTypes:n: --where \"name='TasksCal'\"" 2>&1 | head -c 200
  tsk=$(cal_id TasksCal)
  hid=$(cal_id HiddenCal)
  nul=$(cal_id NullCal)
  note "odd calendars: hidden=$hid nulls=$nul tasks=$tsk"
  now=$(A shell date +%s | tr -d '\r')
  off=$(A shell date +%z | tr -d '\r')
  base=$(python3 - "$now" "$off" <<'PY'
import sys
now, z = int(sys.argv[1]), sys.argv[2]
off = (1 if z[0] == '+' else -1) * (int(z[1:3]) * 3600 + int(z[3:5]) * 60)
print(((now + off) // 86400 * 86400 - off) * 1000)
PY
)
  h=3600000
  cal_event "$hid" 'Hidden meeting' $((base + 12 * h)) $((base + 13 * h))
  cal_event "$tsk" 'Tern errand' $((base + 18 * h)) $((base + 19 * h))
  cal_event "$nul" 'Heron checkup' $((base + 17 * h)) $((base + 18 * h))
  # What Google's sync adapter writes: an all-day event (midnight UTC to midnight UTC, no time of day) and a
  # repeating one (a rule with WKST, a duration and no end).
  local utc=$((now / 86400 * 86400 * 1000))
  A shell "content insert --uri content://com.android.calendar/events --bind calendar_id:i:$nul --bind title:s:'Lynx offsite' --bind dtstart:l:$utc --bind dtend:l:$((utc + 86400000)) --bind allDay:i:1 --bind eventTimezone:s:UTC" 2>&1 | head -c 200
  A shell "content insert --uri content://com.android.calendar/events --bind calendar_id:i:$nul --bind title:s:'Puffin daily' --bind dtstart:l:$((base + 20 * h)) --bind duration:s:PT1H --bind rrule:s:'FREQ=DAILY;WKST=SU;COUNT=40' --bind eventTimezone:s:UTC" 2>&1 | head -c 200
  {
    echo "== calendars (odd)"
    A shell "content query --uri content://com.android.calendar/calendars --projection _id:account_type:name:calendar_access_level:visible:allowedReminders:allowedAvailability:allowedAttendeeTypes"
  } >"$LOGS/calendar-provider-odd.txt" 2>&1
  sed 's/^/  provider: /' "$LOGS/calendar-provider-odd.txt" | cut -c1-260
}
# flow_chat_calendar: this week's calendar is read from all three, then an event is added; it must land
# in the primary calendar (read back from the provider), not the read-only or the local one.
# group_ok <group>: the group's last summary line says every question was right (the chat groups pass
# on any answer; this flow wants them all right).
group_ok() {
  local line
  line=$(grep -a "^$1: [0-9]*/[0-9]* right" "$LOGS/results.txt" | tail -1)
  [ -n "$line" ] && [ "$(sed -n 's/^[a-z_]*: \([0-9]*\)\/[0-9]* right.*/\1/p' <<<"$line")" = "$(sed -n 's/^[a-z_]*: [0-9]*\/\([0-9]*\) right.*/\1/p' <<<"$line")" ]
}
flow_chat_calendar() {
  local fail=0 pri id
  run_chat_group chat_calendar || fail=1
  group_ok chat_calendar || fail=1
  pri=$(cat "$LOGS/calendar-primary-id" 2>/dev/null)
  A shell "content query --uri content://com.android.calendar/events --projection _id:calendar_id:title" 2>&1 |
    tee "$LOGS/calendar-events-after.txt" | sed 's/^/  event: /' | cut -c1-200
  id=$(sed -n 's/.*calendar_id=\([0-9]*\), title=Walrus lunch.*/\1/p' "$LOGS/calendar-events-after.txt" | head -1)
  if [ -z "$id" ]; then
    note 'Walrus lunch is in no calendar'
    fail=1
  elif [ "$id" != "$pri" ]; then
    note "Walrus lunch went to calendar $id, not the primary one ($pri)"
    fail=1
  else
    note "Walrus lunch is in the primary calendar ($id)"
  fi
  grep -aE '\[calendar\]' "$LOGS/app.log" | cut -c1-200 | sed 's/^/  app: /' | head -40
  return $fail
}
# flow_chat_calendar_odd: the same week once more, after flow_chat_calendar, with the odd calendars added:
# the answer must still list everything the phone shows.
flow_chat_calendar_odd() {
  local fail=0
  run_chat_group chat_calendar_odd || fail=1
  group_ok chat_calendar_odd || fail=1
  grep -aE '\[calendar\]' "$LOGS/app.log" | tail -30 | cut -c1-200 | sed 's/^/  app: /'
  # Which path answered: the expo APIs failing on the NULL columns and the provider read answering is the
  # fix at work; both expo APIs answering is said too (this emulator's provider may fill the columns in).
  if grep -aqE '\[calendar\] native: [0-9]+ events' "$LOGS/app.log"; then
    note 'PROOF: expo-calendar gave no events here and the native provider read answered'
  else
    note 'expo-calendar answered on this emulator (the native read was not needed)'
  fi
  grep -aE '\[calendar\] (next|legacy) (events )?failed' "$LOGS/app.log" | head -4 | cut -c1-200 | sed 's/^/  expo failure: /'
  return $fail
}

# ---------- the head-to-head tasks (bench/h2h) ----------
flow_h2h() {
  # shellcheck source=bench/h2h/emu-run.sh
  . "$HERE/../bench/h2h/emu-run.sh"
  h2h_run
}

# ---------- the phone retest rows the emulator can answer (scripts/emu-rows, docs/PHONE-ROWS.md) ----------
flow_rows() {
  local g fail=0
  # shellcheck source=scripts/emu-rows/run.sh
  . "$HERE/emu-rows/run.sh"
  for g in ${ROWS_GROUP:-$(python3 "$HERE/emu-rows/rows.py" groups)}; do rows_group "$g" || fail=1; done
  return $fail
}

# cold_start: three cold starts of the installed app, timed three ways: `am start -W` (the process,
# the activity's first frame), and the app's own marks (`[start] input ready`, `[start] chat history
# shown`, `[start] deferred start done`, ms from the start of its JavaScript). Then a word is typed
# at once, before the model is ready. Reported in results.txt; the limits (COLD_INPUT_MAX_MS,
# COLD_HISTORY_MAX_MS) only fail the flow when set (the emulator's CPU is not a Pixel 5's).
start_mark() { grep -a "\[start\] $1 +" "$LOGS/app.log" | tail -1 | sed -n 's/.*+\([0-9]*\) ms.*/\1/p'; }
flow_cold_start() {
  local i out total wait n end input hist deferred root clock t_start fail=0
  for i in 1 2 3; do
    home >/dev/null 2>&1 || true
    A shell am force-stop "$PKG"
    sleep 3
    n=$(grep -ac '\[start\] input ready' "$LOGS/app.log")
    t_start=$(A shell date +%s%3N | tr -d '\r')
    out=$(A shell am start -W -n "$PKG/.MainActivity" | tr -d '\r')
    total=$(echo "$out" | sed -n 's/^TotalTime: *//p')
    wait=$(echo "$out" | sed -n 's/^WaitTime: *//p')
    end=$((SECONDS + 90))
    until [ "$(grep -ac '\[start\] input ready' "$LOGS/app.log")" -gt "$n" ]; do
      [ $SECONDS -ge $end ] && { note 'cold_start: the input never came up'; return 1; }
      sleep 1
    done
    sleep 8
    input=$(start_mark 'input ready')
    hist=$(start_mark 'chat history shown')
    deferred=$(start_mark 'deferred start done')
    echo "  marks (ms from the JS runtime's start): root layout $(start_mark 'root layout'), home screen $(start_mark 'home screen'), database open $(start_mark 'database open'), model ready $(start_mark 'model ready')" | tee -a "$LOGS/results.txt"
    grep -a '\[db\] opened' "$LOGS/app.log" | tail -1 | sed 's/^.*\[db\]/  [db]/' | tee -a "$LOGS/results.txt"
    root=$(start_mark 'root layout')
    clock=$(grep -a '\[start\] clock ' "$LOGS/app.log" | tail -1 | sed -n 's/.*clock \([0-9]*\).*/\1/p')
    if [ -n "$clock" ] && [ -n "$root" ] && [ -n "$input" ] && [ -n "$hist" ]; then
      echo "  on the phone's clock, from the start command: input ready $((clock + input - root - t_start)) ms, latest messages $((clock + hist - root - t_start)) ms" | tee -a "$LOGS/results.txt"
    fi
    echo "cold start $i: am start -W total ${total:-?} ms (wait ${wait:-?} ms); input ready ${input:-?} ms; latest messages ${hist:-?} ms; deferred start done ${deferred:-?} ms (JS clock)" | tee -a "$LOGS/results.txt"
    [ -n "${COLD_INPUT_MAX_MS:-}" ] && [ "${input:-999999}" -gt "$COLD_INPUT_MAX_MS" ] && fail=1
    [ -n "${COLD_HISTORY_MAX_MS:-}" ] && [ "${hist:-999999}" -gt "$COLD_HISTORY_MAX_MS" ] && fail=1
  done
  # Typeable before the model: type at once after a cold start, the words must be in the box.
  A shell am force-stop "$PKG"
  sleep 3
  A shell am start -W -n "$PKG/.MainActivity" >/dev/null
  tap '^(Ask Sidekick|Ask about it)$' || true
  type_text 'hello cold'
  sleep 2
  has 'hello cold' || { note 'cold_start: typed words did not show in the box'; fail=1; }
  return $fail
}

# lookup_memory: one online question and the two minutes after it, for the memory log (scripts/emu-mem.py).
# lookup_memory_cold: the same right after a cold start, while the check prompts are still being read ahead.
flow_lookup_memory() {
  online_on || return 1
  note 'lookup_memory: asked with the app as it is'
  ask 'How much is a return ticket from Leeds to York?' || return 1
  sleep 120
  lookup_memory_log
}
flow_lookup_memory_cold() {
  local n end
  online_on || return 1
  A shell am force-stop "$PKG"
  sleep 3
  n=$(grep -ac '\[start\] input ready' "$LOGS/app.log")
  A shell am start -W -n "$PKG/.MainActivity" >/dev/null
  end=$((SECONDS + 120))
  until [ "$(grep -ac '\[start\] input ready' "$LOGS/app.log")" -gt "$n" ]; do
    [ $SECONDS -ge $end ] && { note 'lookup_memory_cold: the input never came up'; return 1; }
    sleep 1
  done
  note 'lookup_memory_cold: asked straight after the start'
  ask 'How much is a return ticket from Leeds to York?' || return 1
  sleep 240
  lookup_memory_log
}
# lookup_memory_window: six questions, each in its own chat, whose answers end in the search window; it stays
# open a while and is closed again: the browser view beside the model (two jobs lost their emulator at such
# questions, 23 Dec). It fails when fewer than three windows were seen, as it then says nothing.
flow_lookup_memory_window() {
  local i=0 w end q open=0
  online_on || return 1
  for q in 'How much is a return ticket from Leeds to York?' 'Which team is top of the NBA standings right now?' \
    'Who won the last Formula 1 race?' 'How much is a return ticket from York to Hull?' \
    'What was the result of the latest election in Japan?' 'How much is a return ticket from Leeds to Hull?'; do
    i=$((i + 1))
    w=$(grep -ac 'search window opened' "$LOGS/app.log")
    ask "$q" || return 1
    end=$((SECONDS + 60))
    until [ "$(grep -ac 'search window opened' "$LOGS/app.log")" -gt "$w" ] || [ $SECONDS -ge $end ]; do sleep 2; done
    # Not opened by itself: the button under the answer opens the same window.
    if [ "$(grep -ac 'search window opened' "$LOGS/app.log")" -gt "$w" ] || tap '^Search the web$' >/dev/null; then
      sleep 45
      shot "window-$i"
      if has '^More$'; then
        note "lookup_memory_window: question $i: the chat is on screen, no window"
      else
        open=$((open + 1))
        note "lookup_memory_window: window $i was open"
      fi
      home || return 1
    else
      note "lookup_memory_window: no window for question $i"
    fi
    sleep 15
  done
  lookup_memory_log
  note "lookup_memory_window: $open of $i windows seen"
  [ $open -ge 3 ]
}
lookup_memory_log() {
  note "the phone's memory: $(A shell grep MemTotal /proc/meminfo | tr -s ' ')"
  A logcat -d -v time SidekickLlm:I '*:S' 2>/dev/null | grep -a 'prefill' | tail -40 | cut -c1-170 | sed 's/^/  native: /'
  tail -45 "$LOGS/memory.txt" | sed 's/^/  mem: /'
  grep -aE '\[(decide|lookup|ask|start|web)\]|prefill|check prompt' "$LOGS/app.log" | tail -45 | cut -c1-200 | sed 's/^/  app: /'
}

# ---------- the video flows ----------
VIDEO_FLOWS=(video_live video_walk video_desk video_keys video_count video_signs video_files video_more)
EMU_SCORE="$HERE/video-fixtures/emu-score.py"
VLOG="$LOGS/video.log"
ANS="$LOGS/answers"
META="$LOGS/video-meta.json"
vlog_pid=''
# Seconds the frames of a played video get to be taken into memory before it is asked about (the app
# drains the camera's journal every 30 s and makes a vector of each picture on the emulator's CPU).
SETTLE=${SETTLE:-600}

ftexts() { dump && python3 "$UI" fulltexts "$DUMP"; }
devms() { echo $(( $(A shell date +%s | tr -d '\r') * 1000 )); }

# replay <name without .mp4> [speed] [start second] [noloop]   (dev.sidekick.debug.REPLAY)
replay() {
  local args=(--es file "$1.mp4" --ef speed "${2:-1.0}" --ef start "${3:-0}")
  [ "${4:-}" = noloop ] && args+=(--ez loop false)
  A shell am start -a dev.sidekick.debug.REPLAY "${args[@]}" >/dev/null
}
replay_stop() { A shell am start -a dev.sidekick.debug.REPLAY --ez stop true >/dev/null 2>&1; }
# replay_wait <since ms> [seconds]: until the replay started after that time has logged its own
# start line (the app starts it from the intent, which can take a while on a loaded emulator).
replay_wait() {
  local end=$((SECONDS + ${2:-90})) t
  while [ $SECONDS -lt $end ]; do
    t=$(grep -a '\[replay\] started' "$VLOG" 2>/dev/null | tail -1 | awk '{printf "%d", $1 * 1000}')
    [ "${t:-0}" -ge "$1" ] && return 0
    sleep 2
  done
  note 'the replay did not log its start in time'
  return 1
}
# grep -c prints 0 and exits 1 when nothing matches, so `|| echo 0` would print two lines.
frames_seen() { local n; n=$(grep -ac '\[replay\] frame' "$VLOG" 2>/dev/null) || true; echo "${n:-0}"; }
# wait_frames <n more than now> [seconds]: until the replay camera has handed that many more frames on.
wait_frames() {
  local want=$(( $(frames_seen) + $1 )) end=$((SECONDS + ${2:-120}))
  until [ "$(frames_seen)" -ge "$want" ]; do
    [ $SECONDS -ge $end ] && { note "no replay frames (wanted $1 more)"; return 1; }
    sleep 2
  done
}
video_log_start() {
  [ -n "$vlog_pid" ] && return 0
  : >"$VLOG"
  A logcat -v epoch SidekickReplay:I SidekickCapture:I '*:S' >>"$VLOG" 2>&1 &
  vlog_pid=$!
  mkdir -p "$ANS"
  python3 - "$META" "$(A shell date +%z | tr -d '\r')" <<'PY'
import json, sys
z = sys.argv[2]
sign = -1 if z.startswith('-') else 1
json.dump({'startedAtMs': {}, 'tzSeconds': sign * (int(z[1:3]) * 3600 + int(z[3:5]) * 60)}, open(sys.argv[1], 'w'))
PY
}
video_log_stop() { [ -n "$vlog_pid" ] && kill "$vlog_pid" 2>/dev/null; vlog_pid=''; }
# meta_started <video>: when the replay of this video began on the phone's clock (for "when did I see" answers).
meta_started() {
  local ms
  ms=$(grep -a "\[replay\] started file=$1.mp4" "$VLOG" | tail -1 | sed -n 's/.*startedAt=\([0-9]*\).*/\1/p')
  [ -n "$ms" ] && python3 - "$META" "$1" "$ms" <<'PY'
import json, sys
m = json.load(open(sys.argv[1]))
m['startedAtMs'][sys.argv[2]] = int(sys.argv[3])
json.dump(m, open(sys.argv[1], 'w'))
PY
}
# camera_on: Live camera on, with a plain grey clip in the camera's place (the emulator has no lens it
# could film; the replay takes the USB camera's place), so nothing of a test video is in memory yet.
camera_on() {
  replay SK-BLANK 1.0 0
  sleep 2
  A shell "am start -a android.intent.action.VIEW -d 'sidekick://?entry=camera&t=$(date +%s)'" >/dev/null
  wait_frames 3 150 || { shot video_no_camera; return 1; }
  shot video_camera_on
}
# play_video <name>: the whole video from its start, once; then the pictures get time to be taken in.
play_video() {
  local dur
  dur=$(python3 -c "import json,sys; print(int(json.load(open(sys.argv[1]))['duration']))" "$HERE/video-fixtures/truth/$1.json")
  note "playing $1 ($dur s), then $SETTLE s to be taken in"
  replay "$1" 1.0 0 noloop
  sleep 4
  meta_started "$1"
  wait_frames 5 60 || return 1
  sleep $((dur + 3))
  sleep "$SETTLE"
}
# live_start: between typing a question and sending it: the video runs up to the second to ask at
# (normal speed, 4 s ahead: the Send tap lands about then; the app takes the picture from the moment of sending).
LIVE_VIDEO='' LIVE_AT=0
live_start() {
  local start
  start=$(python3 -c "print(max(0, $LIVE_AT - 4))")
  replay "$LIVE_VIDEO" 1.0 "$start"
  wait_frames 2 60 || true
  sleep 1
}
# capture_answer <id> <question> <screen text from before the question>: what the answer added to the screen.
capture_answer() {
  local id=$1 q=$2 before=$3
  mkdir -p "$ANS"
  # The keyboard stays up after Send. With Live camera on, its picture and the one-time "Seeing
  # is on" note above the chat leave the chat a strip under 100 px high above the keyboard, the
  # answer's words fall outside it and only its buttons are read (video_live, 15 to 21 Dec: every
  # answer was logged but none was on the screen). Put away, as a person reading the answer
  # would, the chat gets the screen and stays at its end.
  keyboard_down
  # An answer with pictures can leave the chat short of its end (the jump button shows): go to
  # the latest message first, as a person would, or the words are below the screen (video_count
  # C3b/C3s/C3l, 8 Dec: only the picture labels were read).
  if has '^Scroll to the latest message$'; then
    tap '^Scroll to the latest message$' >/dev/null
    sleep 2
  fi
  ftexts 2>/dev/null >"$ANS/$id.all"
  # A tall answer (a photo card above its words) can leave only its buttons in view: then the
  # chat is pulled down a little and read again (D2 and L5c came back empty, 8 Dec 2026).
  if ! comm -13 <(printf '%s\n' "$before" | sort -u) <(sort -u "$ANS/$id.all") | grep -vxF "$q" | grep -q '.\{30,\}'; then
    A shell input swipe 540 700 540 1300 400
    sleep 1
    ftexts 2>/dev/null >>"$ANS/$id.all"
  fi
  # The last lines on screen, in the log (the screenshots are artifacts; this reads without them).
  grep -v "^\s*$" "$ANS/$id.all" | tail -14 | cut -c1-300 | sed "s/^/  screen $id: /"
  comm -13 <(printf '%s\n' "$before" | sort -u) <(sort -u "$ANS/$id.all") | grep -vxF "$q" >"$ANS/$id.txt"
  [ -s "$ANS/$id.txt" ] || rm -f "$ANS/$id.txt"
  shot "video-$id"
}
# video_ask <id> <question>: asks in the chat, keeps what the answer added to the screen.
# dump_frames <tag> [n]: the newest n pictures the camera kept (its journal, and the live look's copies) as
# base64 lines in the log (FRAMEB64 <tag>-<i> <name> <bytes>, then the data in 3000-character lines), to be
# decoded and looked at: `grep '^FRAMEB64 <tag>-0 ' log | cut -d' ' -f3- | base64 -d > x.jpg`.
ROOTAPP=''
# inapp <command and arguments>: run in the app's data folder (run-as on a debuggable build, else as root).
# Paths come from apath, which is relative for run-as and absolute for root.
inapp() { if [ -n "$ROOTAPP" ]; then A exec-out "$@"; else A exec-out run-as "$PKG" "$@"; fi; }
apath() { if [ -n "$ROOTAPP" ]; then echo "/data/data/$PKG/$1"; else echo "$1"; fi; }
# app_pictures [n]: the newest n pictures of the camera memory and the live look (by the time in the name).
app_pictures() {
  inapp find "$(apath files/camera/frames)" "$(apath cache/camera-live)" -type f 2>&1 | tr -d '\r' | grep -E '/[0-9]+\.jpg$' |
    awk -F/ '{print $NF, $0}' | sort -n | tail -n "${1:-3}" | cut -d' ' -f2-
}
dump_frames() {
  local tag=$1 n=${2:-3} f i=0 out
  if [ -z "$ROOTAPP" ] && [ -z "$(inapp ls . 2>/dev/null | head -1)" ]; then
    A root >/dev/null 2>&1 && sleep 3 && ROOTAPP=1
  fi
  for f in $(app_pictures "$n"); do
    out="$LOGS/frame-$tag-$i.jpg"
    inapp cat "$f" >"$out" 2>/dev/null
    echo "FRAMEB64 $tag-$i $f $(stat -c %s "$out")"
    base64 -w 3000 "$out" | sed "s/^/FRAMEB64 $tag-$i /"
    i=$((i + 1))
  done
  [ "$i" -gt 0 ] || echo "FRAMEB64 $tag none (no pictures found in the app's folder)"
}
# diag_memory: what the camera memory holds after a group (for reading a recall miss), and what the look tool did.
diag_memory() {
  local pics
  if [ -z "$ROOTAPP" ] && [ -z "$(inapp ls . 2>/dev/null | head -1)" ]; then A root >/dev/null 2>&1 && sleep 3 && ROOTAPP=1; fi
  pics=$(inapp find "$(apath files/camera/frames)" -type f 2>/dev/null | tr -d '\r' | wc -l)
  echo "MEMDIAG $1: stored pictures $pics, waiting $(inapp ls "$(apath files/camera/pending)" 2>/dev/null | tr -d '\r' | wc -l), journal lines for JS $(inapp cat "$(apath files/data/frames.jsonl)" 2>/dev/null | wc -l)"
  A shell ls -la "$EXT/models" 2>/dev/null | grep -iE 'clip|merges' | sed "s/^/MEMDIAG $1: model file /"
  echo "MEMDIAG $1: capture passes $(grep -ac 'journaled' "$VLOG"), frames with a big-model vector $(grep -a 'journaled' "$VLOG" | sed -n 's/.*(\([0-9]*\) embedded.*/\1/p' | paste -sd+ | bc), fast $(grep -a 'journaled' "$VLOG" | sed -n 's/.*embedded, \([0-9]*\) fast.*/\1/p' | paste -sd+ | bc)"
  grep -aE '\[frame\] fast|\[recall\] fast search|\[frames\] drained' "$LOGS/app.log" 2>/dev/null | tail -8 | cut -c1-260 | sed "s/^/MEMDIAG $1: /"
  grep -aE '\[look\]|\[recall\]|\[decide\] look|\[frames\]|\[sampler\]' "$LOGS/app.log" 2>/dev/null | tail -14 | cut -c1-220 | sed "s/^/MEMDIAG $1: /"
  grep -aE '\[ask\]|\[recap\]|\[watch\]' "$LOGS/app.log" 2>/dev/null | tail -12 | cut -c1-220 | sed "s/^/MEMDIAG $1: /"
  # Counts over the glances (one small picture a second): each question's totals, its looks, and their cost.
  grep -aE '\[recall\] glance|\[recall\] count look|\[recall\] [0-9]+ hits' "$LOGS/app.log" 2>/dev/null | tail -100 | cut -c1-200 | sed "s/^/MEMDIAG $1: /"
  grep -a '\[glance\]' "$VLOG" 2>/dev/null | tail -3 | cut -c1-220 | sed "s/^/MEMDIAG $1: /"
  # How the pictures were indexed (the pace, the wait from capture to searchable) and any description the idle pass wrote.
  grep -a '\[index\]' "$VLOG" 2>/dev/null | tail -3 | cut -c1-260 | sed "s/^/MEMDIAG $1: /"
  grep -aE '\[frames\] captioned|\[bg\] photos pass' "$LOGS/app.log" 2>/dev/null | tail -5 | cut -c1-200 | sed "s/^/MEMDIAG $1: /"
}
# wait_behind <first log line> [seconds]: an answer in words that may leave a question about something
# seen open is read again behind itself, and the app then looks through its pictures and puts what
# it found in the answer's place (assistant.ts, "read behind"). What a person is left with is what
# is scored, so its end is waited for; an answer that is not read so waits for nothing.
wait_behind() {
  local end=$((SECONDS + ${2:-300})) new
  while :; do
    new=$(tail -n +"$(($1 + 1))" "$LOGS/app.log" 2>/dev/null)
    [ "$(grep -ac '\[ask\] read behind for' <<<"$new")" -le "$(grep -ac '\[ask\] read behind: ' <<<"$new")" ] && return 0
    [ $SECONDS -ge $end ] && { note 'the look behind the answer did not end in time'; return 1; }
    sleep 3
  done
}
video_ask() {
  local id=$1 q=$2 before from vfrom
  note "ask $id: $q"
  before=$(ftexts 2>/dev/null)
  from=$(wc -l <"$LOGS/app.log" 2>/dev/null || echo 0)
  vfrom=$(wc -l <"$VLOG" 2>/dev/null || echo 0)
  ask "$q" || { note "$id: no answer in time"; STEP_FAIL=1; }
  wait_behind "$from" || true
  sleep 4
  capture_answer "$id" "$q" "$before"
  # How this question went (routing, arguments, frames found, the answer's time), so each miss can
  # be put down to its cause from the job log alone.
  tail -n +"$((from + 1))" "$LOGS/app.log" 2>/dev/null |
    grep -aE '\[(decide|look|recall|wake|stages|video|ask\] (text|the answer|read behind|looking through))' | cut -c1-240 | sed "s/^/  how $id: /"
  # The glances searched by their picture vectors (native, the capture log).
  tail -n +"$((vfrom + 1))" "$VLOG" 2>/dev/null | grep -a '\[glance\] search' | cut -c1-240 | sed "s/^/  how $id: /"
  # The video second the replay was at when the question was sent (for reading the log).
  grep -a '\[replay\] frame' "$VLOG" 2>/dev/null | tail -1 | sed -n 's/.*video=\([0-9.]*\).*/\1/p' >"$ANS/$id.video"
}
# rig_log <since ms> <tag>: the replay camera's own lines from that time on, to read a failed rig check by.
rig_log() {
  awk -v s="$1" '$1 * 1000 >= s - 2000' "$VLOG" | grep -aE '\[replay\]|camera source|lost|paused' | head -40 | cut -c1-220 | sed "s/^/  $2 log: /"
}
# rig_checks: the replay camera itself (feat-vid-rig G12, G15, G16, G17), from the replay's own log.
rig_checks() {
  local fail=0 since
  # Each check starts a replay and reads the frames after its own "[replay] started" line. On a busy
  # emulator the app took longer than a fixed sleep to start the new replay, and the check then read
  # the frames of the one before (G17 "first frame video=8.9, wanted about 36", 13 and 14 Dec):
  # replay_wait waits for the new replay's own start line first.
  since=$(devms); replay SK-WALK-01 1.0 36; replay_wait "$since"; sleep 12
  python3 "$EMU_SCORE" rig "$VLOG" start "$since" 36 | sed 's/^/G17 /' | tee -a "$LOGS/results.txt"; [ "${PIPESTATUS[0]}" = 0 ] || { fail=1; rig_log "$since" G17; }
  since=$(devms); replay SK-WALK-01 2.0 0; replay_wait "$since"; sleep 25
  python3 "$EMU_SCORE" rig "$VLOG" speed "$since" 2 | sed 's/^/G15 /' | tee -a "$LOGS/results.txt"; [ "${PIPESTATUS[0]}" = 0 ] || { fail=1; rig_log "$since" G15; }
  since=$(devms); replay SK-WALK-01 1.0 0; replay_wait "$since"; sleep 40
  python3 "$EMU_SCORE" rig "$VLOG" lag "$since" | sed 's/^/G12 /' | tee -a "$LOGS/results.txt"; [ "${PIPESTATUS[0]}" = 0 ] || { fail=1; rig_log "$since" G12; }
  since=$(devms); replay SK-WALK-01 1.0 80 noloop; replay_wait "$since"; sleep 16
  python3 "$EMU_SCORE" rig "$VLOG" end "$since" 90 | sed 's/^/G16 /' | tee -a "$LOGS/results.txt"; [ "${PIPESTATUS[0]}" = 0 ] || { fail=1; rig_log "$since" G16; }
  logged 'FATAL EXCEPTION' && fail=1
  grep -aq '\[replay\] failed' "$VLOG" && { note 'the replay camera failed'; fail=1; }
  return $fail
}

run_video_group() {
  local g=$1 id mode video at q played='' on='' shared='' fail=0
  video_log_start
  [ "$g" = video_live ] && { camera_on || return 1; rig_checks || fail=1; }
  local vfails=0
  while IFS=$'\t' read -r id mode video at q <&3; do
    # Two questions in a row with no answer: stop, as in run_chat_group.
    if [ "${STEP_FAIL:-0}" = 1 ]; then vfails=$((vfails + 1)); else vfails=0; fi
    STEP_FAIL=0
    [ "$vfails" -ge 2 ] && { note "stopping $g: $vfails questions in a row got no answer"; fail=1; break; }
    case $mode in
      live)
        [ -n "$on" ] || { camera_on || return 1; on=1; }
        LIVE_VIDEO=$video LIVE_AT=$at BEFORE_SEND=live_start video_ask "$id" "$q"
        case $id in L1|L2) dump_frames "$id" 2 ;; esac
        replay SK-BLANK 1.0 0
        ;;
      recall)
        case " $played " in *" $video "*) ;; *)
          camera_on || return 1
          play_video "$video" || fail=1
          played="$played $video"
          idle >/dev/null || true
          ;;
        esac
        video_ask "$id" "$q"
        ;;
      typed) video_ask "$id" "$q" ;;
      chat) chat_step "$id" "$at" "$q" ;;
      lock)
        camera_on || return 1
        replay "$video" 1.0 0
        wait_frames 3 60 || true
        local n0 gained v
        n0=$(frames_seen)
        sleep 5
        A shell input keyevent KEYCODE_SLEEP
        sleep 30
        A shell input keyevent KEYCODE_WAKEUP
        sleep 2
        A shell input swipe 500 1600 500 400
        sleep 3
        gained=$(($(frames_seen) - n0))
        v=$(grep -a '\[replay\] frame' "$VLOG" | tail -1 | sed -n 's/.*video=\([0-9.]*\).*/\1/p')
        if [ "$gained" -ge 5 ] && python3 -c "import sys; sys.exit(0 if float('${v:-0}') >= 30 else 1)"; then
          echo "ok frames=$gained video=$v" >"$ANS/$id.txt"
        else
          echo "fail frames=$gained video=${v:-none}" >"$ANS/$id.txt"
        fi
        home >/dev/null 2>&1 || true
        ;;
      airplane)
        A shell cmd connectivity airplane-mode enable
        sleep 5
        video_ask "$id" "$q"
        A shell cmd connectivity airplane-mode disable
        sleep 10
        ;;
      file)
        if [ -z "$shared" ]; then
          share "$video-cc.mp4" video/mp4
          wait_for '^Ask about it$' 120 || { note 'the video was not taken as a file'; return 1; }
          # Its speech is read first (about a minute on the emulator): asked before that, the
          # answer is "I'm still listening to the video (0%)" (P1, 8 Dec 2026).
          wait_for 'is read \(' 400 || note 'the video was still being read when asked'
          shared=1
        fi
        video_ask "$id" "$q"
        ;;
    esac
  done 3< <(python3 "$EMU_SCORE" plan "$g")
  replay_stop
  case $g in video_walk|video_keys|video_count|video_desk|video_signs) diag_memory "$g" ;; esac
  case $g in video_walk|video_keys|video_count) dump_frames "$g" 3 ;; esac
  [ -z "$shared" ] || tap '^Stop asking about this$' >/dev/null 2>&1
  APP_LOG="$LOGS/app.log" python3 "$EMU_SCORE" score "$g" "$ANS" "$META" "$LOGS/$g.jsonl" | tee -a "$LOGS/results.txt"
  [ "${PIPESTATUS[0]}" = 0 ] || fail=1
  # What the camera's journal took in (frames kept, embedded, the time each pass took), to read a miss against.
  { echo "journal: $(grep -ac 'journaled' "$VLOG") passes; last:"; grep -a 'journaled' "$VLOG" | tail -3 | cut -c1-160; } | tee -a "$LOGS/results.txt"
  if python3 "$HERE/../bench/video/phone-results.py" "$VLOG" --emulator >"$LOGS/$g-measure.txt" 2>&1; then head -20 "$LOGS/$g-measure.txt"; fi
  return $fail
}
flow_video_live() { run_video_group video_live; }
flow_video_walk() { run_video_group video_walk; }
flow_video_desk() { run_video_group video_desk; }
flow_video_keys() { run_video_group video_keys; }
flow_video_count() { run_video_group video_count; }
flow_video_signs() { run_video_group video_signs; }
flow_video_files() { run_video_group video_files; }
flow_video_more() { run_video_group video_more; }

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
    # Out of airplane mode the emulator is not always back on the internet: on main (video_count,
    # 21 Dec) Wi-Fi stayed off, mobile data had no internet, every first-run download failed with
    # "Something went wrong" and first_run waited out its 10 minutes. Wi-Fi is switched on and
    # joined to the emulator's own network (AndroidWifi), then the internet is waited for.
    # Wi-Fi is touched only once airplane mode is off: Android remembers Wi-Fi turned on in airplane
    # mode and keeps it on in the next one (wifi_apm_state), and offline_queue then never goes
    # offline. A Wi-Fi switch that raced the airplane-mode change did just that (21 Dec).
    end=$((SECONDS + 30))
    until [ "$(A shell settings get global airplane_mode_on | tr -d '\r')" = 0 ] || [ $SECONDS -ge $end ]; do sleep 1; done
    sleep 2
    net_up() {
      local end=$((SECONDS + $1))
      # A connected network Android itself has checked reaches the internet (VALIDATED), or a ping does.
      until A shell dumpsys connectivity 2>/dev/null | grep -qE '^ *NetworkAgentInfo.*INTERNET.*[ &]VALIDATED' ||
        A shell ping -c 1 -W 2 8.8.8.8 >/dev/null 2>&1; do
        [ $SECONDS -ge $end ] && return 1
        sleep 2
      done
    }
    wifi_on() {
      local end=$((SECONDS + 30))
      A shell cmd wifi set-wifi-enabled enabled >/dev/null 2>&1 || A shell svc wifi enable 2>/dev/null
      until A shell cmd wifi status 2>/dev/null | grep -q 'Wifi is enabled' || [ $SECONDS -ge $end ]; do sleep 1; done
      A shell cmd wifi connect-network AndroidWifi open >/dev/null 2>&1 || true
    }
    # What the network is, in the job log, when it will not come.
    net_state() {
      { A shell cmd wifi status 2>/dev/null | head -4
        A shell dumpsys connectivity 2>/dev/null | grep -E '^ *NetworkAgentInfo' | cut -c1-200
        echo "airplane_mode_on=$(A shell settings get global airplane_mode_on | tr -d '\r')"
      } | sed 's/^/  net: /'
    }
    wifi_on
    if ! net_up 90; then
      note 'no internet 90 s after airplane mode: Wi-Fi off and on, mobile data off and on'
      net_state
      A shell cmd wifi set-wifi-enabled disabled >/dev/null 2>&1
      A shell svc data disable 2>/dev/null || true
      sleep 5
      A shell svc data enable 2>/dev/null || true
      wifi_on
      net_up 120 || { note 'still no internet: the first-run downloads will fail'; net_state; }
    fi
    # Airplane mode in the flows must take Wi-Fi down with it, whatever was remembered.
    A shell settings put secure wifi_apm_state 0 2>/dev/null || true
    A shell ls -ld "$EXT" || exit 1
    A shell mkdir -p "$EXT/models" "$TEST"
    # The chat model and memory search as a finished download leaves them; the rest of the
    # first-run downloads come from the internet in first_run.
    for f in "$models"/*.litertlm; do A push "$f" "$EXT/models/" >/dev/null || exit 1; done
    python3 "$HERE/android-test-files.py" "$FILES" >/dev/null || exit 1
    for f in "$FILES"/sk-test-*; do A push "$f" "$TEST/" >/dev/null || exit 1; done
    # The video flows: the generated test videos, where the replay camera reads them and where a file
    # is shared from.
    if [ -n "${VIDEOS:-}" ]; then
      A shell mkdir -p "$EXT/replay"
      for f in "$VIDEOS"/*.mp4; do
        A push "$f" "$EXT/replay/" >/dev/null || exit 1
        A push "$f" "$TEST/" >/dev/null || exit 1
      done
    fi
    # Bench links run only with this file (src/app/bench.tsx).
    A shell touch "$EXT/bench-links"
    A shell ls -la "$EXT/models" "$TEST"
    ;;
  run)
    shift
    # first_run always comes first: the other flows need a set-up app (SET_UP=1: the app on this
    # emulator is set up already, as on a laptop emulator used before).
    [ $# -gt 0 ] || set -- "${FLOWS[@]:1}"
    # first_run_large is a first run itself (at 360dp, text 2.0): it runs first, in place of first_run.
    case " $* " in *" first_run_large "*) set -- first_run_large $(for x in "$@"; do [ "$x" = first_run_large ] || echo "$x"; done) ;; esac
    [ "$1" = first_run ] || [ "$1" = first_run_large ] || [ "${SET_UP:-}" = 1 ] || set -- first_run "$@"
    A logcat -c
    A logcat -v time ReactNativeJS:V AndroidRuntime:E '*:S' >"$LOGS/app.log" 2>&1 &
    applog=$!
    A logcat -v time '*:W' >"$LOGS/logcat.log" 2>&1 &
    syslog=$!
    # Memory all through the job: a dead emulator, or an app that grew too large, tells itself apart.
    : >"$LOGS/memory.txt"
    python3 scripts/emu-mem.py log "$SERIAL" "$PKG" "$LOGS/memory.txt" &
    memlog=$!
    : >"$LOGS/results.txt"
    for f in "$@"; do
      note "flow $f"
      t0=$SECONDS
      [ "$f" = first_run ] || [ "$f" = first_run_large ] || idle >/dev/null || true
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
      { [ "$f" = first_run ] || [ "$f" = first_run_large ]; } && [ $r = FAIL ] && break # nothing else can run without it
      home >/dev/null 2>&1 || true
    done
    kill "$applog" "$syslog" "$memlog" 2>/dev/null
    video_log_stop
    python3 scripts/emu-mem.py report "$LOGS/memory.txt" "$LOGS/app.log" | tee -a "$LOGS/results.txt"
    grep -aE 'lowmemorykiller|has died|Out of memory' "$LOGS/logcat.log" | tail -5 | cut -c1-200 | sed 's/^/  Android: /' | tee -a "$LOGS/results.txt"
    grep -aE '\[(ask|decide|flows|bench|interpret|interp-lat|download|setup|llm)\]' "$LOGS/app.log" \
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
  list) printf '%s\n' "${FLOWS[@]}" "${VIDEO_FLOWS[@]}" h2h rows ;;
  *)
    sed -n '2,12p' "$0"
    exit 2
    ;;
esac
