# Latency, 15 Dec 2026 (branch perf/latency-budget-1215)

Problem: on a Pixel 5 a typical request took 35-100 s. The owner's target: the first visible output
is near-instant (first words of an answer, or the confirmation card for an alarm, reminder or
message), never a spinner. Long work (research, multi-step tasks, overnight jobs) is not capped: it
may take as long as it needs, but its first acknowledgement and progress must be quick.

## Design: budget the critical path, not the total

What matters is what stands between the request and its **first visible output**. Passes after it
(the rest of an answer, a second search round, checks of the finished answer, background facts)
stream or run after, and are not limited. So:

- `__tests__/latency-passes-test.ts` drives the real pipeline (`assistant.answer` -> `decide` ->
  `fillTool` -> `runTool` -> chat answer, with the real `llm.ts` over a fake native engine) and
  counts, per request kind, the model passes before the first output, the tokens each reads, and
  whether any fixed system prompt is read afresh instead of kept. The fake engine models the phone's
  kept prompts (LlmEngine `MAX_BASES`, least recently used out) and a Pixel 5's speed (reads 58
  tokens/s, writes 7, clone 0.15 s), so the estimate fails when a pass or a prompt grows the wait.
  First output = first streamed word of the answer (that pass counts to its first token only), or
  the card that asks for a tap (the approval notice).
- No cap on total passes; no cap on long tasks. The bench gate (below) is on the median case time.

## Where the time went (per request, sequential passes before the first output)

| Request                    | Passes before the first output (in order)            | Before                                                                                        | After                                                                                        |
| -------------------------- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Plain question, empty chat | sorter (kept) > care look > answer                   | care look read its 174-token system prompt fresh each time: about 5.5 s                       | 2.8 s                                                                                        |
| Follow-up question         | reply check > sorter > care look > answer            | 8 s or more                                                                                   | 4.3 s                                                                                        |
| Alarm / reminder card      | sorter > "was it asked" check > argument fill > card | the check read a 445-token system prompt fresh (about 8 s), fill read its system prompt fresh | 15.3 s the first request after a start (the two short prompts are read in once), 7.2 s after |
| Web question               | sorter > check > search words > (search) > answer    | as above plus the same                                                                        | 8.1 s to the first word; "Looking it up online" shows from the start of the search words     |

The big wastes, found by counting tokens through the real pipeline:

1. `askedForPick` (runs on every tool pick) and `secondLook` (runs on every plain answer) had no
   `cacheSystem`, so the phone read their 445- and 174-token system prompts again on every request:
   about 8 s and 3 s on a Pixel 5, ahead of the first word or the card. Both are now kept read in
   after first use (the pattern the sorter and reply pass already use). `ROUTER_SYSTEM` (the
   argument pass) too (25 tokens, 0.4 s). `MAX_BASES` 5 -> 6 so the chat, sorter, reply pass, both
   checks and the argument pass do not push each other out.
2. The sorter's and chat's long prompts were already kept (docs/BENCH.md "Latency").

Not run in parallel on purpose: one chat on one CPU engine runs one pass at a time, so parallel
passes would only slow the first.

## What is still slow, and next levers (each needs a decide/fill bench round)

- Plain answer 2.8 s: 0.9 s of it is the "if you are not sure, reply LOOKUP" hint, sent with every
  question's prompt (about 50 tokens); moving it into the kept chat system prompt reads it once.
  Changes what the chat model sees on every turn: needs the lookup bench.
- Alarm / reminder card 7 s: the argument fill reads about 210 tokens and writes the JSON (about 6 s
  at 7 tokens/s). Show the card as soon as the sorter has named the tool and stream the arguments
  into it (a draft card filled in as it is worked out): UI work in the chat card, not done here.
  The fill prompt can also be shortened per tool (fill-budget-test holds the sizes).
- Merging the care look into the sorter's single word would remove a pass (about 0.6 s plain, 0 for
  tools); bench needed (decide held-out 49/56 must hold).

## Battery, RAM, idle CPU

Nothing runs in the background and nothing is read in ahead of time: the three newly kept prompts are
read in lazily on the first request that needs them (a one-off 3-8 s on that first request, which the
test shows as 15.3 s against 7.2 s), not at the app's start, so idle CPU and start-up are unchanged
(existing idle-CPU and cold-start checks: docs/retest/android-emu-idle-cpu.md, claude-kv-cache.md).
RAM: a kept prompt costs its KV state, about 16 KB a token on E2B (the sorter's 3,760 tokens are about
60 MB): the checks add about 10 MB and the argument system under 1 MB; `MAX_BASES` 6 allows one more
small state. Battery: each request spends less CPU, not more (about 600 tokens fewer read per tool
request, 175 per plain one). Not measured on a device: see docs/retest/perf-latency-1215.md.

## Benches record time

`bench/llm/timing.py` (called by `bench/llm/run.sh` after every scored bench) reads the `times.json`
the asker writes per model pass, prints median and p90 per pass and per case (a case's passes run in
a row, so the sum is the wait for its result; for the decide and fill benches that is the time to the
decision or the arguments), writes `timing.json` beside the score, and fails when the median case is
more than 25% slower than `bench/llm/latency-baseline.json`. Time to first output vs total: the decide
and fill benches stop at the first output; benches that run a whole answer report the total and are
gated on it only where a single answer is the case. Store a baseline from a CI run with
`LATENCY_UPDATE=1`; with none stored a bench is only reported. `LATENCY_GATE=0` reports without
failing.

Like with like: free runners differ by about 2x on the same commit (webno on fd1f70c: 0.82 s a pass
on one runner, 0.46 s on the rerun). `ask.py` records the runner's processor with every pass, the
baseline is kept per processor (`{bench: {processor: row}}`), and each processor's cases (a long
bench's parts can land on different runners) are compared only with that processor's baseline; a
processor not seen before, or with fewer than 20 cases in the run, is reported only. The baseline
stored on 15 Dec comes from runs of this branch with main's prompts (decide, webno; fill after the
FILL_SYSTEM revert), read from the bench jobs' logs (the artefacts' host is blocked to the agent).

## Update: draft card, one-shot attachments, instrumentation, GPU (15 Dec, later)

**Draft card.** The moment the sorter picks a tool that needs a tap (alarm, reminder, contact, ...), the
approval card is posted as a draft: the tool's fields fill in as the arguments stream, fields still
being worked out show "…" (never a spinner), and there are no buttons until the real card replaces it
(same notice group). The critical path to first visible output is now the sorter pass only. Cost: no
extra model work; one notice update per streamed field. Tests: `__tests__/draft-card-test.ts`,
alarm scenario in `__tests__/latency-passes-test.ts`.

**One-shot attachments.** A screen grab that was answered is dropped from the screen state
(`screenStaysAfter`), so it no longer re-runs the screen read (5-7 s) and re-reads the chat history
(26-30 s) on every later request. A failed or stopped ask keeps it for Try again. Follow-ups still find
the picture through the chat's last picture / kept view.

**SidekickPerf.** Every pass logs `SidekickPerf` (pass name, prefill tokens and ms, decode tokens and
ms, kept hit/miss/chat, backend, model load ms); `[perf]` in the JS log shows time waited for the model
load or queue (>200 ms). Capture with logcat filtered on tag SidekickPerf.

**GPU.** The app's own startup measurement (docs/retest/hw-accel.md) already tries GPU: reads 108 tok/s
vs CPU 87, but writes 3.9 vs 8.8 tok/s. With kept prompts a request is write-dominated, so CPU is the
right pick. LiteRT-LM's EngineConfig takes one backend per engine, so a GPU-prefill / CPU-decode split
is not available without two resident copies of the model (RAM and battery cost the owner ruled out).
No change.

**Battery / RAM.** No always-on model, no background precompute. The two checks moved to kept prompts
are read in lazily on first use (one extra kept base, MAX_BASES 5 -> 6, ~tens of MB KV on the phone,
freed with the model). The draft card, one-shot attachment and logging add no model work.

**Bench timing.** `bench/llm/timing.py` reports time-to-first-output separately from total; the gate
applies to first output, and to total only for short single-answer benches. The baseline file is stored
from a main-equivalent run with `LATENCY_UPDATE=1`.

**Not done.** LOOKUP hint into the kept chat prompt, care check merged into the sorter, shorter
per-tool arg prompts, and starting the draft before the model finishes loading (the draft needs the
sorter, which needs the model; the load already starts at the beginning of the request).

## Update: the kept chat history grows by its newest turns (15 Dec, later)

**Problem.** A chat that starts again (after a reload, Try again, a stopped answer, a deleted
exchange) is read in from its system prompt and its last turns. LlmEngine kept that start keyed by
the system prompt and every turn (`ChatSeed.key`), so each new start read the whole history again:
26-30 s for 10-12 turns on a Pixel 5. Each such start was also one more kept base, pushing the side
prompts (sorter, checks) out.

**What LiteRT-LM 0.20 offers.** `Conversation.clone()` copies a conversation with its KV cache;
nothing reads messages in without generating (`has_pending_message` exists in C++ only, and only for
templates with single-turn rendering, which Gemma's full-history template is not). Our patched build
(third_party/litertlm) now adds `Conversation.appendMessages` (patch 0003, `0.20.0-sk2`): the
template's difference for the new messages, read with `RunPrefill`, as the library's own rewind
refill already does; nothing is generated.

**Design.** `KeptChats.kt` (pure, KeptChatsTest): a start that is wanted and not kept grows from the
kept start with the same system prompt whose turns it begins with, the longest (the chat's system
prompt alone counts). LlmEngine clones that base, appends only the turns after it, and keeps the
grown one in place of the shorter one (the chat's system-only base stays for a new chat). Turn N
reads only what came after turn N-1's start. Memory stays bounded by `MAX_BASES` (6): a chat counts as
one base; when room is needed the least recently used goes, a chat whole (all its kept starts at
once), never the start being grown from. If appending fails (a library without patch 0003, or a
template that does not render as a prefix) the clone is dropped and the history is read whole, as
before. `SidekickPerf` logs `base grown chars=… turns=<kept>+<read> ms=…`.

**Expected gain (Pixel 5, ~58 tokens/s read).** A restart after k new exchanges of ~60 tokens each
reads ~60k tokens instead of the system prompt and the whole history: for a 10-12 turn chat with
2 new exchanges, about 2 s instead of 26-30 s; a chat begun since the load grows from the chat's
system prompt kept at the load, so only its turns are read. After a reload the kept starts are gone
with the model: the first start is read whole, as before (in the background right after the load).
No extra idle work: nothing is read ahead beyond what was read before, and one kept base per chat
instead of one per restart. Not measured on a device (docs/retest/perf-latency-1215.md).

## Round 2: the Pixel 5 rows (15 Dec, later)

Measured on main (docs/LOCAL-RUN-1215.md, perf-latency-1215): warm passes are fast (sorter 1.4-1.6 s,
checks 1.2-1.6 s, answer first token 1.5-1.6 s), but first words took 6.9 s (plain), 13.5 s (routed
to lookup), 8.3 s (follow-up); the alarm card 14.9 s, the reminder card 14.0 s; and after a restart
the sorter's prompt was read again (48.6 s) before the first request. Causes and fixes:

**1. A model pass every ~35 s on an idle phone.** The memory tick (AskScreen, every 30 s) starts a
facts pass over the owner's new lines; its result is checked by two short passes ('checks'). Each
pass is checked against the background budget as it reaches the model, and the budget's 20 s gap
after a pass refused the check that came right after the facts pass. The lines were then never
marked read, so the same facts pass (336 tokens read, 20 written, 5.8 s) ran again at the next
tick, for ever; a request sent meanwhile waited behind it (part of the 6.9 s). Saved photos were also
described every tick on the battery (above 50%). Fixed as a class: a later step of a job already
allowed (`FOLLOW_ON_KINDS`) is never held back for the gap or the share, and memory work nobody
waits for (`DEFERRABLE_KINDS`: facts, their checks, follow-up suggestions, photo descriptions) runs
only on the charger, checked as each pass reaches the model (llm.ts askLlmInBackground). The chat's
idle compaction (one pass 10 min after the last answer) also waits for the charger; on the battery
the next question compacts after its answer, as before. Listen's live passes (names, translation,
notes) still run while Listen is on: the owner turned it on, and they run only on new heard lines.
Test: `__tests__/idle-model-passes-test.ts` (ten idle minutes on the battery with lines and photos
waiting: no model pass; on the charger: each batch read once).

**2. The sorter's saved state was deleted within each session.** KvPersist kept 3 files for every
prompt read in (sorter, chat, reply, two checks, argument pass: 6 and more) and deleted the oldest
by the file's date. The sorter's was written first at the start, and a state loaded at a start was
never written again, so it was always the oldest: the 4th save of a session deleted it, and every
restart read 15,039 characters again (48.6 s, `savedMemory=true` meant only that a file path was
given). The three small prompts (1185, 1780, 98 chars) were lost the same way (4.3, 5.1, 1.3 s at
each first use after a restart). Now: side prompts (sorter, reply, checks, arguments, tools'
argument prompts) and the chat's system prompt are kept apart (`kv-` and `kv-chat-`; 16 and 1),
each file is marked used when loaded (least recently used out), and `SidekickPerf` says
`savedMemory=restored|saved|none`. Restore stays lazy: the sorter's at the load (EarlyLoad, about a
second instead of 48.6 s), each other prompt when its pass first needs it. A chat that restarts
with earlier turns now loads its system prompt from its saved state and reads only the turns
(patch 0003), instead of reading all of it. Test: `KvPersistTest.theSortersStateSurvivesSessionsOfOtherPrompts`
(five days of restarts: the sorter's state is restored at every start after the first).

**3. The argument pass read its tool's prompt every time.** The fill prompt put the request first and
the tool's line after it, so nothing of it could be kept: 316-478 tokens read (3.7-5.1 s) before a
word was written. `fillAsk` asks the same words with the tool's line as the system prompt, and the
time, exchange, request and reply rule as the message; the phone keeps that system prompt's state on
disk (`diskSystem`: loaded per pass, never kept in memory, so per-tool prompts do not push the sorter
or the chat out). The reply rule stays after the request: with it in the system prompt too, the look
tool's arguments came out wrong in 21 more fill-bench cases (491 against 504 of 580). With the rule after the request the look tool alone still lost 19 cases (its `earlier` and `when` follow the request's tense), while the other tools together gained: look is asked request first, as before (`requestFirst` on its spec). Tools whose
value list is cut to the request (help, app_setting) are asked as before. The benches ask it the same
way (fill, expect, limits, multi, deep).

**Critical path now (passes before the first visible output; Pixel 5 estimate, latency-passes-test).**

| Request                   | Passes in a row                         | Before (phone)           | Expected                                   |
| ------------------------- | --------------------------------------- | ------------------------ | ------------------------------------------ |
| Plain question, warm      | sorter > care look > answer             | 6.9 s first word         | ~4.5 s (no queue behind a background pass) |
| Routed to lookup, warm    | sorter > asked > care > words > answer  | 13.5 s (5.1 s base read) | ~8 s (asked check restored, not read)      |
| Follow-up                 | reply > sorter > care look > answer     | 8.3 s                    | ~6 s                                       |
| Alarm / reminder, warm    | sorter (draft card) > asked > arguments | card 14.9 / 14.0 s       | draft ~1.5 s, card ~6 s                    |
| Alarm right after restart | sorter (restored) > asked > arguments   | card 55.2 s              | card ~8 s                                  |
| Idle 10 min               | none                                    | a pass every ~35 s       | no model pass on the battery               |

Not changed, with reasons: the care look before a plain answer (its answer changes the first output:
support, a warning first, or the help tool; the sorter's one word does not say it, so dropping it
needs the care check merged into the sorter, a decide-bench change); the asked check before a tool's
card (it turns an unasked pick into a plain answer, decide held-out cases).
