# Fine-tuning data and training for Sidekick's routing and argument passes

Research prototype; nothing here ships in the app. The why, the numbers and the plan are in
[docs/research/model-tuning.md](../../docs/research/model-tuning.md).

## Rules

- **The benches are the test, never the training data.** `leak_guard.py` drops any request that
  is a bench sentence or nearly one. Run it after every step that makes or rewords requests.
- **Nothing reads `blind/`.** The blind cases stay unseen, and `leak_guard.py` refuses a path
  there.
- **Teacher models must allow training on their outputs:** Gemma 4 (Apache-2.0) by default.
  Never Claude or OpenAI outputs, nor datasets made from them (TinyAgent, for one).
- **Open datasets only with a commercial licence and a known source** (`open_data.py` lists each
  with its licence and why). CC BY 4.0 rows need an attribution line in `THIRD_PARTY_NOTICES.md`
  if a model trained on them ships.
- No keys in files. A Hugging Face token (for the gated xLAM set) comes from `HF_TOKEN` in the
  environment, or a Kaggle or Modal secret.

## Steps

```bash
O=/tmp/ft                                   # any folder outside the repo
# 1. From the app's code: tool schemas, prompts, bench cases (needs node_modules)
FT_OUT=$O npx jest --ci --silent --testMatch '<rootDir>/tools/finetune/export.ts'
# 2. Template rows, labels by construction (standard library only)
python3 -I tools/finetune/synth.py $O/schemas.json $O/synth.jsonl --per-template 40
# 3. Keep the bench sentences out
python3 -I tools/finetune/leak_guard.py . $O/synth.jsonl $O/clean.jsonl --eval $O/eval.json
# 4. (GPU) Reword with an open-weight teacher, then the guard again
python3 tools/finetune/teach.py $O/clean.jsonl $O/taught.jsonl --n 4 --languages es,fr,de,it
python3 -I tools/finetune/leak_guard.py . $O/taught.jsonl $O/clean.jsonl --eval $O/eval.json
# 5. The app's own prompts, arguments checked by validateCall: app-sorter, app-fill, merged
FT_OUT=$O npx jest --ci --silent --testMatch '<rootDir>/tools/finetune/render.ts'
# 6. Open datasets (one-pass format), licences in open-manifest.json
python3 -I tools/finetune/open_data.py $O --limit 4000
# 7. (GPU) Train: Kaggle 2x T4 (--fp16 --qlora) or Modal (bf16)
python3 tools/finetune/train.py --data $O/app-sorter.jsonl,$O/app-fill.jsonl --out $O/adapter \
  --base google/gemma-4-E2B-it-qat-q4_0-unquantized
modal run tools/finetune/modal_app.py --data-dir $O      # or this, on Modal
# 8. (CPU, ~30 GB RAM) Merge and convert to .litertlm
python3 tools/finetune/export_litertlm.py --adapter $O/adapter --out $O/export
# 9. Judge it: the usual benches on the converted file, 3 runs each, against today's file
bash bench/llm/run.sh decide $O/export/litertlm/model.litertlm $O/b-decide
bash bench/llm/run.sh fill   $O/export/litertlm/model.litertlm $O/b-fill
#    the one-pass format, which the app does not ask yet:
python3 tools/finetune/eval_merged.py $O/eval.json system.txt --litertlm model.litertlm --held-out
```

Training needs the packages in `requirements-train.txt`, on the training machine only.

## What is in `data/`

The rows from this folder's first run (21 Dec 2026): `synth.jsonl` (693 template rows over 25
tools), `clean.jsonl` (the 544 the guard kept), `leak-report.txt` (the 149 dropped and the
closest bench sentences), `render-stats.json`, and five rendered rows of each format
(`sample-*.jsonl`). The full rendered files repeat the 15,000-character sorter prompt on every
row, so they are rebuilt by step 5, not kept here.

## Adding a tool's templates

Add a `gen_<tool>(r)` to `synth.py` that returns `(request, args)` with the arguments the app's
fill should write for that request, and list it in `GENS`. `synth.py` checks the arguments
against the app's schema, and `render.ts` checks them with `validateCall`. Use made-up names and
places, and run the leak guard.
