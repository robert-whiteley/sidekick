# Retest on the Pixel 5: questions over what the camera kept

Nothing here was tried on a phone. The interval, gap, edge-walking, change and text logic and the
scan (with a made-up model) are unit-tested (`__tests__/ambient-test.ts`); the limits bench ran the
scan on generated frames on CPU (docs/BENCH.md, "Limits"). The picture models' ranking, the frame
vectors in the database and the task handoff are only checked on a phone. Log lines: filter the
phone's log for `[ambient]`.

Needed: a build with this change, the model loaded, Live camera on for a while (at least 20 minutes
with something coming and going in view: a pet, a person, a door), Remember photos on.

1. **[DEVICE: duration]** Ask "How long was the <thing> in view in the last 20 minutes?".
   - Pass: the chat says it is checking in the background (task name), the Tasks list shows
     "Looking through the camera (n/40)", and the answer gives a total, the stretches with clock times,
     "I looked at N of M kept frames", and two thumbnails (first and last sighting).
   - Note: `[ambient] duration kept=… looked=… stretches=… in N ms`, and whether the total is within a
     frame spacing of what you saw.
2. **[DEVICE: arrive and leave]** Ask "When did the <thing> arrive and when did it leave?".
   - Pass: first seen and last seen times within a frame spacing of the truth, or an honest "did not find".
3. **[DEVICE: how many times]** Ask "How many times did the <thing> come into view?" after two visits.
   - Pass: "appeared 2 times" with both stretches. Record if a visit is split or merged.
4. **[DEVICE: still there]** Leave a door open, then ask "Was the door left open?".
   - Pass: "was there at the last frame, since HH:MM" or "last seen at HH:MM, not in the frames after".
5. **[DEVICE: changes]** Move an object in view, then ask "Did anything change in the last 20 minutes?".
   - Pass: the change time is listed (frame vectors are read with `vec_to_json`; if no vectors come back the
     query form is wrong on this phone: record it).
6. **[DEVICE: nothing kept]** Ask about yesterday with the camera off all day.
   - Pass: "The camera kept no frames … so I can't tell."
7. **[DEVICE: stop and chat]** Start a scan, then ask "What is 7 times 8?".
   - Pass: the chat answers at once (the scan is a task and yields to the chat).
