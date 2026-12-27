# Laptop: run the phone tests (27 December)

For a Claude session running on the laptop itself. Don't ask questions: decide technical matters, and stop only if the phone refuses to pair. If this session is not on the laptop, say so and stop.

The repo is `~/sidekick` in WSL Ubuntu, user robert (from Windows: `wsl -d Ubuntu -u robert`; check the name with `wsl -l`). Put `$HOME/.nvm/versions/node/v26.13.1/bin` first on PATH and leave `~/.npmrc` alone. adb is the Windows one, under `AppData\Local\Android\Sdk\platform-tools` of the Windows user OpenClaw. `gh` is logged in inside WSL.

1. Reconnect the laptop to the cloud sessions: from `~/sidekick` start `~/.local/bin/claude remote-control` in the background so it outlives this chat (`--help` shows the option that lets the cloud start sessions). No second copy. If it fails, note the exact error and go on.
2. Phone: a Pixel 5 on the same Wi-Fi, already paired. Its last address is in `~/.cache/sidekick-phone`. If that port is silent, scan ports 30000 to 49999 on the same address and `adb connect` to the open one. Only if pairing is refused, say in one line that a new Wi-Fi pairing code is needed.
3. Do the blocks of `docs/retest/phone-only-1227.md` in order. The build is artifact `sidekick-replay-apk` of Actions run 52121516478; if it is still going, wait with one background command. If it failed, write that and stop.
4. Branch `phone/results-1227` from main: after every block add row, pass or fail, times and log lines to `docs/retest/phone-results-1227.md`, commit and push. First push, before block 1: the result of step 1 and the phone's state. The coordinating cloud session reads it there.

Rules: phone lock first, released last. Test contacts only; never press Send or Call. Lowest volumes; cancel test alarms at once. Never bypass a hook or a refused permission: note it and go on. No secrets, personal data or model names in commits. Leave the business Chrome profile alone. Test and report only; fix no code. Read logs with grep or tail.
