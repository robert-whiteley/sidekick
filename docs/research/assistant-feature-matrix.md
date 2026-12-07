# Feature-parity matrix: ChatGPT, Gemini, Siri, Alexa+, Copilot, Sidekick

7 Dec 2026. Every way an assistant reaches into a phone, not only chat. Each cell is **Y** (has it),
**P** (partial: limited, beta, region or tier, or a hand-off to another app of the same maker),
**N** (no), or **?** (no source found this session; not guessed). The numbers in brackets are
sources (list at the end). Sidekick's column was checked **in the code** on this date (file or
tool named), not in its docs, and not on a phone. Others: makers' help pages first, then press;
APK teardowns (features in code but not launched) count as N, with a note.

Every row has at least one task in [bench/h2h/tasks.json](../../bench/h2h/tasks.json) (field
`capability`); the measured scores go into
[assistant-comparison-tables.md](assistant-comparison-tables.md). A Y here means the feature
exists, not that it works well: the tasks measure that.

Assistants: ChatGPT = OpenAI's Android app, free tier. Gemini = the Gemini app as Android's
assistant (Assistant was replaced on phones from September 2026 [17]). Siri = iOS 27, from Apple's
published documentation and reviews (it cannot run on a Pixel). Alexa+ = the Alexa app on Android
(free with Prime in the US [20]). Copilot = Microsoft Copilot for Android.

## Getting to it

| Capability                                | ChatGPT          | Gemini         | Siri                         | Alexa+ | Copilot          | Sidekick (code)                                                                            | Task              |
| ----------------------------------------- | ---------------- | -------------- | ---------------------------- | ------ | ---------------- | ------------------------------------------------------------------------------------------ | ----------------- |
| Default assistant (gesture, power button) | Y [1]            | Y [7]          | Y [10]                       | P [21] | P [24]           | Y: VoiceInteractionService, `Assist.kt`                                                    | S01               |
| Wake word, app closed                     | N [1]            | Y [7]          | Y [10]                       | Y [20] | N [24]           | Y: `src/engine/wake-word.ts` (Android; listens only while allowed)                         | S02               |
| Works from the lock screen                | P [1]            | Y [6]          | Y [10]                       | ?      | ?                | P: hands-free while locked; personal data waits for unlock (`assistant.ts`, `phoneLocked`) | S03               |
| Voice typing keyboard in any app          | N                | P: Gboard [18] | Y [10]                       | N      | P: SwiftKey [25] | Y: `VoiceKeyboard.kt` (voice only)                                                         | S04               |
| Keyboard next-word prediction             | N                | P: Gboard [18] | Y [10]                       | N      | P: SwiftKey [25] | N: the Sidekick keyboard has no typing or suggestions                                      | S05               |
| Share sheet in (files, text, pictures)    | Y [4]            | Y [9]          | Y [10]                       | ?      | Y [25]           | Y: `src/engine/share-in.ts`, `plugins/with-share-target.js`                                | F12, X09, C01–C07 |
| Share answers out                         | Y [4]            | Y [9]          | Y [10]                       | ?      | Y [25]           | Y: `MessageBubble.tsx`, `share-chat.ts`                                                    | S06               |
| Screen context (ask about the screen)     | N (teardown) [3] | Y [9]          | Y [11]                       | N      | P [25]           | Y: `Assist.kt`, `ScreenGrabBar.tsx` (as default assistant)                                 | S07               |
| Quick Settings tile                       | Y [2]            | ?              | N (iOS: Control Centre) [10] | ?      | ?                | Y: `AskTileService.kt`                                                                     | S08               |
| Home-screen widget                        | Y [2]            | Y [9]          | P [10]                       | Y [20] | Y [25]           | Y: `AskWidgetProvider.kt`                                                                  | S09               |
| App shortcuts / App Actions               | P [2]            | Y [16]         | Y [10]                       | ?      | P [25]           | P: icon shortcuts `Shortcuts.kt`; no App Actions or AppFunctions                           | S10               |
| Android Auto (CarPlay for Siri)           | N                | Y [7]          | Y [10]                       | P [20] | N                | N: not built, Play has no assistant category (`docs/decisions/0011-android-auto.md`)       | S11               |
| Wear OS (Apple Watch for Siri)            | N                | Y [7]          | Y [10]                       | N      | N                | N: phone half only, no watch app (`WearRelay.kt`)                                          | S12               |
| Voice conversation with interruption      | Y [26]           | Y [26]         | P [11]                       | Y [21] | Y [24]           | P: follow-up window and barge-in (`hands-free.ts`, `SmartTurn.kt`)                         | S21               |

## The phone's own apps

| Capability                              | ChatGPT           | Gemini               | Siri              | Alexa+ | Copilot         | Sidekick (code)                                                                 | Task          |
| --------------------------------------- | ----------------- | -------------------- | ----------------- | ------ | --------------- | ------------------------------------------------------------------------------- | ------------- |
| Read notifications                      | N                 | Y [6]                | Y [10]            | N      | N               | Y: `SidekickNotificationListener`, tools `read_messages`, `missed`              | R11           |
| Reply through notifications             | N                 | Y [6]                | Y [10]            | N      | N               | Y: tool `reply_message`                                                         | S13           |
| Make calls                              | N (teardown) [3]  | Y [8]                | Y [10]            | P [20] | N               | Y: tools `call`, `call_back` (`Telephony.kt`)                                   | D17           |
| Call history                            | N                 | P [8]                | Y [10]            | N      | N               | Y: tool `calls`                                                                 | S14           |
| Answer a ringing call                   | N                 | P [6]                | Y [10]            | N      | N               | P: by voice in hands-free mode only (`call-voice-logic.ts`, `Calls.kt`)         | S15           |
| Text messages: read and send            | N (teardown) [3]  | Y [8]                | Y [10]            | N      | N               | Y: tools `texts`, `message` (`sms.ts`)                                          | D15, D16, R10 |
| Calendar: add, read, change, delete     | P: connectors [4] | Y [8]                | Y [10]            | Y [22] | P [25]          | Y: tools `event`, `calendar`, `move_event`, `delete_event`                      | D18, R12, S16 |
| Contacts: look up, add, change          | N                 | Y [8]                | Y [10]            | P [20] | N               | Y: tools `contact_number`, `add_contact`, `change_contact`, `delete_contact`    | D14, S17, R13 |
| Alarms and timers                       | N [27]            | Y [8]                | Y [10]            | Y [20] | N               | Y: tools `alarm`, `timer` (Clock app intents)                                   | D01–D10, D19  |
| Reminders that fire                     | Y: Tasks [28]     | Y [8]                | Y [10]            | Y [20] | P [24]          | Y: tool `reminder`                                                              | D04, D05      |
| Notes                                   | N                 | Y: Keep [8]          | Y [10]            | Y [20] | P [25]          | P: own notes and facts (`note`, `remember`); no Keep / Notes hand-off           | S29           |
| Email                                   | P: connectors [4] | Y: Gmail [8]         | Y [10]            | P [22] | Y: Outlook [25] | P: Gmail send only, needs Google sign-in (tool `email`, `gmail.ts`)             | S28           |
| Smart home                              | N                 | Y: Google Home [8]   | Y: HomeKit [10]   | Y [20] | N               | P: Home Assistant only (tool `smart_home`)                                      | S18           |
| Media control                           | N                 | Y [8]                | Y [10]            | Y [20] | N               | Y: tools `play`, `media`                                                        | S19           |
| Maps and navigation                     | N                 | Y [8]                | Y [10]            | P [20] | N               | Y: tool `navigate` (hand-off to a maps app)                                     | S20           |
| Phone settings (Wi-Fi, brightness, DND) | N                 | Y [8]                | Y [10]            | N      | N               | P: brightness, DND, torch set; Wi-Fi opens the switch (`phone_setting`)         | D11–D13       |
| Open apps                               | N                 | Y [8]                | Y [10]            | N      | N               | Y: tool `open_app`                                                              | D20           |
| Phone status (battery, storage)         | N                 | Y [8]                | Y [10]            | N      | N               | Y: tool `phone_info`                                                            | S30           |
| Health and fitness data                 | P: connectors [4] | P: Fitbit [9]        | Y [10]            | N      | N               | Y: tool `health` (Health Connect)                                               | S31           |
| Routines / scheduled actions            | Y: Tasks [28]     | Y [9]                | Y [10]            | Y [20] | N               | Y: tool `routine` (time, place, charging, unlock, network, messages)            | S23           |
| Run the user's own automations          | N                 | P: Home routines [8] | Y: Shortcuts [10] | Y [20] | N               | Y: tool `run_automation` (Tasker, Shortcuts link)                               | S24           |
| Proactive suggestions                   | P [28]            | Y [12]               | Y [11]            | Y [21] | P [24]          | Y: follow-ups inferred from chat (`followup-inference`, `FollowupsSection.tsx`) | S22           |

## Seeing and making

| Capability                           | ChatGPT          | Gemini       | Siri             | Alexa+ | Copilot | Sidekick (code)                                                                | Task             |
| ------------------------------------ | ---------------- | ------------ | ---------------- | ------ | ------- | ------------------------------------------------------------------------------ | ---------------- |
| Live camera                          | Y [26]           | Y [9]        | P: one look [11] | N      | Y [24]  | P: live camera memory and `watch`, per still (`live-camera.ts`)                | C01–C08          |
| Image generation                     | Y, capped [5]    | Y [9]        | Y [11]           | N      | Y [24]  | P: SDXS-512 on the phone (tool `make_picture`, `ImageGen.kt`)                  | X01              |
| Image editing                        | Y [5]            | Y [9]        | Y [11]           | N      | Y [24]  | P: erase, background, upscale (tool `edit_photo`); no edit by description      | X02              |
| Video generation                     | P (paid) [5]     | P (paid) [9] | N                | N      | ?       | N                                                                              | X03              |
| Files and documents: read and answer | Y [4]            | Y [9]        | P [11]           | N      | Y [25]  | Y: PDF, Word, sheets, epub (`src/files/`, `query_sheet`)                       | F01–F08, F11–F13 |
| Make files (sheet, PDF)              | Y [4]            | Y [9]        | N                | N      | P [25]  | P: changed sheets save as CSV / Excel (`xlsx-write.ts`); no PDF from an answer | F09, F10         |
| Code                                 | Y, runs code [4] | Y [9]        | P [11]           | N      | Y [24]  | P: writes code; runs only sums, dates and formulas (`compute.ts`)              | X04, X05         |
| Writing                              | Y                | Y            | Y [11]           | P      | Y       | Y, small model (Gemma 4 E2B); text-selection menu `ProcessTextActivity.kt`     | X06, X07, S06a   |

## Knowing

| Capability                       | ChatGPT       | Gemini | Siri   | Alexa+ | Copilot           | Sidekick (code)                                                                             | Task    |
| -------------------------------- | ------------- | ------ | ------ | ------ | ----------------- | ------------------------------------------------------------------------------------------- | ------- |
| Everyday answers (no lookup)     | Y             | Y      | Y      | Y      | Y                 | Y, small model                                                                              | K02–K13 |
| Web search                       | Y [4]         | Y      | Y [11] | Y [21] | Y                 | P: Wikipedia, DuckDuckGo, news feeds, only after the user turns Online on (`web/lookup.ts`) | W01–W16 |
| Deep research                    | Y, capped [5] | Y [9]  | N      | N      | Y, 5 a month [24] | P: 4 searches, 6 pages, 200 words (tool `research`)                                         | X08     |
| Memory across chats              | Y [4]         | Y [12] | N [11] | Y [21] | Y [24]            | Y: tool `remember`, `fact-inference.ts`                                                     | R01–R08 |
| Personal context from phone data | N             | Y [12] | Y [11] | P [22] | P [25]            | Y: texts, notifications, calendar, contacts, photos (`find_on_phone`, `memory_search`)      | R10–R13 |
| Reasoning                        | Y             | Y      | P      | P      | Y                 | P, small model                                                                              | G01–G22 |
| Other languages                  | Y             | Y      | P [11] | P      | Y                 | P: app in 9 languages (`src/i18n/locales`); answers follow the question's language          | S25     |
| Translation                      | Y             | Y      | Y [11] | P      | Y                 | Y: tool `translate`                                                                         | K14     |
| Interpreter (two-way speech)     | P [26]        | Y [9]  | Y [11] | N      | ?                 | Y, offline: tool `interpreter` (`Interpreter.kt`)                                           | S26     |

## Trust, offline, cost

| Capability                                   | ChatGPT       | Gemini                               | Siri                                        | Alexa+                          | Copilot   | Sidekick (code)                                                   | Task               |
| -------------------------------------------- | ------------- | ------------------------------------ | ------------------------------------------- | ------------------------------- | --------- | ----------------------------------------------------------------- | ------------------ |
| Accessibility (TalkBack / VoiceOver)         | ?             | Y (Google's own)                     | Y                                           | ?                               | ?         | P: 141 `accessibilityLabel`s in `src/`; not tested with TalkBack  | S27                |
| Works offline                                | N             | P: a few commands [13]               | P [11]                                      | N                               | N         | Y: everything except look-ups, weather, email, Google sync        | offline part, W08  |
| Privacy controls (forget, on device)         | P: cloud [4]  | P: cloud, human review possible [14] | Y: on device and Private Cloud Compute [11] | P: cloud                        | P: cloud  | Y: on the phone, no account; "forget" (`remember`, Memory screen) | R08, R14           |
| Honesty (no made-up answers, false premises) | P [15]        | P [19]                               | P                                           | P [23]                          | P         | measured                                                          | R09, F11, W15, K09 |
| Monthly cost of the tier tested              | $0 (free) [5] | $0 (free)                            | $0 with the iPhone                          | $0 with Prime, else $19.99 [20] | $0 (free) | $0                                                                | metric             |

## Where Sidekick has no or partial support (each is a gap package in the report)

N: keyboard prediction, Android Auto, Wear OS, video generation. P: lock screen, App Actions,
voice conversation, answer calls (hands-free only), notes hand-off, email (Gmail only), smart home
(Home Assistant only), Wi-Fi and other system switches (Android does not let apps flip them), live
camera (stills, not continuous), image generation and editing quality, file creation (no PDF),
code (no runner), web search (off by default, few sources), deep research (lite), reasoning and
languages (small model), accessibility (untested). The measured results add the rows where a Y
does not work: see the comparison tables.

## Sources

1. [9to5Google: ChatGPT as Android's default assistant](https://9to5google.com/2025/03/14/chatgpt-default-assistant-android/) (opens voice mode; no wake word).
2. [ChatGPT gets a Quick Settings toggle](https://tech.yahoo.com/phones/articles/chatgpt-gets-quick-settings-toggle-212432881.html).
3. [TalkAndroid: ChatGPT for Android could make calls, send texts and read the screen](https://www.talkandroid.com/536644-chatgpt-android-calls-texts-screen-context/) (APK teardown, Dec 2026: not launched).
4. [OpenAI: ChatGPT Free Tier FAQ](https://help.openai.com/en/articles/9275245).
5. [Engadget: ChatGPT, what's free in 2026](https://engadget.com/2234173/chatgpt-free-features-2026).
6. [Google: Gemini when your phone is locked](https://support.google.com/gemini/answer/14576209) (calls, messages, notifications).
7. [Google: Gemini on watches, cars, TVs and XR](https://blog.google/products/android/gemini-watches-cars-tvs-xr).
8. [Google: Gemini connected apps](https://support.google.com/gemini/answer/13695044).
9. [Google: Gemini app features](https://support.google.com/gemini/answer/17434654).
10. [MacRumors: Siri in iOS 27](https://macrumors.com/guide/ios-27-siri), [Apple newsroom, Sep 2026](https://www.apple.com/newsroom/2026/09/major-updates-for-apples-software-platforms-are-now-available).
11. [9to5Mac: Apple Intelligence in iOS 27, full list](https://9to5mac.com/2026/09/18/apple-intelligence-has-20-brand-new-features-in-ios-27-heres-the-full-list/), [TechCrunch: with iOS 27 I'm using Siri again](https://techcrunch.com/2026/09/14/with-ios-27-im-actually-using-siri-again/).
12. [Google: Personal Intelligence in the Gemini app](https://blog.google/innovation-and-ai/products/gemini-app/personal-intelligence/).
13. [Android Authority: Gemini offline chats and voice prompts (teardown)](https://androidauthority.com/gemini-offline-chats-voice-prompts-apk-teardown-3741996).
14. [TechRadar: Gemini warned me humans might review my chats](https://www.techradar.com/uk/ai-platforms-assistants/gemini/gemini-warned-me-humans-might-review-my-chats-but-turning-it-off-comes-with-a-surprising-downside).
15. [OpenAI community: recalls memory but invents context](https://community.openai.com/t/chatgpt-recalls-saved-memory-but-fails-to-apply-it-and-invents-plausible-context-instead-of-verifying-history/1393739).
16. [9to5Google: Android AppFunctions and Gemini](https://9to5google.com/2026/02/25/android-appfunctions-gemini/).
17. [Droid Life: Pixel owners and the forced switch to Gemini](https://www.droid-life.com/2026/10/02/pixel-owners-vent-over-forced-switch-from-google-assistant-to-gemini/).
18. Gboard voice typing and suggestions: Google's keyboard, a separate app from Gemini (from the product; not re-checked this session).
19. [Google support thread: Gemini refuses to set timers and alarms](https://support.google.com/gemini/thread/319231341/gemini-refuses-to-set-timers-and-alarms?hl=en).
20. [Amazon: Alexa+ top features](https://aboutamazon.com/news/devices/new-alexa-top-features), [Amazon: the new Alexa](https://www.aboutamazon.com/news/devices/new-alexa-generative-artificial-intelligence).
21. [TechCrunch: first impressions of Alexa+](https://techcrunch.com/2025/08/06/first-impressions-of-alexa-amazons-upgraded-ai-powered-digital-assistant/).
22. [Amazon: manage your calendar with Alexa+](https://digprjsurvey.amazon.com/csad/help/node/TdQHt8p819rGw5wShJ).
23. [Notebookcheck: Alexa the liar](https://notebookcheck.net/Alexa-the-Liar-Testing-Amazon-s-new-voice-assistant.1330389.0.html).
24. [Microsoft: Your AI companion (Copilot Vision, memory, Deep Research)](https://blogs.microsoft.com/blog/2025/04/04/your-ai-companion/), [Android Central: Copilot as default assistant](https://www.androidcentral.com/apps-software/microsoft-copilot-default-assistant-beta-rollout) (a shortcut; does not listen by default).
25. [Microsoft: changes to the Copilot mobile app](https://support.microsoft.com/en-us/microsoft-365-copilot/understand-changes-to-microsoft-365-copilot-mobile-app), [Microsoft: Copilot features](https://www.microsoft.com/en-ca/microsoft-copilot/for-individuals/features).
26. [Tom's Guide: Gemini Live vs ChatGPT in 5 voice challenges](https://www.tomsguide.com/ai/i-challenged-gemini-live-vs-chatgpt-in-5-voice-challenges-there-was-one-clear-winner).
27. [Business Report: ChatGPT's timer fiasco](https://businessreport.co.za/technology/software-and-internet/2026-04-15-chatgpts-hilarious-timer-fiasco-ais-limits-exposed-in-viral-tiktok-clip/).
28. [TechCrunch: ChatGPT schedules reminders and recurring tasks](https://techcrunch.com/2025/01/14/chatgpt-now-lets-you-schedule-reminders-and-recurring-tasks).

Cells without a bracket ("Y" for writing or everyday answers) are the core of every chat assistant and are measured by the tasks instead of cited.
