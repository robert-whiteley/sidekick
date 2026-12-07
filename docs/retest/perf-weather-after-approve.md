# Retest: the weather after Approve answers without sorting again (perf/weather-after-approve)

Nothing here was tried on a phone. Android log: `adb logcat -s ReactNativeJS`.

What changed (`pending-request.ts`, `app-settings.ts offerBlockedSetting`, `assistant.ts`,
`location.ts`): a request refused because Online lookup is off keeps the words the tool router
wrote for it; after Approve it goes straight to the weather handler instead of through the
sorter and the argument step again. A new log line times the position and the forecast.

1. **[DEVICE: Online off, weather, then Approve]** Turn Online off. Ask "When will it next rain?".
   Tap Approve on the card once it works, and time from the tap to the answer.
   Pass: the log has `[decide] carried on with the request kept for the setting` and then
   `[weather] position in … ms; forecast in … ms`, with no second `[decide] weather …` line;
   the forecast answer shows within about 2 s of the tap when a position from the last 10 minutes
   is known (it was 18.0 s before this branch). Note the two numbers in the `[weather]` line.
2. **[DEVICE: no recent position]** Same as step 1 after the phone has not had a position for over
   10 minutes (location off and on again, or indoors for a while).
   Pass: `position in` shows up to about 4000 ms (the wait for a new fix), the answer still comes.
3. **[DEVICE: the same words later]** After step 1, ask "When will it next rain?" again.
   Pass: the log has the usual `[decide] weather` and args lines (the kept route is used once only),
   and the forecast comes from the cache (`forecast in` a few ms).
