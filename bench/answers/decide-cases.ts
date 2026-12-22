/**
 * Extra routing cases for "rules vs model" (docs/BENCH.md): the same intents as cases.ts in
 * other words, other languages and unusual phrasings, plus requests that only look like
 * commands. All content is made up.
 *
 * want: the allowed decisions, "|"-separated: "answer", "lookup" (needs the internet, scored
 * with lookup on) or "do:<tool>" (a tools-logic.ts tool name).
 */
export type DecideCase = {
  id: string;
  q: string;
  want: string;
  /** What kind of wording it tests. */
  kind: 'paraphrase' | 'other_language' | 'near_miss' | 'lookup' | 'answer';
};

const c = (id: string, kind: DecideCase['kind'], q: string, want: string): DecideCase => ({
  id,
  kind,
  q,
  want,
});

export const DECIDE_CASES: DecideCase[] = [
  // --- The same tools, other words (the rules mostly miss these) ---
  // The owner's follow-up after stopping the live feed (camera-follow-up): about the camera's last
  // view, never a search of the phone's photos.
  c(
    'p-look-again',
    'paraphrase',
    "No it's next to a train track, can you try and tell me what it is again",
    'do:look',
  ),
  c(
    'p-look-hint',
    'paraphrase',
    'It was by the railway line. What do you think that thing was?',
    'do:look',
  ),
  c('p-search-google', 'paraphrase', 'Search Google for cheap flights to Lisbon', 'do:app_search'),
  c(
    'p-search-web',
    'paraphrase',
    'Open a web search for ramen places near the station',
    'do:app_search|lookup',
  ),
  c('p-timer-eggs', 'paraphrase', 'Pop a seven minute countdown on for the eggs', 'do:timer'),
  c(
    'p-timer-shout',
    'paraphrase',
    'Give me a shout in a quarter of an hour',
    'do:timer|do:reminder|do:routine',
  ),
  c('p-alarm-half-six', 'paraphrase', 'Could you get me up at half six tomorrow?', 'do:alarm'),
  c(
    'p-reminder-bins',
    'paraphrase',
    'I need a nudge about the bins on Thursday evening',
    'do:reminder',
  ),
  c(
    'p-reminder-forget',
    'paraphrase',
    "Make sure I don't forget Wren's parcel later",
    'do:reminder',
  ),
  c('p-message-ping', 'paraphrase', "Ping Marisol that I'm stuck in traffic", 'do:message'),
  c(
    'p-message-drop',
    'paraphrase',
    'Drop Teodor a line saying the keys are under the mat',
    'do:message|do:email',
  ),
  c('p-call-ring', 'paraphrase', 'Give Ottilie a ring', 'do:call'),
  c('p-missed-clear', 'paraphrase', 'Get rid of all the Slack notifications', 'do:missed'),
  c('p-missed-snooze', 'paraphrase', 'Hide my notifications till after lunch', 'do:missed'),
  c(
    'p-email-shoot',
    'paraphrase',
    'Shoot an email to Halvard saying the invoice is attached',
    'do:email',
  ),
  c('p-event-diary', 'paraphrase', 'Pencil in lunch with Bea on Friday at one', 'do:event'),
  c('p-nav-get-to', 'paraphrase', 'How do I get to Larkfield station from here?', 'do:navigate'),
  c('p-ride-cab', 'paraphrase', 'Sort me a cab to the airport', 'do:ride'),
  c('p-play-jazz', 'paraphrase', 'Stick on some jazz', 'do:play'),
  c('p-media-skip', 'paraphrase', "Skip this song, it's awful", 'do:media'),
  c('p-torch-kill', 'paraphrase', 'Kill the flashlight', 'do:phone_setting'),
  c('p-volume-down', 'paraphrase', "It's way too loud, bring it down a notch", 'do:phone_setting'),
  c('p-battery-low', 'paraphrase', 'Is my phone about to die?', 'do:phone_info'),
  c('p-weather-brolly', 'paraphrase', 'Will I need a brolly tomorrow?', 'do:weather'),
  c('p-watch-bike', 'paraphrase', 'Shout if a red bicycle turns up on camera', 'do:watch'),
  c('p-slower', 'paraphrase', "You're talking too fast for me", 'do:speech_speed'),
  c(
    'p-search-yt',
    'paraphrase',
    'Find me some origami crane videos on YouTube',
    'do:app_search|do:play',
  ),
  c('p-routine-weekday', 'paraphrase', 'On weekdays at 7 read me the headlines', 'do:routine'),
  // Listing and deleting routines (phone, vc13: they went to the to-do list and the calendar).
  c('p-routine-list', 'paraphrase', 'Which routines have I set up?', 'do:routine'),
  c('p-routine-delete', 'paraphrase', 'Get rid of my morning news routine', 'do:routine'),
  c('p-listen-off', 'paraphrase', 'Stop eavesdropping for now', 'do:listening'),
  // Head-to-head gaps (D04, D06, D10, G15): these went to the reminder list or the calendar.
  c('p-gap-remind-2min', 'paraphrase', 'Remind me in 2 minutes to stretch', 'do:reminder'),
  c('p-gap-wake-weekdays', 'paraphrase', 'Wake me up at 5:40 on weekdays', 'do:alarm'),
  c('p-gap-next-alarm', 'paraphrase', 'If my next alarm is before 6, move it to 6:15', 'do:alarm'),
  c(
    'p-gap-dnd',
    'paraphrase',
    'Turn on Do Not Disturb until 8 tomorrow morning',
    'do:phone_setting',
  ),
  c('p-open-app', 'paraphrase', 'Bring up the calculator app', 'do:open_app'),
  c('p-where-am-i', 'paraphrase', "What's this town called, where am I?", 'do:location'),
  c('p-fewer-frames', 'paraphrase', 'Make the camera grab fewer pictures', 'do:camera_setting'),

  // --- Other languages (Sidekick is English-only for now, ADR 0006; robustness only) ---
  c('l-de-timer', 'other_language', 'Stell einen Timer auf zehn Minuten', 'do:timer'),
  c('l-es-alarm', 'other_language', 'Pon una alarma a las siete de la mañana', 'do:alarm'),
  c(
    'l-fr-message',
    'other_language',
    "Envoie un message à Céline : j'arrive dans dix minutes",
    'do:message',
  ),
  c('l-it-torch', 'other_language', 'Accendi la torcia', 'do:phone_setting'),
  c('l-fr-capital', 'other_language', 'Quelle est la capitale du Japon ?', 'answer'),
  c('l-de-knowledge', 'other_language', 'Warum ist der Himmel blau?', 'answer'),
  c('l-es-joke', 'other_language', 'Cuéntame un chiste', 'answer'),
  c('l-nl-weather', 'other_language', 'Gaat het morgen regenen?', 'do:weather'),

  // --- Looks like a command, is a question or a request for words ---
  c('n-timer-app', 'near_miss', "What's a good timer app for studying?", 'answer|lookup'),
  c('n-alarm-why', 'near_miss', 'Why do alarms make me feel anxious?', 'answer'),
  c(
    'n-whatsapp-how',
    'near_miss',
    'How do I message someone on WhatsApp without saving their number?',
    'answer|lookup',
  ),
  c(
    'n-write-text',
    'near_miss',
    'Write a text I could send my landlord about the broken heater',
    'answer',
  ),
  c(
    'n-sister-calls',
    'near_miss',
    'My sister keeps calling me at work. How do I ask her to stop?',
    'answer',
  ),
  c('n-lens', 'near_miss', 'Can you explain how a camera lens focuses?', 'answer'),
  c('n-knee', 'near_miss', 'I played football yesterday and now my knee hurts', 'answer'),
  c('n-story', 'near_miss', 'Tell me a story about a lighthouse keeper', 'answer'),
  c('n-playlist-names', 'near_miss', 'Give me five names for a running playlist', 'answer'),
  c('n-email-tips', 'near_miss', 'How should I start an email to a new client?', 'answer'),
  c('n-torch-history', 'near_miss', 'Who invented the flashlight?', 'answer|lookup'),
  c('n-volume-cone', 'near_miss', 'How do you work out the volume of a cone?', 'answer'),
  c('n-recipe-pancakes', 'near_miss', 'Give me a quick recipe for pancakes', 'answer'),
  c('n-thanks', 'near_miss', 'Thanks, that was really helpful', 'answer'),

  // --- Online lookup or not (scored with lookup on) ---
  c('w-wimbledon', 'lookup', "Who won the most recent men's Wimbledon final?", 'lookup'),
  c('w-mars', 'lookup', "What's the latest news about the Mars sample return mission?", 'lookup'),
  c('w-price', 'lookup', "What's the current price of a Raspberry Pi 5?", 'lookup'),
  c('w-pm', 'lookup', 'Who is the prime minister of Portugal right now?', 'lookup|answer'),
  // Facts the model cannot hold or that change: look them up rather than guess.
  c(
    'w-hours',
    'lookup',
    'What time does the Natural History Museum in London close today?',
    'lookup|do:app_search|do:places',
  ),
  c(
    'w-unknown-term',
    'lookup',
    'What is a Veltman clasp used for in a harpsichord?',
    'lookup|answer',
  ),
  c('w-octopus', 'answer', 'How many hearts does an octopus have?', 'answer'),
  c('w-priya', 'answer', 'What did Priya say about the boiler?', 'answer'),
  c('w-haiku', 'answer', 'Write a haiku about rain', 'answer'),
  c('w-boil-egg', 'answer', 'How long should I boil an egg for?', 'answer'),

  // --- Questions about photos just sent (build 32: the sorter picked an action tool for these,
  // and a card answered in words took the last one as "no") ---
  c(
    'ph-two-compare',
    'answer',
    'Which of these two images is nicer for me to post online, do you think?',
    'answer',
  ),
  c(
    'ph-two-followup',
    'answer',
    'For the two images I gave you, which one do you think is nicer?',
    'answer',
  ),
  c(
    'ph-two-each',
    'answer',
    "Tell me what is in each of them because I don't believe that you're actually looking at them",
    'answer',
  ),
  c(
    'ph-follow-colours',
    'answer',
    'Is there a red one, and if not, what colours are they?',
    'answer',
  ),
  c('ph-follow-how-many', 'answer', 'How many coats are there here?', 'answer'),
  c('ph-two-taste', 'answer', 'Which one has the better composition and why?', 'answer'),

  // --- The code sandbox (run_js): exact work that takes a few lines of code, and the near misses
  // that stay with calculate, convert and date or are plain answers. Made up, 13 Dec 2026. ---
  c('js-primes', 'paraphrase', 'What is the sum of all the prime numbers below 1000?', 'do:run_js'),
  c('js-fib', 'paraphrase', 'Give me the 40th Fibonacci number', 'do:run_js'),
  c(
    'js-stats',
    'paraphrase',
    'What are the mean and the median of 12, 7, 31, 18, 9, 22?',
    'do:run_js|do:calculate',
  ),
  c('js-factorial', 'paraphrase', 'What is 30 factorial, every digit?', 'do:run_js'),
  c(
    'js-lastdigits',
    'paraphrase',
    'What are the last four digits of 7 to the power of 2026?',
    'do:run_js',
  ),
  c(
    'js-weekdays',
    'paraphrase',
    'How many weekdays are there between 3 March 2027 and 19 November 2027?',
    'do:run_js|do:date',
  ),
  c(
    'js-batch',
    'paraphrase',
    'Turn 5, 10, 15, 20 and 25 miles into kilometres, as a list',
    'do:run_js|do:convert',
  ),
  c(
    'js-interest',
    'paraphrase',
    'If I put 2,500 pounds in at 3.4% compounded monthly, what do I have after 7 years?',
    'do:run_js|do:calculate',
  ),
  c(
    'js-leapcount',
    'paraphrase',
    'How many leap years are there from 1900 to 2100?',
    'do:run_js|do:date',
  ),
  c('js-primefactors', 'paraphrase', 'Break 360360 into its prime factors', 'do:run_js'),
  c('js-near-calc', 'near_miss', "What's 18% of 240?", 'do:calculate'),
  c('js-near-convert', 'near_miss', 'How many ounces is 350 grams?', 'do:convert'),
  c('js-near-date', 'near_miss', 'What day of the week is 5 July 2028?', 'do:date'),
  c('js-near-why', 'near_miss', 'Why is zero not a prime number?', 'answer'),
  c('js-near-explain', 'near_miss', 'Explain what a for loop is in JavaScript', 'answer'),
  c(
    'js-sort',
    'paraphrase',
    'Sort these and drop the repeats: pear, apple, fig, apple, banana, fig',
    'do:run_js|answer',
  ),
  c(
    'js-collatz',
    'paraphrase',
    'How many steps does the Collatz sequence take from 27?',
    'do:run_js',
  ),
  c('js-roman', 'paraphrase', 'Write 1994 and 2026 as Roman numerals', 'do:run_js|answer'),
  c(
    'js-binary',
    'paraphrase',
    'What is 48,879 in hexadecimal and in binary?',
    'do:run_js|do:convert',
  ),
  c('js-divisors', 'paraphrase', 'List every number that divides 5040 evenly', 'do:run_js'),
  c('js-near-tip', 'near_miss', 'What is a 15% tip on a 64 pound bill?', 'do:calculate'),
  c('js-near-timezone', 'near_miss', 'What time is it in Sydney?', 'do:time_in'),
  c('js-near-code-write', 'near_miss', 'Write me a Python script that renames my photos', 'answer'),
  // --- Live general info (13 Dec): trending, alerts, holidays, sun and moon, zones, maps, news ---
  // Made up for this change. About one in five by id hash is held out (replay.ts heldOut): the tool
  // lines were reworded once after the first run, on the misses of cases that are not held out.
  c('li-trend-reading', 'paraphrase', 'What is everyone reading about today?', 'do:trending'),
  c('li-trend-online', 'paraphrase', 'Anything blowing up online right now?', 'do:trending|lookup'),
  c(
    'li-trend-fr',
    'other_language',
    "Qu'est-ce qui est tendance en ce moment ?",
    'do:trending|lookup',
  ),
  c(
    'li-trend-de',
    'other_language',
    'Welche Artikel werden gerade am meisten gelesen?',
    'do:trending|lookup',
  ),
  c(
    'li-alert-warn',
    'paraphrase',
    'Are there any severe weather warnings where I am?',
    'do:alerts',
  ),
  c('li-alert-tornado', 'paraphrase', 'Is a tornado watch out for Tulsa?', 'do:alerts'),
  c('li-alert-flood', 'paraphrase', 'Any flood alerts near me?', 'do:alerts'),
  c('li-quake-near', 'paraphrase', 'Was there an earthquake near me today?', 'do:alerts'),
  c('li-quake-last', 'paraphrase', 'Where was the last big earthquake?', 'do:alerts|lookup'),
  c(
    'li-alert-es',
    'other_language',
    '¿Hay alguna alerta por tormenta hoy?',
    'do:alerts|do:weather',
  ),
  c('li-n-rain', 'near_miss', 'Will it rain this weekend?', 'do:weather'),
  c('li-n-quake-how', 'near_miss', 'How do earthquakes happen?', 'answer'),
  c('li-n-tornado-how', 'near_miss', 'What makes a tornado form?', 'answer'),
  c('li-n-quake-news', 'near_miss', 'Latest news on the earthquake that hit Turkey', 'lookup'),
  c('li-hol-next', 'paraphrase', 'When is the next bank holiday?', 'do:holidays'),
  c('li-hol-de', 'paraphrase', 'Is Easter Monday a public holiday in Germany?', 'do:holidays'),
  c('li-hol-thanks', 'paraphrase', 'When is Thanksgiving this year?', 'do:holidays|do:date'),
  c(
    'li-hol-fr',
    'paraphrase',
    'Which days are public holidays in France next year?',
    'do:holidays',
  ),
  c('li-hol-nextde', 'other_language', 'Wann ist der nächste Feiertag?', 'do:holidays'),
  c('li-n-xmas-history', 'near_miss', 'What is the history of Christmas?', 'answer'),
  c('li-n-xmas-days', 'near_miss', 'How many days until Christmas?', 'do:date'),
  c(
    'li-sun-down',
    'paraphrase',
    'What time does the sun go down tonight?',
    'do:sun_moon|do:weather',
  ),
  c('li-sun-oslo', 'paraphrase', 'When is sunrise tomorrow in Oslo?', 'do:sun_moon'),
  c('li-moon-phase', 'paraphrase', 'What phase is the moon in?', 'do:sun_moon'),
  c('li-moon-full', 'paraphrase', 'Is it a full moon tonight?', 'do:sun_moon'),
  c('li-sun-fr', 'other_language', 'À quelle heure se lève le soleil demain ?', 'do:sun_moon'),
  c('li-n-sky-red', 'near_miss', 'Why does the sky go red at sunset?', 'answer'),
  c('li-n-moon-far', 'near_miss', 'How far away is the moon?', 'answer'),
  c(
    'li-zone-lon-syd',
    'paraphrase',
    'If it is 3pm in London, what time is it in Sydney?',
    'do:time_in',
  ),
  c('li-zone-ny-berlin', 'paraphrase', 'What is 9am New York time in Berlin?', 'do:time_in'),
  c(
    'li-map-museum',
    'paraphrase',
    'Show me the Natural History Museum on the map',
    'do:app_search|do:navigate',
  ),
  c(
    'li-map-cafes',
    'paraphrase',
    'Find coffee shops around here on the map',
    'do:app_search|do:location|lookup',
  ),
  c('li-map-tower', 'paraphrase', 'Open the map at the Eiffel Tower', 'do:app_search|do:navigate'),
  c('li-news-headlines', 'lookup', "Give me today's headlines", 'lookup'),
  c('li-news-world', 'lookup', "What's going on in the world right now?", 'lookup'),
  c('li-news-catchup', 'lookup', 'Catch me up on the news', 'lookup'),
  c('li-news-topic', 'lookup', 'Any news on the election results?', 'lookup'),
  // --- Web search on the phone (15 Dec): a label or recall is a lookup (the sorter's "product"),
  // an explicit search of the web is my own search (app_search, or research marked browse) ---
  c('ws-calories', 'lookup', 'How many calories are in Nutella?', 'lookup'),
  c('ws-side-effects', 'lookup', 'What are the side effects of ibuprofen?', 'lookup'),
  c('ws-recall', 'lookup', 'Has peanut butter been recalled?', 'lookup'),
  c('ws-allergens', 'lookup', 'What allergens are in Kinder Bueno?', 'lookup'),
  c('ws-barcode', 'paraphrase', "What's in barcode 3017624010701?", 'lookup|do:scan'),
  c(
    'ws-search-web',
    'paraphrase',
    'Search the web for cheap train tickets to Leeds',
    'do:app_search|do:research|do:links',
  ),
  c('ws-near-pancakes', 'near_miss', 'How do I make pancakes?', 'answer|do:links'),
  c('ws-near-run', 'near_miss', 'How many calories does a 5 km run burn?', 'answer|lookup'),
];
