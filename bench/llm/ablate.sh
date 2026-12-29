#!/bin/bash
# What a group of checks is worth in one bench: the bench as it is, then once more for every
# variant with those checks left out (check-off.ts). A prompt already asked is never asked again
# (ASKED), so the runs differ only by what the missing checks changed, on one processor.
#   bash bench/llm/ablate.sh BENCH MODEL.litertlm OUT_DIR [k/n]
# The groups are the lines of ablate-groups.txt; k/n: only this share of them.
set -euo pipefail
BENCH=$1 MODEL=$2 OUT=$3 SHARE=${4:-1/1}
HERE="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$OUT/base"
OUT="$(cd "$OUT" && pwd)"
export CHECK_NAMES="$OUT/check-names.json" LATENCY_GATE=0
(cd "$HERE/../.." && npx jest --ci --silent --testMatch '<rootDir>/bench/llm/check-names.ts')
PY=${PYTHON:-python3}
bash "$HERE/run.sh" "$BENCH" "$MODEL" "$OUT/base" >"$OUT/base/log" 2>&1 || { tail -40 "$OUT/base/log"; exit 1; }
"$PY" -I "$HERE/ablate.py" base "$BENCH" "$OUT"
export ASKED="$OUT/base/asked.json"
n=0
while IFS= read -r v; do
  [ -n "$v" ] || continue
  n=$((n + 1))
  d="$OUT/v$n"
  mkdir -p "$d"
  # Pictures a bench draws once.
  for f in photos vision-cases.json limits-media.json; do [ ! -e "$OUT/base/$f" ] || cp -r "$OUT/base/$f" "$d/"; done
  if CHECKS_OFF="$v" bash "$HERE/run.sh" "$BENCH" "$MODEL" "$d" </dev/null >"$d/log" 2>&1; then
    "$PY" -I "$HERE/ablate.py" compare "$BENCH" "$OUT" "$v" "$d"
    export ASKED="$d/asked.json"
  else
    echo "ABLATE $BENCH | $v | FAILED"
    tail -5 "$d/log"
  fi
done < <("$PY" -I "$HERE/ablate.py" variants "$BENCH" "$OUT" "$HERE/ablate-groups.txt" "$SHARE")
