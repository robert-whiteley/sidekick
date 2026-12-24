# Retest: fix/camera-memory

With pictures kept in the camera's memory, a question about something the person may have seen looks
through them, wherever the sorter would have sent it. An answer that says the app cannot see, or has
no access, while pictures are kept is replaced by the app's own words a moment later.

Take the phone's lock first (`scripts/phone-lock.sh take <your-name>`).
Log: `adb logcat -v time ReactNativeJS:I SidekickLlm:I '*:S'`. Keep the app's data.
The `[decide]` line ends in `seen: look` where the check moved a request; its state line says
`pictures stored`.

1. **[DEVICE: Pixel 5, release build]** With the camera on, put a small object down in view on a
   table and walk past a few parked cars and a sign. Turn the camera off and start a new chat.
   Ask, typed: where that object was put. Pass: the camera's memory answers; no file picker opens.
2. **[DEVICE: same]** Ask how many cars there were, and what the sign said. Pass: each looks through
   the pictures. A count it is not sure of may say so; it never says it cannot see or has no access.
3. **[DEVICE: same]** Repeat 1 and 2 in two other languages. Pass: the same.
4. **[DEVICE: same]** Ask: where a named document is on the phone; where you are now; how many
   players a football team has; what somebody told you yesterday. Pass: none goes to the camera.
5. **[DEVICE: same]** Delete the camera's pictures, then ask 1 again. Pass: it says what it does
   without pictures; nothing claims there are any.
6. **[DEVICE: same]** Note the time to the first word of a plain question with pictures kept and
   with none, three times each. Pass: about one short pass apart (`pass=asked`).
