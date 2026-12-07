# Retest: head-to-head assistant benchmark (bench/h2h)

Nothing in the app changed; this is a benchmark. The phone part is the protocol itself.

1. Take the phone (`scripts/phone-lock.sh take h2h`) and follow `bench/h2h/PIXEL-PROTOCOL.md` for
   `gemini`, `chatgpt` and `sidekick` (the owner's setup list first).
2. Pass: `bash bench/h2h/pixel.sh score gemini chatgpt sidekick` prints one row per assistant with
   success, time to first useful output and to done, offline and cost, and writes
   `bench/h2h/results/pixel-report.md`. Every task appears in each assistant's table with a grade.
3. Check by eye three graded rows per assistant against the screenshots kept beside the answers
   (`results/pixel-<assistant>/run/<id>.png`): the grade must follow the task's pass rule.
4. Emulator side: `gh workflow run android-emu.yml -f flows=h2h` (or a push to `android-emu/h2h` with
   `Emu-Flows: h2h`); each `android-emu-h2h-<part>` artefact has `h2h/report.md`.
