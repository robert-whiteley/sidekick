#!/bin/bash
# The whole training-data build from this checkout's prompts, in one command:
#   export → synth → leak guard → render (sorter, fill) → scenarios → leak guard → replay with
#   the stock model → replay rows → overlap check → OUT/{sorter,fill,replay}.jsonl
#
#   bash tools/finetune/build_data.sh OUT STOCK.litertlm
#
# Needs node_modules (npm ci) and a Python with litert-lm-api for bench/llm/ask.py (PYTHON,
# default python3). Rerun after the app's prompts change: everything is rendered again. The
# stock model's replies are kept in OUT/rp under each scenario's own content, so a rerun asks
# only for prompts that are new or changed (calls whose prompt changed are asked again).
#   PER_TEMPLATE  synth.py rows per template (40)      PER_TOOL  sorter rows per tool (18)
#   WEAK          synth.py rows an area and language where the stock model is weakest (5)
#   BUDGET_TOKENS an epoch trimmed to this many tokens, in OUT/trim/ (trim_rows.py); unset: no trim
#   MIN_PER_TOOL  sorter rows kept for each tool before argument rows are cut (6)
#   TOKENIZER     a Hugging Face tokenizer folder: exact token counts for the length report
#                 and for dropping replies cut off at their limit (STATS_PYTHON has transformers)
set -euo pipefail
OUT=$1 MODEL=$2
PY=${PYTHON:-python3}
HERE="$(cd "$(dirname "$0")" && pwd)"
cd "$HERE/../.."
mkdir -p "$OUT/rp"
jest() { FT_OUT="$OUT" BENCH_DIR="$OUT/rp" npx jest --ci --silent --testMatch "<rootDir>/tools/finetune/$1" >"$OUT/jest-$1.log" 2>&1 || { tail -40 "$OUT/jest-$1.log"; exit 1; }; }

echo "== schemas and bench cases from the app"
jest export.ts
echo "== template rows"
python3 -I "$HERE/synth.py" "$OUT/schemas.json" "$OUT/synth.jsonl" --per-template "${PER_TEMPLATE:-40}" --weak "${WEAK:-5}"
python3 -I "$HERE/leak_guard.py" . "$OUT/synth.jsonl" "$OUT/clean.jsonl" --eval "$OUT/eval.json" | tee "$OUT/leak-synth.txt" | head -1
echo "== the app's prompts for them"
jest render.ts
python3 -I "$HERE/select_rows.py" "$OUT/schemas.json" "$OUT/app-sorter.jsonl" "$OUT/sorter.jsonl" \
  --per-tool "${PER_TOOL:-18}" --drop-words support,unsafe
cp "$OUT/app-fill.jsonl" "$OUT/fill.jsonl"
echo "== scenarios for the replay rows"
python3 -I "$HERE/scenarios.py" "$OUT/schemas.json" "$OUT/scen.jsonl"
python3 -I "$HERE/leak_guard.py" . "$OUT/scen.jsonl" "$OUT/replay-in.jsonl" --eval "$OUT/eval.json" | tee "$OUT/leak-scen.txt" | head -1
echo "== the app's passes on them, answered by the stock model"
# A reply kept for a prompt that has since changed is asked again (replay.ts lists them).
for round in $(seq 1 "${ROUNDS:-60}"); do
  jest replay.ts
  n=$(python3 -c 'import json,sys; print(len(json.load(open(sys.argv[1]))["items"]))' "$OUT/rp/pending.json")
  echo "round $round: $n prompts to ask"
  [ "$n" = 0 ] && break
  "$PY" -I bench/llm/ask.py "$MODEL" "$OUT/rp" | tail -1
done
[ "$n" = 0 ] || { echo "still pending after ${ROUNDS:-60} rounds" >&2; exit 1; }
${STATS_PYTHON:-python3} -I "$HERE/replay_rows.py" "$OUT/replay-in.jsonl" "$OUT/rp" "$OUT/replay.jsonl" \
  ${TOKENIZER:+--tokenizer "$TOKENIZER"} | tee "$OUT/replay-stats.txt"
echo "== overlap check on what will be trained on"
${STATS_PYTHON:-python3} -I "$HERE/check_rows.py" . "$OUT" --eval "$OUT/eval.json" ${TOKENIZER:+--tokenizer "$TOKENIZER"} | tee "$OUT/check.txt"
if [ -n "${BUDGET_TOKENS:-}" ]; then
  echo "== an epoch within $BUDGET_TOKENS tokens"
  ${STATS_PYTHON:-python3} -I "$HERE/trim_rows.py" "$OUT" --budget-tokens "$BUDGET_TOKENS" --min-per-tool "${MIN_PER_TOOL:-6}" ${TOKENIZER:+--tokenizer "$TOKENIZER"} | tee "$OUT/trim.txt"
fi
