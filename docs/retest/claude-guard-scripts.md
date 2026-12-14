# claude/guard-scripts: the Claude guard reads scripts that run adb

Nothing here runs on the phone: it is a hook for Claude sessions.

1. In a Claude session with the phone taken, write a script containing
   `adb shell pm clear app.ondevice.sidekick` and run it with `bash x.sh`.
   Pass: the call is blocked with "Never clear, uninstall or disable Sidekick on the test phone".
2. Run `scripts/phone-input.sh tap 200 800`. Pass: it still runs (the repo's own phone scripts
   are trusted when git says they are unchanged).
3. Run a script over 256 KB that mentions adb. Pass: blocked with "too large to check".
