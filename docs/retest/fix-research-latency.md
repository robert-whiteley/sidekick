# Retest: research starts speaking sooner (fix/research-latency)

Nothing here was tried on a phone. Android log: `adb logcat -s ReactNativeJS`.

What changed: while the model plans the research, the request's own words are already searched
and up to 3 of their pages read; the plan's searches then go out together (news searches still one
after another) and each one's pages are read as soon as it answers. No prompt, tool or routing
change. Cloud model with the phone's delays: the report pass starts ~10 s into research instead
of ~16 s (`__tests__/research-latency-test.ts`).

1. **[DEVICE: research answer timing on the Pixel, Online on]** Ask aloud "Hey Sidekick, research
   how tidal power works and where it is used". Then type the same as a message.
   Pass: the `[research]` log line says `(model, one while planning)` and its `plan` + `search` +
   `read` total is about 6 s lower than before (1 Dec: voice after 28–38 s); `[ask] … voice after`
   is under 28 s. The report still has 4–6 numbered sources that cover the request.
2. **[DEVICE: research answer timing on the Pixel, Online on]** A news research ("research the
   latest news about the Artemis programme").
   Pass: the report cites news sources; the log shows the searches went out (status lines
   "Searching 1 of N" one after another); no "nothing found".
3. **[DEVICE: Online on, two researches in a row]** Ask two researches within a minute.
   Pass: the second either searches at once or shows "Waiting N s for Wikipedia's per-minute
   limit…" and then finds sources (never "I couldn't find anything online").
4. **[DEVICE: Stop]** Tap Stop while it says "Planning the research…".
   Pass: the bubble is marked Stopped, no report is written, nothing is saved.
