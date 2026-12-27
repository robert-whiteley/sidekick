# Retest: a live question inside a running chat (fix/live-view-in-chat)

Not tried on a phone. Pixel 5, typed, Live (Seeing) on, a cool phone, one chat for rows 1 to 4. Logs: the
`[decide]`, `[stages]` and `[look]` lines, captured as in `docs/retest/perf-camera-args.md`. Before: 32 to 54 s
for all but the first question (`docs/retest/phone-results-1227.md`, "Camera questions").

1. **[DEVICE]** Still wall: "What do you see?" three times. Pass: `look_now` and `[look] plan live` each time, `args`
   under 2 s, total about 25 s. Write down the `[stages]` lines.
2. **[DEVICE]** The sign replay at 0.1x, same chat: "What does this sign say?", "Read that sign to me", "What is
   this?", "What does this sign say?". Pass: `look_now` at least three times in four, the sign read right.
3. **[DEVICE]** After the walk replay, same chat: "How many signs did I pass?", then "And how many doors?". Pass: both
   `do:look` with `earlier=true` and `[look] plan recall`.
4. **[DEVICE]** Right after row 3: "What does this sign say?". Pass: answered from the live view (a slow answer is a
   known limit; an answer about the past is a fail).
