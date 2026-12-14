#!/usr/bin/env bash
# (Tried from a blind-test/ branch before it was on main.)
# The breaker (docs/BLIND-TESTING.md): tries to crash or hang the installed app by vectors that need
# no knowledge of it, on an emulator only (ANDROID_SERIAL, default emulator-5554: never a phone).
# No model, no app code, no case text. Always exits 0: what it finds is advice, never a gate.
#
#   scripts/blind-breaker.sh [out dir]      the app is installed and set up (scripts/android-emu.sh setup)
#
# Phases: monkey (several seeds and throttles), rotation, font scale 2.0, dark mode, locales (de, ja,
# ar with forced RTL), airplane mode on and off, background / kill / restore, low-memory trims, a very
# long text and emoji / RTL text shared in and typed, rapid repeated taps. After every phase it scans
# the log for FATAL EXCEPTION, ANR, the app's own error lines and native crashes (the dropbox, which
# holds what a tombstone does), and samples memory and CPU. A watcher takes a screenshot the moment a
# crash or ANR appears. Output: <out>/breaker.md (also for the job summary), <out>/findings.json,
# <out>/*.png, <out>/logcat.log.
#
# The emulator is slow and shared (docs/BENCH.md "Emulator limits"): an ANR or a slow start on it is
# reported as "emulator" evidence, to be checked on the phone, not as a certain app fault. Every wait
# is generous and the whole run keeps to BREAKER_BUDGET seconds (default 2400).
set -uo pipefail

PKG=${PKG:-app.ondevice.sidekick}
SERIAL=${ANDROID_SERIAL:-emulator-5554}
OUT=${1:-${LOGS:-$PWD/logs}/breaker}
BUDGET=${BREAKER_BUDGET:-2400}
mkdir -p "$OUT"
A() { adb -s "$SERIAL" "$@" </dev/null; }
note() { echo "[$(date +%T)] $*"; }
START=$SECONDS
left() { echo $((BUDGET - (SECONDS - START))); }
pid() { A shell pidof "$PKG" 2>/dev/null | tr -d '\r' | awk '{print $1}'; }
shots=0
shot() { [ $shots -lt 20 ] || return 0; shots=$((shots + 1)); A exec-out screencap -p >"$OUT/$1.png" 2>/dev/null || true; }
launch() { A shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep "${1:-6}"; }

# What the app is, to reset between phases.
reset_system() {
  A shell settings put system accelerometer_rotation 1 >/dev/null 2>&1
  A shell settings put system user_rotation 0 >/dev/null 2>&1
  A shell settings put system font_scale 1.0 >/dev/null 2>&1
  A shell cmd uimode night no >/dev/null 2>&1
  A shell settings put global debug.force_rtl 0 >/dev/null 2>&1
  A shell cmd connectivity airplane-mode disable >/dev/null 2>&1
}

# ---------- the log, the watcher, the samples ----------
A logcat -c
A logcat -v time -b main,system,crash,events '*:W' >"$OUT/logcat.log" 2>&1 &
LOGPID=$!
A logcat -v time ReactNativeJS:V '*:S' >"$OUT/js.log" 2>&1 &
JSPID=$!
(
  # A screenshot the moment a crash or an ANR of the app shows up in the log.
  seen=0
  while true; do
    n=$(grep -acE "FATAL EXCEPTION|ANR in $PKG|Fatal signal.*$PKG" "$OUT/logcat.log" 2>/dev/null)
    if [ "${n:-0}" -gt "$seen" ]; then seen=$n; shot "failure-$(date +%H%M%S)"; fi
    sleep 2
  done
) &
WATCH=$!
trap 'kill $LOGPID $JSPID $WATCH 2>/dev/null; reset_system' EXIT

peak_mem=0
peak_cpu=0
sample() {
  local p m c
  p=$(pid)
  [ -n "$p" ] || return 0
  m=$(A shell dumpsys meminfo "$PKG" 2>/dev/null | grep -a -m1 'TOTAL' | grep -aoE '[0-9]+' | head -1)
  [ "${m:-0}" -gt "$peak_mem" ] && peak_mem=$m
  c=$(A shell top -b -n 1 -p "$p" 2>/dev/null | tail -1 | awk '{print int($9)}')
  [ "${c:-0}" -gt "$peak_cpu" ] && peak_cpu=${c:-0}
  return 0
}

# ---------- scanning a phase ----------
FINDINGS="$OUT/findings.tsv"
: >"$FINDINGS"
ROWS="$OUT/rows.tsv"
: >"$ROWS"
mark() { wc -l <"$OUT/logcat.log"; }
jsmark() { wc -l <"$OUT/js.log"; }
finding() { printf '%s\t%s\t%s\t%s\n' "$1" "$2" "$3" "$4" >>"$FINDINGS"; }

# scan <phase> <logcat line mark> <js line mark>
scan() {
  local phase=$1 from=$2 jfrom=$3 new js crash=0 anr=0 native=0 errs=0 gone=0 evidence
  sleep 2
  sample
  new=$(tail -n +"$((from + 1))" "$OUT/logcat.log")
  js=$(tail -n +"$((jfrom + 1))" "$OUT/js.log")
  if echo "$new" | grep -aA3 'FATAL EXCEPTION' | grep -aq "Process: $PKG"; then
    crash=1
    evidence=$(echo "$new" | grep -aA8 'FATAL EXCEPTION' | grep -a -m1 -B1 -A6 "Process: $PKG" | cut -c1-200 | head -9)
    finding crash "$phase" "FATAL EXCEPTION in the app" "$evidence"
  fi
  if echo "$new" | grep -aq "ANR in $PKG"; then
    anr=1
    finding hang "$phase" "ANR (not responding), possibly the slow emulator: check on the phone" "$(echo "$new" | grep -a -m1 -A4 "ANR in $PKG" | cut -c1-200)"
  fi
  if echo "$new" | grep -aE 'Fatal signal' | grep -aq "$PKG\|sidekick"; then
    native=1
    finding crash "$phase" "native crash (fatal signal)" "$(echo "$new" | grep -a -m1 -A6 'Fatal signal' | cut -c1-200)"
  fi
  # Crashes the system recorded (tombstones and app crashes) since the run began.
  local d
  d=$(A shell dumpsys dropbox --print data_app_native_crash 2>/dev/null | grep -ac "$PKG")
  if [ "${d:-0}" -gt "${DROP_SEEN:-0}" ]; then
    DROP_SEEN=$d
    native=1
    finding crash "$phase" "native crash recorded by the system (tombstone)" "dropbox data_app_native_crash lists $PKG ($d)"
  fi
  # The app's own error lines (console.error in its JavaScript, red-box text).
  errs=$(echo "$js" | grep -acE '\bE ReactNativeJS|Unhandled|Invariant Violation|TypeError|ReferenceError|Possible Unhandled')
  if [ "${errs:-0}" -gt 0 ]; then
    finding error "$phase" "$errs error line(s) in the app's own log" "$(echo "$js" | grep -aE '\bE ReactNativeJS|Unhandled|Invariant Violation|TypeError|ReferenceError' | cut -c1-200 | sort | uniq -c | sort -rn | head -3)"
  fi
  if [ -z "$(pid)" ]; then
    gone=1
    finding crash "$phase" "the app's process is gone after the phase" "pidof returned nothing"
    shot "gone-$phase"
  fi
  [ $((crash + anr + native + gone)) -gt 0 ] && shot "failure-$phase"
  echo "$phase	$crash	$anr	$native	$errs	$gone	$peak_mem	$peak_cpu" >>"$ROWS"
  note "$phase: crash=$crash anr=$anr native=$native js-errors=$errs gone=$gone"
  # Bring the app back for the next phase if it died.
  [ -n "$(pid)" ] || launch 8
}

phase() { # phase <name> <function>
  [ "$(left)" -gt 60 ] || { note "skipping $1: out of time"; echo "$1	skipped	0	0	0	0	$peak_mem	$peak_cpu" >>"$ROWS"; return 0; }
  local lm jm
  lm=$(mark); jm=$(jsmark)
  note "phase $1"
  "$2" || true
  scan "$1" "$lm" "$jm"
}

# ---------- the phases ----------
p_monkey() {
  local seed t n
  for seed in 7 1234 90210; do
    for t in 0 120 600; do
      [ "$(left)" -gt 120 ] || return 0
      n=$([ "$t" = 0 ] && echo 1500 || { [ "$t" = 120 ] && echo 600 || echo 150; })
      timeout 300 adb -s "$SERIAL" shell monkey -p "$PKG" -s "$seed" --throttle "$t" \
        --pct-syskeys 0 --pct-appswitch 1 --pct-trackball 0 --pct-nav 0 \
        --ignore-crashes --ignore-timeouts --ignore-security-exceptions --monitor-native-crashes \
        -v "$n" </dev/null >"$OUT/monkey-$seed-$t.log" 2>&1 || note "monkey $seed/$t ended early"
      sample
      [ -n "$(pid)" ] || launch 8
    done
  done
}
p_rotation() {
  local i r
  A shell settings put system accelerometer_rotation 0
  for i in 1 2 3; do for r in 1 2 3 0; do A shell settings put system user_rotation $r; sleep 2; done; done
  shot rotation
}
p_font() {
  A shell settings put system font_scale 2.0; sleep 4
  A shell am force-stop "$PKG"; launch 8; shot font-2.0
  A shell settings put system accelerometer_rotation 0
  A shell settings put system user_rotation 1; sleep 3; shot font-2.0-landscape
  A shell settings put system user_rotation 0
  A shell settings put system font_scale 1.0
}
p_dark() {
  local i
  for i in 1 2 3; do A shell cmd uimode night yes; sleep 3; shot "dark-$i"; A shell cmd uimode night no; sleep 3; done
}
p_locale() {
  local l
  for l in de ja ar; do
    A shell cmd locale set-app-locales "$PKG" --locales "$l" >>"$OUT/locale.log" 2>&1 \
      || echo "locale $l: not switchable here" >>"$OUT/locale.log"
    [ "$l" = ar ] && A shell settings put global debug.force_rtl 1
    A shell am force-stop "$PKG"; launch 8; shot "locale-$l"
  done
  A shell cmd locale set-app-locales "$PKG" --locales '' >/dev/null 2>&1 || true
  A shell settings put global debug.force_rtl 0
}
p_airplane() {
  local i
  for i in 1 2 3 4 5; do
    A shell cmd connectivity airplane-mode enable; sleep 2
    A shell cmd connectivity airplane-mode disable; sleep 2
  done
  # On and off again quickly, with the app in front.
  for i in 1 2 3 4 5 6; do A shell cmd connectivity airplane-mode $([ $((i % 2)) = 1 ] && echo enable || echo disable); done
  A shell cmd connectivity airplane-mode disable; sleep 5
}
p_lifecycle() {
  local i lvl
  for i in 1 2 3; do
    A shell input keyevent KEYCODE_HOME; sleep 4
    launch 5
  done
  A shell input keyevent KEYCODE_HOME; sleep 2
  A shell am kill "$PKG"; sleep 3; launch 8          # killed in the background, restored
  A shell am force-stop "$PKG"; launch 8             # killed outright
  for i in 1 2 3; do A shell am force-stop "$PKG"; A shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1; sleep 1; done
  sleep 8
  for lvl in HIDDEN RUNNING_MODERATE BACKGROUND RUNNING_LOW MODERATE RUNNING_CRITICAL COMPLETE; do
    A shell am send-trim-memory "$PKG" "$lvl" >/dev/null 2>&1; sleep 2
    sample
  done
  A shell input keyevent KEYCODE_HOME; sleep 2
  A shell am send-trim-memory "$PKG" COMPLETE >/dev/null 2>&1; sleep 3
  launch 8
}
# A text field in front, by what uiautomator reports, else the lower middle of the screen.
focus_field() {
  local xml c w h
  xml=$(A shell uiautomator dump /dev/tty 2>/dev/null | tr -d '\r')
  c=$(python3 - "$xml" <<'PY'
import re, sys
for m in re.finditer(r'<node[^>]*class="android\.widget\.EditText"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', sys.argv[1]):
    x1, y1, x2, y2 = map(int, m.groups())
    print((x1 + x2) // 2, (y1 + y2) // 2)
    break
PY
)
  if [ -z "$c" ]; then
    read -r w h < <(A shell wm size | tr -d '\r' | tail -1 | sed 's/.*: *//; s/x/ /')
    c="$((w / 2)) $((h * 9 / 10))"
  fi
  # shellcheck disable=SC2086
  A shell input tap $c; sleep 1
}
p_text() {
  local i long arabic emoji
  long=$(python3 -c "print(('lorem ipsum dolor sit amet ' * 1200)[:30000])")
  arabic=$(python3 -c "print('مرحبا بالعالم، هذا اختبار للنص من اليمين إلى اليسار. ' * 60)")
  emoji=$(python3 -c "print('😀👩‍👩‍👧‍👦🏳️‍🌈🇯🇵 é ‮abc‬ ' * 80)")
  # Shared in as text (a very long paste, emoji, right-to-left text).
  for t in "$long" "$arabic" "$emoji"; do
    A shell am start -a android.intent.action.SEND -t text/plain -p "$PKG" --es android.intent.extra.TEXT "$t" >/dev/null 2>&1
    sleep 8
  done
  # Typed, a few hundred characters at a time (input text takes ASCII only).
  focus_field
  for i in $(seq 1 30); do A shell input text "$(python3 -c "print('wordy%swords%s' * 20)")" 2>/dev/null; done
  shot typed-long
  for i in 1 2 3; do A shell input keyevent KEYCODE_DEL; done
}
p_taps() {
  local w h i
  read -r w h < <(A shell wm size | tr -d '\r' | tail -1 | sed 's/.*: *//; s/x/ /')
  # Rapid repeated taps on one spot, then across the screen, as fast as adb can send them.
  A shell "for i in \$(seq 1 150); do input tap $((w / 2)) $((h / 2)); done"
  A shell "for i in \$(seq 1 150); do input tap $((w / 2)) $((h * 9 / 10)); done"
  for i in 1 2 3; do
    A shell "for j in \$(seq 1 60); do input tap \$((RANDOM % $w)) \$((RANDOM % $h)); done"
  done
  A shell "for i in \$(seq 1 40); do input keyevent KEYCODE_BACK; done"
  sleep 3
  [ -n "$(pid)" ] || launch 8
}

launch 8
sample
phase monkey p_monkey
phase rotation p_rotation
phase font-scale-2 p_font
phase dark-mode p_dark
phase locales-de-ja-ar p_locale
phase airplane p_airplane
phase lifecycle-and-memory p_lifecycle
phase long-and-odd-text p_text
phase rapid-taps p_taps
reset_system

# ---------- the report ----------
python3 - "$OUT" "$PKG" "$((SECONDS - START))" <<'PY'
import json, os, sys
out, pkg, secs = sys.argv[1], sys.argv[2], int(sys.argv[3])
rows = [l.rstrip('\n').split('\t') for l in open(f'{out}/rows.tsv', encoding='utf8') if l.strip()]
finds = [l.rstrip('\n').split('\t', 3) for l in open(f'{out}/findings.tsv', encoding='utf8') if l.strip()]
shots = sorted(f for f in os.listdir(out) if f.endswith('.png'))
peak_mem = max([int(r[6]) for r in rows if len(r) > 6 and r[6].isdigit()] or [0])
peak_cpu = max([int(r[7]) for r in rows if len(r) > 7 and r[7].isdigit()] or [0])
data = [{'severity': k, 'phase': p, 'what': w, 'evidence': e} for k, p, w, e in finds]
json.dump({'package': pkg, 'seconds': secs, 'peak_pss_kb': peak_mem, 'peak_cpu_percent': peak_cpu,
           'findings': data}, open(f'{out}/findings.json', 'w'), indent=1)
md = ['### Breaker (advisory)', '',
      f'Ran {secs // 60} min on an emulator, which is slow: an ANR here is a lead to check on the phone, not a verdict. '
      f'Peak memory {peak_mem // 1024} MB (PSS), peak CPU {peak_cpu}%. {len(data)} finding(s).', '',
      '| Phase | Crash | ANR | Native | JS errors | Process gone |', '|---|---|---|---|---|---|']
for r in rows:
    md.append('| ' + ' | '.join([r[0]] + (['skipped (out of time)'] + [''] * 4 if r[1] == 'skipped' else r[1:6])) + ' |')
if data:
    md += ['', '#### Findings', '']
    for d in data:
        md += [f"- **{d['severity']}** in {d['phase']}: {d['what']}", '  ```', *('  ' + x for x in d['evidence'].splitlines()[:10]), '  ```']
else:
    md += ['', 'No crash, ANR, native crash or app error line found.']
if shots:
    md += ['', 'Screenshots (kept with the run): ' + ', '.join(shots)]
open(f'{out}/breaker.md', 'w', encoding='utf8').write('\n'.join(md) + '\n')
print('\n'.join(md))
PY
exit 0
