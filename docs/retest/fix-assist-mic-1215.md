# Retest: the assist key's mic no longer sends a stray word (fix-assist-mic-1215)

Phone finding (Pixel 5): opened from the assist key, the mic heard a stray word or noise and sent it as a message before the typed ask. Now an entry's listening is tentative: words go into the field, and they are asked only after a real utterance and a pause. **[DEVICE]** rows need the phone's microphone.

1. **[DEVICE: microphone]** Open Sidekick with the assist key in a quiet room and say nothing. Pass: after about 6 s the mic stops, nothing is sent, no message appears.
2. **[DEVICE: microphone]** Open it with the assist key and make a small noise (cough, tap the phone). Pass: nothing is sent; at most the fragment sits in the field.
3. **[DEVICE: microphone]** Open it with the assist key and start typing at once. Pass: listening stops, no stray message is sent, your typed text stays, and sending it sends only what you typed (plus any words heard before you typed, in the box).
4. **[DEVICE: microphone]** Open it with the assist key and tap the text box. Pass: listening stops; whatever was heard is in the box, unsent.
5. **[DEVICE: microphone]** Open it with the assist key and say "what is the weather today", then pause. Pass: after about 1.5 s it is sent and answered aloud, as before.
6. **[DEVICE]** The same for the tile and widget entries (listen), and the assist key with a screenshot (screen). Pass: same behaviour.
7. Tapping the composer's mic (not an entry) behaves as before: tap to dictate, Send arrow sends.

Log lines: `[listen] entry listening end: send|keep|drop|field touched`.
Automated: `npx jest __tests__/entry-listen-test.ts`.
