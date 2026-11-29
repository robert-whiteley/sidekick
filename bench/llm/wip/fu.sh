#!/bin/bash
# fu.sh TAG : eval3 with the two-pass flow (unrelated earlier exchange) on dump-TAG.json.
S=/tmp/claude-1000/-home-robert-sidekick/4db5463e-64b0-4da9-a6e9-14abaa5f9950/scratchpad
cd "$S"
: > "fu-second-$1$2.txt"
FU_COUNT="$S/fu-second-$1$2.txt" venv/bin/python -I eval3.py ${MODELS:-.models}/gemma-4-E2B-it.litertlm "dump-$1.json" flows/fu.py "res-fu-$1$2.json" 2>&1 | grep -v "Warn\|import litert\|^E0000\|WARNING\|LiteRT check" > "out-fu-$1$2.txt"
grep -E "ALL|miss" "out-fu-$1$2.txt"
echo "second passes: $(wc -l < fu-second-$1$2.txt)"; cat "fu-second-$1$2.txt" | tr '\n' ' '
