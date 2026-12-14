# Local run 14 Dec 2026: done (draft, updated as the run goes)

Pixel 5, USB, replay debug builds (fb8d947f, then main e43bc1b7 + #514). Results are in the retest files as
`Result 14 Dec 2026 (Pixel 5, …)` lines. PR: robert-whiteley/sidekick#509.

## Rows done and counts (so far)

TO_FILL_COUNTS

## Fixes made (PRs)

- #511 To-do delete picks the closest item or asks which; a failed sorter is logged. Merged.
- #512 Sorter: a request that overflows the context is sorted again without the last exchange. Merged.
- #513 Which contact: a choice copied in as the recipient asks again; Cancel works on a failed draft. Merged.
- #514 Volume shutter takes the keys of the camera's Modal window. Open; passes on the phone.
- #516 Alerts, sun and moon, holidays: a place the question never said means here. Open.
- #517 News: answered from the news sources; the encyclopedia is only the fallback. Open.
- #518 A number no contact has is looked for in what was asked to remember. Open.
  From 14 Dec 16:xx on, fixes are made in the cloud, not here (cloud session's instruction).

## Open failures for the cloud (no fix PR yet)

- `origin/main` fails `__tests__/fill-normalise-test.ts` ("the retry example for look does not show earlier as true"). It blocks merging main into this branch through the pre-commit hook.
- fix-wake-look row 1: `Not enough space left in the context window` (3722 + 391 >= 4096) is not caught by #512's `contextFull`.
- routing-1214 row 1: "Turn on Do Not Disturb until 8 tomorrow morning" is sorted as `routine`; "Catch me up" is sorted as a recap of the chat.
- claude-reply-window-yes row 2 / fix-listen2-reply row 4: a spoken "Yes." with the mic open sometimes leaves no log line at all.

## Skipped and why

TO_FILL_SKIPPED

## Owner to-dos

TO_FILL_TODOS

## Files and settings left in place (nothing deleted, as the cloud session asked)

- `~/sk-local`, `~/sk-fix`: git worktrees, with `node_modules` symlinked to `~/sidekick/node_modules`.
- Scratchpad copies of the replay APK and unpacked dex files, and `~/sk-test/` logs and screenshots.
