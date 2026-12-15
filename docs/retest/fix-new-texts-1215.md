# fix-new-texts-1215: asking for new texts

Pixel 5 test build with the SMS and call-log permissions on. Type each ask on its own; wait for the answer before the next.

## What changed

- A filter the model fills in ("from") is checked by shape: a short name, no sentence punctuation, not a copy of the request's own words. Anything else is dropped, so the list is not narrowed by it.
- A reply never puts such text in as a name ("Nothing new from ...").
- Clearing or snoozing notifications with a sentence in place of an app or person asks which, and never widens to all.
- When texts can't be read, the answer says so first and how to turn it on (assistant role, SMS permission, the Messages switch). Chat notifications from messaging apps, if any, follow under their own heading "These are chat notifications, not your texts". Other apps' notifications are never listed as texts.

## Rows

1. Sidekick holds the assistant role. Ask "any new texts?" (try also "gibt es neue Nachrichten?" and "did anyone write to me today").
   Expect: the unread texts, or "No new texts." Never "Nothing new from <your words>". With `[decide]` logging on, `read_messages` or `texts` shows no `from` echoing the question.
2. Assistant role switched to another app. Ask the same.
   Expect: "I can't read your texts yet: Sidekick needs to be your phone's assistant. Tap Allow below." Only messaging-app notifications (if any) follow, labelled as not texts. No Photos, Gmail or other app alerts.
3. Assistant role held, SMS permission denied in Android settings. Ask the same.
   Expect: it says the SMS permission is missing and where to allow it.
4. "Any texts from <a contact>?" Expect a filtered list or "Nothing new from <contact>."
5. "Clear my notifications from <app>" still works; "clear everything I got earlier today" with no app named asks "Which notifications should I clear?" or clears all only as before when the model gives no filter.

Known, not changed here: the sorter can still pick the catch-up tool (`missed`) for row 1; that tool reads all notifications and says so. No sorter prompt change was made.

Result: _not run yet_
