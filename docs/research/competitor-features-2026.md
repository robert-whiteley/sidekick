# Competitor features, December 2026: what others ship, where Sidekick stands, what to build next

13 Dec 2026. Research note, not a spec. It adds to, and does not repeat,
[assistant-feature-matrix.md](assistant-feature-matrix.md) (phone reach, ChatGPT / Gemini / Siri /
Alexa+ / Copilot),
[assistant-comparison-tables.md](assistant-comparison-tables.md) (measured pass rates),
[integrations-strategy.md](integrations-strategy.md), [ambient-capabilities.md](ambient-capabilities.md),
[app-actions.md](app-actions.md) and [feature-audit.md](feature-audit.md). New here: Klara, the
2026 changes at each big assistant, the memory-app and gadget corner, and the offline-LLM apps.
Anything the ledger ([requirements.yml](../requirements.yml)) records as `declined-by-owner` or
"not requested now" is respected: it is listed in the gap table as **declined**, never ranked.

**How reliable this is.** This session's network let `WebFetch` reach only a handful of hosts
(`github.com`, `raw.githubusercontent.com`, `huggingface.co`, `en.wikipedia.org`, and, through
`curl`, `www.klaraapps.com`). Maker help pages (OpenAI, Google, Apple, Perplexity, Samsung, Meta,
Nothing, Rabbit, the Play Store) were **blocked**, so for those the evidence is web-search
result snippets of the makers' own release notes and of the press, quoted in the "Sources"
column. Where a claim rests on one snippet or an aggregator it says so. Klara's own page and the
Google AI Edge Gallery and PocketPal READMEs were read in full. Sidekick's column comes from the
ledger, the matrix (which was checked in code on 7 Dec) and a quick look at `src/` and
`src/engine/models.ts` today.

## 1. Klara (klaraapps.com), in full

Primary source: the product page, read in full on 13 Dec 2026
([www.klaraapps.com](https://www.klaraapps.com/)). Its Play listing
(`com.klara`) could not be opened (play.google.com blocked); a search snippet of the listing
agrees with the page ([Play listing via search](https://play.google.com/store/apps/details?id=com.klara&hl=en_US)).
Product Hunt calls it "your digital brain". The page shows 4.6 stars from 168 Play reviews and
10K+ downloads (self-reported). Android only. Free; the page names no price.

| Klara feature                  | What it is                                                                                                                                                                                                                                                                             |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Screen memory ("Total Recall") | Android **Accessibility Service** reads the text on screen in every native app (no screenshots, no video) into an on-device SQLite database. The page's own claim: "indexes 100% locally".                                                                                             |
| Offline full-text search       | Search any word, quote or link fragment, "with zero lag", offline. Result says which app and when ("Found in Chrome, 3 days ago").                                                                                                                                                     |
| Ask Klara (opt-in AI)          | Natural-language questions over the last 5 days of saved text ("What book did Sarah recommend in WhatsApp on Tuesday?"). The only cloud part: the 5 days are sent to a hosted model (a search snippet of the Play text names OpenAI), deleted after 5 days, "never used for training". |
| Daily and weekly digests       | A narrative of your phone day or week, opt-in AI.                                                                                                                                                                                                                                      |
| Proactive reminders            | Per the Play listing snippet: "AI-powered reminders ... based on time, location and context".                                                                                                                                                                                          |
| Digital activity stats         | Scroll counts, click counts, session lengths, text records, unique apps, daily charts.                                                                                                                                                                                                 |
| Habits and peak-focus windows  | Timeline by time of day, top apps per period, peak hours.                                                                                                                                                                                                                              |
| CSV / XLSX export              | Filter by date range and app, export. Users use it to rescue lost AI-chat threads.                                                                                                                                                                                                     |
| Privacy controls               | Exclude apps with one tap (banking, messengers, password managers), pause, delete one record or everything, uninstall wipes data, 1-tap AI opt-out, "no ads".                                                                                                                          |
| Blog and community             | 43 articles and a subreddit, mostly comparisons with Obsidian, memx, remio.                                                                                                                                                                                                            |

What Klara is **not**: no voice, no phone actions, no camera, no image or file work, no
on-device LLM (its AI is a hosted model), no sync, no iPhone. Its whole product is one idea:
**remember what was on my screen, find it later**. That idea is the one Sidekick has least of
(see gap row "Screen text memory"). The blocker is the mechanism, not the idea: Klara needs the
Accessibility Service, which Sidekick has declined for now (`app-restricted-access-later`) and
which Google Play polices (see [app-actions.md](app-actions.md), "Play's Accessibility rule").
Section 5 shows how to get most of Klara's value without it.

## 2. The big assistants, 2026 changes

Each bullet is new or newly confirmed in 2026. Older, already tabulated items are not repeated.

**ChatGPT** (from OpenAI release-note mirrors, as returned by one search; dates imprecise)

- "ChatGPT Work" (9 Jul 2026): agent-style work; **scheduled tasks** that run on a trigger (a new
  Gmail message, a Slack message, a GitHub pull-request change) and can be shared.
- Voice ("GPT-Live"): file uploads and Projects in voice; new voices (French, German, Hindi,
  Japanese, Korean, Mexican Spanish).
- Memory in temporary chats, 5,000-character custom instructions, **locked chats**, several
  accounts per plugin, iCloud Mail and Calendar plugins (Oct), restaurant booking through
  OpenTable / Resy / Yelp (Aug), virtual try-on shopping.
- Source: [OpenAI release notes (mirrors)](https://help.openai.com/en/articles/6825453-chatgpt-release-notes).
  Pulse and group chats: **not found** in this session's results, so not claimed.

**Gemini and Android** ([Google, 12 May 2026: "Gemini Intelligence"](https://blog.google/products-and-platforms/platforms/android/gemini-intelligence))

- **Multi-step app automation** (build a grocery cart in a food or ride app; it acts on command
  and stops when done), **Personal Intelligence autofill** across apps and Chrome, **Gemini in
  Chrome** (research, compare, "auto browse" for appointments and parking), **Rambler**
  (messy speech to clean text), **Create My Widget** (describe a widget in words). First on recent
  Pixel and Galaxy phones, later watches, cars, glasses.
- Gemini Live: camera and screen sharing free on Android since 2025
  ([Android](https://android.com/articles/gemini-on-android), [9to5Google](https://9to5google.com/2025/05/23/gemini-live-free-camera-screen-sharing/)).
  Interrupt, switch front/back camera/screen; stops when the screen locks.
- Nano Banana photo editing with multi-photo blending; Gmail / Maps / Calendar for reminders and
  lists (same Android page).
- Not found this session: scheduled actions, Gems, "app connections" as named features.

**Claude (mobile)**

- Voice mode now runs on Opus and Sonnet as well as Haiku (Jul 2026); free users keep Haiku and
  one connector; 11 languages in beta ([MacRumors, 24 Jul 2026](https://www.macrumors.com/2026/07/24/claude-voice-mode-opus-sonnet-model-support/),
  [eWeek](https://www.eweek.com/news/anthropic-claude-voice-mode/)).
- Connectors: Gmail, Google Calendar, Google Docs, Slack; **interactive connectors** on mobile
  (charts and live rendering, 25 Mar 2026); multitasking, account switching, CarPlay
  ([Anthropic](https://claude.com/blog/your-thinking-partner), [press](https://cryptobriefing.com/claude-mobile-apps-multitasking-carplay-update/)).
- Memory across chats ("preferences, projects, working style").

**Perplexity** (snippets are mostly 2025; no 2026 changes found)

- Perplexity Assistant on Android: multi-step actions across apps, restaurant booking (admitted
  unreliable), in-app reminders (not in the calendar), voice and camera, screen analysis
  ([TechCrunch](https://techcrunch.com/2025/01/23/perplexity-launches-an-assistant-for-android),
  [TechRadar](https://techradar.com/computing/artificial-intelligence/perplexitys-ai-assistant-goes-mobile-on-android)).
- Comet for Android: an AI browser; voice chat about open tabs, summaries; no history or
  bookmark sync with desktop yet ([TechRadar](https://www.techradar.com/au/ai-platforms-assistants/comet-ai-browser-lands-on-android)).
- Its edge is cited web answers, which Sidekick's keyless research approximates.

**Meta AI**

- Meta View became the Meta AI app (voice, glasses companion, **Vibes** AI video feed, "remember
  this" memory, live translation, resume a glasses chat in the app)
  ([Meta](https://www.meta.com/help/ai-glasses/1964061290737893/), [Android Headlines](https://www.androidheadlines.com/?p=1212275)).
- Connect 2026: Ray-Ban Meta Gen 3 with an action button; Display glasses home view of recent AI
  chats ([Meta](https://www.meta.com/blog/meta-connect-2026-everything-we-announced/)).
- Bought Limitless (5 Dec 2025) for ambient memory
  ([TechCrunch](https://www.techcrunch.com/2025/12/05/meta-acquires-ai-device-startup-limitless/)).

**Siri and Apple Intelligence (iOS 26)** ([MacRumors](https://macrumors.com/guide/ios-26-apple-intelligence-features), [9to5Mac](https://9to5mac.com/2025/10/15/apple-intelligence-new-features-in-ios-26-full-list/))

- **Live Translation** in Messages, FaceTime, Phone (spoken in calls) and on AirPods; Visual
  Intelligence now reads the _screen_ (summarise, translate, add an event from a flyer; Ask
  ChatGPT, image search); natural-language Messages search; Wallet order tracking from email;
  Reminders suggestions; Shortcuts can call the Apple Intelligence models directly.
- The promised personal-context Siri: **no source shows it shipped** (the same roundups say it was
  missing).

**Samsung Galaxy AI** ([Samsung](https://www.samsung.com/galaxy-ai/), [support list](https://www.samsung.com/sa_en/support/mobile-devices/expanded-model-support-for-galaxy-ai-features/))

- Now Brief (day recap and reminders), Now Nudge (16 languages), Energy Score, Circle to Search,
  AI Select, Live Translate / Interpreter / Note Assist / Transcript Assist (22 languages),
  Call Assist with call screening (13 languages), Photo Assist generative editing, Bixby with
  web answers. S24 and newer; "provided for free" per a Mar 2026 Samsung UK post, with a paid tier
  possible later. Perplexity: not confirmed in the results.

## 3. Memory apps, gadgets, offline assistants

| Product                                 | Features (cited)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Takeaway for Sidekick                                                                                                                                                                                      |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rewind / Limitless                      | Rewind recorded and transcribed screen and audio; Limitless pendant stored up to 35 h of audio with live transcripts and summaries. Meta bought it 5 Dec 2025, stopped pendant sales, shut Rewind down ([TechCrunch](https://www.techcrunch.com/2025/12/05/meta-acquires-ai-device-startup-limitless/), [Neowin](https://www.neowin.net/amp/meta-acquires-ai-startup-limitless-ending-sales-of-its-popular-pendant-wearable/)).                                                                                                                                                                                                                                                                                                                              | The market validated "remember everything", then a big company absorbed it. Sidekick's local, no-account design is the open alternative; the ledger already covers listening and the live camera timeline. |
| Nothing Essential Space / Essential app | Essential Key: press = screenshot into the space, hold = voice note; transcription and action items; whole-conversation recording with summaries (Aug 2025); semantic search; an **Essential app** with pre-meeting briefs from past notes, "Ask Essential", an MCP connector, previewed for the Ear (note) launch on 8 Dec 2026; possible paid subscription (sources conflict) ([Engadget](https://www.engadget.com/apps/nothing-updates-its-ai-app-with-semantic-search-and-a-new-way-to-track-events-202500495.html), [Android Authority](https://androidauthority.com/nothing-essential-space-button-3538866), [Digital Trends](https://digitaltrends.com/phones/nothing-doubles-down-on-ai-teases-essential-spaces-successor-launching-with-ear-note)). | The **capture inbox** pattern: one gesture files a screenshot or voice note, the AI turns it into a task, event or note. Sidekick has the pieces but no single "capture" surface.                          |
| Rabbit r1 / rabbitOS                    | rabbitOS 2 (Sep 2025): build your own tools by voice ("Creations"); 2.1 journal, magic camera; 2.2 terminal mode, bring-your-own-key; 2.3 agent protocol support, proactive features; OS3 "agentic OS"; DLAM controller operates a desktop by language (Jan 2026) ([rabbit](https://www.rabbit.tech/updates), [rabbit blog](https://www.rabbit.tech/blog/first-major-update-of-2026-dlam-openclaw-and-a-surprise)).                                                                                                                                                                                                                                                                                                                                          | Hardware agents moved to "tools you describe" and desktop control; not a phone-assistant pattern Sidekick can copy (Accessibility rule). Humane AI Pin: no source found this session.                      |
| Google AI Edge Gallery                  | Apache-2.0. Agent Skills (Wikipedia, maps, cards; skills loaded by URL), chat with on-device speech in and out, Ask Image, Audio Scribe (transcribe and translate), Prompt Lab, Instant Media Search and Video Moment Finder (natural-language / similarity search over photos and videos), XR Language Teacher, Mobile Actions (FunctionGemma 270M finetune for offline device control), benchmarks, custom model loading. Android 12+, iOS 17+, macOS ([README](https://raw.githubusercontent.com/google-ai-edge/gallery/HEAD/README.md)).                                                                                                                                                                                                                 | A showcase, not an assistant: no memory, no reminders, no tasks. Sidekick is ahead; its "agent skills from a URL" and FunctionGemma-style tiny action model are the two ideas worth watching.              |
| PocketPal AI                            | MIT. Offline chat with downloadable GGUF models from Hugging Face, model benchmarking, custom "pals", settings per model, Android and iOS ([README](https://raw.githubusercontent.com/a-ghorbani/pocketpal-ai/HEAD/README.md)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | A model runner. No phone reach.                                                                                                                                                                            |
| Private LLM                             | One-time purchase; offline models quantised with OmniQuant (vendor claim); Siri and Shortcuts hooks (one reviewer says the action errors); text only, iOS-focused ([App Store](https://apps.apple.com/app/private-llm/id6448106860)).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Same: a model runner with a Shortcuts hook.                                                                                                                                                                |

### 3b. Screen-context and memory products (added 13 Dec at the owner's request)

| Product                                        | Features (cited)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Adopt?                                                                                                         |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Pixel Screenshots / Gemini screen context      | Screenshots are filed, searchable by meaning, and offered as reminders; "ask about this screen" through Gemini. No 2026 source retrieved (blocked); the repo's own audit records the pattern ([feature-audit.md](feature-audit.md), row "Nothing Essential Space / Pixel Screenshots").                                                                                                                                                                                                                                   | Yes: rank 1 (capture inbox)                                                                                    |
| Samsung Now Brief, Circle to Search, AI Select | Day recap and nudges; circle anything on screen to search; select an area for smart actions (see section 2).                                                                                                                                                                                                                                                                                                                                                                                                              | Circle-to-search style screen question exists in part; Now Brief only on request (rank 8)                      |
| Microsoft Recall / Copilot+                    | Saves encrypted snapshots of what you saw and searches them; opt-in, removable, needs 16 GB RAM and a TPM; "Click to Do" acts on screen text ([Microsoft Learn](https://learn.microsoft.com/en-us/training/modules/recall-preview/2-what-is-recall), [Tom's Hardware](https://tomshardware.com/software/windows/microsoft-launches-recall-to-windows-11-general-availability-click-to-do-and-improved-search-also-coming)). Its lesson: encryption, per-app exclusion and an easy wipe decided whether people trusted it. | Copy the controls (exclude list, wipe, encrypted store) for ranks 1 and 2                                      |
| Screenpipe                                     | Records screen and audio locally on a computer, searches in natural language, discovers repeated workflows, hands them to agents through MCP / REST ([README](https://raw.githubusercontent.com/mediar-ai/screenpipe/HEAD/README.md)). Described as **source-available**, not open source (LICENSE.md not retrievable); desktop only.                                                                                                                                                                                     | No code reuse (licence unclear, desktop). Idea: expose Sidekick's memory through a local tool interface later. |
| Dot (New Computer)                             | Companion with long-term memory; **shut down 5 Oct 2025**, no acquirer ([search snippets](https://techcrunch.com/2024/06/21/dots-ai-really-really-wants-to-get-to-know-you)).                                                                                                                                                                                                                                                                                                                                             | Lesson only: memory-only companions did not survive.                                                           |
| Perplexity Assistant (Android)                 | See section 2. Cited web answers plus app actions.                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Web answers are the target of [offline-search.md](offline-search.md) section 0                                 |
| Motorola Moto AI                               | **Catch Me Up** (summarise missed calls and messages, works offline per the snippet), **Pay Attention** (record, transcribe, summarise a conversation into Notes), **Remember This** (tag a photo or screenshot with a note, find it by voice) ([Android Central](https://www.androidcentral.com/apps-software/motorola-moto-ai), [9to5Google](https://9to5google.com/2024/11/27/motorola-moto-ai-features-beta-launch/)); an always-on "Qira" is announced for Android 17 (snippet).                                     | **Catch Me Up on request** (add to rank 2) and **Remember This** (rank 1)                                      |
| Honor, Oppo on-device agents                   | **No usable source retrieved** in this session; not claimed.                                                                                                                                                                                                                                                                                                                                                                                                                                                              | -                                                                                                              |

Net effect on the ranking below: the two memory features that every maker converged on are
(1) a capture list with a note (Remember This, Essential Space, Pixel Screenshots) and
(2) "catch me up" over notifications (Moto AI, Samsung). Sidekick can ship both without any
Accessibility service.

## 4. Gap table against Sidekick

Legend: **has** (works today, per ledger or code), **partial** (a hand-off, a subset, or only
online), **missing** (could be built, not started), **no offline** (needs a server or data that
cannot live on the phone; a keyless live fetch is the best case), **declined** (owner said no; do
not rank). "Have" is the ledger's word, not a phone retest.

| Feature (who has it)                                                                 | Sidekick                                                                                                                                                |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Screen text memory, search by what you read (Klara, Rewind, Recall)                  | **missing**; the Accessibility route is **declined for now**; share, screenshot, notification routes open (section 5)                                   |
| Searchable notification and message history ("what did Sarah say Tuesday")           | **partial**: reads notifications; no stored, searchable index shown in docs                                                                             |
| Daily / weekly digest of your phone and day (Klara, Now Brief, Pulse)                | **declined** as a fixed feature (`app-v2-your-day-fixed`); briefing on request exists                                                                   |
| Activity stats and habits (Klara)                                                    | **missing**; low value; fits the "assistant not wellness device" line, skip                                                                             |
| Export your data to CSV / XLSX (Klara)                                               | **partial**: backup and "make files (sheet, PDF)" exist; no per-app export                                                                              |
| Capture inbox: one gesture saves a screenshot or note and files it (Essential Space) | **partial**: screenshots folder searchable, corner-swipe screenshot session, share sheet in; no unified capture list                                    |
| Voice notes with transcript, summary, actions (Essential Space, Limitless)           | **has**: meeting notes, listening, recaps                                                                                                               |
| Pre-meeting brief from past notes (Essential app)                                    | **missing**: small once calendar plus memory exist                                                                                                      |
| Live camera Q and A (Gemini Live)                                                    | **has** (ledger: live camera timeline; speed target not met, `app-vid-live-questions`)                                                                  |
| Screen sharing Q and A (Gemini Live, Visual Intelligence)                            | **has** (screen context, "read screen aloud")                                                                                                           |
| Voice conversation with interruption                                                 | **has**                                                                                                                                                 |
| Scheduled / triggered tasks (ChatGPT Work)                                           | **partial**: tasks and routines on time and place; no "when an email arrives" trigger (Gmail reading not requested)                                     |
| App automation across third-party apps (Gemini Intelligence, Perplexity)             | **declined / not allowed**: Play's Accessibility rule; deep links and intents only                                                                      |
| Restaurant and ticket booking (ChatGPT, Perplexity)                                  | **partial**: links to the booking page; booking itself needs partner APIs (**no offline**)                                                              |
| Shopping try-on (ChatGPT)                                                            | **no offline**: needs a large generative model and retailer feeds                                                                                       |
| Image generation and photo editing                                                   | **has** (SDXS pictures, background, erase, upscale)                                                                                                     |
| Video generation (Meta Vibes, Veo)                                                   | **no offline**: not feasible on a phone                                                                                                                 |
| Live translation of calls (Apple, Samsung)                                           | **partial**: interpreter and subtitles for what plays; no in-call translation (calls are not capturable by third-party apps on Android)                 |
| Fast translation packs (Samsung, Apple on-device)                                    | **partial**: Gemma translates; Bergamot is about 10 times faster but needs a native engine (ADR 0006)                                                   |
| Photo and video search by words (Gallery app, Google Photos)                         | **has** (TinyCLIP, EmbeddingGemma 2 vision, gallery search)                                                                                             |
| OCR and document scanning                                                            | **has** (PaddleOCR PP-OCRv6, scan to searchable PDF)                                                                                                    |
| Memory across chats                                                                  | **has**                                                                                                                                                 |
| Code execution, charts (ChatGPT, Gemini)                                             | **partial**: sums, dates, formulas, chart and PDF scripts; no general sandbox                                                                           |
| Web answers with sources (Perplexity, ChatGPT)                                       | **partial**: keyless deep research (Wikipedia, Wikidata, DuckDuckGo, GDELT); "Search Google" link otherwise; see [offline-search.md](offline-search.md) |
| Email read and send (ChatGPT, Claude, Gemini)                                        | **partial**: Gmail send, drafts; Gmail reading declined for now; no IMAP                                                                                |
| Calendar, contacts, alarms, reminders, calls, SMS, media, notes                      | **has**                                                                                                                                                 |
| Smart home                                                                           | **has** (Home Assistant, HomeKit)                                                                                                                       |
| Maps and navigation                                                                  | **partial**: hand-off to the maps app; nearby places via Overpass named "later" in integrations-strategy                                                |
| Custom assistants / Gems / custom instructions                                       | **declined** (`app-no-custom-instructions`)                                                                                                             |
| Chat folders, study mode                                                             | **declined**                                                                                                                                            |
| Safety, hazard and "describe around me" modes                                        | **declined** (`app-no-safety-features`)                                                                                                                 |
| Android Auto / CarPlay, Wear OS, widgets, Quick Settings tile, default assistant     | **has** (iPhone parts per ledger)                                                                                                                       |
| Create My Widget (describe a widget)                                                 | **missing**; low value                                                                                                                                  |
| Works fully offline                                                                  | **has** (everything except lookups, weather, email, Google sync) - better than every commercial rival                                                   |
| Account, ads, subscription                                                           | **has none**; every big rival has at least one                                                                                                          |
| Wearable pendant / glasses                                                           | out of scope ([FUTURE-wearables.md](../FUTURE-wearables.md))                                                                                            |

Reading it: Sidekick is level or ahead on reach, voice, camera, images, memory and offline. The
real gaps are (1) **memory of what you read** (Klara's whole product), (2) **world knowledge
offline** beyond Simple English openings, (3) **a general code sandbox**, (4) **places and live general info**
(keyless feeds), (5) **a capture inbox**, and (6) **IMAP email**.

## 5. What to implement, ranked

Score = usefulness to a daily user, divided by effort and risk, then checked against the rules (no
owner servers, no telemetry, no accounts, no paid APIs, licences safe for an Apache-2.0 app, so
**no GPL or AGPL code linked in**). Effort: S under 3 days, M about a week, L several weeks.
Offline feasibility is about the feature, not the build.

| #   | Feature                                                                                                                                                                                                 | Why (who has it)                                                                                                | Effort | On-device feasibility                                                                                                                                                                                                                                                                                                                                        |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | **Capture inbox and "remember this"**: share sheet, screenshot, clipboard, a notification action, voice note all file into one searchable list; OCR plus a vector, dates become suggested reminders     | Essential Space, Klara, Meta "remember this"; replaces Klara's screen memory without Accessibility              | M      | Fully offline. Parts exist (OCR, EmbeddingGemma, memory store, share target). Honest limit: only what the user captures or shares, not everything seen.                                                                                                                                                                                                      |
| 2   | **Notification memory and "catch me up"**: keep the text of notifications Sidekick already reads, in an encrypted local index, per-app exclude list, "what did Sarah say Tuesday"                       | Klara's best example, Limitless; Samsung Now Brief                                                              | S-M    | Offline. Uses the notification-access permission already requested (no new Play policy exposure). Needs retention setting and a clear wipe.                                                                                                                                                                                                                  |
| 3   | **Places near me and opening hours** (restaurants, pharmacies, fuel) from OpenStreetMap, plus a name to coordinates lookup                                                                              | ChatGPT, Gemini, Perplexity ground this in Maps; integrations-strategy already names it "worth adding"          | S      | Keyless live fetch, but **OSM's Nominatim policy caps the whole app at 1 request a second summed over all users** ([OSMF policy](https://operations.osmfoundation.org/policies/nominatim/), snippet), so geocode on the phone from GeoNames / Overture and keep Overpass for rare POI lookups with caching (see [oss-capabilities.md](oss-capabilities.md)). |
| 4   | **Live general info hub**: news (publisher RSS, GDELT, Wikipedia current events), what is trending (Wikipedia top articles, Google Trends feed), weather and quake alerts, public holidays; all keyless | Gemini / ChatGPT Pulse-style briefings, Samsung Now Brief                                                       | S-M    | Keyless live fetches behind the Online switch; holidays and sun/moon offline. Hosts and sizes in [oss-capabilities.md](oss-capabilities.md).                                                                                                                                                                                                                 |
| 5   | **Full offline encyclopedia pack** beyond Simple English openings: English Wikipedia lead plus infobox (about 12 GB class), or full no-picture text as an expert option                                 | Kiwix, nobody on the cloud side                                                                                 | M      | Fully offline. **Build our own SQLite pack in CI** (the pattern of `scripts/build-encyclopedia.py`), do not link libkiwix (GPL-3). Size and design in [offline-search.md](offline-search.md).                                                                                                                                                                |
| 6   | **Code sandbox**: run model-written JavaScript for exact maths, data tables, unit and date work, CSV crunching, with a time limit and no network                                                        | ChatGPT code interpreter, Gemini                                                                                | M      | Offline. QuickJS (MIT, about 1 MB) in a native module; no file or network access. Python is a later, larger step.                                                                                                                                                                                                                                            |
| 7   | **Dictionary and thesaurus pack** from Wiktionary extracts (definitions, etymology, pronunciation, synonyms)                                                                                            | Every phone dictionary; Gemma gets rare words wrong                                                             | S-M    | Offline, one SQLite pack per language built in CI; CC BY-SA attribution.                                                                                                                                                                                                                                                                                     |
| 8   | **Pre-meeting brief and "catch me up on"** from calendar plus memory plus recent captures                                                                                                               | Essential app, Now Brief, Pulse; on request, not a fixed screen (respects the declined row)                     | S      | Offline, Gemma over local data.                                                                                                                                                                                                                                                                                                                              |
| 9   | **Fast translation packs** for the ten most-used pairs with Bergamot (MPL-2.0), Gemma kept for the rest and for safety-critical text                                                                    | Apple and Samsung on-device translation; about 10 times faster, 130 to 360 ms a turn (BENCH.md)                 | L      | Offline. The ADR 0006 reasons stand: needs a native engine on both phones and two packs of about 40 MB per language; do it only if the 5 s Gemma turn proves too slow on the owner's phone.                                                                                                                                                                  |
| 10  | **IMAP and SMTP with the user's own mailbox** (app password or the provider's OAuth): read, search, draft                                                                                               | ChatGPT, Claude, Gemini connect Gmail; Sidekick has send only; Gmail's reading scope is a restricted Play scope | M-L    | Credentials stay on the phone; data stays on the phone. No third-party server beyond the user's own mail host.                                                                                                                                                                                                                                               |
| 11  | **"When X arrives" triggers** for tasks (new SMS, a notification matching words, arriving at a place)                                                                                                   | ChatGPT Work scheduled tasks                                                                                    | M      | Offline; notifications and geofences are local.                                                                                                                                                                                                                                                                                                              |
| 12  | **Receipts and documents to rows**: OCR, then Gemma fills a fixed JSON schema, exported to a sheet or calendar                                                                                          | Gemini, ChatGPT file tools                                                                                      | S      | Offline; already has OCR and "make files".                                                                                                                                                                                                                                                                                                                   |

Not ranked, with reasons: Accessibility-based screen memory and app automation (declined and a
Play risk); continuous "describe around me" (declined); video generation, try-on, restaurant
booking (cannot be offline, and need partner APIs); music identification (no open offline
catalogue; see oss-capabilities); a daily "Your day" screen (declined; #8 gives the useful part on
request).

**Top 10 in one line each (effort):** 1 capture inbox (M); 2 notification memory plus catch-me-up (S-M); 3 places
near me (S, now offline packs rather than live OSM); 4 live info hub: news, trending, alerts, holidays (S-M); 5 full offline encyclopedia pack (M); 6 QuickJS
code sandbox (M); 7 dictionary pack (S-M); 8 pre-meeting brief on request (S); 9 Bergamot
translation packs (L, conditional); 10 IMAP mail (M-L).

## Sources

Read in full: [Klara](https://www.klaraapps.com/) (13 Dec 2026),
[Google AI Edge Gallery README](https://raw.githubusercontent.com/google-ai-edge/gallery/HEAD/README.md),
[PocketPal README](https://raw.githubusercontent.com/a-ghorbani/pocketpal-ai/HEAD/README.md),
Sidekick's own docs and code listed at the top. Search-snippet only (maker page blocked in this
session): OpenAI, Google, Anthropic, Perplexity, Meta, Apple, Samsung, Nothing, Rabbit, Private LLM
pages linked inline. Not found: Humane AI Pin status, Samsung and Perplexity partnership, ChatGPT
Pulse, Gemini scheduled actions and Gems.
