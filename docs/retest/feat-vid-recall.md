# Retest: recall and answers for live video (feat/vid-recall)

Plan numbers covered: L7 (Listen and live camera both on, same question as L1, done at most 28 s at the
median), and the latency table in 5.5 of the live video plan. Nothing here was tried on a phone.

## 1. The 55 s question with Listen and live camera on (L7)

Set-up: Pixel 5, Listen on, Live camera on (back camera, a sign in view), the phone on a stand, screen on.
Adb log: `adb logcat -s SidekickCamera:I SidekickMemory:I SidekickLlm:I ReactNativeJS:I`.

1. **[DEVICE: Pixel latency with Listen and camera]** Result 7 Dec 2026 (Pixel 5): **PASS**. Filmed 5 minutes with Listen and Live on (replay). Fast frame vectors ran at 190 to 290 ms per frame. Leave it filming for 5 minutes so frames are waiting or being embedded.
2. **[DEVICE: Pixel latency with Listen and camera]** Result 7 Dec 2026 (Pixel 5): **FAIL**. Build d00fc85 (includes #312 and #323): wake word heard 2 of 3, both answered. 1st: `[decide] do:look` in 7.2 s, `look thing=…` at +32 s, answer at +53 s from the wake word (48 s after question ready). 2nd: `[decide] answer` in 7.9 s, answered in 17 s. The sorter is under 15 s, but the median for the whole answer is over 28 s. (Old build c2e36d9: heard 3 of 5, all `[decide] ignore`.) Say "Hey Sidekick, what does this sign say?" (repeat 5 times, 2 minutes apart).
3. **[DEVICE: Pixel latency with Listen and camera]** Result 7 Dec 2026 (Pixel 5): **FAIL**. Build d00fc85: 3 of 3 right ("OAKWOOD PRIMARY SCHOOL" and "Head Teacher: Mrs J. Hargreaves"), `[decide] do:look` in 4.6, 9.3 and 9.8 s, but the whole answer took about 39 to 41 s from send (argument fill 14 to 20 s, text 14 to 15 s): over 28 s. "Phone is hot: camera slowed to 1 frame every 2 seconds" showed once (36.9 °C). (Old build: 5 of 5 went to the camera tool.) Also ask the same question typed, 5 times.

Pass:

- `[decide] ... in N ms` is under 15 s in at least 4 of 5 (it was 42 s) and the whole answer (`[look]` or
  `[ask]` done line) at most 28 s at the median (it was 55 s).
- After the wake word, no `journaled N frames (... embedded in N ms)` line starts until the answer
  has ended (frames are still saved, their vectors come after).
- No `prefill start:` line for the sorter's prompt between the wake word and the `[decide]` line.
- Frames still get their vectors afterwards: the `journaled` lines return within 90 s of the answer.

If it is still slow: send the logcat. The first thing to read is whether `prefill start` or a chat-model
load appears between the wake word and `[decide]` (the models taking turns in memory).

## 2. The camera questions are the model's (plan numbers L1–L8, R1–R12, D1–D6, C1–C4, F1–F5)

The word lists that decided what a camera question needed are gone. The sorter picks `look` and the
argument step fills `thing`, `earlier`, `when`, `during`, `count`, `show`, `order`. Play the test
video (SK-WALK-01) on a laptop in front of the phone, Live camera on, Listen on.

Per question, find these in `adb logcat -s ReactNativeJS:I`:

- `[decide] do:look …` then `[decide] look args look <names>` (the arguments filled).
- `[look] plan live frames=N verify=0 in N ms` for a question about now (L1 to L4, L6);
  `[look] plan recall …` then `[recall] N hits sightings=S, N images, N lines, media photo|video`
  for earlier ones.

| Plan id     | Ask                                                              | Pass                                                                              | Where                    |
| ----------- | ---------------------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------ |
| L1, L2      | "What does this sign say?" with a sign on                        | plan live; the exact text                                                         | **[CLOUD: video_live]**  |
| R1          | "When did I see the permit sign?" (after the video, 2 min)       | plan recall; the time within 5 s; a photo shown                                   | **[CLOUD: video_walk]**  |
| R2          | "Show me the video of the permit sign."                          | `media video`; the clip opens at the moment                                       | **[EMU]**                |
| R4          | "How many gates did I pass?"                                     | `sightings=5`; five evidence photos under the answer, oldest first                | **[CLOUD: video_walk]**  |
| R6          | "What was I looking at when I said I needed to buy oat milk?"    | `look args` includes `during`; `N lines` is 1 or more; no sign or object invented | **[EMU]**                |
| R8          | "Did I see a giraffe?"                                           | `none=matched`; no media; "no" in words                                           | **[CLOUD: video_walk]**  |
| R9          | camera off 5 minutes, "What did I see ten minutes ago?"          | `none=kept`; says the camera kept nothing then                                    | **[CLOUD: video_more]**  |
| R10, R11    | "When did I last pass a gate?" / "What's the first thing I saw?" | `order newest` / `order oldest` in the args line                                  | **[CLOUD: video_walk]**  |
| D1          | "Where did I leave my keys?"                                     | the pocket named; a photo of that moment                                          | **[CLOUD: video_desk]**  |
| F5          | after a live look, "What was that tree you told me about?"       | the earlier exchange and its picture found (a live look is saved with its frame)  | **[CLOUD: video_signs]** |
| iPhone (P1) | "What am I looking at?" with no photo                            | the chat opens its camera and says so; the shutter then asks                      | **[DEVICE: iPhone]**     |

Not covered: several pictures to the model at once (one picture reaches it until the closer-look
change lands), the fast frame model's search (it joins when `frames_vec2` and `embedTextFast` exist;
until then the log shows one space), and the dark or covered picture notice (needs the quality tags).

## 3. The answer shows the moment, and "Not this one"

1. **[DEVICE: real keys and the real camera in two rooms]** With the camera on, leave keys on a table, walk to another room, then ask "Where did I leave my keys?".
2. **[DEVICE: real keys and the real camera in two rooms]** Pass: the answer card shows the photo with its time and place (for example "14:32, Kitchen"). Tap "Not this
   one": the next place the keys were seen replaces it, and so on until none are left.
3. **[EMU]** "How many gates did I pass?" shows one picture per sighting beside the count.
4. **[EMU]** Ask a camera question while a picture is slow to read: the chat gives up the text read after 15 s
   (`[ocr] gave up after 15 s`) and answers; it no longer stays on "Reading the text in the picture…".

## 4. Camera off, stored frames

1. **[EMU]** Switch Live off after a few minutes of filming. Ask "Where did I leave my keys?" and "How many gates did I pass?".
2. **[EMU]** Pass: the log shows `[look] plan recall` (the sorter picked look, not memory) and the answer shows the
   stored photo. With nothing stored it says the camera kept nothing, or nothing matched.
