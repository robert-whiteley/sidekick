# Retest: head-to-head assistant benchmark (bench/h2h)

Nothing in the app changed; this is a benchmark. The phone part is the protocol itself.

1. **[DEVICE: Pixel run of Gemini, ChatGPT and Sidekick]** Take the phone (`scripts/phone-lock.sh take h2h`) and follow `bench/h2h/PIXEL-PROTOCOL.md` for
   `gemini`, `chatgpt` and `sidekick` (the owner's setup list first).
2. Pass: `bash bench/h2h/pixel.sh score gemini chatgpt sidekick` prints one row per assistant with
   success, time to first useful output and to done, offline and cost, and writes
   `bench/h2h/results/pixel-report.md`. Every task appears in each assistant's table with a grade.
3. Check by eye three graded rows per assistant against the screenshots kept beside the answers
   (`results/pixel-<assistant>/run/<id>.png`): the grade must follow the task's pass rule.
4. Emulator side: `gh workflow run android-emu.yml -f flows=h2h` (or a push to `android-emu/h2h` with
   `Emu-Flows: h2h`); each `android-emu-h2h-<part>` artefact has `h2h/report.md`.
5. Comparison tables: `python3 bench/h2h/score.py judge-export <results files> /tmp/sheet.json`, a
   grader who did not run the tests fills the 0–10 scores, then `score.py caps … --judged
/tmp/sheet.json` gives the rows of `docs/research/assistant-comparison-tables.md`. Pass: every
   row has a measured cell for each assistant run, with n.
6. **[DEVICE: the skipped tasks by hand on the Pixel]** Tasks marked `skip:` for the emulator (wake word, lock screen, keyboard, widget, shortcuts, car,
   watch, notification reply, ringing call, smart home, music, voice chat, interpreter, TalkBack)
   are run by hand on the phone as `PIXEL-PROTOCOL.md` section 4 says.
7. **[DEVICE: a person re-grades the saved Pixel screens]** Pixel grades: `bench/h2h/results/pixel-2026-12-07-grades.json` holds the 0–10 grades of the 7 Dec
   Pixel runs (PR #335) with the rubric. A person who did not run the phone re-grades from the saved
   screens in `bench/h2h/pixel-results/` without looking at the file first; pass: no grade differs by
   more than 2, else the two talk it through and the file is corrected.
