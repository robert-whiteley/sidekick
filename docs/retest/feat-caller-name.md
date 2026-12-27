# Retest: Say who's calling (feat/caller-name)

The decisions are unit tested (`CallAnnounceLogicTest.kt`, `__tests__/caller-name-test.ts`); the setting's routing by voice was benched (`new-caller-*` in the decide bench, `new*:app_setting` in the fill bench, scored apart). Nothing here was tried on a phone. Ring the phone only from a second test phone or with the emulator's incoming-call tool: never call or text a real person.

## Android

1. **[DEVICE: notification access given; a test contact "Test Caller" for the second test phone's number]** Settings → Connections → turn on Say who's calling. Ring the phone from the test phone with Sidekick closed. Pass: about a second after the ringtone starts, "Call from Test Caller" is said once (not again while it rings). The phone's log, tag `SidekickCallName`, has `incoming call notification: said`.
2. **[EMU]** Ring the emulator with its console's `gsm call 5550100`, setting on. Pass: the number is said digit by digit ("Call from 5 5 5 0 1 0 0"); `gsm cancel 5550100` while it speaks stops the voice.
3. **[DEVICE]** Put the phone on vibrate, then silent, and ring it from the test phone. Pass: nothing is said; the log says `not said`.
4. **[DEVICE: two test phones]** Be on a call with test phone A, ring from test phone B (call waiting). Pass: nothing is said during the call.
5. **[DEVICE]** Turn on Do Not Disturb with calls blocked and ring it. Pass: nothing is said.
6. **[DEVICE]** Hands-free mode with "Answer calls by voice" on and the chat open, ring it. Pass: the caller is said once ("Call from … Answer or decline?"), not twice.
7. **[DEVICE]** Turn the setting off and ring. Pass: nothing is said.
8. **[DEVICE]** App language German, ring. Pass: "Anruf von Test Caller" in a German voice. With no German voice installed: "Test Caller" in the phone's default voice, and the log has `incoming call notification: said (another language's voice)`; `said` never stands there when nothing was heard.
9. **[DEVICE]** Turn the setting on with notification access not given. Pass: Android's notification access screen opens.
10. **[DEVICE]** Say "Announce who's calling" in the chat. Pass: an approval card for Say who's calling (it is critical); after Approve the setting is on. Known from the bench: the sorter took 1 of 5 such requests to the setting, so a miss here is expected; note which tool it went to.
11. **[DEVICE: WhatsApp on both test phones]** A WhatsApp voice call from test phone A. Pass: the caller's name from WhatsApp's call notification is said, unless WhatsApp is on Sidekick's blocked notification apps list.

## Cannot do

- iPhone: no app can see another app's calls (ADR 0006).
- If a phone's dialer posts no call notification at all, nothing is said.
