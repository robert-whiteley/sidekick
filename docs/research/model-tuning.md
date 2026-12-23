# Changing the models to fit Sidekick: fine-tuning, quantising and the rest

21 Dec 2026. The owner asked whether the models should be changed to fit this app better, by
fine-tuning, quantising or anything else. The aims are better outputs, more speed, less load on
the phone, and fitting smaller phones. World knowledge matters less, because the app looks things
up. What matters is doing tasks right: picking the route, choosing the tool, filling its
arguments, and saying honestly what it can't do.

**Short answer.**

1. **Do first, with no training (days, free):** turn on constrained decoding for the sorter and
   argument passes, and bench Google's 14 Dec rebuild of the model file. Both need only an app
   change and a bench run. See "What to do, in order".
2. **Then one fine-tune (a LoRA adapter on Gemma 4 E2B), trained on the app's own sorter and
   argument prompts.** The app's code stays the same, and the existing benches judge it as they
   are. Expected gain: a third to a half of today's routing and argument misses. That is about
   87% → 91–94% on the decide bench and 88% → 92–95% on the fill bench (estimate, section 2).
   Cost: about $2–5 of GPU per run. That fits Modal's $30 free monthly credit, or costs nothing
   on Kaggle's free GPUs. The owner has to create one of those accounts.
3. **After that, the speed step: one pass instead of three for a tool request.** The tuned model
   replies `alarm {"time":"07:00","do":"set"}` at once. Today the sorter, the check and the fill
   each run in turn. This saves about 3.4 s of the roughly 7 s before a tool acts on a Pixel 5,
   and cuts the prompt the sorter keeps read in from 3,762 to 907 tokens (measured with Gemma's
   tokenizer, section 3). It needs app changes and a bench round of its own.
4. **Not worth doing:** more quantisation of the LLM (Google's file is already mixed 2/4/8-bit
   from quantisation-aware training), pruning, a smaller router model, fine-tuning the vision
   encoder, or int4 speech models now. Reasons in section 6.

The one real risk is the conversion. A fine-tuned model has to be converted to `.litertlm` again,
and Google's own file uses 2-bit layers that a public conversion of a merged model can't get
back. The tuned file may come out bigger and slower than today's (estimate: about 3 GB against
2.5 GB, and decode 10–30% slower). **Measure that on the Pixel 5 before anything ships**
(section 3).

**Evidence and its limits.** Read directly: the repo, Google's converter source
(`google-ai-edge/litert-torch` main at 53ff6bb, 19 Dec 2026), LiteRT-LM (main at ca82dbb and tag
v0.20.0), and model and dataset cards and file lists on huggingface.co. Paper abstracts were read
through Hugging Face's paper pages. `blog.google`, `developers.google.com` and `arxiv.org` are
blocked from this session. Facts that only those pages have are marked "snippet" (from
search-result text) or "not re-read". Modal and Kaggle prices come from search snippets. Nothing
was trained or converted here: this session has no GPU and 1.5 GB of free disk, which is less
than the converter's own dependencies. Numbers marked **estimate** are arithmetic, not
measurements.

## 1. What we run today

| Model                                                                                               | Use                                                    | Quantisation                                                                                                                                                                                                                                                                                                                                                                      | Size on disk               | Source                                                                                                                                                          |
| --------------------------------------------------------------------------------------------------- | ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Gemma 4 E2B (`gemma-4-E2B-it.litertlm`)                                                             | Chat, routing, arguments, vision, translation, checks  | Mixed 2/4/8-bit from quantisation-aware training (QAT). Per Google's QAT mobile checkpoint config: attention int4; MLP int4 in layers 0–14 and **int2 in layers 15–34**; main embedding and output head 2-bit; per-layer embeddings 4-bit; per-layer gate and projection int8; vision encoder int8; audio encoder mostly int2. The card says "a mixture of 2bit, 4bit and 8 bit". | 2,588 MB (pinned revision) | `litert-community/gemma-4-E2B-it-litert-lm` card; `google/gemma-4-E2B-it-qat-mobile-transformers` `config.json` (`quant_method: gemma`, `module_quant_configs`) |
| Gemma 4 E4B                                                                                         | The same, on phones with 12 GB or more                 | The same mixed QAT scheme (card)                                                                                                                                                                                                                                                                                                                                                  | 3,660 MB                   | `litert-community/gemma-4-E4B-it-litert-lm`                                                                                                                     |
| EmbeddingGemma 2 text + vision 440M                                                                 | Memory search, photo search                            | Transformer and embeddings int4 per-channel (QAT); vision encoder int8 (QAT)                                                                                                                                                                                                                                                                                                      | 388 MB                     | its card                                                                                                                                                        |
| Parakeet TDT 0.6B v2 / v3                                                                           | Speech to text (English / 25 European languages)       | int8 (sherpa-onnx export)                                                                                                                                                                                                                                                                                                                                                         | 482 / 487 MB               | `src/engine/models.ts`                                                                                                                                          |
| Language packs (interpreter speech to text): Whisper small, Parakeet ja, Dolphin, Canary 180M flash | Hearing the other person's language                    | All int8 ONNX                                                                                                                                                                                                                                                                                                                                                                     | 375 / 656 / 250 / 154 MB   | `src/engine/interpreter.ts`                                                                                                                                     |
| Translation                                                                                         | -                                                      | **No separate model**: Gemma translates (`docs/research/offline-translation.md`)                                                                                                                                                                                                                                                                                                  | -                          | -                                                                                                                                                               |
| Pocket TTS 100M                                                                                     | Sidekick's voice                                       | int8                                                                                                                                                                                                                                                                                                                                                                              | 98 MB                      | `models.ts`                                                                                                                                                     |
| Silero VAD, KWS zipformer 3.3M, CAM++ voiceprint, Smart Turn v3.2                                   | Speech detection, wake word, who is speaking, turn end | Float (the Smart Turn file is the fp32 export, chosen on purpose)                                                                                                                                                                                                                                                                                                                 | 2 / 18 / 30 / 32 MB        | `models.ts`                                                                                                                                                     |
| TinyCLIP 39M, PP-OCRv6 small, U²-Netp, MI-GAN, Real-ESRGAN, SDXS-512                                | Live frames, reading text, photo edits, pictures       | TinyCLIP int8; SDXS Q8_0; the rest float                                                                                                                                                                                                                                                                                                                                          | 4–683 MB                   | `models.ts`                                                                                                                                                     |

Notes:

- The table maps Google's QAT checkpoint config onto the `.litertlm` file. The card says the file
  uses that mixed scheme, but the per-tensor layout inside the 2.5 GB file was not read here, so
  that mapping is an inference. `litert-lm-builder` can print it on a machine with the disk space.
- **Google rebuilt the file on 14 Dec 2026** (commit `ee5aff3c` on the model repo): shared-weight
  deduplication ("saving 96 MiB on E2B"), the latest chat template, a GPU quality fix,
  `supports_function_calling: true` in the metadata, and a 12-token streaming audio encoder. The
  app pins the earlier revision (`0cf3bf1b`, `models.ts`). This is a free check (section 5).
- The app already reads the fixed prompts in once and clones them (sorter, chat, fill, reply
  check; `docs/BENCH.md`, latency). It has tried and rejected speculative decoding, 70 image
  tokens, thread counts and the GPU on the Pixel 5 (ADR 0006).

## 2. Fine-tuning the LLM for Sidekick's tasks

### What the model is asked today, and how well it does

A typed request that needs a tool goes through up to four model passes in series on one CPU
engine:

1. the reply check (only after an exchange in the last 10 minutes);
2. the sorter (one word out of 88 tools and 7 words);
3. the check on the sorter's pick (A, B or C: asked for, not asked for, or can't be done);
4. the argument fill (a JSON object).

Bench scores on main (`docs/BENCH.md`, 14 Dec 2026, one run each):

| Bench               | Score                               | Share  |
| ------------------- | ----------------------------------- | ------ |
| decide (sorter)     | 250–256 / 289 (held out 47–49 / 56) | 87–89% |
| fill (arguments)    | 505–509 / 577 after the retry       | 88%    |
| expect (end to end) | 145–151 / 177                       | 82–85% |
| agent first step    | 44 / 56 (E4B: 51 / 56)              | 79%    |

The same prompt scored 241 and 245 on two decide runs. So **one run can't show a gain under
about 2%**. Every comparison below needs 3 runs a side.

### Published results to compare with

| Work                                                         | Model                    | What changed                                                                                      | Result                                                                                                   | Read where                                 |
| ------------------------------------------------------------ | ------------------------ | ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| TinyAgent (Berkeley, 2024)                                   | TinyLlama 1.1B, 7B       | Fine-tuned on 40k Mac-assistant function-calling plans, plus tool retrieval to shorten the prompt | Success 12.71% (base 1.1B) → **80.06%**; 7B **84.95%**; GPT-4-Turbo 79.08%                               | `squeeze-ai-lab/TinyAgent-dataset` card    |
| Octopus v2 (2024)                                            | Gemma 2B                 | Fine-tuned on a fixed set of Android functions, with one token per function                       | Beats GPT-4 in accuracy and latency; **context cut by 95%**; **35x faster** than Llama-7B with retrieval | abstract, arXiv 2404.01744 (via HF papers) |
| APIGen / xLAM (Salesforce, 2024)                             | 1B and 7B                | Trained on 60k verified function-calling rows                                                     | 7B state of the art on BFCL; 1B above GPT-3.5-Turbo                                                      | abstract, arXiv 2406.18518                 |
| Hammer (2024)                                                | 0.5–7B                   | Function masking plus "no tool fits" rows                                                         | Robust across benchmarks; the no-tool rows are what matter for honest limits                             | abstract, arXiv 2410.04587                 |
| FunctionGemma (Google, Dec 2025)                             | Gemma 3 270M             | Fine-tuned on Mobile Actions                                                                      | Reported 58% → 85% on Mobile Actions (**not re-read**: blog blocked)                                     | memory of Google's announcement            |
| Sidekick's own (`docs/BENCH.md`, 9 Dec)                      | FunctionGemma 270M as is | Function calls, 12 tools offered                                                                  | 27–30 / 56 first steps against E2B's 44 / 56; costs the chat 55–67% when resident beside it              | this repo                                  |
| `litert-community/gemma-4-E2B-it-nepali-lora` (Google, 2026) | Gemma 4 E2B              | LoRA rank 16, 468 rows, 3 epochs: a system prompt trained into the weights                        | Nepali share 0.000 → 0.814 with **no** system prompt; converted to `.litertlm` in Google's own tutorial  | its card                                   |

What carries over: small models gain most when the task is narrow and fixed, which is
Sidekick's case: one app, 88 tools, its own reply shapes. The big published jumps (TinyAgent 12%
→ 80%) start from bases that could barely do the task. Gemma 4 E2B already does 87–88% with
careful prompts, so the room is the last 12%.

### Expected gain (estimate)

- **Accuracy, app-format tune (step 2):** fine-tuning on in-domain data usually removes a third
  to a half of the errors a prompted model makes on the same task (the papers above, scaled down
  because the base is already good). That gives decide 87% → **91–94%** and fill 88% →
  **92–95%** on the tuning cases. The **held-out** cases, written differently from anything
  trained on, are the honest number. Expect less there: +2–4 points. If the held-out gain is
  under 2 points across 3 runs, it is not worth shipping.
- **Speed, app-format tune:** none. The prompts and passes are the same.
- **Speed, one-pass format (step 3):** worked out from the prompts the app builds (tokens counted
  with Gemma's tokenizer) and the Pixel 5's measured 58 tokens/s read and about 7 tokens/s write
  (`docs/BENCH.md`, latency):

  | Stage, tool request, Pixel 5                       | Today                   | One pass                |
  | -------------------------------------------------- | ----------------------- | ----------------------- |
  | sorter: request plus recent things, 3–6 tokens out | about 1.5 s (0.8–2.9 s) | about 1.5 s (same read) |
  | check on the pick (A/B/C)                          | about 1.2–1.6 s         | gone (trained in)       |
  | fill: reads 124 tokens (median), writes 11         | 2.1 s + 1.6 s ≈ 3.7 s   | gone                    |
  | writing the call                                   | -                       | 13 tokens ≈ 1.9 s       |
  | **before the tool acts**                           | **about 6.6 s**         | **about 3.4 s**         |

  So about 3 s saved per tool request, roughly half (**estimate**). The reply check (2.3 s after a
  recent exchange) could be folded in too, with the earlier exchange in the prompt: about 5 s
  saved then. Plain questions keep their one sorter word, so their speed is unchanged.

- **Load on the phone:** the kept sorter prompt drops from 3,762 to 907 tokens. A cold start that
  must read it falls from about 65 s to about 16 s at 58 tokens/s. The kept KV state shrinks by
  about 65 MB (22–24 MB per 1,000 tokens, `kv-cache-and-continuous-context.md`). The model file
  is unchanged in size if the conversion keeps today's scheme (section 3).
- **Smaller phones:** no change. E2B is already the smallest Gemma 4 with vision and audio. A
  tune doesn't shrink it.

### The main risk: one model does everything

Sidekick runs one model for chat, photos, speech and routing (ADR 9). A tune merged into it
changes the chat too. The guards:

- Train only the replies of the sorter and fill prompts. Add **replay rows**: the base model's own
  chat answers to human-written prompts (`OpenAssistant/oasst1`, Apache-2.0), so the chat is
  trained to stay as it is. This is the method of Google's Nepali LoRA, which trained on the base
  model's own outputs.
- Gate on the chat benches as well as routing: context, expect, lookup, lang and vision must not
  drop by more than 1 point over 3 runs.
- Better still, if it works: **LiteRT-LM applies a LoRA per conversation.** `LoraConfig(loraPath)`
  is in `ConversationConfig` and `SessionConfig` of the Kotlin API at v0.20.0, the version the
  app ships, and the C++ runtime has `LoraManager`. Then the sorter and fill conversations would
  use the adapter, and the chat would not. The download for existing users would be the adapter,
  about 20–40 MB (estimate, rank 16 on 35 layers), instead of a new 2.5 GB file. Unverified: the
  model file needs LoRA input tensors. The new `export_hf` converter has no LoRA option. The old
  Generative API converter has `lora_ranks`, but it may not support Gemma 4. Google's file
  probably has no LoRA inputs. **A Kaggle test can answer this**: export the base with LoRA
  inputs, load an adapter, compare.

## 3. The conversion path: can a tuned Gemma 4 E2B become a `.litertlm`?

**Yes, by Google's documented route. The cost is the size and speed of the result, unmeasured.**

- **Converter:** `litert-torch` (formerly ai-edge-torch). Its `export_hf` has a Gemma 4 extension
  (`model_ext/gemma4/`: text, vision and audio encoders, vision budgets 70–1120) and writes
  `.litertlm` directly. Search snippets of Google's Gemma 4 LiteRT-LM page describe "Deploy from
  Safetensors" for "custom safetensors (for example, after fine-tuning)". The command is
  `litert-torch export_hf` with `--externalize_embedder`, plus a LoRA notebook ("snippet").
- **Proof it works:** Google's own `litert-community/gemma-4-E2B-it-nepali-lora` and
  `Gemma4_E2B_Nepali_demo` (a "fused LoRA" HF checkpoint and its `.litertlm`) are a LoRA on Gemma
  4 E2B, converted, as the tutorial for exactly this.
- **Quantisation choices for the converted file:**
  1. **Merge into bf16 and quantise after training:** `--quantization_recipe` with
     `gemma4_mixed48_b32_octav` (4-bit blockwise-32 weights, 8-bit per-layer projections;
     `core/quantization.py`). The converter's notes say channelwise int4 "can severely degrade
     small LLMs" and steer to blockwise. Today's file has int2 MLPs in 20 of 35 layers, so this
     file would be bigger: about 2.9–3.1 GB against 2.5 GB (**estimate**: 1.85B decoder weights at
     about 4.5 bits, plus 2.75B embedding parameters at 4 bits). Decode on the CPU is bound by
     memory bandwidth, so it would also be slower: **10–30% (estimate)**. Quality may even be
     slightly better (fewer 2-bit weights).
  2. **Train on Google's QAT weights** (`google/gemma-4-E2B-it-qat-q4_0-unquantized`, half
     precision "for custom downstream compilation"), then option 1. This is likely closer to the
     tuned quality after 4-bit, but the same size.
  3. **Keep Google's exact mobile scheme:** `google/gemma-4-E2B-it-qat-mobile-transformers`
     stores the packed int2/4/8 weights with their config, and the converter reads that format
     (`export_hf/core/quantization_layer/gemma_quant.py`: `quant_method: gemma`). A LoRA trained
     on top of those frozen weights, then **folded back by re-quantising with the same scales**,
     keeps today's size and speed. The cost is that part of the adapter's effect is lost in the
     2-bit layers. Applying the LoRA at runtime (section 2) avoids that loss.
- **Tried here: not possible.** `litert-torch` needs torch, jax and torchao (over 2 GB). This
  session had 1.5 GB free and no GPU. A dry run of the command is `export_litertlm.py --dry-run`.
- **Who can run it:** a Kaggle CPU notebook (free; about 30 GB of RAM) or a Modal CPU job (about
  $0.30). No GPU is needed to convert.
- **Hosting:** a converted file is 2.5–3 GB. That is over GitHub's 2 GiB limit per release asset,
  so it goes on Hugging Face (the app already downloads from there, pinned by SHA-256). That
  needs the owner's Hugging Face account. A runtime LoRA adapter (20–40 MB) would fit a GitHub
  release.

## 4. Training data that is free and commercially usable

Licences read from the Hugging Face API's `license:` tag and each card, 21 Dec 2026. "Used"
means `open_data.py` loads it by default.

| Dataset                                   | Licence      | Rows     | Used   | Why, and provenance                                                                                                                     |
| ----------------------------------------- | ------------ | -------- | ------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| `google/mobile-actions`                   | CC BY 4.0    | 25.7 MB  | yes    | Google's FunctionGemma data: Android actions (calendar, email, torch, contacts, maps). Closest to Sidekick. Parser tested on real rows. |
| `nvidia/When2Call`                        | CC BY 4.0    | 15,000   | yes    | "Ready for commercial use". When to call, ask back, or say it can't: the honest-limits part. Parser tested on real rows.                |
| `Salesforce/xlam-function-calling-60k`    | CC BY 4.0    | 60,000   | yes    | Verified by execution (APIGen). **Gated**: accept on the site, then a Hugging Face token.                                               |
| `MadeAgents/xlam-irrelevance-7.5k`        | CC BY 4.0    | 7,500    | yes    | xLAM rows with the right tool removed: teaches "no tool fits".                                                                          |
| `Team-ACE/ToolACE`                        | Apache-2.0   | ~11,000  | no     | Licence fine, but the card doesn't say which models wrote the dialogs. Check the paper first.                                           |
| `glaiveai/glaive-function-calling-v2`     | Apache-2.0   | ~113,000 | no     | Licence fine; the card says nothing of how it was made.                                                                                 |
| `NousResearch/hermes-function-calling-v1` | Apache-2.0   | ~12,000  | no     | Synthetic, generator not named; includes a Glaive subset.                                                                               |
| `squeeze-ai-lab/TinyAgent-dataset`        | MIT          | 40,000   | no     | Card: made with GPT-3.5-Turbo and GPT-4-Turbo. OpenAI's terms restrict training on outputs.                                             |
| `OpenAssistant/oasst1`                    | Apache-2.0   | ~85,000  | replay | Human-written prompts for the replay rows that keep chat quality (section 2).                                                           |
| `HuggingFaceH4/no_robots`                 | CC BY-NC 4.0 | -        | no     | Non-commercial.                                                                                                                         |
| `Salesforce/APIGen-MT-5k`                 | CC BY-NC 4.0 | -        | no     | Non-commercial.                                                                                                                         |

CC BY 4.0 needs attribution. A model trained on those rows ships with a line in
`THIRD_PARTY_NOTICES.md` naming each dataset (`open_data.py` writes the lines into
`open-manifest.json`).

**Open data is not the main course.** Its tools are not Sidekick's tools. It teaches the general
skill of reading a tool list, filling arguments and declining, and it suits the one-pass format,
whose system prompt carries a tool list. The app-format tune needs Sidekick's own rows. Plan
about 20% open data and 80% Sidekick's own.

### Sidekick's own data: generated from the app's tool schemas

The pipeline in `tools/finetune/` is built and was run here up to the training rows:

1. `export.ts` (jest, like the benches) writes `schemas.json` from the app's code: the 89 tools
   (88 offered to the sorter) with argument types, allowed values and which are required, the
   kept sorter prompt word for word, and each tool's fill prompt. It also writes `eval.json`, the
   527 routing cases of the benches with their labels and held-out flag. Nothing is copied by
   hand, so the data follows the app.
2. `synth.py` builds requests from templates, with the label and arguments filled from the same
   slots, so **every label is right by construction and no model decides it**. It also writes
   "can't do" rows (`{"none":true}`) and "can you" rows (`{"help":true}`). It checks each template
   against the app's schema and skips a template whose tool or argument no longer exists.
   **Here:** 693 rows over 25 tools (590 fill, 90 route, 9 can't, 4 can-you).
3. `leak_guard.py` drops any row that matches a bench sentence or nearly does: 3,042 sentences
   from `bench/answers`, `bench/llm`, `bench/h2h`, `bench/research` and `eval.json`, normalised,
   or word-set Jaccard ≥ 0.6. **Here it dropped 149 of the 693 (21%)**. My own templates had
   re-created bench sentences such as "Why is the sky blue?" and "What's on my calendar today?".
   The guard is not optional. **It never reads `blind/`.** The blind cases are kept unseen
   because nothing in this pipeline reads them; the guard refuses a path under `blind/`.
4. `teach.py` rewords each kept request 4 ways (casual, spoken, short, a typo, sometimes another
   language) with an **open-weight teacher: Gemma 4 E4B or 26B-A4B (Apache-2.0, ungated)**. It
   never uses Claude or OpenAI outputs, whose terms restrict this. The teacher only rewords. A
   rewording is kept only if every argument value in the original still appears word for word.
   Then the leak guard runs again.
5. `render.ts` (jest) turns the rows into prompts built by the app's own `sorterSystem`,
   `decidePrompt` and `fillAsk`. It checks every argument object with the app's `validateCall`
   (**here: 0 refused**) and writes three formats: `app-sorter`, `app-fill` and `merged`.
   **Here:** 531 sorter, 475 fill and 531 one-pass rows.

To reach a useful size: templates for all 88 tools (25 now) × 40 slot fillings × 4 rewordings ≈
14,000 Sidekick rows, plus about 4,000 open rows and about 2,000 replay rows. That is about
20,000 rows.

## 5. Cost, free compute and accounts

Training compute (**estimate**: 4 × 2.3B active parameters × tokens; utilisation 25–35%):

| Run                                                                                 | Tokens (2 epochs) | A100 40 GB  | L4             | 2× T4 (Kaggle)   |
| ----------------------------------------------------------------------------------- | ----------------- | ----------- | -------------- | ---------------- |
| App format: 10k sorter rows (each carries the 3,762-token sorter prompt) + 10k fill | ~80 M             | ~1.9 h, ~$4 | ~5.5 h, ~$4.40 | ~7 h, free       |
| App format, 5k sorter rows                                                          | ~42 M             | ~1 h, ~$2   | ~2.8 h, ~$2.30 | ~3.5 h, free     |
| One-pass format, 20k rows of ~930 tokens                                            | ~37 M             | ~0.9 h, ~$2 | ~2.5 h, ~$2    | ~3 h, free       |
| Teacher rewording, ~60k short generations (E4B)                                     | -                 | -           | ~1 h, ~$0.80   | ~2 h, free       |
| Conversion to `.litertlm` (CPU, ~30 GB RAM)                                         | -                 | -           | CPU ~$0.30     | Kaggle CPU, free |

- **Modal** (prices from search snippets of modal.com/pricing, late 2026): Starter plan $0 a
  month with **$30 of free compute a month**. L4 about $0.80 an hour, A10 $1.10, A100 40 GB $2.10,
  A100 80 GB $2.50, H100 $3.95. So **one full experiment (data, train, convert) is about $3–7, and
  the free credit covers 4–8 of them a month**. `modal_app.py` runs on an A100 and caps a run at 3 GPU hours
  (at most about $6.30). Modal's GPUs have bf16, the clean case for Gemma.
- **Kaggle** (search snippets; Kaggle's docs give no fixed number): about **30 GPU hours a week,
  free**, 12-hour sessions, a P100 or 2× T4. It needs a **phone-verified account**, and no card.
  T4 and P100 have no bf16: train in fp16 (`train.py --fp16 --qlora`). Gemma has overflowed in
  fp16 before; if the loss goes to NaN, use Modal.
- **Colab free:** a T4 with no promised hours; fine for a smoke test, not for a 4–7 hour run.
- **Our own GitHub runners** (already used for the model benches): CPU only; fine for the benches
  on a converted file, too slow to train.

**What only the owner can do:**

1. Create **one** GPU account: Kaggle (free, phone verification) or Modal (sign-in; $30 a month
   free; check at sign-up whether it asks for a card). Kaggle costs nothing; Modal is faster and
   simpler. Either is enough.
2. A **Hugging Face account**, to accept the xLAM terms (gated), to host a tuned file over
   2 GiB, and to avoid the anonymous rate limit (this session hit it).
3. Decide on shipping, if a tune passes: a new 2.5–3 GB download for existing users (or about
   30 MB if the runtime LoRA works), the CC BY attribution lines, and the size and speed found on
   the Pixel 5.
4. Pixel 5 time for the speed check of a converted file (`bench/models`).

## 6. Quantisation and the other options

| Option                                                                                                                       | Expected gain                                                                                                                         | Risk / cost                                                                                                     | Verdict                                                     |
| ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| **Constrained decoding** (LLGuidance; `enableResponseFormat` + `ResponseFormat` regex or JSON, in v0.20.0 Kotlin and Python) | No unparseable sorter words or fill JSON; less repair code (`closeTruncated`, `escapeInnerQuotes`); +0.5–2 points fill (**estimate**) | Small per-token cost on the CPU; a grammar that is too strict can force a wrong word. Bench it.                 | **Do first.** Free, no training.                            |
| **Google's 14 Dec rebuild of the E2B file**                                                                                  | 96 MiB less; newer chat template; function-calling metadata; GPU quality fix                                                          | Template change can move scores; a re-download for existing users                                               | **Do first:** bench it, decide.                             |
| LoRA, app format (section 2)                                                                                                 | +3–6 points routing and arguments; held out +2–4                                                                                      | Conversion size and speed; chat drift (replay rows, chat benches)                                               | **Do second.**                                              |
| One pass instead of three (section 2)                                                                                        | About 3 s saved per tool request; kept prompt 3,762 → 907 tokens                                                                      | App changes; the check pass's job (A/B/C) must be learnt; new bench round                                       | **Third**, after the second step proves out.                |
| Runtime LoRA per conversation                                                                                                | Chat untouched; 20–40 MB adapter instead of a 2.5 GB file                                                                             | Needs a model file with LoRA inputs; not shown to work for Gemma 4 with the new converter                       | Test on Kaggle with the second step.                        |
| int4 or int8 everywhere for the LLM                                                                                          | Slightly better quality than 2-bit layers                                                                                             | Bigger and slower: int8 E2B is about 5 GB                                                                       | No.                                                         |
| Lower than today (more int2)                                                                                                 | Smaller                                                                                                                               | Google's QAT already chose where 2-bit is safe; more needs QAT, which is Google's pipeline                      | No.                                                         |
| Quantised KV cache                                                                                                           | Less memory for long chats                                                                                                            | Not a setting in the Kotlin API; the file decides (`kv-cache` research)                                         | Not available.                                              |
| Prefix / KV caching of fixed prompts                                                                                         | -                                                                                                                                     | Already done: cloned, kept on disk (133 ms against 36 s)                                                        | Done.                                                       |
| Speculative decoding (MTP drafter; Google added a GPU MTP E2B file on 17 Dec)                                                | Up to 2x decode on GPUs (card)                                                                                                        | Tried on the Pixel 5: no gain on the CPU, photo questions fail on 0.20.0 (ADR 0006)                             | Revisit on phones with a good GPU, with 0.21.               |
| Fewer image tokens (70)                                                                                                      | Photo first word 18 → 12.5 s                                                                                                          | Tried: reads sign text worse (ADR 0006). The closer-look pass already zooms when needed                         | No.                                                         |
| Fine-tune the vision encoder                                                                                                 | Small, if any                                                                                                                         | No commercial-safe labelled data for Sidekick's photo tasks; risk to the shared encoder                         | No.                                                         |
| Smaller router model (FunctionGemma 270M, Qwen3 0.6B)                                                                        | Fast routing                                                                                                                          | Measured: 27–30 / 56 against 44 / 56; a second model costs the chat 55–67% (BENCH.md, 9 Dec)                    | No (measured).                                              |
| Pruning or layer dropping                                                                                                    | Smaller and faster                                                                                                                    | Needs heavy retraining (Minitron-style) and breaks Google's QAT; no tool emits a pruned `.litertlm` for Gemma 4 | No.                                                         |
| Speech and language packs to int4 (ONNX MatMulNBits)                                                                         | Parakeet 482 → about 300 MB; Whisper small 375 → about 230 MB (**estimate**)                                                          | Word error not measured; CJK and accents suffer first; sherpa-onnx support to check                             | Later, only if storage complaints come in; bench WER first. |
| Smart Turn int8 export                                                                                                       | 32 → about 8 MB                                                                                                                       | The fp32 file was chosen on purpose (`models.ts`)                                                               | Only with a turn-end bench.                                 |

## What to do, in order

1. **Now, no training (an app change and benches; no owner account):** constrained decoding on the
   sorter (a regex of its words) and the fill (each tool's JSON schema). Bench the 14 Dec model
   revision. Ship whichever passes, 3 runs a side.
2. **Fine-tune, app format** (after the owner makes a Kaggle or Modal account): extend `synth.py`
   to all 88 tools, reword with `teach.py`, train with `train.py` (on Google's QAT unquantised
   weights), convert with `export_litertlm.py`, and run decide, fill, expect, context and lookup
   3 times on the file against today's. In the same Kaggle session, test whether a runtime LoRA
   can be loaded. **Gate:** held-out decide and fill +2 points or more; chat benches within 1
   point; decode on the Pixel 5 no more than 10% slower. Expected cost: $0 on Kaggle, or about
   $5–15 of the $30 free Modal credit for 2–3 tries.
3. **Then the one-pass format**, if step 2's gate passes. This is the speed win: about 3 s per tool
   request. It needs new app code (`decide.ts`, `tools.ts`) behind a setting, and a bench round.

## Tools added (`tools/finetune/`)

| File                       | What it does                                                                                      | Run here                        |
| -------------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------- |
| `export.ts`                | Tool schemas, the app's prompts and the bench cases out of the app's code                         | yes                             |
| `synth.py`                 | Template rows, labels by construction, checked against the schema                                 | yes: 693 rows                   |
| `leak_guard.py`            | Drops bench sentences and near copies; refuses `blind/`                                           | yes: 149 dropped                |
| `render.ts`                | The app's own prompts; arguments checked by `validateCall`; three formats                         | yes: 531 / 475 / 531, 0 refused |
| `open_data.py`             | Open datasets with licences recorded; CC BY attribution lines                                     | parsers tested on real rows     |
| `teach.py`                 | Rewording with an open-weight Gemma 4 teacher; values must survive                                | no (GPU)                        |
| `train.py`, `modal_app.py` | LoRA (rank 16, text decoder only) for Kaggle or Modal                                             | no (GPU)                        |
| `export_litertlm.py`       | Merge with the vision and audio encoders kept; convert                                            | no (disk)                       |
| `eval_merged.py`           | Scores the one-pass format on the bench cases; the app format uses `bench/llm/run.sh` on the file | no (model)                      |

The data from this run is in `tools/finetune/data/` (rows, leak report, stats, five rendered rows
of each format). See `tools/finetune/README.md` for how to run each step.

## Run 2 (22 Dec 2026): the first tuned file benched

**What was trained.** A LoRA (rank 16, 205 linear layers of the text decoder) on the QAT mobile
checkpoint `google/gemma-4-E2B-it-qat-mobile-transformers`, with the quantiser in the forward
pass (`qat_lora.py`). 9,786 made-up rows: 2,643 sorter and 7,143 argument rows, rendered from the
prompts of the branch as it was on 21 Dec. 7.25 h on Kaggle's 2× T4.

**What we found on the way.**

- The decoder weights in the app's `.litertlm` are, bit for bit, the QAT checkpoint's packed
  integers (int4 and int2 with the sign bit flipped, int8 as they are) with the same per-channel
  scales. Checked on ten tensors of every kind.
- So a tuned file is made by **patching the app's own file in place** (`patch_litertlm.py`): the
  adapter is added to each layer's integers, rounded and clamped, and written over the old bytes.
  Same graph, same scales, same size, same speed; a layer with no match stops the patch.
- The public converter (litert-torch `export_hf`, 0.11.1 and the nightly) cannot convert this
  checkpoint: its "gemma" quantisation is not registered there. Patching replaces step 8 of the
  README.
- Kaggle kernels run with no internet: `kaggle_kernel.py` packs the rows and the trainer into
  one script, attaches the checkpoint as a Kaggle model, and fetches the adapter afterwards.

**Stock against tuned**, both on main at `3630c9cc`, same day, one run each, local CPU:

| Bench                        | Stock           | Tuned (run 2)   |
| ---------------------------- | --------------- | --------------- |
| decide                       | 261/297         | **272/297**     |
| decide, held out             | 48/59           | **54/59**       |
| fill (after the retry)       | 537/601         | **546/601**     |
| fill, first try              | 540             | **585**         |
| sheet                        | 18/20           | 18/20           |
| multi                        | **46/53**       | 37/53           |
| expect                       | **152/183**     | 134/183         |
| expect, held out             | **27/31**       | 21/31           |
| expect-route                 | **210/230**     | 197/230         |
| care words                   | **53/56**       | 52/56           |
| chat (expectations)          | **18/18**       | 17/18           |
| neutral: a week of plans     | **9/9**         | 0/9             |
| premise: false premise found | **14/15**       | 8/15            |
| file size                    | 2,588,147,712 B | 2,588,147,712 B |
| sorter pass, median (CPU)    | 0.39 s          | 0.38 s          |

**Verdict: not shippable.** The two passes it was trained on got better; every pass it was not
trained on got worse. Two causes, both in the data:

1. Nothing in the rows kept the other passes in place (the split of a request that asks several
   things, a plan read from a list, the premise check, answers in words).
2. Sorter rows for tools the app offers only in a state (`draft`, `edit_photo`, `lens_search`,
   `receipt_rows`, `mailbox`, `name_voice`, `smart_home`) were rendered without that state, so
   the sorter learned words its kept prompt does not offer; and no row had a photo, a file or
   any other state in its request line.

**For run 3** (`tools/finetune/build_data.sh`, one command, rerun after the prompts change): rows
from main's prompts; state tools rendered in their state; one plain request in eight in an
unrelated state (camera on, screen readable, heard by name or in the reply window); and replay
rows, where the app's own code runs on made-up scenarios and the stock model's reply is the
target for every pass, with the crisis and deceit passes kept as stock replies only.

**GPU hours.** About 18 of Kaggle's 30 this week: 10.3 lost to a trainer hang (each GPU process
timed the stop itself; fixed), 7.25 for run 2, 0.4 for smoke runs. About 12 left. The quota
resets weekly; the day is not confirmed.

**Quota, as far as it can be checked.** Kaggle's API (`www.kaggle.com/api/v1`) has no call that
returns the hours left; the number is only on the account's settings page, which this pipeline
cannot open. The 12 hours left is this page's own sum of session times. Kaggle's notebook
documentation says the GPU quota resets weekly, at midnight UTC between Friday and Saturday; that
is from memory of the docs and not re-read here. So run 3 must start by Thursday 24 Dec to be sure
of using this week's hours.

## Run 3: the plan and the token budget

Run 2 trained at about 690 tokens a second on two T4s (18 M tokens in 7.25 h). With about 12 hours
left, one run capped at 7 hours leaves 5 as a margin for one restart: the trainer now saves the
adapter at every validation, but Kaggle keeps no output from a session that dies, so a restart
starts again and can only be shorter. Seven hours less the model load and validations is about
6.4 hours of steps, so **one epoch of 16 M tokens**.

The full build is 20.3 M tokens (sorter 10.5 M, arguments 2.0 M, replay 7.8 M). To reach 16 M,
in this order:

1. take out the replay rows that are the sorter on a plain request (about 2.5 M): the sorter file
   has the same kind with a known answer;
2. halve the argument rows (about 1 M): they are short, run 2 already gained most there on the
   first try (540 to 585 of 601), and sorting is what the tune should gain;
3. only then thin the sorter rows, evenly, to about 14 a tool from 18.

Every row on a request that asks several things, on a state of the app, on care and crisis, and on
every other pass is kept. The command is
`BUDGET_TOKENS=16000000 MIN_PER_TOOL=14 bash tools/finetune/build_data.sh OUT STOCK.litertlm`. The rows are rendered only after the prompt changes waiting to
merge are on main, or on Thursday if they are not, and that is said in the report.

The bar for run 3: better than or equal to stock on every bench on the same commit, and no worse on
any single care or crisis case.

**Weak-area rows (added 22 Dec).** 730 more sorter rows where the stock model is weakest end to
end: one app's or all notifications snoozed, a catch-up on what was missed, a setting set to a
value, a setting described rather than named, who is calling, free time in the calendar, switches,
and two requests in one message; with the neighbours they are mistaken for (the alarm's snooze,
a reminder or a routine "in two hours", a calendar delete, captions, where the car is, smart
home), each labelled from main's sorter prompt. Nine languages (en, de, es, fr, it, pt, nl, pl,
ja), each from its own sentence patterns with slots. They are exempt from thinning, so with them
the 16 M budget leaves 7 sorter rows a tool, not 14: raise the budget or lower `WEAK` to trade.
