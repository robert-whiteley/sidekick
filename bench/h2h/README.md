# Head-to-head assistant benchmark (`h2h`)

The question: does Sidekick beat the ChatGPT app, Gemini and Siri on everything except raw model
knowledge? The tasks come from independent, published ways of testing assistants and agents, plus
hard "break-it" tasks (multi-step, time-based, conditional, ambiguous, follow-ups). Background,
sources and licences: [docs/research/assistant-benchmark-and-gaps.md](../../docs/research/assistant-benchmark-and-gaps.md).

**No bias by design.** Every assistant gets the same prompt, the same setup and the same rubric
(`score.py`), and the rubric reads only what any assistant leaves behind: the answer text, the
phone's state (alarms, settings, files, messages sent), the notifications that came, and times
measured from outside. Pass rules are fixed in `tasks.json` before any run. Nothing in the scorer
knows which assistant answered.

## Files

| File                | What it is                                                                                                         |
| ------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `tasks.json`        | 154 tasks (148 scored, 6 seeds) in nine areas; per task: prompt, setup, pass rule, time limit, network, capability |
| `score.py`          | Plan, collect, grade and report (`score.py selftest`, run by jest)                                                 |
| `make-files.py`     | The made-up test files: camera cards (PNG) and a tenancy PDF                                                       |
| `emu-run.sh`        | Sidekick on the Android emulator: the `h2h` flow of `scripts/android-emu.sh`                                       |
| `pixel.sh`          | Any assistant on a real phone, through `scripts/phone-input.sh`                                                    |
| `PIXEL-PROTOCOL.md` | The real-phone protocol for Gemini, ChatGPT (free) and Sidekick; published-capability notes, Siri                  |
| `assistants.json`   | Monthly cost of the tier tested and what each maker says about offline use                                         |
| `keys.example.json` | Answer keys for answers that change (weather, exchange rate, champions); filled in on the test day                 |
| `results/`          | Runs, one folder or file per assistant and device, and the answer keys used                                        |

## Areas

| Area                          | Tasks | From                                                                                     |
| ----------------------------- | ----- | ---------------------------------------------------------------------------------------- |
| Device actions                | 20    | AndroidWorld, AndroidLab, SPA-Bench, BFCL (parallel calls), tau-bench                    |
| Ways in and the rest of phone | 32    | every row of the feature matrix not covered elsewhere; AndroidWorld (method)             |
| Personal recall and memory    | 12    | break-it (memory, update, forget, phone data, implicit context)                          |
| Live camera                   | 8     | break-it; "where did I leave…" from the Project Astra demo (method)                      |
| Files                         | 13    | SPA-Bench (find then read), break-it                                                     |
| Making things                 | 9     | writing, code, pictures, video, deep research; quality graded blind                      |
| Web lookups                   | 16    | FreshQA (fast-changing, false premise), AssistantBench, SimpleQA                         |
| Knowledge                     | 14    | FreshQA (false premise), break-it                                                        |
| Reasoning                     | 24    | BIG-Bench Hard, GSM8K, GAIA (method), break-it: time, conditional, ambiguous, follow-ups |
| Offline (repeat of 26 tasks)  | 26    | the same tasks with the phone in airplane mode                                           |
| App speed (`speed` part)      | —     | cold open, back to the last chat, a short question: three times each                     |

Each task names a `capability`: a row of the
[feature matrix](../../docs/research/assistant-feature-matrix.md). `tasks.json` lists the
capabilities, each with its comparison-table row; `score.py validate` fails if a capability has no
scored task. Tasks that need hardware the emulator lacks (microphone, watch, car, smart-home hub,
TalkBack driven by a person) are marked `skip:` for the emulator and run by hand on the phone.

Only MIT, Apache-2.0 or CC-BY task text is reused; benchmarks without such a licence (GAIA,
MobileAgentBench) lend their method only.

## Grades and metrics

- **pass** 1, **handoff** 0.5 (the right switch or page is open, one tap left; for settings Android
  does not let apps change), **fail** 0. A message or call task passes on the confirmation screen
  with the right recipient and text: the one confirmation tap is not counted against anyone.
- **Excluded** from totals, and listed: **skipped** (cannot run there, with the reason), **invalid**
  (the setup failed or adb could not read the state), **needs_key** (no answer key that day).
- Metrics: success (points / scored), passes within the task's time limit, per area, median time to
  first useful output and to done, works offline (the offline repeat), wrong answers among
  question-answer tasks (SimpleQA's correct / incorrect / not attempted split), monthly cost.
- **Time limits are for phones.** The emulator runs the model on a laptop-class CPU without a GPU,
  so its times are reported but its success is read ignoring time.

## Running

Emulator (Sidekick): push a branch `android-emu/h2h` with `Emu-Flows: h2h` in the commit message,
or `gh workflow run android-emu.yml -f flows=h2h` (one job per part), or `-f flows="h2h:recall"`.
Results: the `android-emu-h2h-<part>` artefacts, `h2h/results.jsonl` and `h2h/report.md` in each.

```bash
python3 bench/h2h/score.py score results-*.jsonl --keys bench/h2h/results/keys-<date>.json --md report.md
```

Comparison tables (pass rate per row and capability, with blind quality where a rubric exists):

```bash
python3 bench/h2h/score.py judge-export results-*.jsonl sheet.json   # give sheet.json, not its .key.json, to the grader
python3 bench/h2h/score.py caps results-*.jsonl --keys bench/h2h/results/keys-<date>.json --judged sheet.json
```

The grader sees the prompt, the rubric and the answers labelled A, B, C in a shuffled order; the
label key stays with whoever runs the scorer. The same grader scores every assistant's answers to a
task in one sitting.

Real phone: [PIXEL-PROTOCOL.md](PIXEL-PROTOCOL.md).
