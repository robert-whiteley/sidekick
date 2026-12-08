# Retest: chat restore of tool exchanges, and the llm-answer log line (Pixel 5)

Nothing here was tried on a phone by the agent that wrote it. Exchanges from before this build were
never saved, so only ones made after installing it come back.

## 1. Tool exchanges after a restart

1. Install the build. In the chat do each of: "translate good morning into French", "what is 12 times 7",
   "what is the weather", "set an alarm for 7 am", "add the dentist on Friday at 3 to my calendar" then
   tap Add, "text Sam I am late" then tap Cancel, "turn the sound off", then "say that again".
2. Leave one more card untouched: "add lunch tomorrow at 1" and do not tap Add.
3. Swipe the app away and open it again (a full restart).
4. **[DEVICE: chat after restart]** Pass: every question above is in the chat with its answer, in order.
   The maths, weather and calendar cards are drawn as cards (not plain words). The event card shows
   "Done" with its Open in Calendar button, the text card shows "Cancelled", the untouched card shows
   "Cancelled: not sent" and has no Send or Add buttons. The quiet reply ("turn the sound off") is a
   small faint line under your question. Fail: any of these exchanges is missing, or a card is back
   as plain words or with live Send or Add buttons.
5. **[DEVICE: search chat]** Pass: Search chat for "dentist" finds the event exchange.

## 2. The llm-answer line

1. Ask three questions in a row (one plain, one that uses a tool such as "what is 12 times 7").
2. Read the phone's log (tags `SidekickHw`, `ReactNativeJS`; lines with `[hw] llm-answer`).
3. **[DEVICE: llm-answer lines]** Pass: each line starts `[hw] llm-answer pass=<sorter|arguments|answer|side>`,
   the `ttft` differs from line to line (no value repeated across the passes), and a sorter pass shows a
   small ttft against a larger one for the answer. Fail: the same ttft on many lines (it was 13314 ms
   14 times), or no `pass=`.
