# Retest on the phone: the chat's token count, two summary tiers, hardware timings

Nothing here was tried on a phone or emulator (the cloud session had neither). The logic is
unit-tested (`__tests__/conversation-test.ts`).

## 1. Time to first word, before and after (Pixel 5)

Needed: the build from main (before) and this build (after), same model, same phone, Listen off.

1. **[DEVICE: cold open, first ask]** Force-stop, open, wait for `[start] chat prompt ready`, then ask
   "What's a good name for a cat?". Read `[ask] … ms ttft … ms`.
   - Pass: no slower than main's number.
2. **[DEVICE: follow-up]** Ask "Make it shorter" right after.
   - Pass: ttft no slower than main's.

## 2. The runtime's token count drives the chat budget

1. **[DEVICE: context count]** Chat for 15-20 questions.
   - Pass: the chat restarts or compacts before it fails; no `Task failed with state: 7` and no
     `model chat full (…); asking again in a fresh one` line. Each answer's stats carry
     `contextTokens` (below 4096) once the build logs it.

## 3. Two summary tiers

1. **[DEVICE: long chat]** Talk through about 10,000 tokens (a few dozen turns; background
   compaction runs between). Then ask about something said at the start.
   - Pass: the answer comes from the long-past summary or memory search; the log shows more than one
     `[chat] compacting`, and after about two windows of talk one extra summary pass (the fold).

## 4. Time every hardware option (Pixel 5, then any other phone)

Results into `docs/phone-results/`. Change a default only from these numbers, and keep the safe
fallback (CPU).

1. **[DEVICE: chat model]** Settings › bench: CPU 6 threads, CPU 4, GPU. Record read tok/s, write
   tok/s and first word for a 300-token prompt. Pass: the measured pick equals the app's pick.
2. **[DEVICE: sorter]** Time the sorter prompt read-in cold on each backend (`prefill done in … ms`).
3. **[DEVICE: embedders]** Memory-search embedder and TinyCLIP, CPU against GPU/NNAPI where offered:
   ms per item.
4. **[DEVICE: speech]** Speech-to-text, wake word and TTS: time for a 7 s clip, CPU against any
   accelerator offered.
5. **[DEVICE: parallel]** Run the speech model and a question together: first word and speech time
   against each alone.
6. **[DEVICE: sorter read-in per backend]** Time `prefill done in … ms` of the 11,386-character sorter
   prompt on CPU 6 threads, CPU 4, and GPU (a bench build with the sorter on its own GPU engine, if
   one is made); note app memory (`peak` in Settings › About) with the second engine loaded. Pass
   for changing the default: the GPU read-in is under half of the CPU's and the peak stays below
   the phone's low-memory limit.
