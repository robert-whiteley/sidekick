#!/bin/bash
# sheet.sh TAG : sheet formula prompts from the worktree, asked on the laptop (with the app's one
# retry), checked by the app code.
S=/tmp/claude-1000/-home-robert-sidekick/4db5463e-64b0-4da9-a6e9-14abaa5f9950/scratchpad
W=${REPO:-$(git rev-parse --show-toplevel)}
M=${MODELS:-.models}/gemma-4-E2B-it.litertlm
T=$1
P="$S/venv/bin/python"
export PATH=~/.nvm/versions/node/v26.13.1/bin:$PATH
cd "$W" || exit 1
cp "$S/sheet2-dump-test.ts" __tests__/zz-sheet2-dump-test.ts
DUMP="$S/sheet2-$T.json" npx jest __tests__/zz-sheet2-dump-test.ts >/dev/null 2>&1
$P -I "$S/fill_eval.py" $M "$S/sheet2-$T.json" "$S/sheet2-$T-r1.json" 2>&1 | grep asked
CHECK="$S/sheet2-$T-r1.json" OUT="$S/sheet2-$T-c1" npx jest __tests__/zz-sheet2-dump-test.ts >/dev/null 2>&1
$P -I "$S/fill_eval.py" $M "$S/sheet2-$T-c1.json" "$S/sheet2-$T-r2.json" 2>&1 | grep asked
CHECK="$S/sheet2-$T-r1.json" CHECK2="$S/sheet2-$T-r2.json" OUT="$S/sheet2-$T-c2" npx jest __tests__/zz-sheet2-dump-test.ts >/dev/null 2>&1
mkdir -p "$S/trash/agent"
mv __tests__/zz-sheet2-dump-test.ts "$S/trash/agent/zz-sheet2-$T-$(date +%s).ts"
cat "$S/sheet2-$T-c2.txt"
