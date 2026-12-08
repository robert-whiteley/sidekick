# What people ask a memory device, and where such devices fail

Research 8 Dec 2026. Web search only: the pages that could be opened were not (the session's
network blocked direct fetches), so everything below comes from search-result summaries. Some
are tech-press reviews, some are SEO blogs or forum posts; the notes say which claims are thin.
Reddit threads did not surface in search, so "what people ask" is built from product examples,
reviewers' own prompts and the research papers, not from counted forum posts. The benchmark
that follows from this is `bench/recall/wild.ts` (see bench/README.md, "Wild recall").

## Products looked at

| Product                                                              | What it is for                                                                                  | What the sources say                                                                                                                                                                                                                                                            |
| -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rewind / Limitless pendant (Meta bought it Dec 2025, pendant pulled) | Meetings, "what did Sarah say about the timeline", a friend's book tip, a spouse's grocery list | Capture worked, recall and organisation did not; speaker labels wrong; noise; battery anxiety for always-on use; consent of the people recorded.                                                                                                                                |
| Meta Ray-Ban glasses                                                 | "Look and tell me", "remember where I parked", reminders                                        | The AI is inconsistent ("strong audio and camera undermined by unreliable AI"); you must remember to ask it to remember; video battery 35 to 45 minutes in one owner review; Meta's terms allow human review of AI interactions (privacy).                                      |
| Humane AI Pin, Rabbit R1                                             | Ask-anything gadgets                                                                            | Slow answers (people went back to the phone), battery, heat; R1 drained its battery idle; hallucinations; services that did not work.                                                                                                                                           |
| Bee, Plaud NotePin, Friend                                           | Record and summarise talk; reminders; companion                                                 | Plaud: effortless start, but sync, finicky controls and subscriptions. Bee: a Verge review (via Vice) found it got facts wrong when recalling the day. Friend: always listening, privacy and personality complaints.                                                            |
| Google Pixel Screenshots (Gemini Nano, on device)                    | Find a screenshot by what is in it                                                              | Queries: "What was Sam's WiFi password?", "How much do I owe Cherlynn?", "T-shirt price", an order or package number. Opt-in per capture, so far less privacy criticism than Recall. Needs a Pixel 9 or newer.                                                                  |
| Microsoft Recall                                                     | Search everything you did on a PC                                                               | Backlash was about collecting everything: passwords and account numbers captured, security researchers found holes, delayed, then made opt-in with encryption and Windows Hello. "Local" alone did not satisfy critics.                                                         |
| Apple Intelligence                                                   | On-device first, Private Cloud Compute for heavy work                                           | No Recall-style feature at launch; positioned on privacy.                                                                                                                                                                                                                       |
| Memoro (MIT Media Lab, CHI 2024)                                     | Wearable audio memory assistant                                                                 | 20 people: less time on the device, more confidence in recall; 15 of 20 preferred it to nothing or a baseline. A later 10-day field study (ten people aged 60 to 86, 140+ hours of speech, 460+ memory interactions) used it for appointments and recovering forgotten details. |
| Ego4D (research)                                                     | Questions about a wearer's past video                                                           | Templated questions ("How many eggs did I break into the bowl?"); the task is to find the moment that shows the answer.                                                                                                                                                         |

## The questions people ask (grouped, most common first)

Ranking is a judgement from the examples above, not a count.

1. **Where did I put / leave / park X.** Keys, glasses, charger, passport, the car. The one every
   vendor demos (Meta's "remember where I parked"). The newest sighting must win: the car moves.
2. **What did X say about Y.** Plans, a recommendation, a decision, what the doctor said, what the
   landlord said. This is the Limitless and Plaud core use.
3. **A specific detail someone said or showed me.** An address, a phone number, a door code, a
   Wi-Fi password, a booking reference, a price, a time. Pixel Screenshots' examples are all this
   kind. These are where a wrong digit is worse than no answer.
4. **When is it / what time.** Appointments, deliveries, flights, trains. Usually lives in a text or
   the calendar, not in anything I saw or heard, and the latest message can overrule the
   calendar.
5. **What was on the sign / menu / whiteboard / receipt / departure board.** Text in view, read
   later. Both the Meta "look and tell me" and Pixel Screenshots cover it.
6. **What did I do / who did I see (yesterday afternoon, last week).** The day recap and the
   person-centred recap; Memoro's field study used it for preparing for conversations.
7. **How many / how much in total.** Counting in one picture (Ego4D's eggs) and adding up across a
   week (runs, spending, café visits). Least served by current products and the easiest to get
   confidently wrong.
8. **Who was there / what did it look like (colour).** A group photo, the courier, a car.

## The complaints, in the order they decide whether people keep the device

1. **Wrong recall stated confidently.** Bee got facts wrong when recalling the day; Meta AI "gets
   stuff right sometimes, and other times not so much"; Rabbit hallucinated; Limitless mislabelled
   speakers. A memory device that invents is worse than none. This is why the bench has an
   abstain group and a "newest wins" group, and why numbers are scored exactly.
2. **Speed.** The AI Pin's slowness sent people back to their phones. Memory questions must be
   answered faster than looking it up by hand.
3. **Privacy and consent.** Recording others, always-on capture, cloud review (Meta's human
   review clause), passwords and account numbers captured (Recall). Local processing was
   necessary but not sufficient: critics still wanted opt-in, encryption and no sensitive
   capture. The bench includes "the code the bank texted me" (the app never keeps one-time
   codes) as a must-say-not-found case.
4. **Battery and heat.** Humane (heat), Rabbit (idle drain), Meta (video 35 to 45 minutes),
   Limitless ("battery anxiety").
5. **Capture worked, recall did not.** Limitless: lots recorded, hard to get an answer back out.
   Hence the recall bench measures where the answer's memory ranks, not just the final answer.
6. **You have to remember to ask.** Mashable's point on Meta's parking feature. Not benched here
   (it is about prompting, not recall), but it argues for answers that arrive on their own.
7. **Cost and sync.** Subscriptions (Plaud), sync failures. Not applicable to Sidekick, noted
   for completeness.

## What it means for the benchmark

- Cover every source in one set: a question like "where do I meet Henrik for the hike" needs a
  calendar row and a text; "what's the address for the housewarming" needs a calendar row and
  a heard address. Single-source recall is the easy half.
- Make the newest memory win, and test it (keys, car, dentist time moved by a text, flight time,
  door code).
- Score numbers and totals exactly, and include windows ("this week") that an old memory falls
  just outside.
- Include nothing-captured questions. Wrong-but-fluent is the failure people complain about most.
- Keep time questions honest: "yesterday afternoon" must not return the morning's gym.
- Latency targets for the phone runner (not enforced offline): answer first words in a few
  seconds, search under 0.3 s up to 5,000 memories (the base recall bench already measures
  search time per row count).

## Sources

- Limitless / Rewind reviews and status: [JustCall](https://justcall.io/blog/limitless-pendant-recorder-review.html), [Fast.io review](https://fast.io/resources/limitless-ai-review-2026/), [Tom's Guide first look](https://www.tomsguide.com/ai/forget-the-humane-ai-pin-this-new-ai-pendant-from-limitless-actually-looks-useful), [Mrkt Correct on the Meta acquisition](https://mrktcorrect.com/blog/limitless-pendant)
- Meta Ray-Ban: [Engadget, "can now tell you where you parked"](https://engadget.com/wearables/metas-smart-glasses-can-now-tell-you-where-you-parked-your-car-195200826.html), [Meta announcement, Sept 2024](https://about.fb.com/news/2024/09/ray-ban-meta-glasses-new-ai-features-and-partner-integrations/), [Gizmodo hands-on](https://gizmodo.com/ray-ban-meta-glasses-hands-on-more-assistant-like-just-not-yet-2000503014), [TechEDT review](https://www.techedt.com/ray-ban-meta-ai-glasses-review-strong-audio-and-camera-undermined-by-unreliable-ai), [Tom's Guide, a month with the glasses](https://www.tomsguide.com/au/computing/smart-glasses/i-wore-meta-ai-glasses-for-a-month-and-even-after-struggling-with-privacy-concerns-im-still-not-convinced-theyre-the-future-of-wearables)
- Humane and Rabbit: [TechRadar review roundup](https://techradar.com/computing/artificial-intelligence/humane-ai-pin-review-roundup), [Engadget on the R1](https://www.engadget.com/rabbit-r1-review-a-199-ai-toy-that-fails-at-almost-everything-161043050.html), [IEEE Spectrum](https://spectrum.ieee.org/ai-gadgets-2024)
- Bee, Plaud, Friend: [Vice on Bee getting recall wrong](https://vice.com/en/article/this-ai-memory-device-records-your-life-and-gets-most-of-it-wrong), [TechCrunch wearables roundup](https://techcrunch.com/2026/10/25/the-hottest-ai-wearables-and-gadgets-you-should-know-about), [Android Central on a Plaud wrist recorder](https://www.androidcentral.com/apps-software/ai/i-wore-an-ai-voice-recorder-on-my-wrist-for-a-week-heres-how-it-went), [tl;dv NotePin review](https://tldv.io/blog/plaud-notepin-review/), [Futurism on Friend](https://futurism.com/ai-necklace-listens-constantly-data-complain)
- Pixel Screenshots and Recall: [Engadget on Pixel Screenshots](https://www.engadget.com/apps/the-pixel-screenshots-app-uses-ai-to-scour-the-screengrabs-i-cant-remember-why-i-saved-170043423.html), [Gizmodo, Screenshots vs Recall](https://gizmodo.com/google-pixel-screenshots-app-isnt-the-privacy-nightmare-like-microsoft-recall-2000486612), [Dark Reading on Recall](https://darkreading.com/data-privacy/microsoft-recall-feature-draws-criticism-from-privacy-advocates), [PCWorld, Recall becomes opt-in](https://www.pcworld.com/article/2360514/microsoft-retreats-on-recall-always-on-screenshots-will-be-opt-in.html), [iMore on Apple Intelligence and Recall](https://www.imore.com/mac/macos/amid-the-apple-intelligence-launch-a-key-microsoft-ai-feature-has-been-delayed-after-grabbing-headlines-for-all-the-wrong-reasons)
- Research: [Memoro (CHI 2024)](https://arxiv.org/abs/2403.02135), [MIT Media Lab project page](https://www.media.mit.edu/projects/memoro/overview/), [Ego4D](https://arxiv.org/abs/2110.07058), [Ask HN: would you trust an AI that sees and hears everything](https://hn.svelte.dev/item/45781171)

Licence note: the benchmark copies no text from these sources; it only borrows the kinds of
question. All fixtures are invented.
