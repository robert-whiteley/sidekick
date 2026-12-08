# Keeping the model's memory (KV cache) for ever, and one chat for a whole life

Research and decision, 7 Dec 2026. Owner's question: the model is local, so can and should we store
the KV cache indefinitely, and what else is like it? The chat is one continuous chat and should hold
as much of a life as possible.

**In short**

- **LiteRT-LM 0.20.0 (the version pinned here) cannot save its KV cache to disk, or load one.**
  It can copy it in memory (`Conversation.clone()`, C++ `SaveContext`/`RestoreContext`), and the
  app already uses that. The state object's `Serialize()` and `Load()` return "Not implemented".
  So the answer to "store it indefinitely" is no, on this runtime, and the limit is written down
  here and in the ledger.
- Everything the runtime does support was already in the app before this work: system prompt read
  in once and cloned for each question (sorter, reply pass, chat), the live chat kept across turns,
  the chat's saved turns read back in at start-up in the background, and a measured backend choice.
  This work adds what was missing: the runtime's own token count for the chat budget, and a second
  summary tier so the chat can hold a long life, not one 120-word blob.
- A persisted KV file would cost about 22-24 MB per 1,000 tokens on the phone's CPU backend (below),
  so a full 4,096-token window is about 100 MB of flash, and 32k tokens about 0.8 GB. It would be
  affordable in space. It is not available in the runtime.
- Nothing here was measured on a phone or emulator: this cloud session has no emulator (no
  `/dev/kvm`), no adb and no model file. The numbers below are from the repo's earlier phone and
  laptop runs (cited), not new ones. The before/after time to first word needs the Pixel (retest file).

## 1. What LiteRT-LM 0.20.0 supports (read in the source, tag `v0.20.0`)

Source: <https://github.com/google-ai-edge/LiteRT-LM/tree/v0.20.0>, read at that tag.

| Feature                                                    | Supported?                                                                                                                                     | Evidence (file in the tag)                                                                                                                                                                                                                                                                                         |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Session or conversation copy (shares history and KV state) | Yes, in memory                                                                                                                                 | `runtime/engine/engine.h` `Clone()`/`CloneAsync()` ("cloned session has all the settings and context"); Kotlin `Conversation.clone()` ("sharing the current history, KV cache state")                                                                                                                              |
| Prefix reuse across questions                              | By cloning a conversation that already read the prompt (`prefillPrefaceOnInit`)                                                                | `Config.kt` `prefillPrefaceOnInit`; the app's `LlmEngine.baseFor`                                                                                                                                                                                                                                                  |
| Checkpoint and rewind inside one session                   | Yes in C++ (`SaveCheckpoint`, `RewindToCheckpoint`, `RewindToStep`, `SaveContext`, `RestoreContext`); not exposed by the Kotlin or Swift API   | `engine.h` lines 320-352; no hit for these names in `kotlin/java/.../*.kt` or `jni/litertlm.cc`                                                                                                                                                                                                                    |
| Saving the KV cache to disk                                | **No**                                                                                                                                         | `runtime/executor/litert/state.h`: `Serialize()` and `Load()` return `UnimplementedError("Not implemented")`; `ProcessedContext` (`llm_executor_io_types.h`) holds an in-memory state; `SaveContext` is `CloneLocalOrRecurrentState()` in `llm_litert_compiled_model_executor.cc`; saved contexts are "single-use" |
| `cacheDir`                                                 | Caches compiled programs and weights (start-up speed), not conversation state                                                                  | `Config.kt` `cacheDir`; `docs/decisions/0010-litert-lm-0.20.md` (first load builds it, ~10 s, later ~3 s)                                                                                                                                                                                                          |
| Real token count of a conversation                         | Yes                                                                                                                                            | Kotlin and Swift `Conversation.getTokenCount()`: "the number of tokens in the conversation KV Cache (prefill + decode)"                                                                                                                                                                                            |
| Context length                                             | `EngineConfig.maxNumTokens` (the KV size); the app uses the default, 4,096                                                                     | `Config.kt`; ADR 10                                                                                                                                                                                                                                                                                                |
| Speculative decoding (multi-token prediction)              | Yes (`SpeculativeDecodingConfig`)                                                                                                              | Fails with photos on 0.20.0 (`INVALID_ARGUMENT: Visual token budget`, docs/BENCH.md; ADR 0006), no gain on text, so off                                                                                                                                                                                            |
| Separate backend for prefill and decode                    | **No**: one backend for the model, a separate `visionBackend`, and a sampler backend setting                                                   | `llm_executor_settings.h` (`sampler_backend`), `EngineConfig`                                                                                                                                                                                                                                                      |
| Quantised KV                                               | Not a setting in the Kotlin API. The runtime picks the KV type from the model file (`activation_data_type` and the executor's KV-cache layout) | no `kvCacheType` in `Config.kt`                                                                                                                                                                                                                                                                                    |

Context per Gemma 4 variant on the phone: the model file's own limit is far above what the app uses
(Google lists long contexts for Gemma 4); the app runs the default 4,096 tokens because the KV cache
and the decode speed both cost more as it grows (ADR 10 table below). I could not fetch Google's
model card from this session (the host is outside the allowed network), so the model's maximum is
not restated here.

## 2. What the others do

Read for this note: llama.cpp's server README (fetched 7 Dec 2026). MLC, MediaPipe, StreamingLLM
and MemGPT are described from the papers and docs as I know them; not re-fetched here (hosts outside
the session's network), so check before quoting.

- **llama.cpp** (<https://github.com/ggml-org/llama.cpp/blob/master/tools/server/README.md>):
  `cache_prompt` reuses the KV of the longest matching prefix of the previous request (default on);
  `--cache-reuse N` also reuses chunks by KV shifting; `--slot-save-path` with
  `POST /slots/{id}?action=save|restore&filename=...` writes a slot's KV cache to a file and reads
  it back; `-ctk/-ctv` store the K and V cache as q8_0, q4_0 and so on. This is the feature the
  owner has in mind, and LiteRT-LM has no equivalent. llama.cpp is not an option here: it
  accelerates only on Adreno and Metal, not Tensor (docs/decisions/0004), and moving the model would
  change every bench number.
- **MLC LLM**: has a prefix cache for the paged KV cache in its serving engine (reuse by shared
  prefix across requests, in memory); I know of no on-disk KV file.
- **MediaPipe LLM Inference API**: Google's earlier on-device API; it takes `maxTokens` and has no
  documented saved-KV feature. Google now points new work at LiteRT-LM, which is what we use.
- **Nothing on a phone persists KV to disk as a product feature** that I could find; the
  desktop and server runtimes (llama.cpp slots, vLLM prefix caching, Anthropic and OpenAI prompt
  caching) do it for speed, in memory or on disk.

## 3. What a persisted cache would cost (for the record)

From the repo's own measurement of this model, LiteRT-LM 0.20.0, CPU, laptop (ADR 10; app memory
after load): 4,096 tokens 1.37 GB, 8,192 tokens 1.46 GB, 32,768 tokens 2.05 GB.

- Per 1,000 tokens: (1.46 - 1.37) / 4.096 = about 22 MB; (2.05 - 1.46) / 24.576 = about 24 MB.
- 4k window: about 100 MB; 8k: about 190 MB; 32k: about 0.8 GB, on disk as in memory.
- Write time on a phone's flash is not the problem (100 MB is about 0.3 s at 300 MB/s); the
  runtime not exposing the buffers is.
- A bigger window also slows writing: 40 tok/s at 4k, 33 at 8k, 16 at 32k (same table). That, more
  than the KV size, is why the app keeps 4,096 and holds the rest of a life in summaries and memory
  search.

## 4. Best practice for a very long-lived assistant

- **Stable prefix first, volatile last.** Keep the system prompt and tool catalogue at the front
  and unchanging so one prefill serves every turn (what vLLM, llama.cpp and the hosted APIs do).
  The app does this with kept bases: one per system prompt, cloned per question.
- **Rolling window plus summaries.** The last turns word for word, older ones summarised, as in
  LangChain's summary-buffer memory and Letta. One summary rewritten at each step drifts (a
  summary of a summary); two tiers, each written from fresh text, hold up better. That is the
  change made here.
- **Tiered memory with retrieval (MemGPT / Letta)**: Packer et al., "MemGPT: Towards LLMs as
  Operating Systems", <https://arxiv.org/abs/2310.08560>. Main context (the window) holds a small
  working set; recall and archival storage are searched by tool calls the model chooses. Sidekick's
  moments store with full-text and embedding search is that archival tier, and every exchange is
  written to it (`rememberExchange`); the model reaches it through the tool catalogue, with no
  keyword rules.
- **Attention sinks / StreamingLLM**: Xiao et al., <https://arxiv.org/abs/2309.17453>. Keeping the
  first few tokens and a sliding window lets a model stream past its window without a cache reset,
  but it does not make the model remember what fell out, and it needs control of the cache that
  LiteRT-LM does not expose. Not usable here; the summary and memory tiers do the remembering.
- **Quantised KV** (llama.cpp `-ctk q8_0`, KIVI, <https://arxiv.org/abs/2402.02750>): halves cache
  memory at small quality cost. Not selectable in LiteRT-LM's API.

## 5. Timings the app already has (not new measurements)

Pixel 5, CPU, 6 threads (docs/LIMITS.md, docs/BENCH.md "LiteRT-LM 0.20", phone results 4 Dec):

| What                                                | Time                                                                   |
| --------------------------------------------------- | ---------------------------------------------------------------------- |
| First word of a new question, start already read in | 1.3-1.45 s (0.13-0.15 s of that when the start is cached)              |
| Sorter prompt (10 kB) read in cold                  | 32 s (`prefill done in 31723 ms`), now done in the background at start |
| First word of a photo question                      | 2.85-3 s                                                               |
| Writing                                             | 8.1-8.4 tok/s                                                          |

Not measured this time: system prompt plus catalogue alone; a typical turn with history. The
runtime already logs `prefill start/done` with times and, since this change, the chat's token count
in the stats; the retest file has the rows to read them off.

## 6. What was done

1. **KV to disk: not possible**, so no code for it. Instead the supported alternative, kept as it was:
   the live conversation is kept in memory while the app lives; a restart reads the saved turns and
   summary back in the background (`prepare`) before the first question; the stable prefix is cloned,
   not re-read. Cost on a cold open: one background prefill of the system prompt plus summary and
   saved turns (about 1-2k tokens), as before.
2. **The chat's budget is now in real tokens.** `LlmStats.contextTokens` (both platforms, from
   `Conversation.getTokenCount()`) replaces the 4-characters-a-token estimate after every answer,
   so a chat is restarted or compacted at the real size, not a guessed one. (Before, a chat could hit
   the window "after ~2900 tokens" and fail with "Task failed with state: 7".)
3. **Two summary tiers** (`ChatState.earlier`): the recent summary and a long-past summary. When
   the recent one has absorbed about two windows of talk, it is folded into the long-past one and a
   new recent one starts from fresh turns. Written by the model through the same background pass; no
   keywords. The system prompt carries both (at most ~480 tokens, a unit test checks they fit the
   window with the turns, the system prompt and the answer's room). Older detail is in memory
   search, as before.
4. The largest chat budget (4,000 tokens on big phones) was unreachable under the 3,400-token hard
   limit; it is now 3,000.
5. **Hardware per workload.** The runtime allows one backend for the model's read and write
   together, plus a separate vision backend; so "GPU read + CPU write" is not available in 0.20.0.
   The app already measures CPU, GPU and the Tensor build on first run and keeps the fastest by a
   typical question's time (`backend-choice.ts`); the Pixel 5 result is CPU, 6 threads (GPU writes
   slower). The retest file adds a table for the phone to time every option (model backends, speech,
   embedders, wake word, TTS, in parallel and alone); a default changes only from those numbers.
   Speculative decoding stays off (fails with photos, no text gain).

## Limits

- No saved KV: a cold open still reads the start in (in the background, before the first question).
- Nothing measured on a device from this session; before/after first-word times are in
  `docs/retest/claude-kv-cache.md` for the Pixel.
- The two-tier summary was unit-tested only; the context and decide benches were not re-run (the
  sorter, tool catalogue and the chat's system prompt without a long-past summary are unchanged).

## 7. Attacking the cold-open sorter read-in (8 Dec follow-up)

The biggest wait left: after a cold open the first ask waits for the sorter prompt (11,386
characters, about 2,540 tokens) to be read in: 52-55 s on the emulator's CPU (one CI run, base,
7 Dec), 32-35 s on the Pixel 5 (vc18, phone results 4 Dec). Nothing in 0.20.0/0.20.1 saves it (section 1).

**A fork of LiteRT-LM to save and load the KV (Apache-2.0, so allowed).** What it would take, from
reading v0.20.0:

- C++: implement `LitertState::Serialize()/Load()` (`runtime/executor/litert/state.h`): lock each KV
  `TensorBuffer`, write it to a file, map it back; plus `LlmProcessedContext` (the processed tokens
  and step, `llm_litert_compiled_model_executor.cc` `SaveContext`/`RestoreContext`), and a way to
  build a conversation on that restored context without prefilling its preface
  (`Conversation` + `SessionAdvanced`, whose history and rendered preface must match the file).
- Then JNI (`kotlin/.../jni/litertlm.cc`), Kotlin and the Swift C wrapper, and a key: hash of the
  model file, the prompt, the executor settings and the library version.
- The file for the sorter: about 2,540 tokens x 22-24 MB/1k = about 60 MB (CPU backend, ADR 10); the
  chat prefix about the same. Reading 60 MB from flash is well under a second; the 32-35 s would go.
- Building: Bazel with NDK r28b (`docs/getting-started/build-and-run.md`), arm64 and x86_64, with
  LiteRT, Rust (minijinja, llguidance) and protobuf dependencies. The app consumes Google's
  prebuilt `litertlm-android` AAR; a fork means building our own AAR in CI and having the app build
  and the emulator use it.
- **Not attempted, and why:** this session's container has 1.7 GB free disk and no Bazel, so the
  library can't be built or tested here, and a C++ change that cannot be compiled or run against the
  model is not something to ship. It would have to be a separate piece of work with a CI job that
  builds the AAR (expect one to several hours cold on a 4-core runner; the disk of a standard runner
  is tight for it) and then a measured run on the emulator and the Pixel. Estimated size: a few
  hundred lines of C++, a JNI entry and a Kotlin call, plus the build job. The payoff is real: 30+
  seconds off a cold open, and the chat's own prefix too.

**Cheaper options, all already looked at in the repo:**

| Option                                    | State                                                                                                                                                                                                                                                                                                                                                                |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Start the sorter read-in at process start | Already: the native `EarlyLoad` loads the model and reads the sorter prompt before the JS asks. The wait is the read itself.                                                                                                                                                                                                                                         |
| Answer a first ask without waiting        | Tried: a short sorter prompt for a cold first ask (`coldSorterSystem`) sorted 183/209 against the full prompt's 197 (docs/BENCH.md, 1 Dec) and is off (`SHORT_PROMPT_WHEN_COLD`). The engine also runs one read at a time, so a chat answer cannot start while the sorter's read holds the engine.                                                                   |
| Shrink the sorter prompt                  | About 9,000 of the 11,386 characters are the tool lines (80 lines) and 2,260 the 45 examples. A cut of 15% would save about 5 s on the Pixel but needs the decide, fill, context and multi benches to hold; not changed without a bench run.                                                                                                                         |
| Chunked prefill                           | `prefill_chunk_size` and `prefill_batch_sizes` are executor settings in the model file and are not in the Kotlin `EngineConfig` of 0.20.x.                                                                                                                                                                                                                           |
| GPU read-in                               | One backend per engine. The sorter's reply is one to a few words, so its slow GPU writing does not matter; a second engine on the GPU only for the sorter would read the prompt fast, at the cost of a second copy of the model in memory and no way to move its KV to the chat engine. The emulator has no usable GPU, so this is a Pixel measurement (retest 4.6). |

## 8. Done: the patched LiteRT-LM keeps the prompts' KV in a file (8 Dec)

What section 7 called "not attempted" was built in CI: `third_party/litertlm` holds two patches on
LiteRT-LM v0.20.0 (save and load the CPU executor's KV state, tokens and step; a `Conversation`
that restores or saves its prefilled preface from a file) and `litertlm-aar.yml` builds the Android
AAR with Bazel (NDK r28b, arm64-v8a and x86_64) and commits it to `third_party/litertlm/maven`
(23 MB, so no LFS). The app (`KvPersist.kt`, `LlmEngine.baseFor`) names the file by a hash of the
model file, backend, context size, prompt and library build, loads it on a cold open, and falls
back to reading the prompt in when anything is wrong.

Measured on the emulator (CPU, x86_64, one run of the flow `kv_cold`, same APK, same run, run
48015018835 on `android-emu/kv-persist`):

| Cold open, first question ("What is 17 times 23?") | Without the file | With the file |
| -------------------------------------------------- | ---------------- | ------------- |
| Sorter prompt (11,383 chars) read in / loaded      | 36,543 ms        | 133 ms        |
| Opening the app to the answer on the screen        | 83 s             | 14 s          |
| File written / read                                | 32 MB            | 32 MB         |

The reply pass's prompt (881 chars, 20 MB) and the chat's start (1,185 chars, 21 MB) are saved
the same way; the answer (391) and how the question was sorted were the same with and without the
file (the flow compares both). The first open after an install or an update still reads the
prompt in once (36.5 s here; 32-35 s on the Pixel 5) and writes the file (3 files, 73 MB, at most
three are kept).

What failed on the way, kept here so it is not repeated: the first saves aborted the app because
`ProcessedTokens::GetTokensUnsafe()` checks that no token is pending (a prefill leaves one);
the AAR also needs `libGemmaModelConstraintProvider.so` next to `liblitertlm_jni.so` (an LFS file
in the upstream tree, which the JNI library links dynamically); and a native crash looks in the
flow like a 10 minute wait, so `kv_cold` now dumps the crash buffer.

Limits: CPU backend only (the GPU's state is not in host memory, so a GPU phone reads the prompt in
as before and writes no file); iPhone is unchanged (the prebuilt CLiteRTLM xcframework's C API has
no preface prefill, and a Swift fork would need an xcframework build); nothing was run on a real
phone. The model benches (`bench/llm`) use the LiteRT-LM Python package, not this AAR, so they
cannot show that answers are unchanged with the patched library; the emulator flow does that.
