# Retest: online lookup round 2 (feat/web-lookup-round2)

Nothing here was tried on a phone. Android log: `adb logcat -s ReactNativeJS`. Online lookup on.

1. **[DEVICE: creative ask stays offline]** Ask "What's a good name for a cat?".
   Pass: a list of names with no `[lookup] the model was not sure` line in the log, and the first
   word within the usual plain-answer time (it was 2.8 to 7.0 s with a lookup).
2. **[DEVICE: niche fact, the right page]** Ask "What city was Emily Dickinson born in?" and
   "What's the largest stadium by capacity in the world?".
   Pass: Amherst and the Narendra Modi Stadium, each with a source number and the sources under
   the answer.
3. **[DEVICE: a repeat costs no request]** Ask the question from step 2 again within 10 minutes.
   Pass: the same answer; the log's `[lookup] … sources … in N ms` shows a few ms for the search.
4. **[DEVICE: still a fact lookup]** Ask "When was the bass player of Miles Davis's first
   quintet born?".
   Pass: the log has `[lookup] the model was not sure: looking it up` (or the sorter's lookup),
   and no made-up date.
