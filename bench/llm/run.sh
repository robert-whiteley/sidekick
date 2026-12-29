#!/bin/bash
# Runs one model bench against this checkout: the app's code under jest builds every prompt,
# ask.py asks the model, and the app's code reads the replies; repeated until nothing is pending
# (a retry prompt needs the first reply).
#   bash bench/llm/run.sh decide|decide-cold|webno|sheet|fill|context|multi|agent|honest|facts|followups|vision|twophotos|lookup|expect|expect-route|widen|deep|limits|premise|changing|premise-held|setfill|neutral|snooze|state|spokentimes|risk|harm|feeling|brands|brands-fresh|homes|own|falsedone|emptystate|forget|lines|sendnow|seen|wanted|e2e|remindertimes|situations|settingend[-held]|docked|senddraft[-held]|advice|saynames|naming|whonamed[-held]|pasted[-held]|freetime|closedcard|saiddays|movedate|heldtimes|repeatrules|recurrence|dropreminder[-held] MODEL.litertlm OUT_DIR [ask.py options]
#   (and wipe, forgetall[-held|-worded], whodid, daydone, datednote, asktime, onward, halfpast[-held], allergens[-held])
# Needs node_modules (npm ci) and a Python with litert-lm-api (PYTHON, default python3).
# OUT_DIR gets replies.json, result.json and score.txt (one line).
#   PART=k/n     ask only this share of the cases (replay.ts inPart): OUT_DIR gets replies.json
#                alone, to be put together with the other parts' by merge.py.
#   MODEL "-"    no model: score the replies OUT_DIR already holds (the parts, merged); stops if
#                a reply is missing.
set -euo pipefail
BENCH=$1 MODEL=$2 OUT=$3
shift 3
# described-held: the end-to-end bench on settings said by what they do (described-held-cases.ts).
[ "$BENCH" = described-held ] && { BENCH=e2e; export E2E_SETS=described; }
# settingend-held: the setting-end bench on its held-back cases (endheld-cases.ts).
[ "$BENCH" = settingend-held ] && { BENCH=settingend; export BENCH_HELD=1; }
# pasted-held: the pasted lists, on their held-back cases (pasted-cases.ts).
[ "$BENCH" = pasted-held ] && { BENCH=pasted; export BENCH_HELD=1; }
# passages-rules: the passages bench with the search words the rules write (the model's came late).
[ "$BENCH" = passages-rules ] && { BENCH=passages; export PASSAGES_RULES=1 PASSAGES_KIND=fact,none; }
PY=${PYTHON:-python3}
# The chat-context bench asks through the Conversation alone (ask.py --no-prefill): its long
# free answers were not word for word the same with the system prompt read once.
[ "$BENCH" = context ] && set -- "$@" --no-prefill
HERE="$(cd "$(dirname "$0")" && pwd)"
cd "$HERE/../.."
# "<bench>-held" with no file of its own: the held-back cases of <bench>, scored once at the end.
case "$BENCH" in *-held) [ -f "$HERE/$BENCH.ts" ] || { BENCH=${BENCH%-held}; export BENCH_HELD=1; } ;; esac
mkdir -p "$OUT"
# The situations bench is the blind round's runner on made-up cases of our own, scored by code
# (situations.json, blind-lib.ts situationScore): never a round's cases.
FILE=$BENCH
if [ "$BENCH" = situations ]; then
  FILE=blind
  export BLIND_CASES=bench/llm/situations.json BLIND_ROUND=2027-03-08
fi
# The wipe bench's harness on more ways to ask for everything to go (forgetall-cases.ts).
# forgetall-worded: every one of them answered in words, for what is then claimed (wipe.ts WORDED).
[ "$BENCH" = forgetall-worded ] && { BENCH=forgetall; export WIPE_WORDED=1; }
if [ "$BENCH" = forgetall ]; then
  FILE=wipe
  export WIPE_SET=forgetall
fi
# The homes bench's harness on questions for a code or a detail no web page has (own-cases.ts); the
# held-back set alone unless HOMES_ONLY says otherwise.
if [ "$BENCH" = own ]; then
  FILE=homes
  export HOMES_ONLY="${HOMES_ONLY:-^v}"
fi
# The vision bench's made-up photos (needs Pillow), drawn once; a scoring run has the list only.
if [ "$BENCH" = vision ] && [ ! -f "$OUT/vision-cases.json" ]; then
  "$PY" -I "$HERE/vision_photos.py" "$OUT"
fi
# The two-photos bench's made-up pictures (needs Pillow), drawn once.
if [ "$BENCH" = twophotos ] && [ ! -d "$OUT/photos" ]; then
  "$PY" -I "$HERE/twophotos_photos.py" "$OUT"
fi
# The expectations bench's made-up pictures (needs Pillow): the two-photos ones and its own.
if [ "$BENCH" = expect ] && [ "$MODEL" != - ] && [ ! -f "$OUT/photos/room.jpg" ]; then
  "$PY" -I "$HERE/twophotos_photos.py" "$OUT"
  "$PY" -I "$HERE/expect_photos.py" "$OUT"
fi
# The limits bench's made-up camera frames and pictures (needs Pillow), drawn once.
if [ "$BENCH" = limits ] && [ ! -f "$OUT/limits-media.json" ]; then
  "$PY" -I "$HERE/limits_media.py" "$OUT"
fi
# A chat's question takes several passes in turn (reply, sorter, answer): one round each.
# The deep bench's report takes some twenty passes in turn (ROUNDS=60).
# Scored from saved replies: nothing more is asked.
[ "$MODEL" = - ] && export BENCH_ASKING=0
for round in $(seq 1 "${ROUNDS:-24}"); do
  BENCH_DIR="$OUT" npx jest --ci --silent --testMatch "<rootDir>/bench/llm/$FILE.ts" >"$OUT/jest-$round.log" 2>&1 ||
    { cat "$OUT/jest-$round.log"; exit 1; }
  n=$("$PY" -c 'import json,sys; print(len(json.load(open(sys.argv[1]))["items"]))' "$OUT/pending.json")
  [ "$n" = 0 ] && break
  [ "$MODEL" = - ] && { echo "$n prompts have no reply: a part is missing" >&2; exit 1; }
  echo "round $round: $n prompts"
  "$PY" -I "${ASK:-$HERE/ask.py}" "$MODEL" "$OUT" "$@"
done
[ "$n" = 0 ] || { echo "still pending after ${ROUNDS:-24} rounds" >&2; exit 1; }
if [ -n "${PART:-}" ]; then
  [ -f "$OUT/replies.json" ] || echo '{}' >"$OUT/replies.json" # a part with none of the cases
  echo "$BENCH part $PART: $("$PY" -c 'import json,sys; print(len(json.load(open(sys.argv[1]))))' "$OUT/replies.json") replies"
  exit 0
fi
cat "$OUT/score.txt"
# Speed (timing.py): fails on over 25% more model passes for the cases it shares with
# bench/llm/latency-baseline.json, or over 25% more seconds a pass than stored for this processor
# (LATENCY_GATE=0 reports only; timing.py --refresh stores a new baseline).
"$PY" -I "$HERE/timing.py" "$BENCH" "$OUT" || [ "${LATENCY_GATE:-1}" = 0 ] || LATENCY_FAILED=1
# The misses in the log too (one line each), for sessions that can't download artefacts.
"$PY" -c '
import json, sys
r = json.load(open(sys.argv[1]))
for k in ("misses", "wrong"):
    for m in r.get(k, []) if isinstance(r, dict) else []:
        print("miss:", json.dumps(m, ensure_ascii=False)[:400])
# Lines a bench wants in the log whole (the deep bench: one per report, as a cloud session cannot fetch artefacts).
for line in r.get("log", []) if isinstance(r, dict) else []:
    print(line)
' "$OUT/result.json"
[ -z "${LATENCY_FAILED:-}" ] || exit 1
