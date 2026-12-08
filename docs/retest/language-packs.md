# Retest: language packs (claude/language-packs)

A pack is what a language needs on the phone beyond the chat model: its speech-to-text model (several languages share one) and, on Android, the phone's own voice. Translating text needs no pack. Nothing here was tried on a phone; the emulator flow `language_packs` checks the list, the sizes and the suggestion without downloading anything.

## Android

1. **[EMU]** `scripts/android-emu.sh run language_packs` (the emulator workflow, group search; a push to `android-emu/language-packs` runs it): the packs step logs the made-up trip to France with no card before 30 minutes, one card with Download on Wi-Fi and Not now after it, none again, French "154 MB, shared with Spanish, German", Japanese "656 MB"; Settings → Assistant → Language packs opens with the languages, "Language packs use … on this phone" and the "When you travel" row. The page is also opened by the `screens` flow.
2. **[DEVICE: any Android phone on Wi-Fi]** Settings → Assistant → Language packs. Pass: every language has its size ("154 MB, shared with Spanish, German", "487 MB, shared with …", "656 MB" for Japanese, "250 MB" for Arabic, "375 MB" for Korean); tap Download on French: a bar shows, then Spanish and German also say "installed" (one model), and "Language packs use" shows about 207 MB, not three times that.
3. **[DEVICE: any Android phone]** Delete French. Pass: the card says it takes Spanish and German with it and what it frees; after Delete the three show their size again and "Language packs use" drops.
4. **[DEVICE: any Android phone]** In the chat say "download Japanese". Pass: it answers "Getting Japanese (656 MB)…" on Wi-Fi (or "will download when you're on Wi-Fi" on mobile data, with a card whose Use mobile data button starts it), and the packs page shows it downloading.
5. **[DEVICE: a SIM from another country, or Settings → Date & time → set the zone, with the phone's region unchanged]** Leave the app open for 30 minutes in that country, then open it. Pass: one card "You're in France. Sidekick will get French for offline interpreting when on Wi-Fi (154 MB)." (Ask me first: with Download on Wi-Fi), once; Not now takes the fetch off the list; it does not come back for that language.
6. **[DEVICE: battery under 50%, not charging, on Wi-Fi]** Accept a travel suggestion on Automatic. Pass: the pack's row says "Waiting for charging or more battery" and nothing downloads until the phone charges or passes 50%; on mobile data it says "Waiting for Wi-Fi" and uses none.
7. **[DEVICE: free space just above the phone's reserve]** Ask for a pack. Pass: "Not enough free space" and nothing is downloaded into the reserve.
8. **[DEVICE: kill the app after accepting a pack on Wi-Fi]** Pass: the system download goes on; within about 15 minutes (or on opening Sidekick) it is checked and unpacked and the notice "French is on your phone" shows.

## iPhone

9. **[DEVICE: an iPhone]** Settings → Assistant → Language packs. Pass: the page says the speech comes from iOS and nothing is downloaded; each language says "Heard on this iPhone" or "Not set up in iOS"; there is no Download button.

## Cannot do

- iPhone: there is no packs download (Apple's on-device speech and voices are installed in iOS Settings), no background fetch and no mobile-network country: the trip suggestion uses the time zone and, when the language is not heard on the phone, only points to iOS Settings.
- Android: the phone's voice for a language is installed by the phone's speech engine; Sidekick shows whether it is there and opens the phone's voice screen, but cannot fetch it, and its size is not counted.
- The travel check needs a mobile network or a time zone the phone changes by itself; flight mode and a Wi-Fi-only phone with a fixed zone suggest nothing.
