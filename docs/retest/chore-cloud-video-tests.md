# Retest: the video checks in the cloud (chore/cloud-video-tests)

**[CLOUD: video_live]** Nothing to do on the phone. The checks run on GitHub's emulators.

1. **[CLOUD: video_live]** Start them: `gh workflow run android-emu.yml --ref <branch> -f flows=video` (the whole group), or one of
   `video_live video_walk video_desk video_keys video_count video_signs video_files` (`-f flows="video_desk"`).
   Pass: the jobs `video-fixtures` (the videos match their truth files and rebuild identically), `video-apk` (the debug
   build has the replay activity) and `video (<group>)` finish; each job's summary and its artifact `android-emu-<group>`
   hold `results.txt`: one line `video_<group>: N/M right, K answered; missed ...` with a `miss` line (question, why, the
   answer) for each wrong one, `video_<group>.jsonl` (every answer), `video.log` (the replay camera's log) and a screenshot
   per question.
2. **[CLOUD: video_live]** `video_live` also checks the replay camera itself: lines `G17` (start second), `G15` (speed 2), `G12` (frame lag) and
   `G16` (end of a video that does not loop) in `results.txt`, each ending in a measurement.
3. **[CLOUD: model-benches.yml]** `gh workflow run model-benches.yml --ref <branch> -f bench=video` (or `all`, which now includes it): the answer pass on
   frames of the same videos, one line `video N/M (L .., R .., ...)`.

The scores are the emulator's CPU on the same model, one run per question: read them as a measurement (a miss line says
why), not as a pass mark; `VIDEO_FLOOR` (a share, in the workflow's environment) turns one into a gate once a baseline is
known. Nothing here was tried on a real phone.
