# Retest: constrained decoding for the one-letter checks (perf/constrained-decoding)

LiteRT-LM 0.20.0 has a response format (LLGuidance: a regular expression or a JSON schema the
reply must match). `docs/research/model-tuning.md` (PR #608) found the app did not use it. This
branch tried it on the sorter, the one-letter checks and the argument pass, and keeps it on the
one-letter checks only, on Android only.

| Pass                                                         | Constraint                                                              |
| ------------------------------------------------------------ | ----------------------------------------------------------------------- |
| Care look, asked check, card check, reply check, delete kind | one of that check's letters: `[A-G]`, `[ABC]`, `[ABC]`, `[AB]`, `[A-I]` |
| Sorter                                                       | none (tried: the words its prompt offers; lost accuracy, see 3)         |
| Argument pass                                                | none (tried: the tool's JSON schema; lost arguments, see 4)             |
| The chat's answer, lookups, splits, other checks             | none                                                                    |

Which pass a prompt is comes from its system prompt (`src/engine/constrain-logic.ts`), so the app
and the benches constrain the same passes with the same pattern. A constrained pass that fails is
asked again unconstrained (`llm.ts`); after two failures in a row constraints are off until the
app starts again. On the native side (`LlmEngine.kt`) a conversation that cannot be made with the
response format turns the side passes unconstrained for the session.

## What was found

1. **Every constrained pass started about 0.8 s late on a desktop CPU, whatever its pattern.**
   Stock LiteRT-LM builds LLGuidance's tokenizer (a token trie and parser factory over the
   262k-token vocabulary) for every conversation and every clone made with a response format.
   The bench's probe: a conversation made with the response format 713-948 ms, without it 1 ms; a
   one-letter pass 1070-1202 ms constrained, 236-442 ms not. The whole cost is making the
   conversation; the constraint itself costs next to nothing. On a phone that would be seconds
   per request. **Fix (Android): patch 0004** (`third_party/litertlm/patches/`): providers for
   the same tokenizer and EOS/special tokens share one LLGuidance tokenizer while any of them is
   alive; the AAR is `0.20.0-sk3`. The bench (`ask.py`) now takes the probe's making cost off each
   constrained pass, as the phone pays it once (`SHARED_TOKENIZER=0` keeps the stock cost).
2. **iOS stays unconstrained.** The Swift binding (Google's v0.20.0 source in
   `modules/sidekick-native/ios/LiteRTLM`) exposes `ConversationConfig(enableResponseFormat:)`,
   `ResponseFormat.regex/json` and `sendMessageStream(responseFormat:)`, and the pinned
   `CLiteRTLM.xcframework` contains LLGuidance. `Llm.swift` takes a constraint if one is passed
   (with a fallback), but iOS links Google's prebuilt library, which cannot carry patch 0004 and
   so pays the 0.8 s on every side pass: `llm.ts` sends none on iOS.
3. **The sorter is left unconstrained.** Held to its offered words it gave a different reply in
   about 8 % of passes (516/602 same in expect and multi, 2 runs; decide parts 40-46 of 43-48), and
   where it differed it often picked an offered tool where unconstrained it wrote a word of its
   own, which `parseClassify` reads as an answer ("How should I start an email to a new client?"
   went to email, "Turn that into bullet points" to reply_message). Decide at the same prompts:
   256/297 with the sorter constrained against 258 and 259 unconstrained; 22 cases worse and 6
   better, where the two unconstrained runs differ from each other by 8 and 8. Emulator (the app): 259 and 261 against main's 262-263.
4. **The argument pass is left unconstrained.** A JSON schema of the picked tool's arguments made
   more first replies valid (fill 539/594 on the first try in both runs) but not more after the
   retry (521/594 twice, against 523), and expect lost arguments in both runs (144 and 142 of 183
   against 149-150): "Turn on the torch", "Turn off wifi" (on missing), "Make a note: …" (text
   missing), "Get me a taxi to the station". LLGuidance writes an object's properties in the
   schema's order and only under the schema's names; a reply the model starts in another order,
   or with its own name for a value (which `parseFillReply` maps), is cut short.
5. **Letter checks: decide 258 and 257 against 259 and 258 unconstrained at the same code (4
   cases worse, 5 better than an unconstrained run: noise), and the same letter constrained and not in every compared pass** (1,039 in
   decide, 565+ in expect and multi), no refusals, and with the tokenizer shared a median added
   time of -0.004 to +0.03 s per pass. So no accuracy change and no time cost: the gain is only
   that a check can no longer answer outside its letters.

## Benches (model-benches.yml; the Python package's stock LiteRT-LM, constraints as the app sends them)

Each constrained pass is asked constrained and (for the first and every fourth of each kind)
unconstrained too, alternating which goes first; the constrained reply is scored. Its time is the
fast path's plus what the constraint added, less the tokenizer's making (see 1).

Kept version (letter checks only, c0ba4c9):

| Bench  | Main (21 Dec, a later main)     | Same code, constraints off     | Letter checks constrained (2 runs)    |
| ------ | ------------------------------- | ------------------------------ | ------------------------------------- |
| decide | 258-259/297 (held out 48-49/59) | 258, 259/297 (held out 48, 49) | 258/297, 257/297 (held out 48, 48)    |
| fill   | 523-527/594 (first try 504-522) | (nothing constrained)          | 523/594, 523/594 (first try 514, 507) |
| multi  | 44-45/53                        | (letters only: see expect)     | 45/53, 45/53                          |
| expect | about 154/183                   | 149/183 twice (1585e5b)        | 150/183, 150/183 (held out 26/31)     |

Tried and dropped:

| Version                               | decide                                       | fill          | multi        | expect           |
| ------------------------------------- | -------------------------------------------- | ------------- | ------------ | ---------------- |
| sorter, letters, arguments (a25dfa5)  | runs timed out (asked three ways)            | 521/594 twice | 44/53 twice  | 144/183, 142/183 |
| sorter and letters (01d3db9, 62d18cd) | 256/297 (held out 48/59); 2nd run lost parts | as main       | 44/53, 45/53 | 150/183, 148/183 |

Timing (the benches' own lines, kept version): decide pass median 0.41 and 0.46 s, case median
0.88 and 1.08 s (main's run: 0.41 s and 0.85 s); fill case median 1.02 and 1.89 s; multi 1.22
and 1.67 s; expect 10.7 and 16.4 s. The runners' CPUs differ about 2x between jobs, so these
only show no step change; the timing gate (`latency-baseline.json`) reported no failure. Before
the tokenizer correction the sorter-and-letters decide run failed the gate on the one CPU with a
baseline (3.06 s against 1.03 s), all of it the stock tokenizer's making.

## Emulator (android-emu.yml, flows=decide: the real app, Android x86_64, the patched AAR)

| Build                                   | decide (297)       | ms per case | Passes                                                                   |
| --------------------------------------- | ------------------ | ----------- | ------------------------------------------------------------------------ |
| main 7dce495, d38986f, a52b22e, 222a342 | 262, 263, 262, 262 | 6542-8526   | none constrained                                                         |
| 1585e5b (sorter, letters, arguments)    | 261                | 7229        |                                                                          |
| 9c2a72a (sorter, letters)               | 259                | 4733        | 607 regex (first token median 1054 ms), 211 not (1941 ms)                |
| c0ba4c9 (letters only, kept)            | 261                | 7456        | 309 regex (first token median 1629 ms), 513 not (1690 ms); 0 asked again |

The emulator's speed varies with the runner (main's own runs: 6.5 to 8.5 s a case), so this shows
no slow-down, not a speed-up. No constrained pass failed or was asked again.

## Retest on a phone

1. **[DEVICE: Android, Pixel 5]** Load the model, ask "Delete the to-do milk", "I feel low",
   "Set an alarm for 7" and a plain question, five times each. Pass: the checks' `[hw]
llm-answer` lines end `constrained=regex`, the sorter's and the answer's `constrained=no`; the
   checks' first token within 10 % of main's on the same phone; the first constrained pass after
   a load may be up to about 3 s slower (the shared LLGuidance tokenizer is built once), none
   after it.
2. **[DEVICE: Android]** Memory: `dumpsys meminfo dev.sidekick` after ten tool requests, against
   main. Pass: no more than 60 MB above main (one LLGuidance tokenizer).
3. **[DEVICE: Android]** No `[llm] constrained pass failed` line in the app log over the session.
4. **[DEVICE: iOS]** The same requests: no constraint is sent (`llm.ts`), times as main.
