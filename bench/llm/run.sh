#!/bin/bash
# Runs one model bench against this checkout: the app's code under jest builds every prompt,
# ask.py asks the model, and the app's code reads the replies; repeated until nothing is pending
# (a retry prompt needs the first reply).
#   bash bench/llm/run.sh decide|webno|sheet|fill|context|multi MODEL.litertlm OUT_DIR [ask.py options]
# Needs node_modules (npm ci) and a Python with litert-lm-api (PYTHON, default python3).
# OUT_DIR gets replies.json, result.json and score.txt (one line).
set -euo pipefail
BENCH=$1 MODEL=$2 OUT=$3
shift 3
PY=${PYTHON:-python3}
HERE="$(cd "$(dirname "$0")" && pwd)"
cd "$HERE/../.."
mkdir -p "$OUT"
# A chat's question takes several passes in turn (reply, sorter, answer): one round each.
for round in 1 2 3 4 5 6 7 8 9 10 11 12; do
  BENCH_DIR="$OUT" npx jest --ci --silent --testMatch "<rootDir>/bench/llm/$BENCH.ts" >"$OUT/jest-$round.log" 2>&1 ||
    { cat "$OUT/jest-$round.log"; exit 1; }
  n=$("$PY" -c 'import json,sys; print(len(json.load(open(sys.argv[1]))["items"]))' "$OUT/pending.json")
  [ "$n" = 0 ] && break
  echo "round $round: $n prompts"
  "$PY" -I "$HERE/ask.py" "$MODEL" "$OUT" "$@"
done
[ -f "$OUT/score.txt" ] || { echo "still pending after 12 rounds" >&2; exit 1; }
cat "$OUT/score.txt"
# The misses in the log too (one line each), for sessions that can't download artefacts.
"$PY" -c '
import json, sys
r = json.load(open(sys.argv[1]))
for k in ("misses", "wrong"):
    for m in r.get(k, []) if isinstance(r, dict) else []:
        print("miss:", json.dumps(m, ensure_ascii=False)[:400])
' "$OUT/result.json"
