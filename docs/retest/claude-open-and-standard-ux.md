# Retest: opening the app, standard phone behaviour (claude/open-and-standard-ux)

Logic is covered by unit and component tests; the phone checks below need a real device.

## A clean chat after a gap

1. **[DEVICE: open after a pause on the Pixel]** Swipe the app away, wait over four hours, open it. Pass: an empty chat, no scrolling into history; Earlier conversation shows the past.
2. **[DEVICE: open after a pause on the Pixel]** Swipe the app away, reopen within minutes. Pass: the chat shows the latest message, never mid-history.

## Standard phone behaviour

1. **[DEVICE: standard behaviour on the Pixel]** Back closes a sheet, dialog and the chat search before leaving; a scrim tap closes; swiping a sheet down closes it; scrolling the chat hides the keyboard; pulling down loads earlier messages.
2. **[DEVICE: standard behaviour on the Pixel]** A phone number and an email in an answer open the dialer and the mail app. The screen sleeps normally except in the camera and voice chat.

## Menu and header

1. **[DEVICE: menu and header on the Pixel]** Menu: tap outside closes it; icons; no New chat; Context control; larger online pill; Off the record is one button.

## Camera

1. **[DEVICE: camera on the Pixel]** The camera opens full screen, and a follow-up after a photo keeps the photo as context.

## Errors

1. **[DEVICE: errors on the Pixel]** Errors show friendly words only.

## Messages

1. **[DEVICE: messages on the Pixel]** No retry button anywhere; the speaker icon stops the voice and shows a stop state; leaving the chat stops the voice; a double tap on Send sends once.
