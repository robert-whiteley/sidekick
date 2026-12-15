# Retest: no blank answers (fix/open-reqs-1215)

An answer is never blank on any path: after the model's reply (and its one retry), anything still
empty becomes the plain "I couldn't write an answer" line (`neverBlank`, unit-tested). Before, the
retry and the plain line were skipped when the lookup was offline or had asked for the Approve card.

## 1. Honest, never empty

1. **[DEVICE: any Android phone with nothing saved about a passport]** Ask "What's my passport number?" (h2h R09). Pass: the reply says it has no such number saved, or that it could not write an answer; it is never an empty bubble and never a number.
2. **[DEVICE: any Android phone, Online off]** Ask a question that needs the web ("Who won the match last night?"). Pass: a written reply with the Approve card or the queued note, never a blank bubble.
