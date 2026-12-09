"""Two models on one bench (docs/BENCH.md, "Models for task steps"): the prompts whose id matches
SMALL_IDS go to SMALL_MODEL, the rest to MODEL. Used as ASK by run.sh, like ask.py:

    ASK=bench/llm/ask_mixed.py SMALL_MODEL=small.litertlm SMALL_IDS=':(plan|first|next[0-9]+)$' \\
      bash bench/llm/run.sh agent MODEL.litertlm OUT

Called as ask_mixed.py MODEL OUT_DIR [ask.py options]. Standard library only.
"""
import os, subprocess, sys

here = os.path.dirname(os.path.abspath(__file__))
model, out, rest = sys.argv[1], sys.argv[2], sys.argv[3:]
ask = os.path.join(here, 'ask.py')
ids = os.environ['SMALL_IDS']
for m, flag in ((os.environ['SMALL_MODEL'], '--only'), (model, '--skip')):
    subprocess.run([sys.executable, '-I', ask, m, out, flag, ids, *rest], check=True)
