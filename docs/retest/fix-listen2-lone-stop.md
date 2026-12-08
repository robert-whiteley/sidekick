# Retest: fix/listen2-lone-stop

A lone short "Stop." over a spoken answer stops it from context (the owner's decision after #238): a short clip the voice check can't attribute stops Sidekick's own output when it isn't Sidekick's own voice. Not tried on a phone; JVM tests only.

Setup: owner's voice enrolled, Listen on, spoken answers on, a long answer playing (e.g. "Hey Sidekick, tell me about the history of Rome").

1. **[DEVICE: voices in a room over a spoken answer]** Result 7 Dec 2026 (Pixel 5): **PASS**. Stopped at once (`barge-in (owner's voice)`, 0.39). `short, like Sidekick's own voice 0.19`, under 0.55. Owner says a single "Stop." about 3 s into the answer.
   Pass: the voice stops within about a second. Log: `barge-in voice check: … ; short, like Sidekick's own voice N (another voice under 0.55)` with N under 0.55, then `barge-in (short word over Sidekick, taken from context)` (or `barge-in (owner's voice)` if the voiceprint was enough).
2. **[DEVICE: voices in a room over a spoken answer]** Result 7 Dec 2026 (Pixel 5): **PASS**. Stopped, as designed: `like Sidekick's own voice 0.06` and 0.11, then `barge-in (short word over Sidekick, taken from context)`. A second person (not enrolled) says a single "Stop." over a new answer.
   Expected (accepted by design): it stops too, with the same log line. Ask again to resume.
3. **[DEVICE: voices in a room over a spoken answer]** Result 7 Dec 2026 (Pixel 5): **PASS**. Full clips (1504 ms) at 0.21 to 0.24, under 0.30; no barge-in; the answer went on. The second person talks over a new answer for several seconds ("I was saying to her that the shop closes at six…").
   Pass: the answer goes on; the voice check logs a full clip (1.5 s or more) under 0.30 and no barge-in.
4. **[DEVICE: voices in a room over a spoken answer]** Result 7 Dec 2026 (Pixel 5): **PASS**. Two whole spoken answers (10 s and 13 s) with no `taken from context` line. The third ask's wake word was not heard. Let an answer play with nobody talking, loud speaker, 3 answers.
   Pass: no `taken from context` line (Sidekick's own voice never stops itself). If one appears, note N in the `like Sidekick's own voice N` line before it.
5. **[DEVICE: voices in a room over a spoken answer]** Result 7 Dec 2026 (Pixel 5): **FAIL**. The other voice's "What's the weather?" (0.16) was `short reply taken: the owner's exchange, no other voice since`, then `[decide] do:weather`: answered. Fixed in PR #327 (a context stop now ends the owner's exchange); not yet rechecked on the phone. After step 2 (stopped by the other person), the other person says "What's the weather?" without the wake word.
   Pass: not taken as a question (`not the owner's voice … not taken as a question`): a context stop never counts as the owner's.

Note N from steps 1, 2 and 4 in the results: it shows how far 0.55 sits from Sidekick's own voice.
