# Retest: how soon something shows (Pixel 5)

Nothing here was tried on a phone by the agent that wrote it. Build of branch perf/latency-budget-1215,
Online off unless a row says, model Gemma 4 E2B. Read `[decide]`, `[hw] llm-answer pass=...` and `[ask]`
lines (`adb logcat -s SidekickLlm ReactNativeJS`). Design and numbers: docs/perf/latency-1215.md.

| Row | Do                                                                                                            | Pass (target, from Send/tap to the first visible output)                                                                  |
| --- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| 1   | **[DEVICE: first words, warm]** After two ordinary questions, ask "What is the tallest mountain in Scotland?" | first word under 3 s (estimate 2.8 s); `[decide]` under 1 s                                                               |
| 2   | **[DEVICE: first words, follow-up]** Ask "And the second tallest?" right after                                | first word under 5 s (estimate 4.3 s)                                                                                     |
| 3   | **[DEVICE: alarm card, warm]** Say "Wake me at 7" after one earlier tool request                              | the confirm card under 8 s (estimate 7.2 s); no `prefill side prompt` line for the checks                                 |
| 4   | **[DEVICE: alarm card, first request after start]** Force-stop, open, then "Wake me at 7"                     | card under 16 s (estimate 15.3 s: the two short checks are read in once)                                                  |
| 5   | **[DEVICE: reminder card]** "Remind me to call Sam tomorrow at 9"                                             | card under 8 s                                                                                                            |
| 6   | **[DEVICE: web, Online on]** "Who won the 2022 World Cup?"                                                    | "Looking it up online..." shows under 4 s; first word under 10 s                                                          |
| 7   | **[DEVICE: long task]** Any compound request ("find my photos of the beach and text the best to Sam")         | acknowledgement and progress under 5 s; the total is not limited                                                          |
| 8   | **[DEVICE: idle]** After row 1-5, leave the app idle 10 min                                                   | no model pass in the log, idle CPU as before (android-emu-idle-cpu.md); Settings > About peak memory within 15 MB of main |

Target (owner): the first output near-instant; the numbers above are what the current design reaches
(the card still waits for the argument pass, about 6 s: next lever in docs/perf/latency-1215.md).

| Draft card | Ask "set an alarm for 7" | A card with fields appears right after the sorter, fields show "…" then fill, no buttons until the real card replaces it | within ~1-2 s |
| Logcat capture | Run any request with logcat filtered on tag SidekickPerf | One line per pass with prefill/decode tokens and ms, kept hit/miss, backend | per-pass numbers recorded |
| One-shot screen | Ask about the screen, then ask an unrelated question | Second request does not say "Asking about your screen" and skips the screen read | no OCR pass in the second request |
| Kept history grows | Ask 6 questions, Stop the 7th mid-answer, ask an 8th | logcat SidekickPerf shows `base grown ... turns=<kept>+<new>` (not `base read` with every turn) before the 8th answer | the 8th answer starts within ~5 s, not 26-30 s |
