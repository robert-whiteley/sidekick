# 17. Owner decisions of 21 December 2026: web index, test phone, Wear OS, contacts, Google sign-in

Date: 2026-12-21 · Status: decided · Decided by: the owner, answering the coordinator's questions
on 21 Dec 2026 (plan audit `docs/PLAN-AUDIT-1221.md`, items 8, 11, 13, 21 and 22)

## 1. Offline curated web index: dropped

The question: the plan had an item (`app-curated-web-index`) for a curated, openly licensed
"reference web" kept on the phone and refreshed monthly. The owner's answer: **"Drop it
(Recommended)"**.

Why it was recommended:

- **Too small to be useful.** What fits on a phone next to the model (a few GB at most) holds a
  sliver of the web: a handful of reference sites, not the answers people search for (prices,
  local things, last night's result, today's news).
- **It goes stale.** A monthly pack is out of date for anything that changes, which is most of what
  people search for; a daily whole-web sync was already judged not feasible on a phone.
- **Every site's terms need legal review.** Each domain's licence and terms would need checking
  before redistribution, plus a takedown route.

What stays: the in-app browser the person drives (decision 16) and the open sources already in the
app (Wikipedia and Wikivoyage packs, Wikidata, DuckDuckGo instant answers, weather, feeds and the
rest of the keyless live-info sources). Ledger: `app-curated-web-index` is `declined-by-owner`.

## 2. Newer test phone for the bigger-model comparison: not bought

The question: the model comparison (`devtest-model-compare`) needs a phone with 8-12 GB of memory
and a usable GPU, about £150-300 used. The owner's answer: **"No, skip it (Recommended)"**.

The comparison stays parked (`needs-hardware`). Nothing in the app waits on it: the app already
recommends and downloads the larger model on phones that report 12 GB or more
(`src/engine/model-catalog.ts`, `recommendedModel`: Recommended RAM 11,000 MB, which 12 GB phones
report as about 11.2 GB), and offers it from 8 GB.

## 3. Wear OS watch app: not now

The question: which extra store items to prepare; Wear OS needs a new device type set up in Play
Console (decision 12). The owner chose only "Save new contacts", so the watch app is **deferred**:
not built now, kept as a possible later item. The phone half (`WearRelay.kt`) stays as it is,
inert until a watch app exists. Ledger: `app-wear-watch-app` is `declined-by-owner` with that
answer; the note says deferred.

## 4. Save new contacts directly: build it

The owner's answer: **"Save new contacts"**. `add_contact` now shows a card that states every
detail to be saved, and the tap writes the contact straight into the phone's contacts
(`planSaveContact` in `src/integrations/contact-edit.ts`). The permission to change contacts is
asked on that tap the first time. When it is refused, the build does not declare it, or the
switch is off, the phone's own new-contact screen opens with the details filled in.

`WRITE_CONTACTS` needs no Play declaration form: it is not in Play's restricted groups, it has been
declared by every store build since changing and deleting contacts shipped (expo-contacts declares
it), and the Data safety answer stays "on-device only, not collected" (`docs/store/data-safety.md`).
So it is not held back in `blockedPermissions` like the Play-form permissions; a guard in
`__tests__/play-policy-test.ts` keeps it out of both that list and the forms build's list. The
owner's check is in `docs/OWNER-PLAY-FORMS.md`, Step 10. Phone retest:
`docs/retest/feat-write-contacts.md`. Ledger: `app-contacts-save-direct`.

## 5. Gmail send and Drive backup with Google sign-in: build it

The owner's answer to "Gmail sending and Google Drive backup need Google Cloud sign-in and
Google's review, which may cost money": **"You create the sign-in setup in Google Cloud and go
through Google's review. Why does it cost money? You can just give me the URL and I click the
button."**

It does not cost money with the scopes chosen. Google charges nothing for brand verification or
for sensitive-scope verification; only **restricted** scopes (for Gmail: reading, modifying or
full mailbox access) need the yearly third-party security assessment (CASA), which is what costs
money. Sidekick asks only for:

- `https://www.googleapis.com/auth/gmail.send`: send only, a **sensitive** scope (free
  verification: brand, privacy policy, a demo video and a short justification);
- `https://www.googleapis.com/auth/drive.file` (files Sidekick created) or
  `https://www.googleapis.com/auth/drive.appdata` (Sidekick's hidden app folder): **non-sensitive**,
  no scope review.

No restricted scope is requested. The build is on branch `feat/google-signin`, and the owner's
click-by-click guide is `docs/OWNER-GOOGLE-SIGNIN.md` (the URLs, the package name and SHA-1s to paste,
the consent-screen text, the privacy policy link and the demo video). Everything works without
signing in; Gmail and Drive are offered only to a person who signs in.
