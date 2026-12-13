# Retest on the Pixel 5: background tasks

Nothing here was tried on a phone. The logic is unit-tested (`__tests__/tasks-test.ts`) and the
emulator flows `tasks`, `tasks_limits` and `tasks_concurrency` (scripts/android-emu.sh) ran on CPU, where two conversations do not run at once (serial)
(docs/BENCH.md, "Background tasks"). Each item says what to read in the log (`adb logcat -s
ReactNativeJS | grep '\[task\]'`).

Needed: a build with this change, the model loaded, Listen off, Online off.

1. **[DEVICE: handoff]** Ask "Work out 18% of 64 and text the answer to Sam".
   - Pass: the chat says "Handing this to a task: <name>." with a "See the task" button and small grey "About N s" under it
     within about 10 s of Send (the plan pass and the name: log `[agent] … first steps`, `[task] handed off`).
   - Note the estimate and the real time (`[task] … in N ms`); the first estimates are guesses (14 s a step
     and 7 s a planner pass) and become the phone's own medians after 3 runs of each step.
2. **[DEVICE: Tasks button and page]** While it runs, the Tasks button (clock, top right) shows a ring that
   fills and a count. Open it.
   - Pass: the task is under Running with "<step> – N s", its steps ticked as they end, "Reading (2/6)" style
     counts once the find step has returned. Back in the chat the result line "✓ <name> — Draft ready" and
     the draft card with Send, which was not sent.
3. **[DEVICE: chat first]** Start a task, then at once ask "What is 7 times 8?".
   - Pass: the answer comes after the step running ends (log `[task] chat waited N ms for a task step`), and
     "Finishing a task step, then answering…" shows only when that is over a second. Record N for 0, 1 and 3
     tasks (the emulator's numbers are in docs/BENCH.md; a Pixel 5 step is 3 to 8 s).
4. **[DEVICE: ten at once]** Send ten mixed requests (the list in `flow_tasks_limits`).
   - Pass: every compound one becomes a task, quick ones (timer, alarm, to-do, a sum) answer in the chat at
     once, tasks run one at a time (`[task] width 1`), nothing is sent. Record the total time, peak memory
     (`adb shell dumpsys meminfo app.ondevice.sidekick`) and `adb shell dumpsys thermalservice` status.
5. **[DEVICE: leave the app]** Start a task, press Home, wait.
   - Pass (Android): a "Working on a task" notification shows, the task finishes with the screen off or another
     app in front, and a notification "<name> — Done" arrives (Settings › Assistant › Notify me about tasks,
     on). Nothing shows while the app is open.
   - Limit to find: Android allows this service about 3 minutes (`[task] background hold asked`). Start a task
     that takes longer (five items of reading) and see whether it is "Stopped when the app closed"; then Run
     again resumes from the step that was not done.
   - iPhone: the task goes on for about 30 s after leaving the app, then waits; opening the app shows it
     interrupted, Run again carries on.
6. **[DEVICE: a card from a task]** "Work out 5 times 5 and email it to Dave" then leave the app.
   - Pass: a notification "Needs you" arrives; back in the chat the line shows the task name and the Email
     draft card; nothing is sent until Send is tapped. A permission the task needs shows its card with the
     task name in front, and Run again from the Tasks list carries on after Allow.
7. **[DEVICE: restart]** Start a task, force-stop the app, open it.
   - Pass: the task shows "Stopped when the app closed" under Failed with Run again; its finished steps are not
     run again.
8. **[DEVICE: two at once]** Run `sidekick://bench?run=tasks&only=concurrency` (adb on a phone with the
   `bench-links` file) and read `[bench] tasks concurrency …`.
   - Expect: no faster together (as on CPU in docs/BENCH.md "Sub-tasks"); on the GPU backend it may differ,
     and then `ENGINE_PARALLEL_CHATS` in agent-concurrency.ts is the switch to try, with the width policy.
9. **[DEVICE: heat]** Ten tasks in a row on a warm phone: `[task] width 1: phone is warm` appears when
   hot and the queue slows, never fails.
