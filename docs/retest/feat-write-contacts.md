# Retest: save a new contact directly after the card (feat/write-contacts)

Owner decision, 21 Dec 2026: "Save new contacts" is built. Before, "add Zed to my contacts,
01632 960001" opened the phone's own new-contact screen and the person saved it there. Now a card
states every detail to be saved and the tap writes the contact into the phone's contacts
(`planSaveContact`, `src/integrations/contact-edit.ts`). The permission to change contacts is asked
on that tap the first time. When it is refused, or the build doesn't declare `WRITE_CONTACTS`, or
Settings → Connections → Contacts → "Save, change and delete contacts" is off, the phone's own
new-contact screen opens with the details filled in, as before.

Use only made-up test names and the reserved numbers below (01632 96xxxx is Ofcom's drama range).
Delete each test contact afterwards ("delete Zed Testperson from my contacts").

1. **[DEVICE: Android contacts]** Fresh install (or clear the app's permissions), contacts
   permission not yet given. Type `Add Zed Testperson to my contacts, 01632 960001, birthday 12 March`.
   Pass: the reply is "Tap Save on the card to add Zed Testperson (01632 960001, 12 March) to your
   contacts."; the card shows the same details; nothing is in Contacts yet. Tap Save: Android's
   contacts prompt shows once; allow it. Pass: the notice "Saved Zed Testperson (01632 960001,
   12 March) in your contacts. Tap to open." opens the contact, which has the number and the
   birthday. The log has `add_contact` with status done in Settings → Activity.
2. **[DEVICE: Android contacts]** With the permission given, type `Save Amy Testperson's email amy@example.org`. Pass: a card, no Android prompt on Save, the contact is saved with the email.
3. **[DEVICE: Android contacts]** Revoke Sidekick's contacts permission in the phone's settings, choose
   "Don't allow" on the next prompt twice so Android stops asking. Type `Add Bo Testperson, 01632 960002`. Pass: no card; the phone's new-contact screen opens filled in, and the reply says
   "Your Contacts app is open with Bo Testperson (01632 960002) filled in, so tap Save there to keep
   it." Saving there works.
4. **[DEVICE: Android contacts]** Permission askable again (clear it), type `Add Cy Testperson, 01632 960003`, tap Save and choose "Don't allow" on Android's prompt. Pass: the phone's
   new-contact screen opens filled in; the notice says Sidekick isn't allowed to change contacts and
   to tap Save there.
5. **[DEVICE: Android contacts]** Settings → Connections → Contacts → turn off "Save, change and delete
   contacts". Type `Add Di Testperson, 01632 960004`. Pass: no card; the new-contact screen opens
   filled in. Turn the switch back on.
6. **[DEVICE: iPhone contacts]** iPhone, contacts not yet allowed. Type `Add Ed Testperson, 01632 960005, birthday 3 April`. Pass: the card; Save shows iOS's contacts prompt once; allow;
   the contact is saved with the birthday in the Birthday field. Then repeat with contacts access
   turned off in iOS Settings → Sidekick → Contacts: no card, the new-contact form opens filled in.
7. **[DEVICE: Android contacts]** A routine that says "add a contact" is not offered (add_contact is
   never run from a routine). Pass: no card appears from a routine run.

Fail: anything written to Contacts before Save is tapped; a detail on the card that differs from
what is saved; no fallback screen when the permission is missing.
