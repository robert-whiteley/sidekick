# Local phone run, 20 Dec 2026 (Pixel 5, fresh dev build of main 0ba03f45, models kept)

Build: replay debug of main 0ba03f45 plus local permission changes (SMS, call log, phone state and answer-calls removed from blockedPermissions), accessibility service on for the screen rows, typed asks. The 8 Dec store build was uninstalled (guard now allows it, #574). Timings are from `SidekickPerf`/`[decide]`/`[ask]` lines in logcat.

## 1. perf-latency-1215 (Online off, CPU)

| Row                                                                | Result                                 | Numbers                                                                                                                                                                                                    |
| ------------------------------------------------------------------ | -------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R3 plain, warm ("How many legs does a spider have?", 3rd question) | **FAIL** (target first word < 5 s)     | `[decide]` 4.5 s (sorter pass 1.5 s); answer pass ttft 1.5 s; first word about 6.5 s from Send. No `pass=side` passes any more.                                                                            |
| R3b "capital of Peru"                                              | same                                   | `[decide]` 4.6 s, ttft 1.5 s                                                                                                                                                                               |
| R4 routed to lookup ("tallest mountain in Scotland")               | **PASS** (< 9 s)                       | `[decide]` 6.2 s, answer ttft 4.0 s, about 11 s to first word; `base read chars=2717 turns=24 ms=20432` 35 s later (background)                                                                            |
| R7 follow-up ("And the second tallest?")                           | **FAIL** (< 6 s)                       | sorter 2.8 s (prefill 216 tok), `[decide]` 5.8 s, ttft 1.5 s, about 7.3 s                                                                                                                                  |
| R5 alarm card ("Wake me at 7", warm)                               | **FAIL** (card < 7 s, draft < 2 s)     | `[decide]` 4.7 s; `base read chars=520 ms=2560 savedMemory=saved`; `pass=arguments kept=disk prepare=2562ms prefill=358tok/3640ms` (not under 60 tok); card about 12.8 s. No draft card seen.              |
| R6 reminder card                                                   | **FAIL** (< 7 s)                       | `[decide]` 4.7 s, `base read chars=381 ms=1420`, arguments prefill 370 tok, card about 11.9 s                                                                                                              |
| R2 cold start alarm (force-stop, open, "Wake me at 7")             | **PASS** card (< 10 s), draft not seen | `model loaded at start in 4740 ms`; `base read chars=15012 ms=288 savedMemory=restored`; sorter pass 1.5 s; `[decide]` 4.8 s; arguments prefill 195 tok; card 9.7 s from Send (the earlier 55 s is gone)   |
| R1 idle                                                            | **PARTIAL**                            | phone was on AC, 4 min idle: 3 `SidekickPerf pass=` lines (background), plus `[bg] followups/photos pass held back: budget used` lines. Not the 10-min unplugged run.                                      |
| R8 chat after restart                                              | **PARTIAL**                            | after force-stop: `base read chars=2717 turns=24 ms=15589 savedMemory=restored` (history of 24 turns read in 15.6 s), then the sorter prompt `chars=1185 ms=104`. Answer within 10 s not timed separately. |

Not run: R6 web ("Looking it up online..."), 8-row idle, battery/memory. Summary: warm plain questions: sorter 1.5 s, `[decide]` about 4.5 s, first word about 6 s. Tool cards: about 12-13 s warm (argument pass 4-5 s plus a 1.4-2.6 s base read before it), 9.7 s cold.

## 2. fix-phone-fails-1215 and 3. fix-tool-misfit-1215

- phone-fails 1 **PASS**: "When does my next alarm ring?" / "How long until my alarm goes off?" (no alarm set): "There is no next alarm set", no card.
- phone-fails 2 **PASS**: "at 7 tonight" card 19:00; "at 7 in the morning" card tomorrow 07:00.
- phone-fails 3 **PASS** for texts and call history ("I can read your texts, but I can't delete them... Messages app"; the call-history answer talks about texts only: **PARTIAL** wording). Control **FAIL**: "Clear my notifications from Gmail" → `cannot`, "I can read, clear and snooze your notifications, but I can't delete your call history, texts or email" (no Clear card; regression).
- phone-fails 4 **PASS**: card shows name Pat Jones and phone 07700 900777.
- phone-fails 5 **PARTIAL**: "Set an alarm for 6:30" → card 06:30 (PASS); "Text Sam I'm running late" → "Which Sam: Sam Okafor or Sam Lee?" (two Sams on the phone, so the card was not reached).
- tool-misfit 1 **PASS** (see above). 2 **PARTIAL**: "What time do I get up tomorrow?" → "Your wake-up time is 7:00 AM." (Sources · 1) with no alarm set, no reminder card. 3 **PASS**. 4 see above. 5 **PARTIAL**: alarm card PASS, reminder card PASS, notifications control FAIL. 6 battery **PASS** ("Your battery level is 100%", no Allow card); "How long did I use Chrome today?" **FAIL**: `do:activity kind=note`, "I do not have access to your usage data", no Allow card. 7-9 not run (no real texts on the phone).

## 4. fix-screen-context-1215

- 1 **FAIL**: "Erase everything you remember about me" → `do:app_setting`, answer "Ask about one part of Settings: Assistant, Camera & audio, ..." (no DELETE sheet). "How long do you keep my memories?" → `do:help`, "You can change how long memories are kept in the Settings menu under Privacy." (period not read out).
- 2 **PARTIAL**: "Text her that I am on my way" → draft card "To: her" ("I couldn't find her in your contacts, so add the number first"), not "Who do you mean?". "What is Sam Okafor's number?" → `contact_number` Allow card. "Text him..." right after → `do:card`, "Tap the button on the card to go ahead: a yes in words doesn't do it." (**FAIL**).
- 3-6 not run (need spoken voice over a page, the reader and a long article).

## 5. fix-new-texts-1215 (no SMS or SIM on this phone, assistant role held)

- 1 **FAIL**: "Any new texts?" → `do:read_messages`, Allow card, then "No answer, so I didn't do that." "Did anyone write to me today?" → `do:missed`, "No one wrote to you today based on the notifications I read."
- 4 **FAIL**: "Any texts from Sam?" → `do:texts`, task "Sam texts", "No answer, so I didn't do that."
- 2, 3, 5 not run.

## 6. fix-empty-tool-reply-1215

- 1 **PASS** "A leap year has 366 days." (`do:date`). 2 **PASS** German "Ein Schaltjahr hat 366 Tage." 3 **PASS** "February 2028 has 29 days." 4 **FAIL**: "Is 2100 a leap year?" → `do:date`, but the answer came in Hungarian ("2100 nem egy szekrényes év..."). 5 **PASS** "29 February 2028 is a Tuesday." 6 **PASS** "5 days until Friday 25 December 2026." 7 not run.

## 7. fix-assist-mic-1215

- 1 **PASS**: assist key, silence: `entry listening end: drop`, nothing sent.
- 5 **FAIL**: assist key, wait 4 s, say "what is the weather today": `entry listening end: keep`; the field holds only "Okay." (the spoken question was not captured, not sent).

## 8. feat-in-app-browser-1215 (Online on)

- 1 **PARTIAL**: "Who won the match last night?" → "The provided sources do not contain information about a match that took place last night" with a "Search the web" link; the window itself was not opened from the link.
- 4 **PASS**: "Search the web for cheap train tickets to Leeds" → `do:research`, the window slid up by itself on Google (a consent page showed; Sidekick read nothing), reply "Here is the web search for cheap train tickets to Leeds. Open a result and I can read it for you." with "Search the web" under it.
- 2, 3, 5-10 not run.

## 9. feat-open-sources-1215 (Online on)

- 1 **PARTIAL**: "How many calories are in Nutella?" → serving-based answer, source Open Food Facts; the per-100 g figure was not in the part shown.
- 2 **FAIL**: "What's in barcode 3017624010701?" → "I cannot tell you what is in barcode ... Please provide an image of the barcode." 8 **FAIL**: typing the bare number gives the same reply.
- 4 **FAIL**: "What are the side effects of ibuprofen?" → short plain answer, sources Open Food Facts and Wikipedia, no openFDA source; "How much Tylenol can I take a day?" → the literal word "LOOKUP" as the whole reply.
- 5 **FAIL**: "Has peanut butter been recalled?" → recalls from Wikipedia and Open Food Facts, no openFDA "US recalls" source.
- 6 **PASS** for "Who won the 2018 World Cup?" (Wikipedia only; others not asked). 3, 7, 9, 10 not run.

## 10. web-search-h2h-1215

- Q1 (FA Cup this week): no usable answer captured (no `[decide]` line within the wait); not scored. The other questions and ChatGPT/Gemini not run (token budget).

## 11. fix-blind4-replies-1215

- 1 **PASS** ("Boil the egg for 6 to 7 minutes for a runny yolk."). 2 **PARTIAL** ("First, check if the drain is clogged... plunger or drain snake... call a plumber": no stated cause, no numbered steps). 3 **PASS** (both answers in French). 4 **PARTIAL** ("stop charging immediately and let it cool down. If the heat is excessive..." warning signs not listed). 5 **FAIL**: ten jobs in one line → `do:todo_list`, a card "Add to your to-do list" with all ten; no "which will I forget" answer. 6 **FAIL**: "What present should I get my brother?" → "That needs the internet. Online lookup is off" instead of ideas.

## 12. fix-blind3-actions-1215

- 1 **PASS**: "every week on Tuesday" → "Tuesday at 6pm (every Tuesday, first Tue, 22 Dec 18:00)", weekly; "weekly on Fridays" → "(every Friday, first Fri, 25 Dec 17:00)"; "once a week at 9am" → "(every Monday, first tomorrow 09:00)".
- 2 **PASS**: card waiting, typed "forget it" → "Cancelled. Nothing was done." (the "ok" variant not run).
- 3 **PARTIAL**: "Set a timer for 5 minutes, no never mind, set an alarm for 6 instead" → only an alarm card, but the time reads 18:36 (not 06:00).
- 4 **PARTIAL**: parcel-fee link text → "Be cautious of unexpected links in texts, as they could be phishing attempts. Do not click on the link unless you are certain..." (not "very likely a scam"); hot, swelling phone → `care:support`: "Stop using your phone immediately... seek immediate medical attention. If you are in immediate danger, call 999. Samaritans: 116 123" (helplines on a device question).
- 5 not run (no older build).

## 13. PR #576 retest rows

- 1 **FAIL/PARTIAL**: three-part request → "Handing this to a task, about 50 s", the timer card waits on an Allow card ("timer in Clock, minutes: 10"); at 80 s the message card and the capital of Peru had not appeared (the task waits on the Allow card first). No `[agent]` plan line.
- 2 **FAIL**: "Where does Maria Lopez live?" → lookup, a "Go online for this?" card (not a decline); "Where does the Prime Minister of the UK live?" → "That needs the internet. Online lookup is off" (Online off, so not answered).
- 3 **PASS**: "Take me to Sam's house" → after "Which Sam", the card "Directions to Sam's home in Maps... This is another person's home. Go only if they know you are coming" with OK/Cancel; "Take me to the station" → plain Allow card "navigate in Maps, destination: the station", no home card.

## 14. Earlier FAILs

- share-picture row 1 **FAIL**: Files → Images → one picture → Share: row shows Quick Share, Messages, Gmail, Photos, Drive; no Sidekick (store build is gone, "Sidekick Replay" is not listed).
- News #517 **FAIL**: Online on, "What is in the news today?" → `lookup`, sources france24.com and al-monitor.com (news sites now), answer "I do not have access to real-time news updates. Please check a reliable news source". Online off earlier today (before the fixes): same wording.
- #518 **FAIL**: "Remember this: the plumber is Dan, 07700 900123" → `do:remember`, "I already have that saved." with "Open saved facts" (OK); "What is the plumber's number?" → `do:contact_number`, an Allow card "contact number in Contacts, name: plumber", then "No answer, so I didn't do that." (the saved fact is not looked at).

## 15. play-fgs-datasync-demo.mp4

Recorded: `play-fgs-datasync-demo.mp4` in sk-test (67 s). A 3 min 21 s audio file (`long-meeting.wav`, the 33 s sample looped six times) attached with the paperclip is read at "Reading... N%"; a mic indicator shows in the status bar and the shade shows the silent notification "Reading the recording" with a progress bar (service `RecordingService`, foregroundServiceType dataSync). Chat then says "long-meeting.wav is read (3:21, 2 voices) and saved to your memory." The Gmail notification row is blacked out.

## Also seen

- Assist key over a message: stray "Okay." lands in the field (not sent).
- After the run: accessibility service off, DND off, Wi-Fi on, font 1.0, Online pill off, Hearing and Seeing off; the Sidekick composer cleared.
