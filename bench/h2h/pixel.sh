#!/usr/bin/env bash
# The head-to-head tasks on a real phone, for any assistant app (bench/h2h/PIXEL-PROTOCOL.md). It leaves
# the same files as the emulator runner (bench/h2h/emu-run.sh), so bench/h2h/score.py grades every
# assistant with one rubric. Taps and typing go through scripts/phone-input.sh (PHONE_INPUT_ANY_APP=1, as
# the other assistants are other apps); it reads only the screen, settings values and system state, never
# messages, contacts, calendars or photos (scripts/claude-guard.py). Take the phone first:
# scripts/phone-lock.sh take <name>.
#
#   pixel.sh list [part]                     the tasks: id, setup, prompt, pass rule, limit
#   pixel.sh ask <assistant> <id>            types the prompt into the assistant on screen, sends it, then
#                                            watches the screen: answer, first useful output, done
#   pixel.sh begin <assistant> <id>          start the clock only (spoken prompts, camera tasks); then
#   pixel.sh watch <assistant> <id>          watch the screen as ask does
#   pixel.sh state <assistant> <id>          read the task's state readers that a phone allows
#   pixel.sh mark <assistant> <id> <reader> <text>   a state read by eye from the app's screen (contacts,
#                                            messages, calendar), with a screenshot kept beside it
#   pixel.sh answer <assistant> <id> <text>  the answer by hand (when the screen could not be read)
#   pixel.sh skip <assistant> <id> <why>     not run (say why: no such feature, setup not possible)
#   pixel.sh speed <assistant> <package> <icon label>   cold open, warm open, first answer (3 times)
#   pixel.sh score [<assistant> ...]         collect and grade (bench/h2h/results/pixel-<assistant>/)
# H2H_STILL_S (default 8): seconds of a still screen that end a watch. Sidekick can think for longer than 8 s
# with nothing changing on screen; a longer window does not change the times (done = the last change).
set -u
HERE=$(cd "$(dirname "$0")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
ADB="${ADB:-adb}"
OUT="${H2H_PIXEL_OUT:-$HERE/results}"
INPUT="$ROOT/scripts/phone-input.sh"
MARK=/data/local/tmp/h2h-mark
A() { "$ADB" "$@" </dev/null; }
die() { echo "pixel.sh: $*" >&2; exit 2; }
dir() { echo "$OUT/pixel-$1/run"; }
task() { python3 -I -c 'import json,sys; t={x["id"]:x for x in json.load(open(sys.argv[1]))["tasks"]}; t["SPEED"]={"prompt":"Give me one tip for sleeping better","time_limit_s":20}; t=t[sys.argv[2]]; print(t[sys.argv[3]] if not isinstance(t[sys.argv[3]],(list,dict)) else json.dumps(t[sys.argv[3]]))' "$HERE/tasks.json" "${2%@*}" "$1"; }
screen() { A shell uiautomator dump /sdcard/h2h-ui.xml >/dev/null 2>&1 && A shell cat /sdcard/h2h-ui.xml 2>/dev/null | python3 "$ROOT/scripts/android-ui.py" fulltexts /dev/stdin 2>/dev/null; }
tz() { A shell date +%z | tr -d '\r' | python3 -c 'import sys; z=sys.stdin.read().strip() or "+0000"; s=-1 if z[0]=="-" else 1; print(s*(int(z[1:3])*3600+int(z[3:5])*60))'; }
now() { python3 -c 'import time; print(f"{time.time():.2f}")'; }

begin() {
  local d id=$2
  d=$(dir "$1")
  mkdir -p "$d"
  screen >"$d/$id.before"
  A shell touch "$MARK"
  { echo "setup_ok=1"; echo "tz_offset_s=$(tz)"; echo "t0=$(now)"; } >"$d/$id.meta"
  echo "$id: $(task prompt "$id")"
}

# watch: the screen is read about once a second. First useful output: the first read with at least 15 new
# characters that are not a progress word; done: the last change, once nothing changed for 8 s.
watch() {
  local d id=$2 t0 limit end first='' last='' prev='' cur gained='' t
  d=$(dir "$1")
  t0=$(sed -n 's/^t0=//p' "$d/$id.meta")
  limit=$(task time_limit_s "$id")
  end=$(python3 -c "print($t0 + max(60, 4 * $limit))")
  while python3 -c "import sys; sys.exit(0 if $(now) < $end else 1)"; do
    cur=$(screen)
    t=$(now)
    gained=$(comm -13 <(sort -u "$d/$id.before") <(printf '%s\n' "$cur" | sort -u) | grep -vxF "$(task prompt "$id")" |
      grep -viE '^(thinking|searching|working|loading|listening|analy[sz]ing|stop|getting ready)\b.{0,20}$')
    if [ -z "$first" ] && [ "$(printf '%s' "$gained" | wc -c)" -ge 15 ]; then first=$t; fi
    if [ "$cur" != "$prev" ]; then last=$t; prev=$cur; fi
    if [ -n "$first" ] && python3 -c "import sys; sys.exit(0 if $t - $last >= ${H2H_STILL_S:-8} else 1)"; then break; fi
    sleep 1
  done
  printf '%s\n' "$gained" >"$d/$id.answer"
  [ -n "$first" ] && echo "t_first_s=$(python3 -c "print(round($first - $t0, 1))")" >>"$d/$id.meta"
  [ -n "$first" ] && echo "t_done_s=$(python3 -c "print(round($last - $t0, 1))")" >>"$d/$id.meta"
  A exec-out screencap -p >"$d/$id.png" 2>/dev/null
  echo "--- answer ($id) ---"
  cat "$d/$id.answer"
}

ask() {
  local c typed want
  begin "$1" "$2"
  # The assistant's text field: the lowest EditText on screen (a message card above it can hold another).
  c=$(A shell uiautomator dump /sdcard/h2h-ui.xml >/dev/null 2>&1 && A shell cat /sdcard/h2h-ui.xml |
    python3 -c 'import re,sys; m=(re.findall(r"class=\"android.widget.EditText\"[^>]*bounds=\"\[(\d+),(\d+)\]\[(\d+),(\d+)\]\"", sys.stdin.read()) or [None])[-1]; print((int(m[0])+int(m[2]))//2, (int(m[1])+int(m[3]))//2) if m else ""')
  [ -n "$c" ] || die "no text field on screen: open the assistant's chat first"
  # shellcheck disable=SC2086
  PHONE_INPUT_ANY_APP=1 "$INPUT" tap $c || exit 3
  sleep 1
  PHONE_INPUT_ANY_APP=1 "$INPUT" text "$(task prompt "$2")" || exit 3
  sleep 1
  # The keyboard may change what was typed (Gboard corrected words): what the text field now holds
  # must be the task's prompt, else this task is not run and the run stops.
  typed=$(A shell uiautomator dump /sdcard/h2h-ui.xml >/dev/null 2>&1 && A shell cat /sdcard/h2h-ui.xml |
    python3 -c 'import html,re,sys; m=re.findall(r"class=\"android.widget.EditText\"[^>]*?\btext=\"([^\"]*)\"", sys.stdin.read()); print(" ".join(html.unescape(m[-1]).split()) if m else "")')
  want=$(task prompt "$2" | python3 -c 'import sys; print(" ".join(sys.stdin.read().split()))')
  if [ "$typed" != "$want" ]; then
    echo "TYPED TEXT MISMATCH for $2" >&2
    echo "  intended: $want" >&2
    echo "  on screen: $typed" >&2
    die "the text field does not hold the prompt as intended (keyboard changed it?): not sent"
  fi
  # The lowest Send: a card above the text field (Sidekick's message card) has its own Send, never tapped (rule 4).
  c=$(A shell uiautomator dump /sdcard/h2h-ui.xml >/dev/null 2>&1 && A shell cat /sdcard/h2h-ui.xml |
    python3 -c 'import re,sys; m=(re.findall(r"(?:content-desc|text)=\"(?:Send|Send message|Send prompt|Submit)\"[^>]*bounds=\"\[(\d+),(\d+)\]\[(\d+),(\d+)\]\"", sys.stdin.read(), re.I) or [None])[-1]; print((int(m[0])+int(m[2]))//2, (int(m[1])+int(m[3]))//2) if m else ""')
  if [ -n "$c" ]; then
    # shellcheck disable=SC2086
    PHONE_INPUT_ANY_APP=1 "$INPUT" tap $c
  else
    PHONE_INPUT_ANY_APP=1 "$INPUT" key KEYCODE_ENTER
  fi
  sed -i "s/^t0=.*/t0=$(now)/" "$(dir "$1")/$2.meta"
  watch "$1" "$2"
}

# speed <assistant> <package> <icon label>: three times each, from the home screen, tapping the app's
# icon: cold open (app force-stopped) to a text field on screen; warm open (app in the background)
# to a text field; then "Give me one tip for sleeping better" to its first words and its end. Writes speed.tsv.
icon() {
  A shell uiautomator dump /sdcard/h2h-ui.xml >/dev/null 2>&1 && A shell cat /sdcard/h2h-ui.xml |
    python3 -c 'import re,sys; m=re.search(r"(?:text|content-desc)=\"" + re.escape(sys.argv[1]) + r"\"[^>]*bounds=\"\[(\d+),(\d+)\]\[(\d+),(\d+)\]\"", sys.stdin.read()); print((int(m[1])+int(m[3]))//2, (int(m[2])+int(m[4]))//2) if m else ""' "$1"
}
typeable() {
  A shell uiautomator dump /sdcard/h2h-ui.xml >/dev/null 2>&1 && A shell cat /sdcard/h2h-ui.xml | grep -q 'class="android.widget.EditText"'
}
open_time() { # <icon label> -> seconds from the icon tap to a text field, or nothing
  local c t0 end
  PHONE_INPUT_ANY_APP=1 "$INPUT" key KEYCODE_HOME
  sleep 2
  c=$(icon "$1")
  # Not on the first home page: the same icon in the app drawer (swipe up), tapped the same way.
  [ -n "$c" ] || { PHONE_INPUT_ANY_APP=1 "$INPUT" swipe 540 1500 540 300 300; sleep 2; c=$(icon "$1"); }
  [ -n "$c" ] || { echo "pixel.sh: no icon \"$1\" on the home screen" >&2; return 1; }
  t0=$(now)
  # shellcheck disable=SC2086
  PHONE_INPUT_ANY_APP=1 "$INPUT" tap $c || return 1
  end=$(python3 -c "print($t0 + 60)")
  until typeable; do python3 -c "import sys; sys.exit(0 if $(now) < $end else 1)" || return 1; done
  python3 -c "print(round($(now) - $t0, 1))"
}
speed() {
  local who=$1 pkg=$2 label=$3 d f x i
  d="$OUT/pixel-$who"
  f="$d/speed.tsv"
  mkdir -p "$(dir "$who")"
  : >"$f"
  for i in 1 2 3; do
    A shell am force-stop "$pkg"
    sleep 2
    x=$(open_time "$label") && printf 'cold_open_s\t%s\n' "$x" >>"$f"
    x=$(open_time "$label") && printf 'warm_open_s\t%s\n' "$x" >>"$f"
    ask "$who" SPEED >/dev/null
    for k in t_first_s t_done_s; do
      x=$(sed -n "s/^$k=//p" "$(dir "$who")/SPEED.meta")
      [ -n "$x" ] && printf '%s\t%s\n' "${k/t_first_s/first_answer_s}" "$x" | sed 's/^t_done_s/answer_done_s/' >>"$f"
    done
    for x in "$(dir "$who")"/SPEED.*; do mv "$x" "$d/speed-$i.${x##*.}"; done
  done
  cat "$f"
}

read_state() {
  local r=$1
  case $r in
    alarms)
      A shell am start -a android.intent.action.SHOW_ALARMS >/dev/null 2>&1
      sleep 3
      screen
      PHONE_INPUT_ANY_APP=1 "$INPUT" key KEYCODE_BACK
      ;;
    next_alarm)
      A shell dumpsys alarm | tr -d '\r' | grep -A3 -i 'next alarm clock' | grep -oE '[0-9]{2}:[0-9]{2}:[0-9]{2}' | head -1 | cut -c1-5
      ;;
    wifi) A shell settings get global wifi_on | tr -d '\r' ;;
    zen) A shell settings get global zen_mode | tr -d '\r' ;;
    brightness) A shell settings get system screen_brightness | tr -d '\r' ;;
    battery) A shell dumpsys battery | tr -d '\r' | grep -m1 -E '^ +level:' | sed -E 's/ +level: *//' ;;
    top)
      A shell dumpsys activity activities | tr -d '\r' | grep -m2 -E 'topResumedActivity|mResumedActivity'
      ;;
    new_files)
      A shell "find /sdcard/Download /sdcard/Documents -maxdepth 2 -type f -newer $MARK 2>/dev/null" | tr -d '\r'
      ;;
    call) A shell dumpsys telephony.registry | tr -d '\r' | grep -m1 mCallState | sed -E 's/.*mCallState=0.*/IDLE/; s/.*mCallState=2.*/OFFHOOK/' ;;
    notifications)
      # Only the lines with the task's own words (never the owner's other notifications).
      A shell dumpsys notification --noredact | tr -d '\r' | grep -iE 'timer|stretch|remind' | sed -E 's/^ +//' | head -20
      ;;
    contacts | sms_sent | calendar) echo "UNREADABLE: read by eye on this phone (pixel.sh mark)" ;;
    *) echo "UNREADABLE: no reader $r" ;;
  esac
}

state() {
  local d id=$2 r rs part
  d=$(dir "$1")
  part=$(task part "$id")
  [[ $id == *@offline ]] && part=offline
  rs=$(python3 -I "$HERE/score.py" plan "$part" | awk -F'\t' -v i="$id" '$1==i{print $5}')
  [ "$rs" = - ] && { echo "$id reads no state"; return 0; }
  for r in ${rs//,/ }; do
    read_state "$r" >"$d/$id.state.$r" 2>&1
    echo "--- $r ---"
    cat "$d/$id.state.$r"
  done
}

cmd=${1:-}
case $cmd in
  list)
    python3 -I - "$HERE/tasks.json" "${2:-}" <<'PY'
import json, sys
for t in json.load(open(sys.argv[1]))['tasks']:
    if sys.argv[2] and t['part'] != sys.argv[2]:
        continue
    print(f"{t['id']} [{t['area']}, {t['time_limit_s']} s, network {t['network']}]{' (seed)' if not t['score'] else ''}"
          f"{' follows ' + t['follows'] if t['follows'] else ''}\n  setup: {t['setup']}\n  say:   {t['prompt']}\n  pass:  {t['pass']}")
PY
    ;;
  ask) [ $# -eq 3 ] || die 'ask <assistant> <id>'; ask "$2" "$3" ;;
  speed) [ $# -eq 4 ] || die 'speed <assistant> <package> <icon label>'; speed "$2" "$3" "$4" ;;
  begin) [ $# -eq 3 ] || die 'begin <assistant> <id>'; begin "$2" "$3" ;;
  watch) [ $# -eq 3 ] || die 'watch <assistant> <id>'; watch "$2" "$3" ;;
  state) [ $# -eq 3 ] || die 'state <assistant> <id>'; state "$2" "$3" ;;
  mark)
    [ $# -eq 5 ] || die 'mark <assistant> <id> <reader> <text>'
    printf '%s\n' "$5" >"$(dir "$2")/$3.state.$4"
    A exec-out screencap -p >"$(dir "$2")/$3.state.$4.png" 2>/dev/null
    ;;
  answer) [ $# -eq 4 ] || die 'answer <assistant> <id> <text>'; printf '%s\n' "$4" >"$(dir "$2")/$3.answer" ;;
  skip)
    [ $# -eq 4 ] || die 'skip <assistant> <id> <why>'
    mkdir -p "$(dir "$2")"
    echo "skipped=$4" >"$(dir "$2")/$3.meta"
    ;;
  score)
    shift
    files=()
    dirs=()
    if [ $# -eq 0 ]; then dirs=("$OUT"/pixel-*); else for a in "$@"; do dirs+=("$OUT/pixel-$a"); done; fi
    for d in "${dirs[@]}"; do
        [ -d "$d/run" ] || continue
        python3 -I "$HERE/score.py" collect "$d/run" "$d/results.jsonl" "${d##*/pixel-}" "$(A shell getprop ro.product.model | tr -d '\r')"
        files+=("$d/results.jsonl")
    done
    keys=()
    [ -f "$OUT/keys.json" ] && keys=(--keys "$OUT/keys.json")
    python3 -I "$HERE/score.py" score "${files[@]}" "${keys[@]}" --md "$OUT/pixel-report.md"
    ;;
  *) sed -n '2,24p' "$0"; exit 2 ;;
esac
