# Retest: frame understanding, first slice (feat/vid-frames)

Not tried on a phone: written from the code. Covers plan section 9 area B, tasks 5 (OCR cadence rule)
and 6 (quality tags) as pure logic only. Nothing here is wired into the camera yet, so there is
nothing to see on the phone from this PR; it only needs the jest and Kotlin unit tests to pass
(`FrameQualityTest`, `__tests__/frame-index-logic-test.ts`).

Not done, and why (see the PR): the fast embedder (S1), its model download, the detector (S2) and the
journal-v2 writer. The model licences could not be checked against the model cards from this session
(huggingface.co is not reachable), so no model was added to `models.ts` or `THIRD_PARTY_NOTICES.md`.

Plan tests this slice will later feed: S6 (covered lens says so), L4/L6 (no invented scene on a dark
or blurred frame). Pass rule for the later wiring: a covered phone camera logs a frame with
`dark` above 0.86 and the answer says the picture was dark.

## CPU budget (added)

Live camera memory on, phone pointed at a laptop playing video, off the charger, 10 minutes.
Pass: `[frame] embed budget: N saved without a vector, cores=C` lines appear and C stays at or below
1.1; `adb shell top -H` shows the `sidekick-embed*` threads well under the 4 cores of the baseline
(vc23: 47 to 58 s a minute each); no "Phone is hot" slowdown within the first 10 minutes. Frames
saved without a vector are embedded later on the charger.
