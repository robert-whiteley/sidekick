# Retest: hardware per workload (Pixel 5)

Nothing here was tried on a phone by the agent that wrote it. Read the lines from the phone's log
(tags `SidekickHw` and `ReactNativeJS`, lines containing `[hw]` or `[llm]`).

## Chip choice measured again (first launch of this build)

1. Install the build, open Sidekick, ask one short question, then ask two more.
2. **[DEVICE: backend line]** Result 8 Dec 2026 (Pixel 5, build 15608ff): **PASS**. `[hw] gpu-libs public=libvulkan.so,libOpenCL-pixel.so files=lib64/libOpenCL-pixel.so,lib64/libOpenCL.so`; GPU loaded (`[hw] llm backend=gpu init=15251ms fellBack=0`), then `[llm] gpu: read 108/s write 3.9/s typical 52552 ms`, `[llm] cpu: read 87/s write 8.8/s typical 47766 ms`, `[llm] chosen cpu of gpu cpu`, `[hw] llm backend=cpu init=3849ms`. No crash. Pass: `[hw] gpu-libs public=… files=…` shows whether the phone lists an
   OpenCL library (note it down either way: it tells us if the GPU can ever load), then one
   `[llm] gpu:` / `[llm] cpu:` pair and `[llm] chosen <backend> of cpu gpu`, then
   `[hw] llm backend=<chosen> init=…ms`. Fail: no `[hw] llm` line, or the app dies at the first load.
3. **[DEVICE: prefill chars/s, CPU vs GPU]** Result 8 Dec 2026 (Pixel 5, build 15608ff): **PASS**. Read: GPU 108 tokens/s, CPU 87 tokens/s on the test (CPU 91.5 tok/s median over 176 later prompts of 100+ tokens, max 108). Pass: the `[llm] gpu:` / `[llm] cpu:` lines give read tokens/s
   for each (about 4 characters a token); note both. Before this build: CPU ~75 tokens/s read
   (~300 chars/s on the 11.4k-char sorter prompt, 35-57 s), GPU never loaded.
4. **[DEVICE: ttft and decode tok/s, CPU vs GPU]** Result 8 Dec 2026 (Pixel 5, build 15608ff): **PARTIAL**. Test answers: GPU `ttft=1252ms prefill=107tok@107.6/s decode=24tok@3.9/s`, CPU `ttft=1349ms prefill=107tok@86.6/s decode=24tok@8.8/s`; CPU won on typical ms (47766 vs 52552). Later CPU decode 8.3 tok/s median (answers of 20+ tokens). Bug: `[hw] llm-answer` repeats stale ttft values (13314 ms on 14 lines, 39391/39392 on 8 each, 41263 and 14815 on every pass after install): ttft is not reset per generation. Each ask prints 3-4 llm-answer lines (the sorter passes). Pass: each answer prints
   `[hw] llm-answer backend=… ttft=…ms prefill=…tok@…/s decode=…tok@…/s`. Before: ttft warm
   1.4-1.7 s on CPU. If GPU wins the choice, its numbers must be better on "typical ms" (the
   `[llm] gpu:` line's score, "typical", is smaller than the cpu one: a sorter pass of 3000 read and 5 written tokens plus a chat answer of 300 and 80).
5. Restart the app. Pass: `[llm] saved choice <backend> (read/s write/s: …)` and no new test.

## A GPU that crashes the app

If the app dies while the GPU is being tried, the next launch must not die again. Pass: after the
crash, the next launch logs `[hw] llm backend=gpu skipped=crashed-before` and loads on CPU.

## Other workloads (just read the lines while using the app)

- Photo embed: `[hw] embed-photo backend=cpu ms=…` (before: median 6.2 s); text: `embed-text`.
- Photo text: `[hw] ocr` and `[hw] ocr-read … ms=…` (before: median 1.2 s).
- Live frames: `[hw] tinyclip backend=…` (before: frame median 270 ms).
- Speech to text: `[hw] stt backend=cpu init=…ms`. Voice: `[hw] tts synthOnly=…ms audio=…ms`.
