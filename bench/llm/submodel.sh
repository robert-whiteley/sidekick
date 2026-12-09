#!/bin/bash
# The "submodel" bench (docs/BENCH.md, "Models for task steps"): the models a background task step
# could use, on the app's real step prompts. Speed, memory and load time of each; the chat's speed
# while a second model works beside it; and the first step of the compound-task cases chosen by
# each. Needs node_modules, a Python with litert-lm-api (PYTHON) and the models (FILES=llm-step).
#   bash bench/llm/submodel.sh MODELS_DIR OUT_DIR
set -euo pipefail
MODELS=$1 OUT=$2
PY=${PYTHON:-python3}
HERE="$(cd "$(dirname "$0")" && pwd)"
cd "$HERE/../.."
mkdir -p "$OUT/probe"
# The agent bench's first round asks nothing of a model: it writes the step prompts it would ask.
BENCH_DIR="$OUT/probe" npx jest --ci --silent --testMatch '<rootDir>/bench/llm/agent.ts' >"$OUT/probe/jest.log" 2>&1
PENDING="$OUT/probe/pending.json"
WANTS="$OUT/wants.json"
WANTS_OUT="$WANTS" npx jest --ci --silent --testMatch '<rootDir>/bench/llm/wants.ts' >"$OUT/wants.log" 2>&1
S="$HERE/submodel.py"
E2B="$MODELS/gemma-4-E2B-it.litertlm" E4B="$MODELS/gemma-4-E4B-it.litertlm"
FG="$MODELS/functiongemma-270m.litertlm" QW="$MODELS/qwen3-0.6b.litertlm"
{
  "$PY" -I "$S" single "$E2B" "$PENDING" "$OUT/single-e2b.json"
  "$PY" -I "$S" single "$E4B" "$PENDING" "$OUT/single-e4b.json"
  TRIM=1800 "$PY" -I "$S" single "$FG" "$PENDING" "$OUT/single-fg.json"
  "$PY" -I "$S" single "$QW" "$PENDING" "$OUT/single-qwen3.json"
  TRIM=1800 "$PY" -I "$S" pair "$E2B" "$FG" "$PENDING" "$OUT/pair-fg.json"
  "$PY" -I "$S" pair "$E2B" "$QW" "$PENDING" "$OUT/pair-qwen3.json"
} >"$OUT/speed.log" 2>&1
F="$HERE/firststep.py"
"$PY" -I "$F" "$E2B" "$PENDING" "$WANTS" "$OUT/first-e2b.json" >"$OUT/first-e2b.log"
"$PY" -I "$F" "$E4B" "$PENDING" "$WANTS" "$OUT/first-e4b.json" >"$OUT/first-e4b.log"
"$PY" -I "$F" "$QW" "$PENDING" "$WANTS" "$OUT/first-qwen3.json" >"$OUT/first-qwen3.log"
"$PY" -I "$F" "$FG" "$PENDING" "$WANTS" "$OUT/first-fg.json" >"$OUT/first-fg.log" || true
"$PY" -I "$F" "$FG" "$PENDING" "$WANTS" "$OUT/first-fg-fn.json" --functions >"$OUT/first-fg-fn.log"
"$PY" -I - "$OUT" >"$OUT/score.txt" <<'PYEOF'
import json, sys
d = sys.argv[1]
def j(n):
    return json.load(open(f'{d}/{n}.json'))
out = []
for tag in ('e2b', 'e4b', 'fg', 'qwen3'):
    s = j(f'single-{tag}')
    out.append(f'{tag}: load {s["load_s"]} s, {s["model_mb"]} MB, read {s["read_tps"]}/s, write {s["write_tps"]}/s, first word {s["first_word_s"]} s')
for tag in ('fg', 'qwen3'):
    p = j(f'pair-{tag}')
    out.append(f'e2b+{tag}: both {p["both_mb"]} MB; chat alone {p["chat_solo"]["first_word_s"]} s / {p["chat_solo"]["write_tps"]}/s, '
               f'beside it {p["chat_beside_small"]["first_word_s"]} s / {p["chat_beside_small"]["write_tps"]}/s')
for tag in ('e2b', 'e4b', 'qwen3', 'fg', 'fg-fn'):
    f = j(f'first-{tag}')
    out.append(f'first step {tag}: {f["right"]}/{f["of"]} (held out {f["held_right"]}/{f["held_of"]}), median {f["median_secs"]} s')
print('submodel: ' + '; '.join(out))
PYEOF
cat "$OUT/score.txt"
