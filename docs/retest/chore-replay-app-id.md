# Retest: the replay APK installs next to the Play build (chore/replay-app-id)

Not tried on a phone. CI builds the APK; nothing here was run on a device.

1. **[CLOUD: replay-apk.yml]** Run "Replay APK" (`replay-apk.yml`), download `sidekick-replay-apk`. The job's last step says
   "replay camera present" (it also fails if the APK is not `app.ondevice.sidekick.replay`).
2. **[EMU]** With the Play build installed, `adb install -r app-debug.apk`. Pass: it installs without
   uninstalling anything; the launcher shows both "Sidekick" and "Sidekick Replay".
3. **[EMU]** `adb shell pm list packages sidekick` lists `app.ondevice.sidekick` and `app.ondevice.sidekick.replay`.
4. **[EMU]** Open Sidekick Replay: it starts as a fresh install (own data and models). Grant permissions with
   `adb shell pm grant app.ondevice.sidekick.replay <permission>`.
5. **[EMU]** `scripts/video-fixtures/push-to-phone.sh` then `replay.sh` as in `feat-vid-rig.md`. Pass: `[replay]`
   lines in logcat.
6. **[EMU]** The Play build is unchanged: its data is intact and `am start -a dev.sidekick.debug.REPLAY` still
   finds no activity.
