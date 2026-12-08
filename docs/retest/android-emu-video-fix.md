# Retest: android-emu/video-fix (PR #320)

Pixel, Live on, walk past a sign and a few gates, then stop.

1. Put the keys down on camera, then ask "Where did I leave my keys?". Pass: the answer names the
   place; the log may show `[recall] none stood out: checking the nearest 2` and then `N hits`.
2. Ask "How many gates did I pass?". Pass: `[recall] N hits sightings=N` with N the gates passed.
3. Ask "What was in the red box?" (past tense). Pass: `[decide] look args … earlier=true` and
   `[look] plan recall`, not `plan live`.
4. Ask a question with no photo after a photo question that got a closer look. Pass: the answer is
   never the bare word LOOK; at most `[look] a closer look asked with none to give: asked again`.

Not tried on a phone from the cloud session.
