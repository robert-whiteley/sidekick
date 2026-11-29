# Shared helpers for the limits bench (source it). Drives the installed Sidekick app over adb.
# Needs: ADB set (Windows adb.exe from WSL), the phone unlocked with Sidekick's chat on screen.
PKG=app.ondevice.sidekick
OUT=${OUT:-/tmp/sk-limits}
mkdir -p "$OUT"
a() { "$ADB" "$@" | tr -d '\r'; }
# The phone answers adb now ("offline" and "unauthorized" are states too, and don't).
online() { [ "$("$ADB" get-state 2>/dev/null | tr -d '\r')" = device ]; }
# Wireless adb drops now and then ("device offline" in the middle of a run): reconnect through
# scripts/phone.sh, a few times (the Wi-Fi may need some seconds), before giving up.
PHONE_SH=${PHONE_SH:-$(dirname "${BASH_SOURCE[0]}")/../../scripts/phone.sh}
ensure() {
  online && return 0
  local i s
  for i in $(seq "${RECONNECT_TRIES:-6}"); do
    echo "adb: phone not connected, reconnecting ($i)" >&2
    s=$(ADB="$ADB" bash "$PHONE_SH" 2>/dev/null | tail -1)
    # A new Wireless debugging port is a new serial: later adb calls must use it.
    [ -n "$s" ] && [ -n "${ANDROID_SERIAL:-}" ] && export ANDROID_SERIAL="$s"
    online && return 0
    sleep "${RECONNECT_WAIT:-5}"
  done
  echo "adb: phone still not connected" >&2
  return 1
}

# Text and bounds of every labelled node on screen.
ui() {
  "$ADB" shell uiautomator dump /sdcard/sk_ui.xml >/dev/null 2>&1
  "$ADB" exec-out cat /sdcard/sk_ui.xml >"$OUT/ui.xml"
  "$ADB" shell rm -f /sdcard/sk_ui.xml
  python3 - "$OUT/ui.xml" <<'PY'
import re, sys
x = open(sys.argv[1], encoding='utf-8', errors='ignore').read()
for m in re.finditer(r'<node [^>]*>', x):
    n = m.group(0)
    g = lambda r: (re.search(r, n).group(1) if re.search(r, n) else '')
    t, d, b = g(r' text="([^"]*)"'), g(r'content-desc="([^"]*)"'), g(r'bounds="([^"]*)"')
    if t or d: print(repr(t[:100]), '|', d[:60], '|', b)
PY
}
# Centre of the first node matching a grep pattern.
center() {
  local r i
  for i in 1 2 3; do
    r=$(center1 "$1")
    [ -n "$r" ] && { echo "$r"; return; }
    sleep 1
  done
}
# The centre of a node that must be there: when it isn't found, the connection is checked (and
# made again) and the screen is read again, so a dropped connection is not "not found".
need() {
  local r i
  for i in 1 2 3; do
    ensure || return 1
    r=$(center "$1")
    [ -n "$r" ] && { echo "$r"; return 0; }
  done
  return 1
}
center1() {
  ui | grep -- "$1" | head -1 | python3 -c "
import re,sys
m=re.findall(r'\[(\d+),(\d+)\]\[(\d+),(\d+)\]',sys.stdin.read())
if m: n=list(map(int,m[-1])); print((n[0]+n[2])//2,(n[1]+n[3])//2)"
}
# Sidekick is the app in front (never type or tap into another app: owner's privacy rule).
front() { a shell dumpsys window | grep "mCurrentFocus" | grep -q "$PKG/"; }
# A brief focus loss (a system popup) is waited out for a few seconds; nothing is sent meanwhile.
guard() { local i; for i in 1 2 3 4; do ensure; front && return 0; sleep 2; done; a shell dumpsys window | grep mCurrentFocus >&2; echo "STOP: Sidekick is not in front" >&2; exit 3; }
# Input goes through scripts/phone-input.sh (foreground, status bar and battery checks).
INPUT="$(dirname "${BASH_SOURCE[0]}")/../../scripts/phone-input.sh"
# A refused input stops the run (exit 3), unless the connection had dropped: then it is made
# again and the step is done once more.
tap() {
  local i
  for i in 1 2 3; do
    guard
    "$INPUT" tap "$1" "$2" && return 0
    online && exit 3
    ensure || exit 3
  done
  exit 3
}
# What the composer holds now ('' while it shows its hint).
field_text() {
  "$ADB" shell uiautomator dump /sdcard/sk_ui.xml >/dev/null 2>&1
  "$ADB" exec-out cat /sdcard/sk_ui.xml 2>/dev/null | python3 -c "
import html, re, sys
x = sys.stdin.read()
m = re.search(r'<node [^>]*class=\"android.widget.EditText\"[^>]*>', x)
t = re.search(r' text=\"([^\"]*)\"', m.group(0)) if m else None
t = html.unescape(t.group(1)) if t else ''
print('' if t.startswith('Ask Sidekick') else t, end='')"
}
# Types text into the focused field (spaces as %s; only plain characters). $2: what the field
# holds once this is typed (default: the text itself, for an empty field). When the connection
# drops while typing, the field is read after reconnecting and only what is missing is typed.
typetext() {
  local rest=$1 want=${2:-$1} have i
  for i in 1 2 3; do
    guard
    "$INPUT" text "$rest" && return 0
    online && exit 3
    ensure || exit 3
    have=$(field_text)
    case "$want" in
      "$have") return 0 ;;
      "$have"*) rest=${want:${#have}} ;;
      *) echo "STOP: the composer holds other text after reconnecting" >&2; exit 3 ;;
    esac
  done
  exit 3
}
pidof_app() { a shell pidof "$PKG"; }
# Total PSS of the app process, MB.
pss_mb() { a shell dumpsys meminfo "$PKG" | awk '/TOTAL PSS:/{print int($3/1024); exit} /^ *TOTAL /{print int($2/1024); exit}'; }
# utime+stime of the app process, in clock ticks (1/100 s).
cpu_ticks() { local p; p=$(pidof_app); [ -n "$p" ] && a shell cat /proc/"$p"/stat | awk '{print $14+$15}'; }
batt() { a shell dumpsys battery | awk -F': ' '/ level/{l=$2} /temperature/{t=$2/10} END{print l"% "t"C"}'; }
