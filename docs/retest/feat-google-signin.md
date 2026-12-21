# Retest: Google sign-in for Gmail send and Drive backup (feat/google-signin)

Owner decision, 21 Dec 2026: build Gmail send and Drive backup with Google sign-in, narrowest
scopes only (`gmail.send`, `drive.file`; `tasks` for the existing Tasks sync). Android signs in
through Google Play services (`GoogleAuth.kt`). iPhone signs in through Google's own page in Apple's
sign-in sheet (`src/integrations/google.ts`, `GoogleSignIn.swift`), with PKCE and the refresh token
in the keychain. Before these rows the owner completes `docs/OWNER-GOOGLE-SIGNIN.md` Steps 1 to 7,
with the test account added as a test user.

1. **[DEVICE: Android Google sign-in]** Pixel 5, store build from Play (internal track). Settings →
   Connections → Email → turn on "Send emails from Sidekick". Pass: Google's account chooser, then
   a consent screen naming Sidekick and "Send email on your behalf"; allow; the switch stays on. Log:
   no `[google] gmail sign-in failed`.
2. **[DEVICE: Android Google sign-in]** Type `Email <a second test address> that the test worked`,
   tap Send on the card. Pass: "Email sent", and the mail is in the other account's inbox.
3. **[DEVICE: Android Google sign-in]** Settings → Connections → Google Drive backup → Back up to
   Google Drive. Pass: consent for "only the specific Google Drive files you use with this app";
   a backup runs; drive.google.com shows one `Sidekick backup …` file. Restore from Drive lists it.
4. **[DEVICE: Android Google sign-in]** Replay build (`app.ondevice.sidekick.replay`) after line C
   of Step 3. Same as row 3. Pass: no "Google does not recognise this build".
5. **[DEVICE: Android Google sign-in]** Turn airplane mode on, then send an email as in row 2. Pass:
   "Waiting for internet; it sends by itself", and it sends once back online.
6. **[DEVICE: iPhone Google sign-in]** iPhone build with `iosClientId` set. Settings → Connections →
   Email. Pass: the row is offered (not "Not on iPhone yet"); turning it on opens Apple's sheet
   ("Sidekick wants to use google.com to sign in"), then Google's page with Sidekick and "Send email
   on your behalf"; after Allow the switch stays on. Then row 2 on the iPhone: Pass: sent from Gmail,
   not the Mail app.
7. **[DEVICE: iPhone Google sign-in]** Close the sheet with Cancel when turning on Drive backup.
   Pass: "Google sign-in was cancelled, so it stays off." and the switch is off.
8. **[DEVICE: iPhone Google sign-in]** After row 6, force-quit Sidekick, wait over an hour, send
   another email. Pass: no sign-in sheet (the saved sign-in is refreshed silently).
9. **[DEVICE: iPhone Google sign-in]** Turn "Send emails from Sidekick" off. Pass: Sidekick no
   longer appears for Gmail at https://myaccount.google.com/permissions (it was revoked), and an
   email asked for now opens the Mail app filled in.
10. **[DEVICE: iPhone Google sign-in]** A build without `iosClientId` (today's). Pass: the Google
    rows say "Not on iPhone yet: Google sign-in isn't set up for iPhone"; emails open the Mail app;
    nothing else changes.

Fail: any scope on a consent screen other than the three above; any request to a host that is not
Google's; a switch that stays on after a refused sign-in.
