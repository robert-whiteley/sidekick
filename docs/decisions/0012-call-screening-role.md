# 12. Caller ID and call screening (spike, not built)

Date: 2026-12-05

## Question

Can Sidekick say "who is calling?" without the call-log permission, and answer or decline calls
better, by holding Android's call-screening role (`RoleManager.ROLE_CALL_SCREENING`, a
`CallScreeningService`)?

## What the role gives (Android docs, from knowledge; not re-fetched in this session)

- A `CallScreeningService` is told of every incoming call before it rings (`onScreenCall`) and, from
  Android 10, of outgoing ones, with the number (`Call.Details.getHandle()`), and may allow, silence,
  reject or skip the call log for it. The number comes without READ_CALL_LOG, so it needs no Play SMS
  and Call Log form (the role is a default-handler role, which Play accepts).
- It does not give call audio, and an assistant cannot record calls (blocked by the OS and by Play).

## Why it is not built

1. **One app holds the role.** On a Pixel it is the "Caller ID & spam" app (Google Phone's own spam
   protection by default). Making Sidekick the holder switches off the user's spam filter and the
   business-name lookup they have today. That is a worse phone for the sake of one spoken sentence.
2. **The need is already met where it counts.** With READ_PHONE_STATE and the assistant role Sidekick
   already learns that the phone rings, and says the contact name when the number is known
   (`Calls.kt`). Without the call-log permission it says "Someone is calling". The role would only add
   the number for callers who are not contacts.
3. **Anything beyond naming the caller is risky.** Rejecting or silencing unknown numbers on its own is
   a decision that can make a user miss a real call (a doctor, a taxi); Sidekick is not a safety or
   call-blocking device (owner rule).
4. **Play review cost.** The role is allowed, but a second restricted-looking feature in the first
   declaration weakens the case for the SMS and Call Log form (row 1 of
   `docs/store/permissions-declaration.md`), which is the one that matters.

## Decision

Do not build it now. If wanted later: a `CallScreeningService` that only reads the number, always
answers "allow, no changes", looks the name up in contacts and tells `Calls.kt`; offered by a card
that says plainly that the user's current caller-ID app will be replaced. No new Play form; list it
in the store listing.

## Other things checked in the same pass

- **Reading texts without READ_SMS**: possible through notifications (done, `read_messages`); not
  possible for the full inbox.
- **Dismiss, snooze and clear notifications**: built (`NotificationHub.dismiss` / `snooze`); only for
  notifications Sidekick may read.
- **MMS (a picture in a text)**: no way to send it without being the default SMS app; handing the
  picture to the messaging app is a share intent, and belongs to the share-sheet work.
