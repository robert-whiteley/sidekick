# Retest: notifications, texts and calls (feat/int-notify)

Nothing here was tried on a phone while writing it. Android only (iPhone has no notification, text or
call access; nothing changes there). Use a test phone with a second app that can post a
notification (a messaging app, or a test notification).

## 1. Apps Sidekick may read

1. **[DEVICE: notification access, real apps posting]** Settings → Connections → Notifications. Notification access must be allowed (Allow card).
2. **[DEVICE: notification access, real apps posting]** Have two apps post a notification (for example a chat and an email). Reopen the page.
   - Pass: "Apps Sidekick may read" lists both, each switched on. An authenticator or password
     manager app, if installed and seen posting, is listed switched off.
3. **[DEVICE: notification access, real apps posting]** Switch the chat app off. Ask "what did I miss?".
   - Pass: the answer has nothing from the chat app. Ask "read my messages": nothing from it.
4. **[DEVICE: notification access, real apps posting]** Switch it on again and ask: it is back.
5. **[DEVICE: notification access, real apps posting]** A notification marked private on the lock screen (a banking app) is never read, whatever the list says.

## 2. Clear and snooze

1. **[DEVICE: notification access, real apps posting]** Post three notifications: two from one app (call it A), one from another (B).
2. **[DEVICE: notification access, real apps posting]** Say "clear my A notifications".
   - Pass: the reply says "Cleared 2 notifications from A. Nothing was deleted in the apps
     themselves." and only A's two vanish from the shade; B's stays. (Approval gate: while "Ask before
     using other apps" is on, a card asks first.)
3. **[DEVICE: notification access, real apps posting]** Say "snooze my notifications for 10 minutes".
   - Pass: the reply says it snoozed them for 10 minutes; they leave the shade and come back after
     about 10 minutes.
4. **[DEVICE: notification access, real apps posting]** Say "clear my notifications from Nobody".
   - Pass: "No notifications from Nobody to clear." and nothing is touched.
5. **[DEVICE: notification access, real apps posting]** Turn the chat app off in the list (section 1), post a notification from it, say "clear all my
   notifications": it is not cleared (Sidekick never touched it).
6. **[DEVICE: notification access, real apps posting]** Log: `[missed]` lines are not added; look for no crash in `adb logcat | grep SidekickNotification`.

## 3. Prominent disclosure

1. **[DEVICE: notification access, real apps posting]** Revoke Notification access (phone settings), then ask "what did I miss?".
   - Pass: the Allow card says what is read, why, that it never leaves the phone and that apps can be
     switched off; Allow opens the phone's Notification access screen.

## 4. Policy checks (nothing to tap)

- `__tests__/play-policy-test.ts` passes: no accessibility service, no unused SMS or call permission.
- Owner: the Play forms to submit are listed at the top of `docs/store/permissions-declaration.md`.
