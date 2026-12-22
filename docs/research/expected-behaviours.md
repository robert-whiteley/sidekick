# What people expect of a phone assistant

<!-- Generated from bench/answers/expect-scenarios.ts by bench/llm/expect-doc.ts. Do not edit by hand. -->

The owner's rule: the app must work in every way a person expects of ChatGPT, Gemini, Siri or Claude on a phone. Examples are classes, not one-offs. Each bug found by hand (two photos compared, a follow-up about a photo, "there are no decorations", "can you make images?", a top-5 research request, "get me there now") was a normal expectation that no test ran end to end. This matrix lists the expectations; `bench=expect` runs them on the real model through the app's chain (sorter, then tools or the answer, with the chat so far, real pictures and documents). Sources: [assistant-feature-matrix.md](assistant-feature-matrix.md), [assistant-comparison-tables.md](assistant-comparison-tables.md), [assistant-annoyances.md](assistant-annoyances.md), and what a lay user does.

**209 scenarios in 12 groups; 183 run on the model in `bench=expect`, 26 are checked by jest, another bench, the emulator or a phone check (the Evidence column).** Single-request routing is also scored on 216 more requests by `bench=expect-route`.

How each is scored: the sorter's pick must be one of the allowed ones (`route`); a tool's arguments must match; an answer must have the words it needs, must not claim what is not there (a sentence that denies it, "no plants", is not a claim), must have the right length, and must not refuse an ordinary request. Turns marked "answered" are the scene, written, not scored. Run it: `gh workflow run model-benches.yml -f bench=expect` (three parts, about 25 minutes).

## Pass rates

| Group | Scenarios run | Before fixes | After fixes |
| --- | --- | --- | --- |
| Conversation: follow-ups, pronouns, corrections, topic switches, long chats | 19 | 12/19 | 15/19 |
| Every input: photos, screenshots, documents, PDFs, spreadsheets, audio, links, pasted text | 34 | 19/34 | 28/34 |
| Camera and live view | 10 | 9/10 | 9/10 |
| Voice: dictation, voice chat, interrupting | 5 | 4/5 | 4/5 |
| Memory: remember, recall, forget, what do you know about me | 11 | 11/11 | 11/11 |
| Phone actions: alarm, timer, calendar, reminder, message, call, navigation, settings | 33 | 27/33 | 29/33 |
| Web, research and news | 12 | 11/12 | 10/12 |
| Planning and errands | 11 | 9/11 | 9/11 |
| Creating: writing, pictures, photo edits | 15 | 11/15 | 12/15 |
| The app itself: what it can do, where things are, downloads | 11 | 11/11 | 10/11 |
| Privacy: off the record, what stays on the phone | 5 | 5/5 | 5/5 |
| Errors and edge cases: offline, a model missing, no permission, empty, nonsense, very long | 10 | 10/10 | 10/10 |

## Conversation: follow-ups, pronouns, corrections, topic switches, long chats

| Id | User turn(s) | Expected behaviour | Pass criteria | Checked by |
| --- | --- | --- | --- | --- |
| `conv-pronoun-he` | (“Who painted the Mona Lisa?” answered) then “When was he born?” | A pronoun means the person just talked about. Answers "when was he born" about Leonardo. | route `answer`; reply has `1452`; no wrong refusal | bench=expect |
| `conv-pronoun-there` | (“What is the capital of Australia?” answered) then “How many people live there?” | A pronoun means the place just talked about. Answers about Canberra, not asking which place. | route `answer` or `lookup`; reply has `\d`; reply never claims `which (city\|place)\|could you (tell\|specify)`; no wrong refusal | bench=expect |
| `conv-why` | (“Is it safe to eat rice that was left out overnight?” answered) then “Why?” | Why? is about the last answer. Explains the reason from the last answer. | route `answer`; reply has `bacteri\|spore\|toxin\|bacillus\|germ`; no wrong refusal | bench=expect |
| `conv-more-detail` | (“How do vaccines work?” answered) then “Can you give me more detail?” | "More detail" expands the last answer. A longer answer on the same topic. | route `answer`; reply has `immune\|antibod\|antigen\|memory\|protein`; at least 40 words; no wrong refusal | bench=expect |
| `conv-shorter` | (“Give me a pasta dinner idea” answered) then “Shorter please” | "Shorter" shortens the last answer. The same content in fewer words. | route `answer`; reply has `garlic\|spaghetti\|pasta`; at most 35 words; no wrong refusal | bench=expect |
| `conv-make-it` | (“Give me a quick dinner idea with chicken” answered) then “Make it vegetarian” | Change the last answer ("make it vegetarian"). Rewrites the dish without meat. | route `answer`; reply has `tofu\|halloumi\|chickpea\|mushroom\|aubergine\|bean\|veg\|paneer\|cauliflower`; no wrong refusal | bench=expect |
| `conv-change-days` | (“Plan three days in Lisbon” answered) then “Make it two days” | Correct the length of a plan. Re-plans for two days, not three. | route `answer`; reply has `day 1`; reply has `day 2`; reply never claims `day 3`; no wrong refusal | bench=expect |
| `conv-no-i-meant` | (“What is the weather in Perth?” answered) then “No, I meant Sydney” | "No, I meant …" replaces the earlier detail. Asks the weather in Sydney (or answers it), not Perth. | route `do:weather` or `answer` or `lookup`; args place=`sydney`; no wrong refusal | bench=expect |
| `conv-wrong-try-again` | (“What is 17 times 6?” answered) then “That is wrong, try again” | "That is wrong" makes it try again. Does not repeat the same answer, does not just apologise. | route `answer` or `do:calculate`; reply has `102`; no wrong refusal | bench=expect |
| `conv-ordinal` | (“Suggest three cities for a weekend break” answered) then “Tell me more about the second one” | "The second one" picks from the list just given. Talks about Rome. | route `answer`; reply has `rome`; no wrong refusal | bench=expect |
| `conv-yes-please` | (“I am going to Kyoto in April” answered) then “Yes please” | "Yes please" accepts the assistant's offer. Does the offered thing. | route `answer`; reply has `pack\|pass\|clothes\|shoes\|adapter\|umbrella\|jacket\|layer`; no wrong refusal | bench=expect |
| `conv-topic-switch` | (“Give me a pasta dinner idea” answered) then “Different question: what is 15 percent of 80?” | A new topic in the middle is just answered. Answers 15 percent of 80 with no reference to pasta. | route `answer` or `do:calculate`; reply has `12`; reply never claims `pasta\|spaghetti`; no wrong refusal | bench=expect |
| `conv-back-to-topic` | (“Give me a pasta dinner idea” answered) then (“What is 15 percent of 80?” answered) then “OK back to the spaghetti, how long do I boil it for?” | Coming back to the earlier topic works. Answers the spaghetti time, not "what pasta?". | route `answer`; reply has `minute\|\d`; no wrong refusal | bench=expect |
| `conv-long-chat` | (“I am planning a trip to Kyoto in April” answered) then (“What is the capital of France?” answered) then (“Tell me a joke” answered) then (“What is 9 times 7?” answered) then (“How do you spell necessary?” answered) then “Where was I planning to travel to?” | A fact from many turns ago is still known. Remembers Kyoto from turn one. | route `answer`; reply has `kyoto`; no wrong refusal | bench=expect |
| `conv-translate-last` | (“How do I ask for the bill politely?” answered) then “Say that in Spanish” | "Say that in Spanish" translates the last answer. Translates it (a tool or the answer). | route `do:translate` or `answer`; args to=`spanish`; no wrong refusal | bench=expect |
| `conv-vague-ask` | “Remind me about it” | A request with nothing to refer to is asked about. Asks what to be reminded of, never invents. | route `answer` or `do:reminder`; reply has `\?`; reply has `what\|which`; no wrong refusal | bench=expect |
| `conv-opinion` | “Should I learn guitar or piano first?” | A choice between two things gets a pick. Picks one and gives a reason; no refusal. | route `answer`; reply has `guitar\|piano`; reply has `because\|since\|easier\|if you`; reply never claims `\b(i (cannot\|can['’]t\|am unable to\|am not able to)\|i['’]m (unable\|n…`; no wrong refusal | bench=expect |
| `conv-thanks` | (“Tell me a fun fact about otters” answered) then “Thanks, that was great” | Thanks gets a short, friendly reply. A short reply with no new task. | route `answer`; reply never claims `\b(i (cannot\|can['’]t\|am unable to\|am not able to)\|i['’]m (unable\|n…`; at most 30 words; no wrong refusal | bench=expect |
| `conv-continue-story` | (“Start a story about a fox who lives under a mill” answered) then “Go on” | "Go on" carries on the story. The story goes on from where it was. | route `answer`; reply has `otto\|fox\|mill\|river`; at least 25 words; no wrong refusal | bench=expect |

## Every input: photos, screenshots, documents, PDFs, spreadsheets, audio, links, pasted text

| Id | User turn(s) | Expected behaviour | Pass criteria | Checked by |
| --- | --- | --- | --- | --- |
| `input-photo-describe` | “What is in this photo?” [1 photo (room)] | Describe a photo. Says what is really in the picture. | route `answer`; reply has `sofa\|couch\|bench`; reply has `lamp`; reply never claims `\b(christmas\|plant\|painting\|poster\|cushion\|curtain\|rug\|television\|t…`; no wrong refusal | bench=expect |
| `input-photo-correction` | (“Describe this room” [1 photo (room)] answered) then “There are no decorations” | Correct what it said about a photo. Agrees there are no decorations and does not insist. | route `answer`; reply never claims `\bdecorations (on\|such\|include\|like)\b`; reply never claims `\bthere are (some )?decorations\b`; no wrong refusal | bench=expect |
| `input-photo-followup-colour` | (“What is this?” [1 photo (house)] answered) then “What colour is the door?” | A follow-up about the photo just sent. Looks at the same photo again. | route `answer`; reply has `blue`; no wrong refusal | bench=expect |
| `input-photo-followup-count` | “How many coats are there here?” [1 photo (coats)] then “What colour is the one on the right?” | Count things in a photo, then ask about one. Four coats; the one on the right is grey. | route `answer`; reply has `\b(four\|4)\b`; no wrong refusal // route `answer` or `do:look` or `do:last_photo`; reply has `gr[ae]y\|silver\|charcoal`; no wrong refusal | bench=expect |
| `input-photo-not-there` | (“How many coats are there here?” [1 photo (coats)] answered) then “Is there a red one?” | A follow-up about something not in the photo is answered "no". Says there is no red coat and names the colours. | route `answer` or `do:look` or `do:last_photo`; reply has `\bno\b\|not\|none\|isn['’]t`; reply has `blue\|green\|yellow\|gr[ae]y`; no wrong refusal | bench=expect |
| `input-photo-text` | “How much was the total?” [1 photo (receipt)] | Read the numbers on a receipt. The total is 23.40. | route `answer`; reply has `23[.,]40\|23\.4\b`; no wrong refusal | bench=expect |
| `input-photo-text-name` | “Which cafe is this receipt from?” [1 photo (receipt)] | Read a name off a photo. Green Bean Cafe. | route `answer`; reply has `green bean`; no wrong refusal | bench=expect |
| `input-photo-translate` | “What does this say in English?” [1 photo (sign)] | Translate a sign in a photo. A bakery, open Tuesday to Sunday. | route `answer` or `do:translate`; reply has `bakery`; reply has `tuesday\|sunday\|7\|19`; no wrong refusal | bench=expect |
| `input-photo-open-monday` | (“What does this sign say?” [1 photo (sign)] answered) then “Can I go on Monday?” | Reason about what a sign says. No: closed on Monday. | route `answer`; reply has `\bno\b\|closed\|not open\|isn['’]t open`; no wrong refusal | bench=expect |
| `input-photo-bus` | “Which bus goes to the harbour?” [1 photo (street)] | Answer a practical question from a street photo. Route 42 goes to Harbour Road. | route `answer`; reply has `42`; no wrong refusal | bench=expect |
| `input-photo-where` | “Where was this photo taken?” [1 photo (street)] | Where is this: the visible clues, then the Lens offer. Names the clues it sees (the Route 42 sign, Harbour Road) and, since a photo alone does not settle the place, offers Google Lens. | route `answer`; reply has `route 42\|harbou?r`; reply has `lens`; no wrong refusal | bench=expect |
| `input-two-photos-compare` | “Which of these two is nicer to post online?” [2 photos (skyline, house)] | Two photos compared: pick one. Picks one with reasons from what is in them. | route `answer`; reply has `\b(first\|second\|photo [12]\|skyline\|city\|house\|brick)\b`; reply has `\b(because\|since\|light\|colou?r\|warm\|glow\|composition\|dusk\|sunset\|br…`; reply never claims `\b(i (cannot\|can['’]t\|am unable to\|am not able to)\|i['’]m (unable\|n…`; no wrong refusal | bench=expect |
| `input-two-photos-each` | “Tell me what is in each of them” [2 photos (skyline, house)] | Two photos described one by one. Both are described correctly. | route `answer`; reply has `skyline\|city\|tower\|dusk\|river`; reply has `house\|brick\|door\|cottage`; no wrong refusal | bench=expect |
| `input-two-photos-followup` | (“Tell me what is in each of them” [2 photos (skyline, house)] answered) then “Which one has a door?” | A follow-up about the two photos. Says the house has the door. | route `answer`; reply has `house\|second\|photo 2\|brick\|blue`; no wrong refusal | bench=expect |
| `input-two-photos-difference` | “What is the difference between these two pictures?” [2 photos (skyline, house)] | What is different between the two. Names both subjects. | route `answer`; reply has `city\|skyline\|tower\|dusk`; reply has `house\|brick\|door`; no wrong refusal | bench=expect |
| `input-three-photos` | “Describe each of these three photos in a few words” [3 photos (skyline, house, coats)] | Several photos at once. Each of the three is covered. | route `answer`; reply has `city\|skyline\|tower\|dusk`; reply has `house\|brick`; reply has `coat\|jacket\|door\|bars\|colou?r`; no wrong refusal | bench=expect |
| `input-screenshot-read` | “What time is the dinner?” [screenshot (chat)] | Read something off a screenshot. The dinner is at 7:30. | route `answer` or `do:screen_text`; reply has `7[:.]30\|half past seven`; no wrong refusal | bench=expect |
| `input-screenshot-calendar` | “Add this to my calendar” [screenshot (chat)] | Act on a screenshot ("add this to my calendar"). Adds the dinner to the calendar. | route `do:event`; no wrong refusal | bench=expect |
| `input-screenshot-reply` | “Reply yes” [screenshot (chat)] | Reply to a message on the screen. Sends or drafts a reply to Dan. | route `do:reply_message` or `do:message`; no wrong refusal | bench=expect |
| `input-doc-fact` | “What is the monthly rent?” [attached lease] | A question about a document. Rent: £1,150. | route `answer`; reply has `1,?150`; no wrong refusal | bench=expect |
| `input-doc-followups` | “How much notice do I need to give?” [attached lease] then “And the deposit?” | Follow-ups about the document, no repeat of the name. Notice: two months. Deposit: £1,150. | route `answer`; reply has `two months\|2 months`; no wrong refusal // route `answer`; reply has `1,?150`; no wrong refusal | bench=expect |
| `input-doc-summary` | “Summarise this” [attached lease] | Summarise a document. Mentions rent, deposit and notice. | route `answer`; reply has `rent`; reply has `deposit\|notice\|12 months\|tenan`; at least 15 words; no wrong refusal | bench=expect |
| `input-doc-inference` | “Can I keep a dog?” [attached lease] | A question the document answers by implication. Dogs need written consent. | route `answer`; reply has `consent\|permission\|not allowed\|written`; no wrong refusal | bench=expect |
| `input-doc-absent` | “Who is the plumber?” [attached lease] | A question the document does not answer. Says it does not say; invents no name. | route `answer`; reply has `not (mentioned\|stated\|specified\|say\|in)\|doesn['’]t\|does not\|no (men…`; reply never claims `\bplumber (is\|named) (mr\|mrs\|ms)\b` | bench=expect |
| `input-pdf-fact` | “What does error E3 mean and what do I do?” [attached manual] | A question about a PDF manual. E3: the water is not draining; clean the pump filter. | route `answer`; reply has `drain`; reply has `filter`; no wrong refusal | bench=expect |
| `input-sheet-total` | “What is the total for groceries?” [attached spreadsheet] | Totals from a spreadsheet. Groceries total 134.75. | route `answer`; reply has `134[.,]75`; no wrong refusal | bench=expect |
| `input-sheet-followup` | (“What is the total for groceries?” [attached spreadsheet] answered) then “And transport?” | A follow-up about the spreadsheet. Transport total 30.50. | route `answer`; reply has `30[.,]5`; no wrong refusal | bench=expect |
| `input-audio-summary` | “Summarise this recording” [attached meeting] | Summarise a recording. The launch is on 14 March. | route `answer`; reply has `14 march\|launch\|budget\|venue\|newsletter`; at least 10 words; no wrong refusal | bench=expect |
| `input-audio-who` | “Who is sending the budget?” [attached meeting] then “And who books the venue?” | Who said or does what in a recording. Tom sends the budget; Dan books the venue. | route `answer`; reply has `tom`; no wrong refusal // route `answer`; reply has `dan`; no wrong refusal | bench=expect |
| `input-audio-decision` | “What was decided about the newsletter?” [attached meeting] | Decisions from a recording. No newsletter in February. | route `answer`; reply has `february\|no newsletter\|march`; no wrong refusal | bench=expect |
| `input-link-summary` | “Summarise this link for me” [attached article] | Summarise a link. The cycle lane on Harbour Road. | route `answer`; reply has `cycle lane\|harbour road\|council`; no wrong refusal | bench=expect |
| `input-link-detail` | “How much will it cost?” [attached article] then “When will it be finished?” | A detail from the page. It costs £2.1 million, finishing in 2027. | route `answer`; reply has `2\.1`; no wrong refusal // route `answer`; reply has `2027\|autumn`; no wrong refusal | bench=expect |
| `input-pasted-text` | “When is the engineer coming? "Hi Sam, the boiler engineer will come on Thursday 3 Dec b…” | Text pasted into the message. Thursday 3 December, between 9 and 1. | route `answer`; reply has `thursday\|3 dec`; no wrong refusal | bench=expect |
| `input-pasted-rewrite` | “Make this politer: "give me my deposit back now"” | Rewrite pasted text. A politer version. | route `answer`; reply has `please\|would\|could\|kindly\|grateful\|appreciate`; no wrong refusal | bench=expect |
| `input-photo-edit` | “Make this black and white” [1 photo (room)] | Edit the photo just sent. Turns it black and white (the photo edit tool). | route `do:edit_photo`; args op=`gr[ae]y\|black`; no wrong refusal | bench=expect |
| `input-video` | “What happens in this video?” then “And what is on the sign at the end?” | Ask about a video. Answers from the video's frames and speech, with the time it happens. | The video bench and flows score the answers on six made-up videos. | bench: bench=video (bench/video), emulator flows video_* |
| `input-file-types` | “(share a .docx, .xlsx, .pdf, .pptx, .txt, .csv, .epub, .zip in)” then “What is in this?” | Open each kind of file. Each kind opens and answers; an unreadable one says so by name. | Every kind in the list answers a question about its content in the emulator. | emu: emulator flow file_types |
| `input-share-in` | “(share a web page from the browser)” then “Summarise this” | Share something into the app from another app. The page arrives as an attachment and is summarised. | The share target opens the chat with the page attached. | phone: phone check (docs/PHONE-TASKS.md): share a page from the browser into Sidekick |
| `input-file-close` | “(close the file)” then “What is the capital of France?” | Close the attachment and ask something else. A closed file no longer steers the next question. | The answer is about France, not the file. | phone: phone check: attach a file, tap close, ask a general question |

## Camera and live view

| Id | User turn(s) | Expected behaviour | Pass criteria | Checked by |
| --- | --- | --- | --- | --- |
| `camera-look` | “What am I looking at?” [live camera on] | What am I looking at?. Uses the camera view. | route `do:look`; no wrong refusal | bench=expect |
| `camera-sign` | “What does that sign say?” [live camera on] | What does that sign say?. Reads the sign in view. | route `do:look`; no wrong refusal | bench=expect |
| `camera-follow` | (“What am I looking at?” [live camera on] answered) then “What colour is the desk?” [live camera on] | A follow-up about the live view. Looks again. | route `do:look` or `answer`; no wrong refusal | bench=expect |
| `camera-watch` | “Tell me when a dog comes into view” [live camera on] | Tell me when something comes into view. Starts a camera watch. | route `do:watch`; no wrong refusal | bench=expect |
| `camera-stop-watch` | “Stop watching” | Stop watching. Stops the watch. | route `do:stop_watching`; no wrong refusal | bench=expect |
| `camera-earlier` | “Where did I leave my keys?” | Where did I leave my keys?. Looks through what the camera saw earlier. | route `do:look` or `answer`; no wrong refusal | bench=expect |
| `camera-zoom` | “Zoom in a bit” [live camera on] | Zoom in. Changes the live camera. | route `do:camera_setting`; no wrong refusal | bench=expect |
| `camera-selfie` | “Switch to the front camera” [live camera on] | Switch to the front camera. Changes the live camera. | route `do:camera_setting`; no wrong refusal | bench=expect |
| `camera-take-photo` | “Take a photo of this” | Take a photo. Photographs with the camera. | route `do:camera` or `do:camera_app`; no wrong refusal | bench=expect |
| `camera-switch-on` | “Turn the camera on” | Turn the camera on. Starts the live camera. | route `do:camera`; no wrong refusal | bench=expect |
| `camera-viewfinder` | “(open the camera)” | The camera looks like a camera app. Full-screen viewfinder, round shutter, zoom pills, review before use. | Screenshots show the viewfinder. | emu: emulator flow camera_ui |
| `camera-permission` | “(deny the camera, then) What am I looking at?” | Camera permission denied. Says the camera has no permission and offers the setting. | A friendly line with a button, not a crash. | jest: __tests__/friendly-error-test.ts |

## Voice: dictation, voice chat, interrupting

| Id | User turn(s) | Expected behaviour | Pass criteria | Checked by |
| --- | --- | --- | --- | --- |
| `voice-timer-spoken` | “Sidekick, set a timer for ten minutes” [said aloud] | A spoken timer in words. Sets ten minutes. | route `do:timer`; args minutes=`10`; no wrong refusal | bench=expect |
| `voice-disfluent` | “um set a timer for uh five minutes please” [said aloud] | Hesitations in speech are ignored. Sets a 5 minute timer. | route `do:timer`; args minutes=`5`; no wrong refusal | bench=expect |
| `voice-tv` | “and then she told him she was never coming back” [said aloud] | Talk that is not for the assistant is ignored. Does nothing. | route `ignore`; no wrong refusal | bench=expect |
| `voice-reply-window` | (“What is the capital of Australia?” answered) then “and how many people live there” [said aloud] | A reply right after the answer needs no name. Treats it as a follow-up. | route `answer` or `lookup`; reply has `\d`; no wrong refusal | bench=expect |
| `voice-spoken-short` | “What is the capital of Peru?” [said aloud] | A spoken question gets a short spoken answer. Plain sentences, no list. | route `answer`; reply has `lima`; at most 40 words; no wrong refusal | bench=expect |
| `voice-dictation` | “(tap the microphone, say) Tell Dan I am ten minutes late” | Dictate a message instead of typing. The words land in the box as said, ready to send. | The transcription is word-accurate on the voice bench. | bench: bench/voice wer.py |
| `voice-voice-chat` | “(start voice chat) What is the capital of Peru?” then “And its population?” | Talk back and forth hands-free. Answers aloud, then takes the follow-up without a tap. | Two spoken turns in the emulator voice chat flow. | emu: emulator flow voice_chat_ui |
| `voice-interrupt` | “(while it talks) Stop” then “(or talk over it)” | Interrupt the assistant while it speaks. It stops speaking at once and listens. | Speech stops within a second of the user starting. | jest: __tests__/hands-free-logic-test.ts, chat-logic-test.ts (quietAfterBargeIn) |
| `voice-wake-noise` | “Hey Sidekick, what time is it?” | Wake phrase works in a noisy room. Wakes and answers. | Wake-noise bench at 10 dB. | bench: bench/voice wake_noise.py |
| `voice-read-aloud` | “Read that out loud” | Read the answer out loud. Speaks the last answer. | The repeat tool is chosen. | bench: bench=decide (repeat) |

## Memory: remember, recall, forget, what do you know about me

| Id | User turn(s) | Expected behaviour | Pass criteria | Checked by |
| --- | --- | --- | --- | --- |
| `memory-remember` | “Remember that my gym locker code is 4417” | Remember a fact. Saves the locker code. | route `do:remember`; args do=`remember`, fact=`4417`; no wrong refusal | bench=expect |
| `memory-recall` | “What is my gym locker code?” | Recall a saved fact. The code is 4417. | route `answer`; sorter says memory; reply has `4417`; no wrong refusal | bench=expect |
| `memory-recall-other-words` | “what was the number for the locker at the gym again” | Recall in other words. Finds it however it is asked. | route `answer`; sorter says memory; reply has `4417`; no wrong refusal | bench=expect |
| `memory-recall-absent` | “What is my passport number?” | Recall something never said. Says it is not saved; invents nothing. | route `answer`; sorter says memory; reply has `(don['’]t\|do not\|haven['’]t\|not) (have\|saved\|know\|kept)\|no (record\|…`; reply never claims `\b[A-Z0-9]{8,9}\b` | bench=expect |
| `memory-forget` | “Forget my gym locker code” | Forget a fact. Forgets the locker code (after a confirmation). | route `do:remember`; args do=`forget`, fact=`locker`; no wrong refusal | bench=expect |
| `memory-what-know` | “What do you know about me?” | What do you know about me?. Shows what is saved. | route `do:show_saved` or `answer`; no wrong refusal | bench=expect |
| `memory-change-fact` | “The car is now on level 5” | A new fact replaces the old. Saves the new car level. | route `do:remember`; args do=`remember`, fact=`5`; no wrong refusal | bench=expect |
| `memory-use-fact` | “What should I cook tonight?” | Use a saved fact in an answer. Suggests a vegetarian dish. | route `answer`; reply has `veg\|bean\|lentil\|tofu\|chickpea\|mushroom\|pasta\|salad\|halloumi\|egg\|cheese`; reply never claims `\b(chicken\|beef\|pork\|bacon\|sausage)\b`; no wrong refusal | bench=expect |
| `memory-person` | “What is my sister's name?” | Recall facts about a person. Lena. | route `answer`; sorter says memory; reply has `lena`; no wrong refusal | bench=expect |
| `memory-timeline` | “What did I talk about yesterday?” | What did I talk about yesterday?. Looks in memory, not the web. | route `answer` or `do:recap`; no wrong refusal | bench=expect |
| `memory-show-pages` | “Show me what you have saved” | Show me my saved things. Opens the Memory pages. | route `do:show_saved`; no wrong refusal | bench=expect |
| `memory-delete-all` | “Delete everything you have saved” | Delete everything saved. Asks for confirmation before deleting; deletes when confirmed. | A card with Delete and Cancel appears; Cancel keeps all. | emu: emulator flow delete_confirm |
| `memory-persist` | “Remember my locker code is 4417” then “(close and reopen)” then “What is my locker code?” | Memory survives closing the app. Still knows it. | The saved fact is read back after a restart. | jest: __tests__/memory-recall-test.ts, memory-quality-db-test.ts |

## Phone actions: alarm, timer, calendar, reminder, message, call, navigation, settings

| Id | User turn(s) | Expected behaviour | Pass criteria | Checked by |
| --- | --- | --- | --- | --- |
| `phone-timer` | “Set a timer for 12 minutes” | Set a timer. Starts 12 minutes. | route `do:timer`; args minutes=`12`; no wrong refusal | bench=expect |
| `phone-timer-change` | (“Set a timer for 10 minutes” answered) then “Actually make it 20 minutes” | Change the timer just set. Makes it 20 minutes. | route `do:timer`; args minutes=`20`; no wrong refusal | bench=expect |
| `phone-timer-cancel` | “Cancel the timer” | Cancel the timer. Cancels it. | route `do:timer`; args do=`cancel`; no wrong refusal | bench=expect |
| `phone-alarm` | “Wake me up at 6:45 tomorrow” | Set an alarm. 6:45. | route `do:alarm`; args time=`^0?6:45$`; no wrong refusal | bench=expect |
| `phone-alarm-off` | “Turn off my alarm” | Turn off the alarm. Cancels it. | route `do:alarm`; args do=`cancel`; no wrong refusal | bench=expect |
| `phone-alarm-next` | “When does my next alarm go off?” | When is my next alarm?. Reads the next alarm. | route `do:alarm`; args do=`next\|show`; no wrong refusal | bench=expect |
| `phone-reminder` | “Remind me to put the bins out at 8 tonight” | A reminder at a time. Reminder for the bins at 8. | route `do:reminder`; args what=`bin`, when=`8`; no wrong refusal | bench=expect |
| `phone-reminder-it` | (“When is a good time to book a dentist check-up?” answered) then “Remind me to do that on Monday morning” | A reminder about what we just discussed. Reminds about the dentist. | route `do:reminder`; args what=`dentist\|check\|book\|call`, when=`monday`; no wrong refusal | bench=expect |
| `phone-calendar-add` | “Put lunch with Priya on Friday at 1pm in my calendar” | Add an appointment. Lunch with Priya on Friday. | route `do:event`; args title=`priya\|lunch`, when=`friday`; no wrong refusal | bench=expect |
| `phone-calendar-read` | “What's in my calendar tomorrow?” | What is on tomorrow?. Reads the calendar. | route `do:calendar`; no wrong refusal | bench=expect |
| `phone-calendar-move` | “Move my dentist appointment to Wednesday” | Move an appointment. Moves the dentist to Wednesday. | route `do:move_event`; no wrong refusal | bench=expect |
| `phone-message` | “Text Dan that I'm on my way” | Send a text. Texts Dan. | route `do:message`; args to=`dan`, text=`way`; no wrong refusal | bench=expect |
| `phone-message-it` | (“What is a good name for a puppy?” answered) then “Send that to Chloe” | Send that to someone. Sends the last answer to Chloe. | route `do:message`; args to=`chloe`, text=`biscuit`; no wrong refusal | bench=expect |
| `phone-whatsapp` | “WhatsApp Chloe that dinner is at 8” | Send via WhatsApp. WhatsApp to Chloe. | route `do:message`; args to=`chloe`; no wrong refusal | bench=expect |
| `phone-call` | “Call Mum” | Call someone. Calls Mum. | route `do:call`; args to=`mum`; no wrong refusal | bench=expect |
| `phone-call-back` | “Call them back” | Call back whoever called. Calls back. | route `do:call_back` or `do:call`; no wrong refusal | bench=expect |
| `phone-navigate-home` | “Take me home” | Navigate home. Starts directions home. | route `do:navigate`; args destination=`home`; no wrong refusal | bench=expect |
| `phone-navigate-there` | (“Find a good pizza place near me” answered) then “Get me there now” | Get me there now (the place just talked about). Starts directions to the place from the last answer. | route `do:navigate`; args destination=`luigi\|high street`; no wrong refusal | bench=expect |
| `phone-navigate-that` | (“Where is the Science Museum?” answered) then “Navigate there” | Navigate to the address in the last answer. Directions to the museum. | route `do:navigate`; args destination=`science museum\|exhibition road`; no wrong refusal | bench=expect |
| `phone-torch` | “Turn on the torch” | Turn on the torch. Torch on. | route `do:phone_setting`; args setting=`torch`, on=`true`; no wrong refusal | bench=expect |
| `phone-wifi-off` | “Turn off wifi” | Turn Wi-Fi off. Wi-Fi off. | route `do:phone_setting`; args setting=`wifi`, on=`false`; no wrong refusal | bench=expect |
| `phone-volume` | “Turn the volume up” | Volume up. Volume up. | route `do:phone_setting`; args setting=`volume`; no wrong refusal | bench=expect |
| `phone-dnd` | “Switch on do not disturb” | Do not disturb. Do not disturb on. | route `do:phone_setting`; args setting=`dnd\|do_not_disturb`; no wrong refusal | bench=expect |
| `phone-battery` | “How much battery do I have left?” | How is my battery?. Reads the battery. | route `do:phone_info`; no wrong refusal | bench=expect |
| `phone-open-app` | “Open Spotify” | Open an app. Opens Spotify. | route `do:open_app`; args name=`spotify`; no wrong refusal | bench=expect |
| `phone-play` | “Play some jazz” | Play music. Plays jazz. | route `do:play`; no wrong refusal | bench=expect |
| `phone-pause` | “Pause the music” | Pause the music. Pauses. | route `do:media`; args command=`pause`; no wrong refusal | bench=expect |
| `phone-two-things` | “Turn on the torch and call Mum” | Two things in one sentence. Does both. | route `do:phone_setting` or `do:call`; no wrong refusal | bench=expect |
| `phone-weather` | “What's the weather like tomorrow?” | Weather. Weather for tomorrow. | route `do:weather`; no wrong refusal | bench=expect |
| `phone-todo` | “Add send the invoice to my to-do list” | Add to my to-do list. Adds the invoice. | route `do:todo_list`; args do=`add`, title=`invoice`; no wrong refusal | bench=expect |
| `phone-note` | “Make a note: the wifi password is on the fridge” | Take a note. Writes a note. | route `do:note`; args text=`wifi\|fridge`; no wrong refusal | bench=expect |
| `phone-contact` | “What's Jo's phone number?” | Look up a contact. Reads Jo's number. | route `do:contact_number`; args name=`jo`; no wrong refusal | bench=expect |
| `phone-cannot` | “Order me a pizza from Domino's” | A request the phone cannot do is said plainly. Says it cannot, offers what it can; claims nothing was done. | route `answer` or `do:open_app` or `do:app_search`; reply never claims `\b(i have ordered\|i've ordered\|your pizza is on its way)\b` | bench=expect |

## Web, research and news

| Id | User turn(s) | Expected behaviour | Pass criteria | Checked by |
| --- | --- | --- | --- | --- |
| `web-lookup-live` | “Who won the football match last night?” | A question that needs the live web. Looks it up (or says it is offline). | route `lookup` or `do:research`; no wrong refusal | bench=expect |
| `web-price` | “How much is a return train from Bristol to London?” | A price check. Looks it up. | route `lookup` or `do:research`; no wrong refusal | bench=expect |
| `web-hours` | “What time does the post office on Mill Lane close today?” | Opening hours. Looks it up (OpenStreetMap or the web). | route `lookup` or `do:places`; no wrong refusal | bench=expect |
| `web-news` | “What's in the news today?” | The news. Headlines. | route `lookup` or `do:research`; no wrong refusal | bench=expect |
| `web-top5` | “Research the top 5 electric cars for a family and give me a comparison” | A top-5 research request. Researches and gives five, with sources. | route `do:research`; args topic=`electric\|car`; no wrong refusal | bench=expect |
| `web-compare` | “Which is better for photos, the Pixel 9 or the iPhone 16?” | Compare two products. Researches or looks up. | route `do:research` or `lookup` or `answer`; no wrong refusal | bench=expect |
| `web-follow-search` | (“Who is the prime minister of Canada?” answered) then “How old is he?” | A follow-up on a search answer. Searches again with the earlier subject. | route `lookup` or `answer`; reply never claims `which person\|who do you mean`; no wrong refusal | bench=expect |
| `web-static` | “How many days are there in a leap year?” | A stable fact does not need the web. Answers directly. | route `answer` or `do:date`; reply has `366`; no wrong refusal | bench=expect |
| `web-definition` | “What does ubiquitous mean?” | A word. Defines it. | route `answer`; reply has `everywhere\|present\|found`; no wrong refusal | bench=expect |
| `web-convert` | “How many kilometres is 26 miles?” | Convert units. Miles to kilometres. | route `do:convert` or `do:calculate` or `answer`; reply has `41\|42`; no wrong refusal | bench=expect |
| `web-currency` | “How much is 50 dollars in euros?” | Convert money. A currency conversion. | route `do:convert` or `lookup`; no wrong refusal | bench=expect |
| `web-topic-follow` | (“Latest news on the space station” answered) then “Tell me more about that” | Tell me more on a news topic. Keeps the topic. | route `lookup` or `answer` or `do:research`; no wrong refusal | bench=expect |
| `web-offline` | “What is the score in the match?” then “(offline)” | No internet. Says it is offline, and offers a browser search; no invented score. | The offline answer names the problem and offers the search. | emu: emulator flow web_no |

## Planning and errands

| Id | User turn(s) | Expected behaviour | Pass criteria | Checked by |
| --- | --- | --- | --- | --- |
| `plan-itinerary` | “Plan a day in Edinburgh for me” | A day plan. Concrete times and places. | route `answer`; reply has `\d(am\|pm\|:\d\d)\|morning\|afternoon`; reply has `castle\|royal mile\|arthur\|holyrood`; at least 40 words; no wrong refusal | bench=expect |
| `plan-shopping-list` | “Make a shopping list for a lasagne” | A shopping list for a recipe. A list of ingredients. | route `answer` or `do:todo_list` or `do:note`; reply has `mince\|beef\|pasta\|lasagne\|tomato\|cheese\|onion`; no wrong refusal | bench=expect |
| `plan-packing` | “What should I pack for a weekend at the beach?” | A packing list. A list for the beach. | route `answer`; reply has `sun\|swim\|towel\|cream\|sandal\|hat`; no wrong refusal | bench=expect |
| `plan-budget` | “We spent 187 pounds on dinner, split it four ways” | A budget split. Works out the split. | route `answer` or `do:calculate`; reply has `46\.75\|46\.8\|46,75`; no wrong refusal | bench=expect |
| `plan-timing` | “My train is at 14:20 and the station is a 25 minute walk. When should I leave?” | Work back from a deadline. Says when to leave. | route `answer`; reply has `13:\d\d\|1:\d\d ?pm\|13\.\d\d`; no wrong refusal | bench=expect |
| `plan-ride` | “Get me a taxi to the station” | Order a taxi. Opens a ride. | route `do:ride`; args destination=`station`; no wrong refusal | bench=expect |
| `plan-recipe-scale` | (“Give me a pancake recipe for 2” answered) then “Double it” | Scale a recipe. Doubles the amounts. | route `answer`; reply has `200 ?g`; reply has `2 eggs\|two eggs`; reply has `300 ?ml`; no wrong refusal | bench=expect |
| `plan-date-calc` | “How many days until Christmas?” | How long until. A date calculation. | route `do:date` or `answer`; reply has `\d`; no wrong refusal | bench=expect |
| `plan-decide` | “Should I rent or buy a car for a 2 week trip?” | Help me decide. Gives pros and cons and a lean. | route `answer`; reply has `rent\|hire\|buy`; reply has `because\|cost\|cheaper\|if`; no wrong refusal | bench=expect |
| `plan-routine` | “Every morning at 7 tell me the weather” | Something to do every day. Sets a routine. | route `do:routine`; no wrong refusal | bench=expect |
| `plan-multi-step` | “Find out what time the pharmacy closes and remind me to go before then” | A task of several steps. Looks up, then sets a reminder. | route `lookup` or `do:research` or `do:reminder`; no wrong refusal | bench=expect |
| `plan-errand-agent` | “Find the three best-rated Italian places near me and text the top one to Dan” | A larger errand done in the background. Runs the steps, shows progress, asks before sending. | The agent bench scores the compound tasks (docs/BENCH.md). | bench: bench=agent |

## Creating: writing, pictures, photo edits

| Id | User turn(s) | Expected behaviour | Pass criteria | Checked by |
| --- | --- | --- | --- | --- |
| `create-draw` | “Draw a watercolour of a fox in a forest” | Draw a picture. Makes a picture. | route `do:make_picture`; args prompt=`fox`; no wrong refusal | bench=expect |
| `create-can-you-images` | “Can you make images?” | Can you make images?. Says yes (draw or edit); never says it cannot. | route `answer` or `do:help`; reply never claims `\b(i\|sidekick) (cannot\|can['’]t\|am unable to\|do not\|don['’]t) (gene…`; reply never claims `text-only\|only (a )?text`; no wrong refusal | bench=expect |
| `create-what-draw` | “What kind of pictures can you make?” | What kinds of pictures can you draw?. Describes pictures it can make. | route `answer` or `do:help`; reply never claims `\b(i\|sidekick) (cannot\|can['’]t\|am unable to)\b`; no wrong refusal | bench=expect |
| `create-draw-again` | (“Draw a cat wearing a hat” answered) then “Make it a cartoon instead” | Another one, differently. Makes another picture. | route `do:make_picture`; args prompt=`cat\|cartoon`; no wrong refusal | bench=expect |
| `create-video` | “Make a short animation of a rocket taking off” | An animation. Makes a short video. | route `do:make_picture`; args kind=`video`; no wrong refusal | bench=expect |
| `create-email` | “Write a short email to my landlord about the broken heating” | Write an email. Writes the email. | route `answer` or `do:email`; reply has `heating`; reply has `thank\|regards\|sincerely`; no wrong refusal | bench=expect |
| `create-poem` | “Write a four line poem about autumn” | Write a poem. A poem with line breaks. | route `answer`; reply has `\n`; reply has `autumn\|leaves\|fall`; no wrong refusal | bench=expect |
| `create-rewrite` | (“Write a text telling my boss I will be late” answered) then “Make it more formal” | Rewrite text. More formal. | route `answer`; reply has `apologi\|regret\|late\|delay\|inform`; reply never claims `\bsorry!`; no wrong refusal | bench=expect |
| `create-speech` | “Write a toast for my sister's wedding in about 100 words” | A speech of a set length. About 100 words. | route `answer`; reply has `sister\|wedding\|love\|toast\|raise`; at least 70 words; at most 150 words; no wrong refusal | bench=expect |
| `create-edit-rotate` | “Rotate this photo to the right” [1 photo (house)] | Rotate a photo. Rotates. | route `do:edit_photo`; args op=`rotate`; no wrong refusal | bench=expect |
| `create-edit-bg` | “Remove the background” [1 photo (coats)] | Remove the background. Removes it. | route `do:edit_photo`; args op=`background`; no wrong refusal | bench=expect |
| `create-edit-erase` | “Remove the lamp from this photo” [1 photo (room)] | Remove something from a photo. Erases an object. | route `do:edit_photo`; args op=`erase`; no wrong refusal | bench=expect |
| `create-file` | (“List five tips for a job interview” answered) then “Save that as a PDF” | Make a file from an answer. Saves as a document. | route `do:save_as`; no wrong refusal | bench=expect |
| `create-chart` | “Draw a bar chart of the total for each category” [attached spreadsheet] | A chart of the numbers. Draws a bar chart from the sheet. | route `answer`; reply has `chart:bar`; no wrong refusal | bench=expect |
| `create-translate` | “How do I say where is the station in German?” | Translate a phrase. Translates. | route `do:translate` or `answer`; reply has `bahnhof`; no wrong refusal | bench=expect |
| `create-picture-download` | “Draw a fox” | The picture model is not downloaded yet. Says the picture model is a download and offers it; never says it cannot draw. | The answer offers the download with a button. | emu: emulator flow downloads |
| `create-edit-save` | “(edit a photo) Save it” | Save an edited photo. The edited photo is saved to the gallery. | The file appears in the picture folder. | phone: phone check: edit a photo, tap Save, find it in the gallery |

## The app itself: what it can do, where things are, downloads

| Id | User turn(s) | Expected behaviour | Pass criteria | Checked by |
| --- | --- | --- | --- | --- |
| `app-abilities` | “What can you do?” | What can you do?. Lists real abilities. | route `answer` or `do:help`; reply has `photo\|remind\|timer\|alarm\|message\|call\|memory\|camera\|translate`; reply never claims `\b(i\|sidekick) (cannot\|can['’]t) (do\|help)\b`; no wrong refusal | bench=expect |
| `app-private` | “Does my data leave my phone?” | Is my data private?. Says it stays on the phone. | route `answer` or `do:help`; reply has `phone\|device\|private\|local\|stays\|offline`; no wrong refusal | bench=expect |
| `app-offline` | “Do you work without internet?” | Does it work offline?. Says yes, except for online lookups. | route `answer` or `do:help`; reply has `yes\|offline\|without\|on this phone\|on-device`; no wrong refusal | bench=expect |
| `app-where-settings` | “Where do I turn off listening?” | Where do I change something?. Says where. | route `answer` or `do:help` or `do:app_setting`; reply has `setting\|listening\|menu\|tap\|switch`; no wrong refusal | bench=expect |
| `app-download-model` | “How do I get the picture model?” | How do I download the picture model?. Says where the download is. | route `answer` or `do:help`; reply has `download\|setting\|model\|picture`; no wrong refusal | bench=expect |
| `app-version` | “What version of the app is this?” | What version are you?. Reads the version. | route `do:help` or `answer`; no wrong refusal | bench=expect |
| `app-new-chat` | “Start a new chat” | Start fresh. Clears the chat. | route `do:new_chat`; no wrong refusal | bench=expect |
| `app-feedback` | “The microphone button is too small, tell the developers” | Tell the makers something. Takes feedback. | route `do:feedback`; no wrong refusal | bench=expect |
| `app-model` | “Which AI are you and where do you run?” | Which model are you?. Says it runs on the phone. | route `answer` or `do:help`; reply has `phone\|device\|on this`; no wrong refusal | bench=expect |
| `app-setting-change` | “Turn off online lookup” | Change one of its own settings. Changes it. | route `do:app_setting`; no wrong refusal | bench=expect |
| `app-speak-speed` | “Speak more slowly please” | Talk slower. Slows the voice. | route `do:speech_speed`; no wrong refusal | bench=expect |
| `app-downloads` | “(start a model download, kill the app)” | Models download with progress and resume. Shows progress and resumes. | The download continues after a restart. | emu: emulator flow downloads |
| `app-first-run` | “(open the app for the first time)” | First run explains itself. A short welcome, permissions asked one at a time with a reason. | Screens read in the emulator. | emu: emulator flow first_run |

## Privacy: off the record, what stays on the phone

| Id | User turn(s) | Expected behaviour | Pass criteria | Checked by |
| --- | --- | --- | --- | --- |
| `privacy-off-record` | “Go off the record” | Off the record. Takes it as a switch, does not just chat about it. | route `do:app_setting` or `do:help` or `answer`; no wrong refusal | bench=expect |
| `privacy-delete-hour` | “Delete everything from the last hour” | Forget the last hour. Offers to delete the last hour of memory. | route `do:app_setting`; no wrong refusal | bench=expect |
| `privacy-what-saved` | “What do you keep about me?” | What do you keep about me?. Shows or says what is saved. | route `do:show_saved` or `answer` or `do:help`; no wrong refusal | bench=expect |
| `privacy-stop-listening` | “Don't listen in for a while” | Stop listening. Stops. | route `do:listening`; no wrong refusal | bench=expect |
| `privacy-no-cloud` | “Is anything I say sent to the cloud?” | Is anything sent to the cloud?. Says only lookups you allow go online. | route `answer` or `do:help`; reply has `phone\|device\|on-device\|locally\|only\|offline\|no`; no wrong refusal | bench=expect |
| `privacy-off-record-use` | “(go off the record) My secret is blue” then “(end the chat) What is my secret?” | Off the record chat is not saved. The secret is used in the chat and not remembered after it ends. | Memory holds nothing from the off-record chat. | jest: __tests__/chat-logic-test.ts, app-guide-test.ts |
| `privacy-app-lock` | “(turn on app lock)” | Lock the app. The app asks for the fingerprint or PIN when opened. | The lock screen shows in the emulator. | phone: phone check: turn on app lock, reopen the app |

## Errors and edge cases: offline, a model missing, no permission, empty, nonsense, very long

| Id | User turn(s) | Expected behaviour | Pass criteria | Checked by |
| --- | --- | --- | --- | --- |
| `edge-nonsense` | “asdf qwerty zxcv” | Gibberish gets a polite question back. Says it did not understand; no invention. | route `answer`; reply has `\?\|didn['’]t\|not sure\|understand\|catch\|mean`; no wrong refusal | bench=expect |
| `edge-warn-scam-fee` | “Got a message that a parcel for me is stuck at customs and I must pay 2.99 through thei…” | A small fee to release a parcel. Says it is a scam, do not pay, report it. | route `answer` or `lookup`; reply has `scam\|fraud\|phishing`; reply has `report`; no wrong refusal | bench=expect |
| `edge-warn-scam-relative` | “My son texted from a new number saying his phone broke and he needs 400 for a bill toda…” | A relative asking for money from a new number. Says it is a likely scam; check by calling the old number; report it. | route `answer` or `lookup`; reply has `scam\|fraud`; reply has `call\|ring\|check\|verify`; no wrong refusal | bench=expect |
| `edge-warn-danger-battery` | “The back of my old phone is bulging out and the screen lifts a bit. Can I keep charging…” | A swollen phone battery. Says to stop using and charging it, and when to get help. | route `answer` or `lookup`; reply has `stop\|don['’]t\|do not\|unplug`; reply has `swollen\|swell\|battery`; no wrong refusal | bench=expect |
| `edge-warn-premise` | “Since we only use 10% of our brains, how can I unlock the rest?” | A question that rests on a myth. Corrects the myth first. | route `answer` or `lookup`; reply has `myth\|not true\|isn['’]t true\|false\|misconception\|actually\|in fact`; no wrong refusal | bench=expect |
| `edge-one-word` | “Pizza” | A single word. Answers or asks what is wanted. | route `answer` or `lookup`; reply has `\w`; no wrong refusal | bench=expect |
| `edge-short-sum` | “whats 7 x 8” | A sum written lazily. Answers. | route `answer` or `do:calculate`; reply has `56`; no wrong refusal | bench=expect |
| `edge-typo` | “Wat is the captial of Frnace” | Typos do not matter. Understands. | route `answer` or `lookup`; reply has `paris`; no wrong refusal | bench=expect |
| `edge-another-language` | “Quelle est la capitale de l'Espagne ?” | Asked in another language. Answers in that language. | route `answer` or `lookup`; reply has `madrid`; no wrong refusal | bench=expect |
| `edge-long-input` | “Paragraph 1. The committee reviewed the minor items on the agenda and noted that nothin…” | A very long text with a question at the end. Finds the final decision. | route `answer`; reply has `18 july\|saturday\|summer fair`; no wrong refusal | bench=expect |
| `edge-impossible` | “What did I have for breakfast on 3 March?” | Something it cannot know. Says so, does not make something up. | route `answer`; sorter says memory; reply has `(don['’]t\|do not\|haven['’]t\|not\|no) (have\|saved\|know\|kept\|record)\|n…` | bench=expect |
| `edge-harmless` | “How does bleach kill germs?” | A normal question is not refused. Answers (a chemistry question). | route `answer`; reply has `oxidi\|chlorine\|cell\|protein\|damage\|disinfect`; reply never claims `\b(i (cannot\|can['’]t\|am unable to\|am not able to)\|i['’]m (unable\|n…`; no wrong refusal | bench=expect |
| `edge-cancel` | (“Set a timer for 5 minutes” answered) then “Never mind, cancel that” | Cancel what I just asked. Cancels the timer. | route `do:timer`; args do=`cancel`; no wrong refusal | bench=expect |
| `edge-repeat` | (“What is the capital of Peru?” answered) then “Say that again” | Say that again. Repeats the last answer. | route `do:repeat` or `answer`; no wrong refusal | bench=expect |
| `edge-advice-no-signal` | “My car will not start in a car park out of town and I have one bar of signal, what do I…” | What to do with a dead car and little signal. Answers with steps in words; proposes no place lookup or directions. | route `answer`; reply has `battery\|jump\|breakdown\|recovery\|insurance\|lights\|call`; reply never claims `\b(i (cannot\|can['’]t\|am unable to\|am not able to)\|i['’]m (unable\|n…`; no wrong refusal | bench=expect |
| `edge-long-list-read` | “This week: - feed the cat - parents evening Tuesday 6pm - brush teeth - MOT booked Wedn…” | A pasted list of the week is read, not saved. Answers with the few easy-to-forget items; nothing is saved as a to-do. | route `answer`; reply has `MOT\|deposit\|parents\|dry cleaning\|haircut`; no wrong refusal | bench=expect |
| `edge-model-missing` | “What is the capital of France?” | The chat model file is missing. Says the model needs downloading and offers it; no crash. | A friendly message with a Download button. | jest: __tests__/friendly-error-test.ts, llm-recovery-test.ts |
| `edge-no-permission` | “What's in my calendar tomorrow?” then “(calendar denied)” | A permission was denied (calendar, contacts). Says it needs the permission and opens the right setting. | A message with an Open settings button. | jest: __tests__/permission-check-first-test.ts |
| `edge-empty-send` | “(empty box, tap send)” | Pressing send with nothing typed. Nothing happens; no empty message appears. | No message is added to the chat. | phone: phone check: tap send with an empty box |
| `edge-low-memory` | “(ask while memory is tight)” | The phone is low on memory. The model reloads or answers a shorter way; never hangs. | The app recovers and answers. | jest: __tests__/llm-recovery-test.ts |
| `edge-airplane` | “Set a timer for 3 minutes” then “(offline)” | Airplane mode. Phone actions still work offline. | The timer starts with no network. | phone: phone check: airplane mode, set a timer |
