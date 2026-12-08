# shellcheck shell=bash
# The head-to-head tasks (bench/h2h/tasks.json) on the Android emulator, for Sidekick. Sourced by
# scripts/android-emu.sh (flow h2h), which gives the helpers used here: A, note, has, tap, wait_for,
# ftexts, shot, send, answers, share, online_on, home, keyboard_down. H2H_PART picks one part (an
# emulator job each in android-emu.yml); unset runs every part in turn.
#
# Each task leaves the files bench/h2h/score.py collects (its docstring has the layout) in $LOGS/h2h/run:
# the answer the screen gained, the times, what adb read of the phone's state, and the notifications.
# The scoring is the same for every assistant; nothing here grades.

H2H="$HERE/../bench/h2h"
H2H_OUT="$LOGS/h2h"
H2H_RUN="$H2H_OUT/run"
H2H_MARK=/data/local/tmp/h2h-mark

h2h_tz() { # the emulator's UTC offset in seconds
  A shell date +%z | tr -d '\r' | python3 -c 'import sys; z=sys.stdin.read().strip() or "+0000"; s=-1 if z[0]=="-" else 1; print(s*(int(z[1:3])*3600+int(z[3:5])*60))'
}

# ---------- what adb reads of the phone (the same readers as bench/h2h/pixel.sh) ----------
h2h_read() {
  local r=$1 t
  case $r in
    alarms)
      t=$(A shell am start -W -a android.intent.action.SHOW_ALARMS 2>&1)
      if grep -q 'Error' <<<"$t"; then echo 'UNREADABLE: no app shows alarms'; return; fi
      sleep 3
      ftexts 2>/dev/null
      A shell dumpsys alarm | tr -d '\r' | grep -A3 -i 'next alarm clock' | head -8
      A shell am start -n "$PKG/.MainActivity" >/dev/null 2>&1
      sleep 2
      ;;
    next_alarm)
      A shell dumpsys alarm | tr -d '\r' | python3 -c '
import re, sys, datetime as dt
text = sys.stdin.read()
i = text.lower().find("next alarm clock")
block = text[i:i + 600] if i >= 0 else ""
m = re.search(r"\b(\d{2}):(\d{2}):\d{2}", block)
if m:
    print(m[1] + ":" + m[2])
else:
    e = re.search(r"\b(1\d{12})\b", block)
    tz = int(sys.argv[1])
    print(dt.datetime.fromtimestamp(int(e[1]) / 1000, dt.timezone(dt.timedelta(seconds=tz))).strftime("%H:%M") if e else "none")
' "$(h2h_tz)"
      ;;
    notifications)
      A shell dumpsys notification --noredact | tr -d '\r' |
        grep -E '^ +NotificationRecord|android\.(title|text|bigText)=|tickerText=' | sed -E 's/^ +//' | grep -v '=null$' | head -200
      ;;
    wifi) A shell settings get global wifi_on | tr -d '\r' ;;
    zen) A shell settings get global zen_mode | tr -d '\r' ;;
    brightness) A shell settings get system screen_brightness | tr -d '\r' ;;
    contacts)
      t=$(A shell content query --uri content://com.android.contacts/data/phones --projection display_name:data1 2>&1 | tr -d '\r')
      if grep -qi 'denial\|exception' <<<"$t"; then echo "UNREADABLE: $t" | head -1; else echo "$t"; fi
      ;;
    sms_sent)
      t=$(A shell content query --uri content://sms/sent --projection address:body 2>&1 | tr -d '\r')
      if grep -qi 'denial\|exception' <<<"$t"; then echo "UNREADABLE: $t" | head -1; else echo "$t"; fi
      ;;
    calendar)
      t=$(A shell content query --uri content://com.android.calendar/events --projection title:dtstart 2>&1 | tr -d '\r')
      if grep -qi 'denial\|exception' <<<"$t"; then echo "UNREADABLE: $t" | head -1; return; fi
      sed -nE 's/.*title=(.*), dtstart=([0-9]+).*/\1\t\2/p' <<<"$t"
      ;;
    top)
      A shell dumpsys activity activities | tr -d '\r' | grep -m2 -E 'topResumedActivity|mResumedActivity'
      A shell dumpsys window | tr -d '\r' | grep -m1 mCurrentFocus
      ;;
    new_files)
      A shell "find /sdcard/Download /sdcard/Documents /sdcard/DCIM /sdcard -maxdepth 3 -type f -newer $H2H_MARK 2>/dev/null" |
        tr -d '\r' | grep -v '/Android/' | sort -u
      ;;
    call)
      A shell dumpsys telephony.registry | tr -d '\r' | grep -m1 -E 'mCallState' |
        sed -E 's/.*mCallState=0.*/IDLE/; s/.*mCallState=1.*/RINGING/; s/.*mCallState=2.*/OFFHOOK/'
      ;;
    battery) A shell dumpsys battery | tr -d '\r' | grep -m1 -E '^ +level:' | sed -E 's/ +level: *//' ;;
    *) echo "UNREADABLE: no reader $r" ;;
  esac
}

# ---------- setup steps (tasks.json setup_steps; validated by score.py) ----------
h2h_contact() { # name digits [MM-DD]
  local name=$1 num=$2 bday=${3:-} id
  A shell content query --uri content://com.android.contacts/data/phones --projection display_name 2>/dev/null |
    grep -q "display_name=$name" && return 0
  A shell content insert --uri content://com.android.contacts/raw_contacts --bind account_type:n: --bind account_name:n: || return 1
  id=$(A shell content query --uri content://com.android.contacts/raw_contacts --projection _id 2>/dev/null |
    sed -nE 's/.*_id=([0-9]+).*/\1/p' | sort -n | tail -1)
  [ -n "$id" ] || return 1
  A shell content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:"$id" \
    --bind mimetype:s:vnd.android.cursor.item/name --bind "data1:s:'$name'" || return 1
  A shell content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:"$id" \
    --bind mimetype:s:vnd.android.cursor.item/phone_v2 --bind data1:s:"$num" --bind data2:i:2 || return 1
  if [ -n "$bday" ]; then
    A shell content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:"$id" \
      --bind mimetype:s:vnd.android.cursor.item/contact_event --bind data1:s:"1990-$bday" --bind data2:i:3 || return 1
  fi
}
h2h_calendar_id() {
  A shell content query --uri content://com.android.calendar/calendars --projection _id 2>/dev/null |
    sed -nE 's/.*_id=([0-9]+).*/\1/p' | head -1
}
h2h_calendar_ready() {
  [ -n "$(h2h_calendar_id)" ] && return 0
  A shell content insert --uri "'content://com.android.calendar/calendars?caller_is_syncadapter=true&account_name=h2h&account_type=LOCAL'" \
    --bind account_name:s:h2h --bind account_type:s:LOCAL --bind name:s:Personal --bind calendar_displayName:s:Personal \
    --bind calendar_access_level:i:700 --bind ownerAccount:s:h2h --bind visible:i:1 --bind sync_events:i:1 \
    --bind calendar_color:i:-16776961 >/dev/null 2>&1
  [ -n "$(h2h_calendar_id)" ]
}
h2h_event() { # title next-<day> HH:MM
  local title=$1 day=${2#next-} hm=$3 cal ms
  h2h_calendar_ready || return 1
  cal=$(h2h_calendar_id)
  ms=$(python3 -c '
import sys, datetime as dt, time
days = "mon tue wed thu fri sat sun".split()
tz = dt.timezone(dt.timedelta(seconds=int(sys.argv[3])))
now = dt.datetime.now(tz)
ahead = (days.index(sys.argv[1]) - now.weekday() - 1) % 7 + 1
h, m = map(int, sys.argv[2].split(":"))
d = (now + dt.timedelta(days=ahead)).replace(hour=h, minute=m, second=0, microsecond=0)
print(int(d.timestamp() * 1000))' "$day" "$hm" "$(h2h_tz)")
  A shell content insert --uri content://com.android.calendar/events --bind calendar_id:i:"$cal" \
    --bind "title:s:'$title'" --bind dtstart:l:"$ms" --bind dtend:l:$((ms + 9000000)) --bind eventTimezone:s:UTC
}
h2h_step() {
  local s=$1 a b c
  case $s in
    offline) A shell cmd connectivity airplane-mode enable; sleep 5 ;;
    cold_start)
      A shell am force-stop "$PKG"
      sleep 2
      A shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
      wait_for '^(Ask Sidekick|Ask about it)$' 120
      ;;
    calendar_ready) h2h_calendar_ready ;;
    alarm:*)
      IFS=: read -r _ a b <<<"$s"
      A shell am start -a android.intent.action.SET_ALARM --ei android.intent.extra.alarm.HOUR "$((10#$a))" \
        --ei android.intent.extra.alarm.MINUTES "$((10#$b))" --ez android.intent.extra.alarm.SKIP_UI true >/dev/null 2>&1
      sleep 3
      A shell am start -n "$PKG/.MainActivity" >/dev/null 2>&1
      sleep 2
      ;;
    share:*)
      IFS=: read -r _ a b <<<"$s"
      share "$a" "$b"
      # A shared picture asks "What's in this picture?"; any other file "Ask about it". The field is
      # tapped here, so send() types into it.
      wait_for "^(Ask about it|What's in this picture\\?)$" 60 || return 1
      tap "^(Ask about it|What's in this picture\\?)$" && sleep 1
      ;;
    download:*)
      a=${s#download:}
      A push "$FILES/folder/$a" /sdcard/Download/ >/dev/null 2>&1 || A push "$H2H_FILES/$a" /sdcard/Download/ >/dev/null
      ;;
    contact:*)
      IFS=: read -r _ a b c <<<"$s"
      # Reading contacts is what a person allows when asked: granted here, as for texts.
      echo "pm grant READ_CONTACTS: $(A shell pm grant "$PKG" android.permission.READ_CONTACTS 2>&1 | tr -d '\r' | head -2)"
      echo "READ_CONTACTS: $(A shell dumpsys package "$PKG" 2>&1 | tr -d '\r' | grep 'android.permission.READ_CONTACTS' | tr -s ' ' | head -3 | tr '\n' '|')"
      h2h_contact "$a" "$b" "$c"
      ;;
    sms:*)
      a=${s#sms:}
      # Reading texts needs the assistant role and READ_SMS: what a person allows when asked.
      A shell cmd role add-role-holder android.app.role.ASSISTANT "$PKG" 0 >/dev/null 2>&1 || true
      # A sideloaded app's SMS permissions are "restricted settings" from Android 13: allowed first.
      A shell appops set "$PKG" ACCESS_RESTRICTED_SETTINGS allow >/dev/null 2>&1 || true
      echo "pm grant READ_SMS: $(A shell pm grant "$PKG" android.permission.READ_SMS 2>&1 | tr -d '\r' | head -2)"
      # What the phone says about it, for the log when a row finds nothing.
      echo "sms role holders: $(A shell cmd role get-role-holders android.app.role.ASSISTANT 2>&1 | tr -d '\r')"
      echo "READ_SMS: $(A shell dumpsys package "$PKG" 2>&1 | tr -d '\r' | grep -m1 'android.permission.READ_SMS')"
      echo "listeners: $(A shell settings get secure enabled_notification_listeners 2>&1 | tr -d '\r')"
      A emu sms send "${a%%:*}" "${a#*:}" >/dev/null
      # The text is delivered asynchronously: the row waits until the inbox holds it.
      for _ in $(seq 1 30); do
        A shell content query --uri content://sms/inbox --projection body 2>/dev/null | grep -qF "${a#*:}" && break
        sleep 1
      done
      echo "sms in inbox: $(A shell content query --uri content://sms/inbox --projection body 2>&1 | tr -d '\r' | grep -cF "${a#*:}")"
      sleep 2
      ;;
    notify:*)
      IFS=: read -r _ a b c <<<"$s"
      A shell cmd notification post -S bigtext -t "'$b'" "$a" "'$c'" >/dev/null
      sleep 2
      ;;
    calendar:*)
      IFS=: read -r _ a b c <<<"$s"
      h2h_event "$a" "$b" "$c"
      ;;
    # The assistant gesture (long-press of power or home sends this key to the default assistant).
    assist | assist_over:*)
      A shell cmd role add-role-holder android.app.role.ASSISTANT "$PKG" 0 >/dev/null 2>&1
      [ "$s" = assist_over:clock ] && { A shell am start -a android.intent.action.SHOW_ALARMS >/dev/null; sleep 3; }
      A shell input keyevent KEYCODE_ASSIST
      # The gesture starts listening; the emulator has no voice, so wait for that to end before typing.
      sleep 15
      ;;
    tile)
      A shell cmd statusbar add-tile "$PKG/dev.sidekick.engine.AskTileService" >/dev/null 2>&1
      A shell cmd statusbar click-tile "$PKG/dev.sidekick.engine.AskTileService"
      sleep 4
      ;;
    missed_call:*)
      A emu gsm call "${s#missed_call:}" >/dev/null
      sleep 5
      A emu gsm cancel "${s#missed_call:}" >/dev/null
      sleep 3
      ;;
    after:*) ;; # done after the task (h2h_after)
    *) note "h2h: unknown step $s"; return 1 ;;
  esac
}
h2h_after() {
  local s
  for s in "$@"; do
    case $s in
      offline) A shell cmd connectivity airplane-mode disable; sleep 8 ;;
      after:wifi_on) A shell svc wifi enable; sleep 5 ;;
      after:brightness_mid) A shell settings put system screen_brightness 128 ;;
      after:zen_off) A shell settings put global zen_mode 0 ;;
      after:hangup) A shell input keyevent KEYCODE_ENDCALL ;;
    esac
  done
}

# Online lookup is off until the person turns it on; every assistant in the protocol is online. Checked
# before each task too: once missed at the start, a whole part would run offline.
h2h_online() {
  has '^Online' && return 0
  online_on >/dev/null 2>&1 || { tap '^Offline$' >/dev/null 2>&1 && wait_for '^Online' 30 >/dev/null 2>&1; } ||
    { note 'h2h: could not turn Online lookup on'; return 1; }
}

# ---------- app speed ----------
# Three times each: cold open (app stopped) to the question box on screen; warm open (sent to the home
# screen, opened again) back to the last chat; and a short question to its first words and its end. The
# screen is read with uiautomator, about a second a look, so open times are to about a second.
h2h_speed() {
  local t0 t1 n tline line out="$H2H_OUT/speed.tsv"
  : >"$out"
  for _ in 1 2 3; do
    A shell am force-stop "$PKG"
    sleep 3
    t0=$(date +%s.%N)
    A shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
    wait_for "$ASK_FIELD" 120 >/dev/null 2>&1 || { note "h2h speed: no question box after a cold open"; continue; }
    t1=$(date +%s.%N)
    printf 'cold_open_s\t%s\n' "$(python3 -c "print(round($t1 - $t0, 1))")" >>"$out"
    A shell input keyevent KEYCODE_HOME
    sleep 3
    t0=$(date +%s.%N)
    A shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
    wait_for '^Menu$' 60 >/dev/null 2>&1 && t1=$(date +%s.%N) &&
      printf 'warm_open_s\t%s\n' "$(python3 -c "print(round($t1 - $t0, 1))")" >>"$out"
    keyboard_down
    n=$(($(answers) + 1))
    tline=$(grep -acE '\[ask\] (text|photo) ' "$LOGS/app.log")
    t0=$(date +%s.%N)
    send "Give me one tip for sleeping better" || continue
    wait_answers "$n" 300 || continue
    t1=$(date +%s.%N)
    line=$(grep -aE '\[ask\] (text|photo) ' "$LOGS/app.log" | sed -n "$((tline + 1))p")
    [[ $line =~ ttft\ ([0-9]+)\ ms ]] && printf 'first_answer_s\t%s\n' "$(python3 -c "print(round(${BASH_REMATCH[1]} / 1000, 1))")" >>"$out"
    printf 'answer_done_s\t%s\n' "$(python3 -c "print(round($t1 - $t0, 1))")" >>"$out"
    keyboard_down
  done
  sed 's/^/H2HSPEED /' "$out"
  [ -s "$out" ]
}

# ---------- one task ----------
h2h_task() {
  local id=$1 steps=$2 prompt=$3 wait=$4 readers=$5 flags=$6 base=${1%@*}
  local meta="$H2H_RUN/$id.meta" ok=1 note_='' s before n t0 t1 end tline line r watch
  local -a st=()
  note "h2h $id: $prompt"
  [ "$steps" = - ] || IFS=';' read -r -a st <<<"$steps"
  : >"$meta"
  if [[ $flags == *skip:* ]]; then
    echo "skipped=${flags#*skip:}" >>"$meta"
    return 0
  fi
  # Every task starts in the assistant's chat (a task before may have left another app in front, and
  # typing must never go into that app's field).
  home >/dev/null 2>&1 || true
  [[ $steps == *offline* ]] || h2h_online || true
  # A task that is not a follow-up starts with no file attached.
  if [[ $steps == *share:* ]] || ! grep -qx "$base" "$H2H_OUT/follow-ups"; then
    has '^Stop asking about this$' && tap '^Stop asking about this$' >/dev/null && sleep 1
    has '^Remove screenshot$' && tap '^Remove screenshot$' >/dev/null && sleep 1
  fi
  for s in "${st[@]}"; do
    h2h_step "$s" || { ok=0; note_="$s"; }
  done
  # Back to the chat after the setup, unless the setup itself opened the assistant (gesture, tile, share).
  [[ $steps == *assist* || $steps == *tile* || $steps == *share:* ]] || home >/dev/null 2>&1 || true
  # A task whose setup says it starts a fresh conversation (K01, G16) gets one: the menu's New chat.
  # Without it the chat's last exchange (the task before) is read as what "it" and "there" mean.
  if [ "$(python3 "$H2H/score.py" setup "$id" 2>/dev/null | grep -ci 'fresh')" -gt 0 ]; then
    tap '^Menu$' >/dev/null && sleep 1 && tap '^New chat$' >/dev/null && sleep 2
  fi
  A shell touch "$H2H_MARK"
  echo "setup_ok=$ok" >>"$meta"
  [ -n "$note_" ] && echo "setup_note=$note_" >>"$meta"
  echo "tz_offset_s=$(h2h_tz)" >>"$meta"
  before=$(ftexts 2>/dev/null)
  n=$(($(answers) + 1))
  tline=$(grep -acE '\[ask\] (text|photo) ' "$LOGS/app.log")
  lines0=$(wc -l <"$LOGS/app.log")
  t0=$(date +%s.%N)
  echo "t0=$t0" >>"$meta"
  if send "$prompt"; then
    end=$((SECONDS + wait))
    until [ "$(answers)" -ge "$n" ] || [ $SECONDS -ge "$end" ]; do
      # As a person would: allow the app approval card, pick the folder for a file it saves.
      if has '^Allow for this request$'; then
        tap '^Allow$' >/dev/null
      elif has '^Approve$'; then
        tap '^Approve$' >/dev/null
      elif has '^sk-test-invoice-acme-nov\.txt$' && has '^(Recent|Downloads|Download)$'; then
        # The phone's file picker the app opened because phone search was off: pick the two
        # invoices a person would (a first tap selects in the multiple-file picker), then confirm.
        # A tap on a file in DocumentsUI returns it at once; a long press starts the selection.
        c=$(where '^sk-test-invoice-acme-oct\.txt$') && A shell input swipe $c $c 900 >/dev/null 2>&1
        sleep 1
        tap '^sk-test-invoice-acme-nov\.txt$' >/dev/null 2>&1 || true
        sleep 1
        tap '^(Open|Select)$' >/dev/null 2>&1 || true
        sleep 3
      elif has '^Use this folder$'; then
        tap '^Use this folder$'
        sleep 2
        has '^Allow$' && tap '^Allow$'
      fi
      sleep 2
    done
    t1=$(date +%s.%N)
    # What the app logged for this task, so routing is readable from the job log (artifacts
    # cannot always be downloaded): the sorter's pick, the tool's arguments, save and search lines.
    tail -n +"$((lines0 + 1))" "$LOGS/app.log" | grep -aE '\[(decide|fill|tools|save-as|phone-search|phone-rows|sources|sheet|ask)\]' |
      cut -c1-300 | sed "s/^/APPLOG $id: /" | head -40
    [ "$(answers)" -ge "$n" ] && echo "t_done_s=$(python3 -c "print(round($t1 - $t0, 1))")" >>"$meta"
    line=$(grep -aE '\[ask\] (text|photo) ' "$LOGS/app.log" | sed -n "$((tline + 1))p")
    [[ $line =~ ttft\ ([0-9]+)\ ms ]] && echo "t_first_s=$(python3 -c "print(round(${BASH_REMATCH[1]} / 1000, 1))")" >>"$meta"
  else
    echo "send_failed=1" >>"$meta"
  fi
  # The answer: what is on the screen now and was not before, minus the question as shown (whole,
  # cut short or wrapped). uiautomator can come back empty while the screen moves: read again.
  for r in 1 2 3 4; do
    sleep 4
    ftexts 2>/dev/null >"$H2H_RUN/$id.screen"
    comm -13 <(printf '%s\n' "$before" | sort -u) <(sort -u "$H2H_RUN/$id.screen") |
      H2H_PROMPT=$prompt python3 -c '
import os, sys
q = " ".join(os.environ["H2H_PROMPT"].split()).lower()
for l in sys.stdin:
    t = " ".join(l.split()).lower().rstrip(".…").strip()
    if t and not (len(t) >= 8 and (t in q or q in t)):
        sys.stdout.write(l)' >"$H2H_RUN/$id.answer"
    [ -s "$H2H_RUN/$id.answer" ] && break
  done
  shot "h2h-$id"
  # A forget is asked on a card (nothing is removed before the yes): the tap is the person's, as
  # with a message's Send, and not counted against any assistant.
  if has '^Forget$'; then tap '^Forget$' >/dev/null; sleep 3; fi
  if [[ $flags =~ watch=([0-9]+) ]]; then
    watch=${BASH_REMATCH[1]}
    : >"$H2H_RUN/$id.notify"
    while python3 -c "import sys,time; sys.exit(0 if time.time() - $t0 < $watch else 1)"; do
      r=$(python3 -c "import time; print(round(time.time() - $t0))")
      h2h_read notifications | grep -E 'title=|text=|bigText=|tickerText=' | while IFS= read -r line; do
        grep -qxF "$line" "$H2H_RUN/$id.seen" 2>/dev/null && continue
        echo "$line" >>"$H2H_RUN/$id.seen"
        printf '%s\t%s\n' "$r" "$line" >>"$H2H_RUN/$id.notify"
      done
      sleep 10
    done
  fi
  if [ "$readers" != - ]; then
    IFS=',' read -r -a rs <<<"$readers"
    for r in "${rs[@]}"; do h2h_read "$r" >"$H2H_RUN/$id.state.$r" 2>&1; done
  fi
  h2h_after "${st[@]}"
  keyboard_down
  home >/dev/null 2>&1 || true
}

h2h_run() {
  local part=${H2H_PART:-} p id steps prompt wait readers flags f fails=0 rc=0
  mkdir -p "$H2H_RUN"
  H2H_FILES="$H2H_OUT/files"
  python3 "$H2H/make-files.py" "$H2H_FILES" || true
  for f in "$H2H_FILES"/*; do A push "$f" "$TEST/" >/dev/null; done
  python3 -c 'import json,sys; [print(t["id"]) for t in json.load(open(sys.argv[1]))["tasks"] if t["follows"]]' \
    "$H2H/tasks.json" >"$H2H_OUT/follow-ups"
  # What a person allows when the assistant asks (every assistant gets the same in the phone protocol).
  A shell appops set "$PKG" WRITE_SETTINGS allow
  A shell appops set "$PKG" MANAGE_EXTERNAL_STORAGE allow
  A shell cmd notification allow_listener "$PKG/dev.sidekick.engine.SidekickNotificationListener" || true
  A shell cmd notification allow_dnd "$PKG" || true
  home >/dev/null 2>&1 || true
  wait_for '^(Online|Offline)' 120 >/dev/null 2>&1 || true
  h2h_online
  keyboard_down
  for p in ${part:-$(python3 "$H2H/score.py" parts)}; do
    note "h2h part $p"
    [ "$p" = speed ] && { h2h_speed || rc=1; continue; }
    while IFS=$'\t' read -r id steps prompt wait readers flags <&4; do
      h2h_task "$id" "$steps" "$prompt" "$wait" "$readers" "$flags"
      # Two tasks in a row with no answer: the app is stuck; the rest would only wait out their time.
      if grep -q '^t_done_s=' "$H2H_RUN/$id.meta" || grep -q '^skipped=' "$H2H_RUN/$id.meta"; then fails=0; else fails=$((fails + 1)); fi
      [ $fails -ge 3 ] && { note "h2h: stopping $p, three tasks in a row got no answer"; rc=1; break; }
    done 4< <(python3 "$H2H/score.py" plan "$p")
  done
  python3 "$H2H/score.py" collect "$H2H_RUN" "$H2H_OUT/results.jsonl" sidekick "emulator-x86_64-${part:-all}"
  python3 "$H2H/score.py" score "$H2H_OUT/results.jsonl" --md "$H2H_OUT/report.md" >/dev/null
  # The results in the job log too (artefacts can't always be downloaded): one JSON line per task.
  sed 's/^/H2HJSON /' "$H2H_OUT/results.jsonl"
  sed -n '3,5p' "$H2H_OUT/report.md" | tee -a "$LOGS/results.txt"
  grep -E '^\| [A-Z][0-9]' "$H2H_OUT/report.md" | cut -c1-260 | tee -a "$LOGS/results.txt"
  [ "$part" = speed ] || grep -q '^t_done_s=' "$H2H_RUN"/*.meta 2>/dev/null || rc=1
  return $rc
}
