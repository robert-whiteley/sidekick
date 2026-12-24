# fix/emu-floors: a scored emulator group fails when its answers are missing or far too few are right

Nothing to try on a phone: only the emulator checks and their scoring change.

1. **[CLOUD: android-emu.yml]** Each `chat_*` and `video_*` job ends with `<group>: N/M right, K answered`. Under
   its floor it also prints `below the floor`, with fewer than half read `too few answers read`, and the job is red.
2. **[CLOUD: expect_home]** "Take me home" fails when no answer was on the screen.
