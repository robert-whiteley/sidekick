# Retest: photos, files and email attachments to other people (feat/int-send)

Nothing here has been tried on a real phone yet. Do these on Android and on the iPhone. A pass is the
screen or the log line named; "card" is the draft card in the chat.

## Android

1. **[DEVICE: WhatsApp with a real account]** **Photo to WhatsApp.** Attach a photo in the chat (paperclip or camera), then ask "send this to Chloe on WhatsApp".
   Pass: a card titled "Message to Chloe, 1 photo (WhatsApp)" with a thumbnail, the file name and size, and the line
   "Opens WhatsApp with 1 photo. You choose who gets it there ... Sidekick can't check it". No countdown runs and
   nothing is read out for a read-back. Tap Send: WhatsApp opens with the photo; you pick the chat and tap Send there.
2. **[DEVICE: Telegram and Signal with real accounts]** **Several routes.** Repeat with Telegram, Signal and "text" (Messages). With no app named, the phone's share sheet
   opens and the card says "You choose the app and the person there".
3. **[DEVICE: a Gmail account]** **Email with a file, Gmail set up.** Find a PDF ("find my latest invoice"), then "email that to <your address>".
   Pass: the card says "Sidekick sends this email from your Gmail to <name> (<address>) with 1 file". Tap Send: the email
   arrives with the PDF attached and no other attachment.
4. **[EMU]** **Email with a file, Gmail not set up** (or the switch off in Connections). Same request. Pass: the card says
   "Opens your email app addressed to ... You tap Send there"; Gmail opens addressed with the file attached.
5. **[EMU]** **Photo you take.** "Take a photo" in the app, then "text it to Sam". Pass: the last photo is attached (`last`).
6. **[EMU]** **Pick.** "Send Priya a photo, I'll choose": the system file picker opens; choose two photos. Pass: the card lists both.
7. **[EMU]** **Nothing to attach.** Ask "send it to Sam" with nothing attached and nothing found. Pass: Sidekick says what is missing and
   makes no card; no other photo is picked up.
8. **[EMU]** **Never by accident.** With Settings > Connections > sending set to "instant" and then "countdown", repeat step 1.
   Pass: the card still waits for a tap on Send.
9. **[EMU]** **Later.** "Send this photo to Sam at 6pm". Pass: Sidekick says it can't schedule a photo or file.
10. **[DEVICE: a Gmail account]** **Offline email.** Turn on airplane mode and send step 3. Pass: "No internet: try again when you are online" (not queued).

## iPhone

1. **[DEVICE: iPhone]** Attach a photo, "text this to Sam". Pass: Messages opens addressed to Sam with the photo and text; the card said
   "Opens Messages addressed to Sam ... You tap Send there". Close without sending: the card says nothing was sent.
2. **[DEVICE: iPhone]** "Send this to Chloe on WhatsApp": the share sheet opens with the photo; pick WhatsApp and the chat there (the card said so).
3. **[DEVICE: iPhone]** "Email this PDF to Tom": Mail opens addressed with the PDF attached (needs a Mail account; without one the share sheet opens).
4. **[DEVICE: iPhone]** Text only: "text Sam I'm on my way" now opens Messages addressed with the text; "WhatsApp Sam ..." opens WhatsApp with the number and text.
5. **[DEVICE: iPhone]** Installed-app check: WhatsApp, Telegram, Signal, Gmail and Outlook are in `LSApplicationQueriesSchemes`.

## Log lines

No new log lines. Failures show on the card (status "Didn't work" and the reason).

## Declarations

- Play: none new (no accessibility service, no SMS or media permissions; files go through a `FileProvider` limited to the share folder).
- App Store: none new. No new usage descriptions (`NSPhotoLibraryUsageDescription` is already present).
