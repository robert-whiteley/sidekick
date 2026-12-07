# claude/quiet-hours-owner-voice: settings text boxes save on blur, short replies keep the owner's voice

Build under test: the one after d00fc85. Nothing here was tried on a phone from the build session.

## Settings text boxes (settings-fields-save-on-blur)

1. **[DEVICE: quiet hours time box on the Pixel]** Settings, Privacy (Auto-pause), Quiet hours on. Tap the start box, type `23:30`, then close the keyboard with the back gesture (do not press Enter). Leave the screen and come back. Pass: the box still shows `23:30` (the old time is not put back). Repeat by tapping another box instead of closing the keyboard, and with the end box.
2. **[DEVICE: quiet hours time box on the Pixel]** Type `25:99` in the start box and close the keyboard. Pass: a red line under the boxes says `Start time not saved: use a time like 22:00 or 7:30.`, the box still shows `25:99`, and the saved start time is unchanged on coming back. Type `22:00` in the end box too: that one saves while the start still shows the message.
3. **[DEVICE: other settings text boxes on the Pixel]** Wake word (Settings, Assistant): type a new word, close the keyboard. Pass: `Wake word set to "..."` shows without pressing Enter or Save. Type letters it cannot spell (`Héy 123`): the message says it cannot be used and the box keeps what you typed. Also check the SearXNG address and a news feed address (Online lookup), a place's new name (Location, Rename) and a person's name and notes (a person's page): each is kept on closing the keyboard.

## Short replies in the owner's voice (voice-owner-short-clips)

4. **[DEVICE: owner voice on short replies on the Pixel]** With the owner's voice learned and the app listening, say `Hey Sidekick` and stop, then in the owner's own voice say a short answer to the follow-up (a name such as `Sam Lee.`, or `Yes.`). Pass: the logcat line `only the wake word in this line; the question comes next` and then the reply is answered; no `not the owner's voice (similarity ...)` line. Repeat 5 times, also with the phone a metre away.
5. **[DEVICE: another voice still rejected on the Pixel]** Have a second person say `Hey Sidekick`'s answer for you: after the owner's `Hey Sidekick`, the second person speaks a full sentence (3 s or more), then the owner's call is repeated and a short word is said by the second person. Pass: with another voice's full line in between, the short reply is not taken (`short reply not taken as a question (similarity ...; another voice since the owner's ask ...)`). Known gap, not a pass or fail: a second person whose only words after the owner's lone `Hey Sidekick` are one short word is taken as the owner's reply (their voice is not heard long enough to tell).
