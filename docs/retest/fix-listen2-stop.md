# Retest: Stop by voice with short words (fix/listen2-stop)

Nothing here was tried on a real phone. Android only (iPhone has no Listen).

Setup: Listen on, the owner's voice known, Speak answers on. Ask for a long answer ("Tell me a
long story about a lighthouse").

1. **[DEVICE: barge-in by voice, bystander]** Owner "Stop." once, over the answer.
   Pass: `barge-in voice check: similarity P, without Sidekick's voice R (N ms, M ms of speech
from before the clip, …)`, with N larger than vc23's 256–384 ms. If P and R are under 0.30, the
   voice stays turned down for about 2.5 s and then comes back up.
2. **[DEVICE: barge-in by voice, bystander]** Owner "Stop." then, within about 2 s, "Stop." again.
   Pass: a second check line with `…, K ms of it said just before, …` (the first clip pooled in),
   then `barge-in (owner's voice)`, and the answer stops. Note P/R (vc23 "Stop, stop.": 0.40).
3. **[DEVICE: barge-in by voice, bystander]** Owner "Stop, stop." Pass: stops, as on vc23.
4. **[DEVICE: barge-in by voice, bystander]** Bystander (another voice) "Stop.", then "Stop." again within 2 s.
   Pass: both checks stay under 0.30 (pooled too), the voice comes back up, the answer goes on.
5. **[DEVICE: barge-in by voice, bystander]** "Stop, please stop." with background talk playing. Note P/R and whether it stopped
   (vc23: 0.13/0.12, 0.09/0.08, 0.03/-0.00, not stopped). Pooling isn't expected to fix a clip that
   is mostly the background talk; report the scores.
6. **[DEVICE: barge-in by voice, bystander]** With background talk playing and nobody talking to Sidekick, let an answer play to the end.
   Pass: it is not stopped; the voice may dip while the talk is loud.
