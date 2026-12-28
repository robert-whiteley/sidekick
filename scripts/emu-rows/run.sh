# shellcheck shell=bash
# The phone retest rows on the Android emulator (docs/PHONE-ROWS.md). Sourced by scripts/android-emu.sh
# (flow rows, one group with ROWS_GROUP), which gives the helpers used here (A, note, has, tap, wait_for, ftexts, shot, send,
# answers, share, home, keyboard_down). The rows, their words and what must come are in rows.py; the
# contacts, texts, notifications, alarms and calendar rows are made by the steps of bench/h2h/emu-run.sh.
# Every person, number and event is made up.
#
# Each case leaves in $LOGS/rows/<group>: <id>.screen (the screen's texts, from the question on),
# <id>.log (the app's log lines of this case only), <id>.after and <id>.state.<reader> (after a tap).
# rows.py scores those files: nothing is judged by eye, and nothing said before a case counts for it.
# A pass here shows behaviour, never speed.

ROWS_PY="$HERE/emu-rows/rows.py"
CLOCK_PKGS='com.google.android.deskclock com.android.deskclock'
# The lines of the app's log that say what was decided and done.
ROWS_LOG='\[(hw|latency|receipts|outbox|net|erase|export|decide|ask|card|care|gate|lookup|web|research|places|picture|calendar|task|agent|multi|routines|reminder|save-as|look|view|memory|long|recap|entry|call|source|packs|backup|wipe)\]|SidekickCall|not said'

TYPE_MAX=45
rows_fresh() { # a new chat, asked for as a person does and confirmed on its card: the menu has none
  local n end
  home >/dev/null 2>&1 || true
  n=$(($(answers) + 1))
  send 'Start a new chat' || return 1
  end=$((SECONDS + 240))
  until has '^New chat$'; do
    [ $SECONDS -ge $end ] && { note 'rows: no New chat card'; return 1; }
    sleep 2
  done
  # The reply is written beside the card; the tap waits for it, or it would land in the new chat.
  wait_answers "$n" 60 || true
  tap '^New chat$' >/dev/null || return 1
  sleep 3
}
rows_tidy() { # a question left in the box (its Send was missed), and pictures left beside it
  local at
  home >/dev/null 2>&1 || return 0
  for _ in 1 2 3; do
    dump && python3 "$UI" typed "$DUMP" "$ASK_FIELD" >/dev/null || break
    at=$(python3 "$UI" id "$DUMP" ask-box) || break
    note 'rows: a question was left in the box; cleared'
    # shellcheck disable=SC2086
    A shell input tap $at
    sleep 1
    A shell input keycombination KEYCODE_CTRL_LEFT KEYCODE_A
    A shell input keyevent KEYCODE_DEL
    keyboard_down
  done
  for _ in 1 2 3 4; do
    where '^Remove .+$' >/dev/null || break
    tap '^Remove .+$' >/dev/null
    sleep 2
  done
}
# rows_find <regex>: waits for a button, scrolling a long page down to it.
rows_find() {
  local w h _
  wait_for "^$1\$" 9 >/dev/null 2>&1 && return 0
  read -r w h < <(A shell wm size | tr -d '\r' | tail -1 | sed 's/.*: *//; s/x/ /')
  for _ in 1 2 3 4 5 6 7 8 9 10 11 12; do
    A shell input swipe $((w / 2)) $((h * 6 / 10)) $((w / 2)) $((h * 3 / 10)) 400
    sleep 1
    # One more short move once it shows, so it is clear of the bar at the foot of the page.
    where "$1" >/dev/null && { A shell input swipe $((w / 2)) $((h * 6 / 10)) $((w / 2)) $((h * 5 / 10)) 400; sleep 1; return 0; }
  done
  note "no '$1' on the page"
  return 1
}
rows_dismiss() { # a card left by the case before: declined, as a person who changed their mind
  for _ in 1 2 3; do
    has '^(Don.t allow|Cancel|Not now)$' || return 0
    tap '^(Don.t allow|Cancel|Not now)$' >/dev/null || return 0
    sleep 2
  done
}
rows_date() { # +<days> HH:MM -> epoch ms on the phone's clock
  python3 - "$(A shell date +%s | tr -d '\r')" "$(h2h_tz)" "$1" "$2" <<'PY'
import sys, datetime as dt
tz = dt.timezone(dt.timedelta(seconds=int(sys.argv[2])))
h, m = map(int, sys.argv[4].split(':'))
d = dt.datetime.fromtimestamp(int(sys.argv[1]), tz) + dt.timedelta(days=int(sys.argv[3]))
print(int(d.replace(hour=h, minute=m, second=0, microsecond=0).timestamp() * 1000))
PY
}
rows_step() {
  local s=$1 a b c d e p
  case $s in
    online) home >/dev/null; online_on ;;
    online_off)
      home >/dev/null
      has '^Online: ' || return 0
      tap '^Online: .*' || return 1
      sleep 1
      has 'Online tasks are still running' && tap '^Go offline$'
      wait_for '^Offline: ' 30
      ;;
    otr_on) has 'Off the record: not saved' || { tap '^Off the record$' && wait_for 'Off the record: not saved' 20; } ;;
    otr_off)
      has 'Off the record: not saved' || return 0
      tap '^Off the record$'
      sleep 2
      has '^Leave$' && tap '^Leave$'
      sleep 2
      ;;
    calls_on) # the switch that reads who called: a row before may have turned it off
      [ "$(rows_read call_log)" = on ] && return 0
      A shell "am start -a android.intent.action.VIEW -d 'sidekick://settings/connections/calls'" >/dev/null 2>&1
      wait_for '^Who called and missed calls' 30 && tap '^Who called and missed calls' || return 1
      sleep 3
      has '^(Allow|ALLOW)$' && tap '^(Allow|ALLOW)$'
      sleep 2
      [ "$(rows_read call_log)" = on ]
      ;;
    switch:*) # switch:<page of Settings > Connections, or none>:<its name>:on|off
      IFS=: read -r _ a b c <<<"$s"
      for _ in 1 2; do
        [ "$(rows_switch "$a" "$b")" = "$c" ] && { home >/dev/null; return 0; }
        tap "^$b" || return 1
        sleep 4
        has '^(Allow|ALLOW)$' && tap '^(Allow|ALLOW)$'
        sleep 2
      done
      [ "$(rows_switch "$a" "$b")" = "$c" ] && home >/dev/null
      ;;
    airplane_off) A shell cmd connectivity airplane-mode disable; sleep 12 ;;
    no_alarms) for p in $CLOCK_PKGS; do A shell pm clear "$p" >/dev/null 2>&1; done; sleep 2 ;;
    ring) # an alarm that rings now: set for the next minute, waited for
      a=$(A shell "date -d @\$((\$(date +%s) + 60)) +%H:%M" | tr -d '\r')
      h2h_step "alarm:$a" || return 1
      sleep 65
      ;;
    geo:*) # geo:<latitude>,<longitude>
      a=${s#geo:}
      echo "$a" >"$LOGS/rows/where"
      A emu geo fix "${a#*,}" "${a%,*}" >/dev/null
      A shell cmd location set-location-enabled true >/dev/null 2>&1
      sleep 3
      ;;
    locale:*) A shell cmd locale set-app-locales "$PKG" --user 0 --locales "${s#locale:}" >/dev/null 2>&1; sleep 4 ;;
    revoke:*) A shell pm revoke "$PKG" "android.permission.${s#revoke:}"; sleep 3 ;;
    deny:*) # refused for good, as "Don't allow" twice does: Android then never asks, nor gives it with its group
      A shell pm revoke "$PKG" "android.permission.${s#deny:}"
      A shell pm set-permission-flags "$PKG" "android.permission.${s#deny:}" user-set user-fixed
      sleep 1
      ;;
    grant:*)
      A shell pm clear-permission-flags "$PKG" "android.permission.${s#grant:}" user-set user-fixed
      A shell pm grant "$PKG" "android.permission.${s#grant:}"
      sleep 1
      ;;
    photo_on:*) # one photo in the camera folder, and that folder given to photo search as a person would
      A shell mkdir -p /sdcard/DCIM/Camera
      A shell cp "$TEST/${s#photo_on:}" /sdcard/DCIM/Camera/ || return 1
      A shell "am start -a android.intent.action.VIEW -d 'sidekick://settings/phone-search'" >/dev/null 2>&1
      if ! has ' photos? ready'; then
        rows_find 'Search my photos.*' && tap '^Search my photos' || return 1
        wait_for '(?i)^use this folder$' 30 && tap '(?i)^use this folder$' || return 1
        wait_for '^(Allow|ALLOW)$' 15 && tap '^(Allow|ALLOW)$' || return 1
      fi
      wait_for '[1-9][0-9]* of [1-9][0-9]* photos? ready' 240 || return 1
      home
      ;;
    dnd_access) A shell cmd notification allow_dnd "$PKG"; sleep 1 ;;
    listener) A shell cmd notification allow_listener "$PKG/dev.sidekick.engine.SidekickNotificationListener"; sleep 2 ;;
    no_listener) A shell cmd notification disallow_listener "$PKG/dev.sidekick.engine.SidekickNotificationListener"; sleep 2 ;;
    restart)
      A shell am force-stop "$PKG"
      sleep 2
      A shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
      wait_for "$ASK_FIELD" 120
      ;;
    link:*) A shell "am start -a android.intent.action.VIEW -d '${s#link:}'" >/dev/null; sleep 5 ;;
    tap:*) rows_find "${s#tap:}" && sleep 1 && tap "${s#tap:}" ;;
    find:*) rows_find "${s#find:}" ;;
    keep) ;; # the card of the case before stays up (rows_case)
    locked_start) # opened afresh behind the app lock: there is no question box to wait for
      A shell am force-stop "$PKG"
      sleep 2
      A shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
      sleep 20
      ;;
    home) home >/dev/null ;;
    read:*) rows_read "${s#read:}" >"$dir/$id.before.${s#read:}" ;; # rows_case's own file
    key:*) A shell input keyevent "KEYCODE_${s#key:}"; sleep 2 ;;
    type:*) type_text "${s#type:}"; sleep 1; keyboard_down ;;
    pick_folder) # the system folder picker, as flow_backup goes through it
      wait_for '(?-i:USE THIS FOLDER|Use this folder)' 60 || return 1
      tap '^Documents$'
      sleep 3
      tap '(?-i:USE THIS FOLDER|Use this folder)'
      sleep 2
      has '^(Allow|ALLOW)$' && tap '^(Allow|ALLOW)$'
      sleep 10
      ;;
    voice_on) # voice chat: a typed question is answered aloud too ("voice after N ms" in the log)
      has '^Stop voice chat$' && return 0
      A shell pm grant "$PKG" android.permission.RECORD_AUDIO >/dev/null 2>&1
      tap '^Voice chat$' && wait_for '^Stop voice chat$' 30
      ;;
    voice_off) has '^Stop voice chat$' || return 0; tap '^Stop voice chat$' ;;
    kept) # a text waiting to go and a place in the location history (src/engine/flows-bench.ts keptStep)
      bench 'run=flows&only=kept'
      wait_log '\[flows\] \{"step":"kept","ok":true' 120 || return 1
      ;;
    backup) flow_backup || return 1 ;; # an encrypted backup file, saved to Documents
    restore) # the newest backup file, chosen in the system's file picker, over an emptied app
      A shell "am start -a android.intent.action.VIEW -d 'sidekick://settings/backup'" >/dev/null 2>&1
      wait_for '^Backup and restore$' 60 || return 1
      rows_find '^Restore from a file$' && tap '^Restore from a file$' || return 1
      sleep 8
      p=$(A shell 'ls -t /sdcard/Documents | grep -i "\.sidekick" | head -1' | tr -d '\r')
      [ -n "$p" ] || { note 'no backup file in Documents'; return 1; }
      has "^${p//./\\.}\$" || { tap '^Show roots$'; sleep 2; tap '^sdk_gphone.*|^Documents$'; sleep 3; tap '^Documents$'; sleep 3; }
      tap "^${p//./\\.}\$" || { note "the picker does not show $p"; texts | head -40; return 1; }
      rows_find '^Passphrase of this backup$' && tap '^Passphrase of this backup$' || return 1
      type_text emulatorpassphrase1
      keyboard_down
      rows_find '^Restore this backup$' && tap '^Restore this backup$' || return 1
      sleep 3
      tap '(?-i:^Restore$)' || return 1
      wait_log '\[backup\] restored: ' 240 || {
        note 'not restored; the screen and what the app logged:'
        texts | tr '\n' ' ' | cut -c1-900
        grep -a '\[backup\]\|SidekickFiles' "$LOGS/app.log" | cut -c1-240 | tail -15
        shot rows-restore-failed
        return 1
      }
      sleep 40 # it starts itself again
      ;;
    pin_on) A shell locksettings set-pin 4321; sleep 2 ;;
    pin_off) A shell locksettings clear --old 4321; sleep 2 ;;
    pin) # the phone's own PIN prompt, which no app can read
      sleep 3
      A shell input text 4321
      A shell input keyevent KEYCODE_ENTER
      sleep 4
      ;;
    sleep:*) sleep "${s#sleep:}" ;;
    calls:*) # calls:<number>: rings the phone for eight seconds; who the phone names and whether a voice speaks go to the log
      A emu gsm call "${s#calls:}" >/dev/null
      p='' b=no
      for _ in 1 2 3 4 5 6 7 8; do
        sleep 1
        A shell dumpsys audio | grep -a 'state:started' | grep -aq USAGE_ASSISTANCE_ACCESSIBILITY && b=yes
        [ -n "$p" ] || p=$(rows_read waiting | grep -aiE 'dialer|telecom' | head -1)
      done
      echo "SidekickCallName ring ${s#calls:}: shown=$p voice=$b ringer=$(rows_read ringer)" >>"$ROWS_NATIVE"
      A emu gsm cancel "${s#calls:}" >/dev/null
      sleep 3
      ;;
    talk:*) # talk:<number>: a call taken, so that the next one waits (talk_end ends it)
      A emu gsm call "${s#talk:}" >/dev/null
      sleep 3
      A shell input keyevent KEYCODE_CALL
      sleep 4
      A emu gsm list | grep -q active || { note 'the first call was not taken'; return 1; }
      ;;
    talk_end:*) A emu gsm cancel "${s#talk_end:}" >/dev/null; sleep 3 ;;
    fresh) # a new install: no data, the model files as they were, then the setup as a person goes through it
      A shell "rm -rf /sdcard/rows-keep; mv '$EXT/models' /sdcard/rows-keep" || return 1
      A shell pm clear "$PKG" >/dev/null
      A shell "mkdir -p '$EXT' && mv /sdcard/rows-keep '$EXT/models' && touch '$EXT/bench-links'" || return 1
      flow_first_run
      ;;
    font:*) A shell settings put system font_scale "${s#font:}"; sleep 3 ;;
    hands_free:*) # hands_free:<Always on|Automatic>: driving and walking mode, in Settings > Assistant
      A shell "am start -a android.intent.action.VIEW -d 'sidekick://settings/assistant'" >/dev/null 2>&1
      rows_find 'Driving and walking mode.*' && tap '^Driving and walking mode' || return 1
      sleep 2
      has "^${s#hands_free:}" && tap "^${s#hands_free:}"
      sleep 2
      home >/dev/null
      ;;
    ringer:*) A shell cmd audio set-ringer-mode "$(tr '[:lower:]' '[:upper:]' <<<"${s#ringer:}")" >/dev/null 2>&1; sleep 1 ;;
    zen:*) A shell cmd notification set_dnd "${s#zen:}"; sleep 1 ;;
    say:*) ask "${s#say:}" "$SLOW" && { rows_accept; } ;;
    event:*) # event:<+days>:HH.MM:<minutes>:<title>[:free|allday]
      IFS=: read -r _ a b c d e <<<"$s"
      h2h_calendar_ready || return 1
      p=$(rows_date "$a" "${b/./:}")
      if [ "$e" = allday ]; then
        p=$((p / 86400000 * 86400000))
        A shell content insert --uri content://com.android.calendar/events --bind calendar_id:i:"$(h2h_calendar_id)" \
          --bind "title:s:'$d'" --bind dtstart:l:"$p" --bind dtend:l:$((p + 86400000)) --bind allDay:i:1 --bind eventTimezone:s:UTC
      else
        A shell content insert --uri content://com.android.calendar/events --bind calendar_id:i:"$(h2h_calendar_id)" \
          --bind "title:s:'$d'" --bind dtstart:l:"$p" --bind dtend:l:$((p + c * 60000)) --bind eventTimezone:s:UTC \
          --bind availability:i:"$([ "$e" = free ] && echo 1 || echo 0)"
      fi
      ;;
    no_events) A shell content delete --uri content://com.android.calendar/events >/dev/null 2>&1 ;;
    no_notes) # every waiting notification of the test apps goes
      A shell cmd notification cancel_all >/dev/null 2>&1 || true
      A shell service call notification 1 >/dev/null 2>&1 || true
      ;;
    *) h2h_step "$s" ;;
  esac
}
# rows_accept: the card on screen is agreed to, whatever its first button says (setup steps only).
rows_accept() {
  local b
  for b in OK Allow Approve Save; do
    has "^$b\$" && { sleep 2; tap "^$b\$" >/dev/null; sleep 6; return 0; }
  done
  return 0
}
# rows_switch <page of Settings > Connections, or none> <name>: shows it, and says on, off or UNREADABLE
rows_switch() {
  A shell "am start -a android.intent.action.VIEW -d 'sidekick://settings/connections${1:+/$1}'" >/dev/null 2>&1
  rows_find "$2.*" >/dev/null 2>&1
  python3 - "$DUMP" "$2" <<'PY'
import re, sys, xml.etree.ElementTree as ET
on = [n.get('checked') for n in ET.parse(sys.argv[1]).iter('node')
      if re.match(sys.argv[2], n.get('content-desc') or '') and n.get('checkable') == 'true']
print({'true': 'on', 'false': 'off'}.get(on[0], 'UNREADABLE') if on else 'UNREADABLE: no switch')
PY
}

rows_read() {
  case $1 in
    waiting) # the notifications waiting now, as package and title
      A shell dumpsys notification --noredact | tr -d '\r' | python3 -c '
import re, sys
text = sys.stdin.read()
head = text.split("Snoozed notifications", 1)[0]
for block in re.split(r"\n\s+NotificationRecord\(", head)[1:]:
    pkg = re.search(r"pkg=(\S+)", block)
    title = re.search(r"android\.title=\w+ \((.*?)\)\s*$", block, re.M)
    print((pkg[1] if pkg else "?") + "|" + (title[1] if title else ""))'
      ;;
    todos) # Memory, the To-dos tab
      A shell "am start -a android.intent.action.VIEW -d 'sidekick://memory?tab=todos'" >/dev/null 2>&1
      sleep 5
      ftexts
      home >/dev/null
      ;;
    memory)
      A shell "am start -a android.intent.action.VIEW -d 'sidekick://memory'" >/dev/null 2>&1
      sleep 5
      ftexts
      home >/dev/null
      ;;
    contacts_all) A shell content query --uri content://com.android.contacts/raw_contacts --projection display_name:deleted | tr -d '\r' ;;
    say_caller)
      rows_switch '' 'Say who.s calling'
      home >/dev/null
      ;;
    call_log) # Settings > Connections > Phone calls: the switch that reads who called
      A shell "am start -a android.intent.action.VIEW -d 'sidekick://settings/connections/calls'" >/dev/null 2>&1
      wait_for '^Who called and missed calls' 30 >/dev/null 2>&1
      python3 - "$DUMP" <<'PY'
import sys, xml.etree.ElementTree as ET
on = [n.get('checked') for n in ET.parse(sys.argv[1]).iter('node')
      if (n.get('content-desc') or '').startswith('Who called') and n.get('checkable') == 'true']
print({'true': 'on', 'false': 'off'}.get(on[0], 'UNREADABLE') if on else 'UNREADABLE: no switch')
PY
      home >/dev/null
      ;;
    ringer) A shell dumpsys audio | tr -d '\r' | grep -m1 -i 'ringer mode' ;;
    export) # what the newest Export everything zip holds, a line a thing
      a=$(A shell 'ls -d /sdcard/Documents/Sidekick\ export*.zip | tail -1' | tr -d '\r')
      rm -rf "$LOGS/rows/export"
      mkdir -p "$LOGS/rows/export"
      A pull "$a" "$LOGS/rows/export/export.zip" >/dev/null 2>&1
      python3 - "$LOGS/rows/export" <<'PY'
import datetime, json, os, sys, zipfile
flat = lambda x: ' '.join(str(x or '').split())[:300]
for d, _, names in os.walk(sys.argv[1]):
    for n in names:
        p = os.path.join(d, n)
        print('file', os.path.relpath(p, sys.argv[1]), os.path.getsize(p))
        if not n.endswith('.zip'):
            continue
        z = zipfile.ZipFile(p)
        for i in z.infolist():
            if not i.filename.endswith('.json'):
                print('photo', i.filename, i.file_size)
                continue
            j = json.loads(z.read(i))
            print('holds', ', '.join(f'{k} {len(v)}' for k, v in j.items() if isinstance(v, list)))
            for f in j.get('facts', []):
                print('fact', f.get('status'), flat(f.get('text')))
            for f in j.get('followups', []):
                due = f.get('due_at')
                due = datetime.datetime.fromtimestamp(due / 1000, datetime.timezone.utc).strftime('%-d %b %H:%M') if due else 'none'
                print('followup', f.get('kind'), f.get('status'), flat(f.get('title')), 'due', due)
            for w in j.get('waitingToSend', []):
                print('waiting', flat(json.dumps(w)))
            print('track', len(j.get('locationTrack', [])))
            for w in j.get('routines') or []:
                print('routine', flat(json.dumps(w)))
            print('settings', json.dumps(j.get('settings')))
            for m in j.get('moments', []):
                print('moment', m.get('kind'), flat(m.get('text')))
            for a in j.get('activity', []):
                print('activity', a.get('tool'), flat(a.get('item')), flat(a.get('note')))
PY
      ;;
    files) A shell ls /sdcard/Download /sdcard/Documents | tr -d '\r' ;;
    *) h2h_read "$1" ;;
  esac
}
# rows_capture <file>: the chat's texts from the question on. A long answer is read upwards until the
# question is on screen; rows.py cuts what stood before it.
rows_capture() {
  local out=$1
  # Putting the keyboard away is a press of Back, which would close the delete sheet.
  has '^Type DELETE to confirm' || keyboard_down
  has '^Scroll to the latest message$' && { tap '^Scroll to the latest message$' >/dev/null; sleep 2; }
  ftexts 2>/dev/null >"$out"
  for _ in 1 2 3; do
    ROWS_Q=$2 python3 "$ROWS_PY" shown "$out" && break
    A shell input swipe 540 700 540 1500 500
    sleep 1
    { ftexts 2>/dev/null; echo '=== below'; cat "$out"; } >"$out.up" && mv "$out.up" "$out"
  done
  has '^Scroll to the latest message$' && { tap '^Scroll to the latest message$' >/dev/null; sleep 1; }
  return 0
}
rows_case() {
  local dir=$1 id=$2 fresh=$3 pre=$4 taps=$5 wait=$6 readers=$7 q=$8 ok=1 sfx='' s n l0 m0 end r t gone=0
  local -a st=() rs=()
  note "row $id: $q"
  : >"$dir/$id.meta"
  case $dir in */try?) sfx=-${dir##*/} ;; esac
  # <+N> in a question is the clock time N minutes from now, on the phone.
  while [[ $q =~ \<\+([0-9]+)\> ]]; do
    s=$(A shell "date -d @\$((\$(date +%s) + ${BASH_REMATCH[1]} * 60)) +%H:%M" | tr -d '\r')
    q=${q/"${BASH_REMATCH[0]}"/$s}
  done
  echo "asked=$q" >>"$dir/$id.meta"
  # A card left waiting is declined only before a new chat: a follow-up is about that very card.
  [ "$fresh" = 1 ] && case $pre in keep*) ;; *) rows_dismiss ;; esac
  [ "$fresh" = 1 ] && rows_tidy
  [ "$pre" = - ] || IFS=';' read -r -a st <<<"$pre"
  [ "$fresh" = 1 ] && { rows_fresh || ok=0; }
  # With nothing to ask, the steps themselves are what is watched.
  l0=$(wc -l <"$LOGS/app.log")
  m0=$(wc -l <"$ROWS_NATIVE")
  for s in "${st[@]}"; do
    rows_step "$s" >"$dir/$id.step" 2>&1 || { ok=0; echo "step=$s" >>"$dir/$id.meta"; note "row $id: step $s failed: $(tail -1 "$dir/$id.step")"; }
  done
  echo "setup=$ok" >>"$dir/$id.meta"
  # Back to the chat, unless a step put something in front of the box on purpose.
  case $pre in *share:* | *assist* | *link:* | *key:* | *restart | *locked_start) ;; *) home >/dev/null 2>&1 || true ;; esac
  [ "$q" = - ] || { l0=$(wc -l <"$LOGS/app.log"); m0=$(wc -l <"$ROWS_NATIVE"); }
  n=$(($(answers) + 1))
  if [ "$q" = - ]; then
    sleep "$wait"
  elif send "${q//¶/$'\n'}"; then
    end=$((SECONDS + wait))
    r=none
    while [ $SECONDS -lt $end ]; do
      sleep 3
      # A card the case before left waiting closes with this message: its request's own answer is one
      # more in the log, and not this one's.
      if [ "$gone" = 0 ] && [ "$(answers)" -ge "$n" ] && tail -n +"$((l0 + 1))" "$LOGS/app.log" | grep -aq 'the card lapsed'; then
        gone=1
        n=$((n + 1))
      fi
      [ "$(answers)" -ge "$n" ] && { r=answer; break; }
      # What the bubble says while the app still reads its prompts in goes to the case's log, once.
      s=$(grep -oE 'Getting ready[^"]*' "$DUMP" | head -1)
      [ -z "$s" ] || grep -q 'rows-saw' <(tail -n +"$((m0 + 1))" "$ROWS_NATIVE") || echo "rows-saw $s" >>"$ROWS_NATIVE"
      # The phone asks for its PIN before the app can answer.
      [ "$taps" = '#pin' ] && has 'cancel authentication' && rows_step pin
      # A card that waits for a tap holds the answer back. The check beside it may still take it
      # away, so it is read only when it has stood a while.
      if tail -n +"$((l0 + 1))" "$LOGS/app.log" | grep -aq 'card with buttons up'; then
        sleep 25
        [ "$(answers)" -ge "$n" ] && { r=answer; break; }
        has '^(Don.t allow|Cancel|Not now)$' && { r=card; break; }
      fi
    done
    echo "came=$r" >>"$dir/$id.meta"
    [ $r = none ] && note "row $id: nothing came in $wait s"
    sleep 4
  else
    echo 'came=notsent' >>"$dir/$id.meta"
  fi
  # The app's own web page stands in front of the chat: it is kept, closed, and read after the chat.
  t=''
  # It opens by itself some seconds after a looked-up answer.
  if [ "$q" != - ] && tail -n +"$((l0 + 1))" "$LOGS/app.log" | grep -aqE 'web search (offered|follows)'; then
    end=$((SECONDS + 15))
    until tail -n +"$((l0 + 1))" "$LOGS/app.log" | grep -aq 'search window opened' || [ $SECONDS -ge $end ]; do sleep 1; done
    sleep 3
  fi
  if [ "$q" != - ] && tail -n +"$((l0 + 1))" "$LOGS/app.log" | grep -aq 'search window opened' && ! has '^More$'; then
    shot "row-$id$sfx-window"
    t=$(ftexts 2>/dev/null)
    home >/dev/null 2>&1 || true
  fi
  rows_capture "$dir/$id.screen" "$q"
  [ -z "$t" ] || printf '=== the web page\n%s\n' "$t" >>"$dir/$id.screen"
  shot "row-$id$sfx"
  if [ "$taps" != - ] && [ "$taps" != '#pin' ]; then
    IFS='~' read -r -a st <<<"$taps"
    for t in "${st[@]}"; do
      case $t in
        =*) sleep "${t#=}"; continue ;;
        \?*) # pressed only when it is there
          t=${t#\?}
          has "^$t\$" || continue
          ;;
      esac
      sleep 2 # a card's buttons work only after a short wait
      if ! { wait_for "^$t\$" 20 && tap "^$t\$"; } >/dev/null 2>&1; then
        echo "notap=$t" >>"$dir/$id.meta"
        break
      fi
      end=$((SECONDS + 240))
      until [ "$(answers)" -ge "$n" ] || [ $SECONDS -ge $end ]; do sleep 3; done
      sleep 6
    done
    rows_capture "$dir/$id.after" "$q"
    shot "row-$id$sfx-after"
  fi
  tail -n +"$((l0 + 1))" "$LOGS/app.log" | grep -aE "$ROWS_LOG" | cut -c1-320 >"$dir/$id.log"
  tail -n +"$((m0 + 1))" "$ROWS_NATIVE" | grep -aE 'pass=|CallName|rows-saw' | cut -c1-320 >>"$dir/$id.log"
  if [ "$readers" != - ]; then
    IFS=',' read -r -a rs <<<"$readers"
    for r in "${rs[@]}"; do rows_read "$r" >"$dir/$id.state.$r" 2>&1; done
  fi
}
# rows_here: the place, given again every 5 s. One fix is lost when nothing listens at that moment, and then the
# app cannot say where it is.
rows_here() {
  local a
  while sleep 5; do
    a=$(cat "$LOGS/rows/where" 2>/dev/null) && [ -n "$a" ] && A emu geo fix "${a#*,}" "${a%,*}"
  done
}
# rows_alive: the emulator still answers. It can die in the middle of a group, and every wait after that is for nothing.
rows_alive() {
  local _
  for _ in 1 2 3 4; do
    [ "$(A get-state 2>/dev/null | tr -d '\r')" = device ] && return 0
    sleep 15
  done
  return 1
}
# rows_ask <folder> <plan>: asks each case of the plan. rows_group's own `g`, `stuck` and `stop` are used here.
rows_ask() {
  local id fresh pre taps wait readers q
  stuck=0
  while IFS=$'\t' read -r id fresh pre taps wait readers q <&5; do
    [ $SECONDS -ge "$stop" ] && { note "rows: out of time, not asked from $id on"; break; }
    rows_alive || { stuck=3; note "rows: the emulator is gone, not asked from $id on"; break; }
    note "row $id"
    rows_case "$1" "$id" "$fresh" "$pre" "$taps" "$wait" "$readers" "$q"
    # Said and kept at once: a job stopped later still tells what was found so far.
    python3 "$ROWS_PY" one "$g" "$1" "$id" | tee -a "$LOGS/rows/$g-now.txt"
    if grep -qE '^came=(none|notsent)' "$1/$id.meta"; then stuck=$((stuck + 1)); else stuck=0; fi
    [ "$stuck" -ge 3 ] && { note 'rows: stopping, three rows in a row got nothing'; break; }
  done 5<"$2"
  return 0
}
rows_group() {
  local native here try g=$1 dir="$LOGS/rows/$1" stuck=0 stop rc q
  # The job is stopped at 240 minutes: no case starts after 200.
  stop=$((SECONDS + ${ROWS_MINUTES:-200} * 60))
  # shellcheck source=bench/h2h/emu-run.sh
  . "$HERE/../bench/h2h/emu-run.sh"
  mkdir -p "$dir"
  H2H_FILES="$LOGS/rows/files"
  python3 "$H2H/make-files.py" "$H2H_FILES" >/dev/null 2>&1 || true
  for q in "$H2H_FILES"/*; do [ -e "$q" ] && A push "$q" "$TEST/" >/dev/null; done
  # What a person allows once, when asked: the rows about asking take it back themselves.
  A shell appops set "$PKG" WRITE_SETTINGS allow
  A shell cmd notification allow_listener "$PKG/dev.sidekick.engine.SidekickNotificationListener" || true
  A shell cmd notification allow_dnd "$PKG" || true
  # A phone in the UK, in English: the made-up numbers and the helplines are British.
  rows_step locale:en-GB
  rows_step grant:ACCESS_COARSE_LOCATION
  rows_step grant:ACCESS_FINE_LOCATION
  rows_step geo:52.2920,-1.5360
  rows_here >/dev/null 2>&1 &
  here=$!
  # One day for the whole group: the questions with a date in them and their scoring agree.
  ROWS_TODAY=$(A shell date +%Y-%m-%d | tr -d '\r')
  export ROWS_TODAY
  home >/dev/null 2>&1 || true
  # The app log holds the JavaScript side only: which model passes ran and what was said of a caller are
  # native lines.
  ROWS_NATIVE="$LOGS/rows/$g-native.log"
  adb -s "$SERIAL" logcat -T 1 -v time SidekickLlm:I SidekickHw:I SidekickPerf:I SidekickCallName:I '*:S' \
    </dev/null >"$ROWS_NATIVE" 2>&1 &
  native=$!
  # From here one call that never comes back costs two minutes, not the whole job.
  A() { timeout 120 adb -s "$SERIAL" "$@" </dev/null; }
  python3 "$ROWS_PY" plan "$g" >"$dir/plan"
  rows_ask "$dir" "$dir/plan"
  # A failed row is asked twice more, so a one-off is told from a real fault.
  if [ $stuck -lt 3 ]; then
    # Said now too: a job stopped during the repeats would otherwise tell nothing.
    note "rows: $g, the first try (the repeats follow)"
    python3 "$ROWS_PY" score "$g" "$dir" || true
    python3 "$ROWS_PY" again "$g" "$dir" >"$dir/again"
    for try in 2 3; do
      mkdir -p "$dir/try$try"
      rows_ask "$dir/try$try" "$dir/again"
    done
  fi
  # What empties the app comes after the repeats, which need its data.
  python3 "$ROWS_PY" plan "$g" last >"$dir/last"
  rows_ask "$dir" "$dir/last"
  kill "$native" "$here" 2>/dev/null
  rows_dismiss
  python3 "$ROWS_PY" score "$g" "$dir" | tee -a "$LOGS/results.txt"
  rc=${PIPESTATUS[0]}
  return "$rc"
}
