# Retest on the phone: the chat's token count, two summary tiers, hardware timings

Nothing here was tried on a phone or emulator (the cloud session had neither). The logic is
unit-tested (`__tests__/conversation-test.ts`).

## 1. Time to first word, before and after (Pixel 5)

Needed: the build from main (before) and this build (after), same model, same phone, Listen off.

1. **[DEVICE: cold open, first ask]** Result 7 Dec 2026 (Pixel 5): **PASS**. Replay build main c4bea31, Listen off. Before (d00fc85): Q1 ttft 1446 ms (text 4630). After, Online off: Q1 ttft 1472 ms (text 1592). With Online on, the new build first looks the cat question up ("the model was not sure: looking it up", 2 Wikipedia sources), which made ttft 2793 and 7045 ms in two runs: that is the lookup, not the cache. Force-stop, open, wait for `[start] chat prompt ready`, then ask
   "What's a good name for a cat?". Read `[ask] … ms ttft … ms`.
   - Pass: no slower than main's number.
2. **[DEVICE: follow-up]** Result 7 Dec 2026 (Pixel 5): **PASS**. "Make it shorter": before 1453 ms, after 1451/1479 ms (Online on) and 1520 ms (Online off). Ask "Make it shorter" right after.
   - Pass: ttft no slower than main's.

## 2. The runtime's token count drives the chat budget

1. **[DEVICE: context count]** Result 7 Dec 2026 (Pixel 5): **PASS**. 18 chained typed questions on c4bea31 (Online off): no "state: 7", no "chat full … fresh one"; one "compacting (end): 19 turns, ~2355 tokens"; ttft 1.45–1.81 s throughout. No contextTokens line is logged in this build. Some typed questions never appeared in the chat ("Which is the longest?", "Divide that by 7.", "And into Spanish?"), sent right after the previous answer; not yet confirmed whether the send tap missed or the app dropped them. Chat for 15-20 questions.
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

1. **[DEVICE: chat model]** Result 7 Dec 2026 (Pixel 5): **FAIL**. Not runnable: there is no bench screen and no CPU/GPU choice in the app on main c4bea31, so no per-backend numbers can be taken from the phone. Settings › bench: CPU 6 threads, CPU 4, GPU. Record read tok/s, write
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

## 5. The sorter prompt's memory kept in a file (patched LiteRT-LM)

The app keeps what the model remembers of the sorter's prompt (and the other prompts read in
with the CPU backend) in `no_backup/kv-state/` and loads it at the next cold open
(`third_party/litertlm/README.md`). The emulator flow `kv_cold` measures it without and with the
file in one run; this is the same on the Pixel 5. Needs a build of this branch and the 4.5 GB
model already loaded once (CPU backend, as on the Pixel 5). Emulator, same APK and run (`kv_cold`):
the sorter prompt 36.5 s read in against 133 ms loaded, opening to the answer 83 s against 14 s; the
Pixel should show about 32-35 s against well under a second.

1. **[DEVICE: cold open, first ask, saved memory]** Open the app once and wait for
   `sorter prompt at start: prefill done` (the first open after the update reads the prompt in, about
   32-35 s, and logs `saved prompt memory: … saved in … ms, … MB`). Force-stop, open again, and at
   once ask "What is 17 times 23?" Read the log (`adb logcat -s SidekickLlm ReactNativeJS`).
   - Pass: `saved prompt memory: … loaded in … ms` with the time well under 5 s (the 32-35 s read-in
     gone), then `[ask] text … ms ttft`; the question is sorted and answered as before (391). Note
     the seconds from opening to the answer, and the file's size (about 60 MB).
2. **[DEVICE: stale memory]** Change the model (or the sorter prompt, with an update) and open again.
   - Pass: the old `kv-*.bin` file is gone (`adb shell run-as` is not possible on the release
     build; Settings › About › storage shows the app's size falling back), the prompt is read in
     again and saved once.
3. **[DEVICE: GPU phone]** On a phone where the measured backend is GPU, open cold.
   - Pass: no `saved prompt memory` line and no `kv-state` folder (only the CPU saves its memory);
     the prompt is read in as before.
