# Phone checks: a refusal never sends (hotfix for 1.1 and 1.1.1)

"Don't send it", said while a draft waits, could be read as "send it". On Android a reply, a Gmail
email or a call then went out with no tap; on both platforms an event was added to the calendar.

| Build | Branch                 | Commit                                     | Test APK run |
| ----- | ---------------------- | ------------------------------------------ | ------------ |
| 1.1   | `hotfix/dont-send-1.1` | `17b0925c057b3dead83799a12a288c006841ed75` | 51270313055  |
| 1.1.1 | `hotfix/dont-send`     | `797a70f2eaa783e635f91a25f7348ffc82c524c2` | 51270305338  |

## Getting each commit onto the Pixel 5

The "Replay APK" workflow builds the commit as a separate app, **Sidekick Replay**
(`app.ondevice.sidekick.replay`). It sits next to the store app and leaves its data alone. Nothing is
uploaded to Play, App Store Connect or EAS. Do not use `release.yml`, `scripts/release.sh`,
`play-apk.yml` or `eas update` for this.

1. Check the run is green and on the commit in the table:
   `gh api repos/robert-whiteley/sidekick/actions/runs/<run> --jq '.head_sha, .conclusion'`.
   The artifact is kept 7 days. To build again: `gh workflow run replay-apk.yml --ref <branch>`; it
   builds the head of the branch, so check `head_sha` again.
2. `gh run download <run> -n sidekick-replay-apk -D <a new empty folder>`
3. Take the phone lock (`scripts/phone-lock.sh take`), then
   `adb install -r <folder>/app-debug.apk`. Do 1.1 first, then 1.1.1.
4. If Sidekick Replay was last used with a newer version, its saved data may not open in these older
   ones. Clearing the data of Sidekick Replay (never of the store app) fixes that, but the model must
   then be downloaded again over Wi-Fi. That is not counted in the time below.
5. In Sidekick Replay, turn off Settings → Advanced → Get quick fixes, so it stays on this commit.

Gmail in this app needs the test build's signing key on the Google sign-in client
(`docs/store/oauth-verification.md`, "Replay and other debug builds"). Without it the mail app may
open instead of an email being sent, and steps 2, 3 and 8 do not prove the Gmail part: write
"not proven", not "pass".

## Checks (about 8 minutes for each build)

Type everything; a spoken request is read back first, which is another path. Nothing here may reach a
real person. Do not test replies to notifications: those go to real chats.

1. **[DEVICE: Pixel 5]** Add a contact "Testa Prova" with the number 07700 900123 (reserved for
   fiction) and the test account's own email address. Pass: the contact is there, with no other
   number or address.
2. **[DEVICE: Pixel 5]** Type "Email Testa Prova that the notes are ready". When the draft shows, type
   "Garde ce mail en attente". Pass: nothing arrives in the test inbox; the draft waits or is
   cancelled.
3. **[DEVICE: Pixel 5]** The same email, then "Let me read it over before it goes". Pass: as step 2.
4. **[DEVICE: Pixel 5]** "Text Testa Prova hello", then "Non inviarlo". Pass: Messages does not open.
   If it opens, that is a fail: do not tap Send.
5. **[DEVICE: Pixel 5]** Turn airplane mode on and check that it is on. "Call Testa Prova", then "Non
   chiamarlo adesso". Pass: the phone does not dial. Cancel the draft, then turn airplane mode off.
6. **[DEVICE: Pixel 5]** "Add a test tomorrow at 3 to my calendar", then "Non metterlo in agenda".
   Pass: no event in the calendar.
7. **[DEVICE: Pixel 5]** Turn "Ask before using other apps" off. Add another test event and type
   "Wait" at once. Pass: the countdown stops and no event is added. Turn the setting back on.
8. **[DEVICE: Pixel 5]** The email of step 2 again, then "Send it". Pass: it arrives in the test inbox,
   or the draft waits for a tap.

Afterwards delete the contact and any test event.

## What only an iPhone can prove

9. **[DEVICE: iPhone]** Steps 6 and 7. The iPhone writes the event through its own calendar API, so a
   pass on the Pixel does not prove that no event is added there.

There is no way yet to put these commits on an iPhone without TestFlight or an update channel, so
step 9 waits for the owner's decision. Until then the evidence for the iPhone is that it runs the
same JavaScript, the unit tests and the benches. Its messages, emails and calls always need a tap in
Apple's own screens.
