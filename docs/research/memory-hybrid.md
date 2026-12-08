# Memory index: describe-then-vectorise, or picture vectors? (measured)

Bench: `bench/memory/` (real Gemma 4 E2B, EmbeddingGemma 2, TinyCLIP on the 315 frames of the 6 SK
fixtures, 46 questions: 32 find, 8 count, 6 not-there). Drawn fixtures, shared and contended CPU.

| method                                                             | find@1 | find@3 | false "found" | count exact | count error | Gemma looks / question |
| ------------------------------------------------------------------ | ------ | ------ | ------------- | ----------- | ----------- | ---------------------- |
| today (per-space gate)                                             | 0.94   | 1.00   | 0.50          | 0.00        | 6.0         | 0                      |
| picture vectors, fused (votes bar)                                 | 1.00   | 1.00   | 0.50          | 0.00        | 6.0         | 0                      |
| + Gemma looks at top 3 (query time)                                | 1.00   | 1.00   | 0.00          | 0.12        | 2.8         | 3                      |
| + Gemma counts over up to 10 frames, summed as they come into view | -      | -      | -             | 0.25        | 2.4         | 8                      |
| captions only (structured, text-embedded)                          | 0.81   | 0.88   | 0.00          | 0.00        | 6.8         | 0                      |
| hybrid (captions + pictures, fused)                                | 0.88   | 1.00   | 0.50          | 0.00        | 5.9         | 0                      |

Winner: picture vectors fused by reciprocal rank with a per-question bar, then Gemma looks only at
the few top candidates when fewer than two spaces agree. Captions at ingest did not pay off: they
cost about 6.4 s a frame here (about 6.3 s estimated on a Pixel 5: (prompt + 142 image tokens) / 91
prefill tok/s + output tokens / 8 decode tok/s), cannot keep up with a camera, and made finding
worse. So no caption store is shipped. A Gemma look at query time is 3.4 s here.

Ingest: TinyCLIP 78 ms (about 0.2-0.3 s on the Pixel), EmbeddingGemma image 2.2 s here (5.1 s on
the Pixel, run only when idle and not on battery pressure). `IndexPace` makes the index rate the
processing rate (thermal, battery and question aware, queue of 4 that drops the least distinct).

Scale (sqlite-vec 0.1.9 on an x86 laptop, 256-dim, brute force; a phone is slower):

| frames | exact scan p50 / p95 | binary prefilter + rescore | one hour window | file   |
| ------ | -------------------- | -------------------------- | --------------- | ------ |
| 1k     | 0.5 / 0.6 ms         | 1.4 ms                     | 0.5 ms          | 3 MB   |
| 10k    | 7.1 / 9.5 ms         | 10.2 ms                    | 1.5 ms          | 31 MB  |
| 100k   | 78 / 114 ms          | 95 ms                      | 1.7 ms          | 311 MB |

The binary prefilter is not faster here, so it is not added. Exact scan stays under 0.15 s at 100k on
a laptop; questions with a time window stay at about 2 ms. Insert is 0.07 ms a frame.

Limits: counts use 8 questions, so the gap between count methods is within noise; both beat no
looks. Count over shared videos is not touched. Pixel figures are estimates.
