# Retest: more of the phone checklists in the cloud (chore/cloud-emu-flows)

**[CLOUD: chat_phone]** Nothing to do on the phone. The checks run on GitHub's emulators, on main and on the train, not per pull request. Nothing here was tried on a real phone, and no emulator run of these flows has finished yet: expect the first runs on main to need fixes.

1. **[CLOUD: chat_phone]** Start them: `gh workflow run android-emu.yml --ref main -f flows=chat_phone` (also `chat_control chat_trust chat_start chat_files`, and `video_more` in the video group). Pass: each job ends with `results.txt` holding one line per question (`ok` or `miss` with the answer) and a screenshot per step.
2. **[CLOUD: chat_phone]** `chat_phone`: the About and Status rows (version against `dumpsys`, memory, storage, permissions, alarm, silent, dark mode, screen timeout, Android version, apps).
3. **[CLOUD: chat_control]** `chat_control`: Wi-Fi, airplane mode, battery saver, dark mode, rotation, screen timeout, developer options and wallpaper settings open the right page (log `phone_setting`); the alarm volume is set.
4. **[CLOUD: chat_trust]** `chat_trust`: "does not know" without a made-up number, the memory source line and none when memory is not used, sums and dates, a fact told again replaced, and the card cancel words in three languages.
5. **[CLOUD: chat_start]** `chat_start`: a question sent at once on a cold start, a double send, a question kept across leaving the app, the interpreter by chat and by its icon link.
6. **[CLOUD: chat_files]** `chat_files`: charts (bar, pie, line, other scripts) and every file type by chat; the folder picker is answered when it shows.
7. **[CLOUD: video_more]** `video_more`: Forget the last ten minutes, Keep video for a week, the screen locked during replay, airplane mode with a video link, and the recall questions of R9.

Scores are the emulator's CPU on the same model, one run per question; a miss line says why. `docs/NEXT-LOCAL-SESSION.md` lists what is left for the real phone.
