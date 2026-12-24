# Retest: a quick fix can reach a phone stuck in setup (fix-quick-fix-in-setup)

Sidekick looked for quick fixes only once setup was done, so a phone whose setup couldn't finish
(24 Dec 2026: a speech file replaced at its source) could never get one. After a file has arrived
wrong, setup now looks for one under the same rules as before: "Get quick fixes" on, Wi-Fi, at most
every 6 hours. The page says "Looking for a fix…" while it asks. What is sent doesn't change (privacy policy, item 7).

Rows (**[DEVICE]** needs the phone):

1. **[DEVICE]** Not testable without a published fix and a file changed at its source: checked by
   unit tests only. After the next quick fix, check that a normal phone still gets it as before.
