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
5. **[DEVICE]** Right after "What does this sign say?": "Show me the image of it". Pass: "Here is the picture." with
   the picture of that sign, within about 10 s; log `[view] the picture just talked about is shown`. The same in a
   new chat.
6. **[DEVICE]** After a sign was read, "What colour is it?". Pass: answered in words, no picture shown instead.
7. **[DEVICE]** Cover the lens for a minute with Live on, then "Show me the sign I saw". Pass: never a black picture;
   the answer does not say it cannot show pictures.
8. **[DEVICE]** Attach one photo as a file, ask about it, then "What is the capital of Norway?". Pass: Oslo, nothing
   about the photo; then "What colour is it?" is about the photo again.
