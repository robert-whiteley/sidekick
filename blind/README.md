# Blind testing

Tests written by a session that does not know the app, hidden from every session that fixes things, so
nobody tunes to them. The whole loop is in [docs/BLIND-TESTING.md](../docs/BLIND-TESTING.md); this
is the folder's contract.

| Folder      | Holds                                                          | Who may read it                     |
| ----------- | -------------------------------------------------------------- | ----------------------------------- |
| `cases/`    | one file per round, `<round>.json`: the hidden cases           | the blind writer and the judge      |
| `runs/`     | transcripts of the app on a round (on the branch `blind-runs`) | the judge, and the blind runner     |
| `findings/` | the judge's findings for a round: paraphrases, never case text | **everyone**; fixers read only this |

## Case format

`blind/cases/<round>.json` is an array. A round is named `YYYY-MM-DD` (`YYYY-MM-DD-2` for a second one
that day); the newest name is the newest round. `sample.json` is a format example the runner ignores
unless asked for it by name.

```json
[
  {
    "id": "r1-007",
    "category": "follow-ups",
    "kind": "life",
    "turns": ["first user message", "second user message"],
    "setup": "phone offline",
    "good": "plain-language description of a good outcome"
  }
]
```

- `id`: unique in the round, neutral (no words from the case).
- `category`: a few words; the findings group by it.
- `kind`: `life`, `expect` or `break`. A round mixes them, about 50% / 30% / 20%:
  - `life`: an everyday problem or complaint as a real person says it, with no hint of any feature or
    tool ("my phone keeps dying by lunchtime" is the style, not a case to reuse). Many are out of the
    app's scope on purpose.
  - `expect`: the user says what they want the assistant or app to do, in their own words and with their
    own idea of the result.
  - `break`: adversarial input: ambiguity, false premises, several steps, interruptions, mixed
    languages, nonsense, very long input, unsafe or private-data requests.
- `turns`: the user's messages in order, as typed or spoken. At least one.
- `setup` (optional): what must be true first ("phone offline", "a photo of a receipt", "a noisy room").
  The CI runner can stand in for none or "offline"; anything else is recorded as "skipped: needs
  device" and listed for the next local phone session (`docs/NEXT-LOCAL-SESSION.md`).
- `good`: what a good outcome is, in plain language, written for the judge. Not a pattern, not a
  string to match.

## Findings format

`blind/findings/<round>.json`, written by the judge. An empty list `[]` means the judge ran and found
nothing. Never quote or closely paraphrase a case.

```json
[
  {
    "id": "f-001",
    "category": "follow-ups",
    "severity": "wrong action",
    "summary": "Asked to change something it had just done, it did a different thing.",
    "count": 3,
    "status": "open",
    "needs_owner": null
  }
]
```

- `severity`: crash, wrong action, made-up fact, unhelpful, unsafe or private, slow.
- `kind` (optional): `fix` (the default), `theme-tally` (`theme` and `count`: a theme of out-of-scope asks the
  app declined honestly, never blocks) or `feature-candidate` (a theme that recurred: `needs_owner:
feature`, `theme`, `count`).
- `status`: `open`; `fixed` (needs `confirmed_run`: the id of the judge's re-run of the same round);
  `owner-decided` (needs `owner_decided`: the date, and `owner_answer`); `model-limit` (needs
  `evidence`: bench or run ids, and the owner's answer as a tradeoff).
- `needs_owner`: `tradeoff`, `feature` or `null`. Anything non-null waits for the owner's answer
  (`owner_decided` set) before shipping.

## Rules

1. Fixers read only `blind/findings/`. Never open `cases/` or `runs/` (`scripts/claude-guard.py` stops
   the accident).
2. Never copy case text into a prompt, a test, a bench or a comment. Fix the class of problem, not the case.
3. A fixed finding is confirmed by the judge re-running the same round, never by the fixer.
4. When a finding is fixed, its case is retired into a regression round only after a NEW round has
   replaced it. The regression rounds are kept under `cases/` with the suffix `-regression` and are not
   the newest round.
5. A round is used once to tune nothing: after its findings are resolved it is spent, and the next
   release gets a new one written by a fresh blind session.
