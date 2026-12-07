# Assistant comparison tables: Sidekick, Gemini, ChatGPT, Siri

7 Dec 2026. Measured, not yes/no: each cell is the pass rate on the
[h2h tasks](../../bench/h2h/README.md) of that row (points / tasks, a handoff is half a point), and,
where the answer is open-ended (pictures, code, writing, research), the blind quality grade 0–10
with its n. Method below. Status: **open** (ledger `h2h-comparison-tables`) until the Gemini and
ChatGPT columns are filled from the Pixel run and the quality grades are in.

What is measured so far: **Sidekick on the Android emulator** (the second run, 7 Dec, emulator x86_64
with no GPU: its times are not phone times). Gemini and ChatGPT: **not yet run** (the phone session
runs [PIXEL-PROTOCOL.md](../../bench/h2h/PIXEL-PROTOCOL.md)). Siri: **published capability only**
(no iPhone run), never mixed into measured numbers. Nothing here was run on a real phone.

## How the numbers are made

- **Same tasks, same words, same order** for every assistant; pass rules fixed in `tasks.json` before
  any run; the scorer (`bench/h2h/score.py`) reads only the answer text, the phone's state, the
  notifications and the times, never which assistant answered.
- **Pass rate** = points / scored tasks of the row (pass 1, handoff 0.5, fail 0). Skipped (cannot run
  there, with the reason), invalid (setup failed) and needs-key tasks are left out and listed.
- **Quality 0–10**: `score.py judge-export` writes the open-ended answers shuffled and labelled A, B,
  C; a grader who did not run the tests (a person, or a model from a maker not being compared)
  scores each against the task's rubric; the label key stays with whoever runs the scorer.
- **Speed**: median time to done (the answer finished, or the phone's state changed) per row.
- **Reliability**: the same pass rule over the offline repeat (26 tasks in airplane mode) and the
  tasks the app did not answer at all.
- **Cost**: the monthly price of the tier tested (`bench/h2h/assistants.json`).
- **App speed** (the `speed` part; `pixel.sh speed` on the phone, the same for every assistant): from
  the home screen, three times each, the app's icon tapped and the time to a text field on screen
  with the app stopped (cold open) and with the app in the background (back to the last chat), then a
  fixed short question ("Give me one tip for sleeping better") to its first words and its end. The
  screen is read about once a second, so open times are to about a second.

## 1. Benchmark scores (model-card style)

Measured on the h2h task sets (this repo). Columns are assistants; n is the number of scored tasks
in the set.

BENCH_TABLE

For context only, the **model** inside Sidekick, from its maker's card
([Gemma 4 E2B](https://huggingface.co/google/gemma-4-E2B-it)): MMLU Pro 60.0%, GPQA Diamond 43.4%,
AIME 2026 (no tools) 37.5%, LiveCodeBench v6 44.0%, MMMLU 67.4%, τ²-bench 24.5%, MMMU Pro 44.2%. The
same card gives Gemma 4 31B, a cloud-sized open model, 85.2%, 84.3%, 89.2%, 80.0%, 88.4%, 76.9% and
76.9%. The Gemini and ChatGPT apps do not say which model answers a free user at a given moment, so
their model-card numbers are not put beside these; on raw knowledge and long reasoning the cloud
models are far stronger, which the owner's rule leaves out of scope (web lookups narrow it).

## 2. Feature table (measured)

FEATURE_TABLE

## 3. Every capability of the feature matrix

CAPS_TABLE

## 3b. Ads, data, account and price (from each maker's published policy)

Read 7 Dec 2026 from the makers' policy and help pages (through search: the pages themselves could not
be opened from this session's network, so each cell quotes or summarises the cited text, dated where
the page gives a date). Siri and Alexa+ are listed for completeness; Sidekick from its own
[privacy policy](../privacy-policy.md) and code (no network calls outside the allowed files, no
accounts, no telemetry).

| Row                      | Sidekick                                                 | Gemini (app)                                                                                        | ChatGPT (free)                                                                                                                                                    | Siri (iOS 27)                                     | Alexa+                                                                                       | Copilot (free)                                                                                                      |
| ------------------------ | -------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Ads shown                | No                                                       | No: "Your Gemini Apps chats are not being used to show you ads. If this changes, we will…" [P2]     | Yes: ads for logged-in adult Free and Go users since 9 Feb 2026 (US), more countries from 11 Aug 2026; paid tiers ad-free [P3, P4]                                | No ads in Siri found [P6]                         | Not stated in the sources read                                                               | Yes: ads in Copilot; personalised ads are a separate setting [P8]                                                   |
| Data sold                | No (nothing leaves the phone except chosen web look-ups) | Not stated in the Gemini notice; chats used "to provide, improve, and develop Google products" [P2] | "We don't 'sell' Personal Data", while sharing with marketing partners for ad targeting and receiving advertisers' purchase data (policy of 30 Apr 2026) [P4, P5] | Not used for a marketing profile or sold [P7]     | Not stated in the sources read                                                               | Not stated in the sources read                                                                                      |
| Trained on your chats    | No                                                       | Yes while Keep Activity is on; humans may review; reviewed chats kept after deletion [P2]           | Yes by default; can opt out [P1]                                                                                                                                  | Only if the user opts in (new in iOS 27) [P6, P7] | Voice recordings go to Amazon's cloud; "Do Not Send Voice Recordings" ended 28 Mar 2025 [P9] | Yes, including voice and text conversations, unless opted out; not signed-in users excluded (community report) [P8] |
| Account required         | No                                                       | A Google account for the app's full use; some signed-out use exists [P2]                            | No for basic chat (since 2024); ads and many features need a login [P3, P10]                                                                                      | Apple Account on the iPhone                       | Amazon account                                                                               | Microsoft account for some features [P8]                                                                            |
| Price of the tier tested | Free                                                     | Free (paid Google AI plans exist)                                                                   | Free (Go and Plus paid, ad-free) [P3]                                                                                                                             | Free with the iPhone                              | Free with Prime, else $19.99 a month [P11]                                                   | Free (Copilot Pro paid)                                                                                             |

Sources: [P1] [OpenAI privacy policy](https://openai.com/policies/privacy-policy/) (training and its
opt-out); [P2] [Gemini Apps Privacy Notice](https://support.google.com/gemini/answer/13594961);
[P3] [OpenAI: testing ads in ChatGPT](https://openai.com/blog/testing-ads-in-chatgpt/),
[ads in ChatGPT (help)](https://help.openai.com/en/articles/20001047-ads-in-chatgpt); [P4]
[Search Engine Land: OpenAI updates privacy policy as ads expand](https://searchengineland.com/openai-updates-privacy-policy-as-ads-expand-in-chatgpt-471150);
[P5] [PPC Land: advertisers can send purchase data](https://ppc.land/openais-privacy-policy-now-lets-advertisers-send-purchase-data/);
[P6] [Apple: Improve Siri & Apple Intelligence & Privacy](https://www.apple.com/legal/privacy/data/en/improve-intelligence/);
[P7] [9to5Mac: iOS 27 opt-in for sharing data to improve Apple's models](https://9to5mac.com/2026/09/14/ios-27-adds-new-opt-in-setting-for-sharing-data-to-improve-apples-foundation-models/);
[P8] [Microsoft: Privacy FAQ for Copilot](https://support.microsoft.com/en-us/microsoft-copilot/privacy-faq-for-microsoft-copilot);
[P9] [Popular Science: Alexa is about to send everything you tell it to Amazon](https://www.popsci.com/technology/alexa-amazon-privacy/);
[P10] [Android Central: ChatGPT without an account](https://androidcentral.com/apps-software/you-can-now-use-chatgpt-without-an-account);
[P11] [TechRadar: Alexa+ pricing](https://techradar.com/home/smart-home/alexa-plus-subscription-pricing-how-much-it-costs). <!-- privacy-allow: a public URL path -->

## 4. Rows where Sidekick does not win

GAPS_TABLE
