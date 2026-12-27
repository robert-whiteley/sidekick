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
decision or the arguments), writes `timing.json` beside the score, and fails when the cases are
more than 25% slower than in `bench/llm/latency-baseline.json`. Time to first output vs total: the decide
and fill benches stop at the first output; benches that run a whole answer report the total and are
gated on it only where a single answer is the case. Store a baseline from a CI run with
`LATENCY_UPDATE=1`; with none stored a bench is only reported. `LATENCY_GATE=0` reports without
failing.

Like with like (changed 27 Dec 2026): `ask.py` times a fixed short pass of its own in the same job
(the probe), and a time is counted in probes, so one baseline serves every processor. The baseline
holds every case, and only the cases both runs have are compared, by the mean time a case. The check
before compared the median of all cases per processor and failed on every run of main by 38 to 51 %:
a pass took as long as on 15 Dec (0.82 s on an EPYC 7763, 0.48 to 0.52 s on a Xeon 8573C), but a case had
2.7 passes instead of 2.3, so the median moved from two passes to three. The baseline is now main of
27 Dec, those extra passes included: they are a real cost, not one this check still reports. Store a
new one with `timing.py BENCH --from-log LOG` (a run prints its cases in one line).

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

## Round 3: the check beside the card, offline lookups, the argument pass (20 Dec)

Measured on main 0ba03f4 (docs/LOCAL-RUN-1220.md on branch claude/local-results-1220, Pixel 5,
warm, Online off): plain question first word ~6.5 s (`[decide]` 4.5 s, then the answer's first
token 1.5 s); follow-up ~7.3 s; alarm card ~12.8 s, reminder ~11.9 s; lookup ~11 s.

**What `[decide]` is.** The time of `decideRequest` (decide.ts): every model pass that runs before
the request's route is known, in a row. On a warm chat with an earlier exchange: the reply pass
(does the request reply to the last exchange, ~1.3 s), the sorter (1.5 s; 2.8 s when it reads the
exchange), then one short check, each ~1.2-1.6 s on the phone (a pass costs ~0.5 s however short,
plus its own words): the care look before a plain answer, the "was it asked for" check before a
tool or a lookup (a lookup gets both). So `[decide]` 4.5 s = reply + sorter + look (plain), 4.7 s =
reply + sorter + check (alarm), 6.2 s = reply + sorter + look + check (lookup).

**Passes before the first output, before and after this round.**

| Request                       | Before (in a row)                                   | After                                                                           |
| ----------------------------- | --------------------------------------------------- | ------------------------------------------------------------------------------- |
| Alarm / reminder after a chat | reply > sorter > check > arguments (358 tok) > card | reply > sorter (draft card) > arguments (~240 tok) > card; check while it waits |
| Alarm right after a start     | sorter > check > arguments > card                   | sorter > arguments > card; check while it waits                                 |
| Lookup, Online off            | reply > sorter > look > check > answer              | reply > sorter > look > answer                                                  |
| Plain question                | reply > sorter > look > answer                      | unchanged (see "Not cut")                                                       |

1. **The check beside the card** (decide.ts `defer`/`confirm`, assistant.ts). The "was it asked
   for" check (askedForPick) no longer stands between a tool's pick and its card: the arguments are
   filled right after the sorter (streaming into the draft card), the card with its buttons goes up,
   and the check runs while it waits for a tap. If the check says the message did not ask for it
   (or asked for something the tool can't do), the card is taken back before any tap
   (approvals.ts `withdrawApprovalSince`; one asked for meanwhile is not shown), nothing is done,
   and the request goes on with the check's decision (an answer in words, the honest "can't", or
   the next tool). A tap that came first stands. The decision is the same as before by
   construction: `confirm` runs decideRequest again with every pass already asked read from a
   per-request memo, so only the check (and what follows from it) reaches the model. Only a call
   whose card waits for a tap is checked this way (approvals.ts `wouldAsk`); a call that would act
   with no card, an errand, a handoff to a task, a locked phone, a routine: checked first, as before.
   Saves one pass (~1.5 s) before every card the approval gate shows (an alarm, a reminder, a new
   contact, a note, and a timer or other app while "Ask before using other apps" is on). Tools that
   show their own card (a message, a calendar event) are checked first, as before.
2. **Online off: no "was it asked for" check on a lookup.** With Online off a lookup is answered
   in words on the phone either way (assistant.ts `offlineFirst`), so the check changed only
   whether saved memory is read with the answer. Skipped (decide.ts `offline`); a person who may be
   at risk still gets the support answer from the look (`support` on an offline lookup). ~1.5 s off
   every offline lookup (the app's default).
3. **The argument pass reads the last exchange only when the request replies to it** (the reply
   pass said so: `decision.previous`), or for a part of a split request or a task's step (the part
   before it). Before, every argument pass in an active chat read it (~115 tokens: 358 tokens in
   3.6 s after an answer against 195 right after a start). The list of recent things still goes
   with it, so "that" and "it" still resolve. The expect bench mirrors it.
4. **The blind runner keeps the chat** (bench/llm/ask.py `kept`, blind.ts): a chat answer's earlier
   turns are read before the clock starts, as the phone's kept chat holds them, so a turn's
   first_output is its own message's read and not the whole chat's again. It also sorts as the app
   now does (Online off, the check beside the card), so its card timings are the phone's.

**Expected on the Pixel 5 (warm, Online off; from the per-pass numbers above).**

| Row                            | Before | Expected                                                                                           |
| ------------------------------ | ------ | -------------------------------------------------------------------------------------------------- |
| Alarm card after a chat (R5)   | 12.8 s | draft ~2.8 s, card ~7 s (~9.5 s the first time a tool's prompt is read after install: `base read`) |
| Reminder card (R6)             | 11.9 s | card ~7 s                                                                                          |
| Alarm right after a start (R2) | 9.7 s  | card ~8 s                                                                                          |
| Lookup, Online off (R4)        | ~11 s  | first word ~9.5 s                                                                                  |
| Plain question (R3)            | ~6.5 s | unchanged                                                                                          |

**Bench time.** decide, fill and multi run decideRequest and the argument step as before (no
`defer`, no `offline`): the same passes, so the same scores and times. The latency test
(`__tests__/latency-passes-test.ts`) shows the alarm's card after sorter and arguments only
(~4.7 s against ~5.6 s in its Pixel 5 model), a check that takes the card back, and the offline lookup
with one pass fewer.

**Not cut, with reasons.**

- **The care look before a plain answer.** Streaming the answer and dropping it if the look vetoes
  would show an ordinary answer first to a person the look finds may be at risk (its A), which is
  what the look is for; its other letters change the answer's note, so a streamed answer would be
  written again. It stays before the answer.
- **Merging the look or the check into the sorter.** The sorter's kept prompt is ~3,700 of the
  model's 4,096 tokens (decide.ts sortBudgetTokens): there is no room for the look's ~300-token
  instructions, and a second word from the sorter needs the decide bench's held-out set to hold.
- **The reply pass.** Its answer decides whether the sorter reads the last exchange; sorting
  without it first and again with it would add a pass to every follow-up.
- **The first read of a tool's argument prompt** (`base read chars=520 … savedMemory=saved`, 1.4-2.6 s):
  once per tool and prompt version, then loaded from disk. Reading every tool's prompt ahead of use
  would be idle work.

**Battery, RAM, idle.** No new background work and no new kept prompt: the check runs once per
tool request as before, only later; the memo lives for one request. A check that takes a card back
costs the argument pass that was not needed (rare: the request named a tool without asking for it).
