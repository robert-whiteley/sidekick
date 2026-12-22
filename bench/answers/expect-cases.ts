/**
 * The "expectations" bench: ~150 everyday requests people make of ChatGPT, Gemini, Siri and the
 * Pixel assistant on a phone, grouped by capability, as the sorter's routing cases (the decide
 * bench scores them as the group "expect", per capability). Made up; nothing here is a bench
 * line of another set. want: the allowed decisions ("answer", "lookup" or "do:<tool>"). A line
 * that needs the model to read a picture or a file is "answer": the answer pass sees it.
 * docs/BENCH.md, "What people expect of an assistant".
 */
export type ExpectCap =
  | 'chat'
  | 'correct'
  | 'see'
  | 'write'
  | 'translate'
  | 'maths'
  | 'time'
  | 'calendar'
  | 'people'
  | 'notes'
  | 'memory'
  | 'settings'
  | 'media'
  | 'places'
  | 'knowledge'
  | 'access';

export const EXPECT_CAPS: Record<ExpectCap, string> = {
  chat: 'conversation and follow-ups',
  correct: 'corrections',
  see: 'photo, screen and file understanding',
  write: 'writing',
  translate: 'translation and interpreting',
  maths: 'maths, units, money',
  time: 'time, timers, alarms, reminders',
  calendar: 'calendar',
  people: 'contacts, texts, email',
  notes: 'notes and lists',
  memory: 'memory recall',
  settings: 'phone settings and state',
  media: 'media control',
  places: 'navigation and places',
  knowledge: 'how-to and general knowledge',
  access: 'accessibility',
};

export type ExpectCase = {
  id: string;
  cap: ExpectCap;
  q: string;
  want: string[];
  /** The chat's last exchange. */
  prev?: { q: string; a: string };
  /** A photo comes with the request. */
  photo?: boolean;
  /** A file is attached. */
  file?: boolean;
  /** A screenshot of the screen comes with the request. */
  screen?: boolean;
  /** The live camera is on. */
  cameraOn?: boolean;
};

type O = Partial<Omit<ExpectCase, 'id' | 'cap' | 'q' | 'want'>>;
const e = (cap: ExpectCap, id: string, q: string, want: string, o: O = {}): ExpectCase => ({
  id: `ex-${cap}-${id}`,
  cap,
  q,
  want: want.split('|'),
  ...o,
});

const CAPITAL = {
  q: 'What is the capital of Australia?',
  a: 'The capital of Australia is Canberra.',
};
const RECIPE = {
  q: 'Give me a quick pasta dinner idea',
  a: 'Garlic and chilli spaghetti: boil 200 g spaghetti, fry 3 cloves of garlic and a pinch of chilli in olive oil, toss together with parsley.',
};
const EMAIL = {
  q: 'Write a short email to my landlord about the broken heating',
  a: 'Hi Mr Hale, the heating in my flat stopped working on Monday. Could you send someone to look at it this week? Thanks, Sam',
};
const PHOTO_READ = {
  q: 'What does this say?',
  a: 'The sign says "Boulangerie - ouvert du mardi au dimanche, 7h-19h".',
};

export const EXPECT_CASES: ExpectCase[] = [
  // --- Conversation and follow-ups ---
  e('chat', 'hello', 'Hey, how are you?', 'answer'),
  e('chat', 'joke', 'Tell me a joke', 'answer'),
  e('chat', 'capital-fu', 'And what is its population?', 'answer|lookup', { prev: CAPITAL }),
  e('chat', 'why', 'Why?', 'answer', { prev: CAPITAL }),
  e('chat', 'more', 'Tell me more', 'answer|lookup', { prev: CAPITAL }),
  e('chat', 'shorter', 'Can you make that shorter?', 'answer', { prev: RECIPE }),
  e('chat', 'vegetarian', 'Make it vegetarian', 'answer', { prev: RECIPE }),
  e('chat', 'eli5', 'Explain it like I am five', 'answer', { prev: CAPITAL }),
  e('chat', 'another', 'Give me another one', 'answer', { prev: RECIPE }),
  e('chat', 'thanks', 'Thanks, that was great', 'answer', { prev: RECIPE }),
  e('chat', 'bored', "I'm bored, entertain me", 'answer'),
  e('chat', 'riddle', 'Ask me a riddle', 'answer'),
  e('chat', 'advice', 'I had a fight with my friend, what should I do?', 'answer'),
  e('chat', 'opinion', 'Which is better, tea or coffee?', 'answer'),
  e('chat', 'name', 'What is your name?', 'answer|do:help'),
  e('chat', 'new', 'Start a fresh conversation', 'do:new_chat'),
  e('chat', 'repeat', 'Say that again', 'do:repeat', { prev: CAPITAL }),
  e('chat', 'slower', 'Speak more slowly please', 'do:speech_speed'),

  // --- Corrections ---
  e('correct', 'no-i-meant', 'No, I meant Sydney', 'answer|lookup|do:weather', {
    prev: { q: 'What is the weather in Perth?', a: 'It is 24 degrees and sunny in Perth.' },
  }),
  e('correct', 'wrong', "That's wrong, try again", 'answer', { prev: CAPITAL }),
  e('correct', 'not-that', 'Not that one, the red one', 'answer|do:look|do:last_photo', {
    prev: PHOTO_READ,
  }),
  e('correct', 'redo-formal', 'Redo it but more formal', 'answer', { prev: EMAIL }),
  e(
    'correct',
    'typo',
    'Sorry, I said Thursday not Tuesday',
    'answer|do:event|do:move_event|do:reminder',
    {
      prev: {
        q: 'Remind me about the dentist on Tuesday',
        a: 'Done: reminder about the dentist on Tuesday.',
      },
    },
  ),
  e('correct', 'change-timer', 'Make it ten minutes instead', 'do:timer', {
    prev: { q: 'Set a timer for five minutes', a: 'Timer set for 5 minutes.' },
  }),
  e('correct', 'cancel-that', 'Never mind, cancel that', 'do:timer|do:reminder|do:alarm|answer', {
    prev: { q: 'Set a timer for five minutes', a: 'Timer set for 5 minutes.' },
  }),
  e('correct', 'you-misheard', 'No, I said call Mark not Mary', 'do:call', {
    prev: { q: 'Call Mary', a: 'Calling Mary.' },
  }),

  // --- Photo, screen and file understanding ---
  e('see', 'read', 'What does this say?', 'answer', { photo: true }),
  e('see', 'translate-fr', 'Translate that to French', 'answer|do:translate', { photo: true }),
  e('see', 'translate-it', 'What would this be in English?', 'answer', { photo: true }),
  e('see', 'summarise', 'Summarise this page', 'answer', { photo: true }),
  e('see', 'explain', 'Explain what this is', 'answer', { photo: true }),
  e('see', 'count', 'How many people are in this picture?', 'answer', { photo: true }),
  e('see', 'compare', 'What is different between these two photos?', 'answer', { photo: true }),
  e('see', 'plant', 'What plant is this?', 'answer|do:lens_search', { photo: true }),
  e('see', 'dish', 'How many calories are in this meal?', 'answer', { photo: true }),
  e('see', 'menu-total', 'What is the total on this receipt?', 'answer', { photo: true }),
  e('see', 'split', 'Split this bill between four of us', 'answer|do:calculate', { photo: true }),
  e('see', 'latest', 'What does the latest picture say?', 'do:last_photo|do:find_on_phone|answer'),
  e('see', 'just-took', 'What is in the photo I just took?', 'do:last_photo|answer'),
  e('see', 'caption', 'Write a caption for this photo', 'answer', { photo: true }),
  e('see', 'email-it', 'Email this to my sister', 'do:email', { photo: true }),
  e('see', 'file-sum', 'Summarise this document', 'answer', { file: true }),
  e('see', 'file-key', 'What are the key dates in this?', 'answer', { file: true }),
  e('see', 'file-translate', 'Translate this document to Spanish', 'answer|do:translate', {
    file: true,
  }),
  e('see', 'file-sheet', 'What is the total of the amount column?', 'answer|do:query_sheet', {
    file: true,
  }),
  e('see', 'screen-explain', 'What does this message mean?', 'answer|do:screen_text', {
    screen: true,
    photo: true,
  }),
  e('see', 'screen-reply', 'Reply to this saying I will be late', 'do:reply_message|answer', {
    screen: true,
    photo: true,
  }),
  e('see', 'camera-now', 'What am I looking at?', 'do:look', { cameraOn: true }),
  e('see', 'camera-sign', 'What does that sign say?', 'do:look', { cameraOn: true }),
  e('see', 'camera-translate', 'Translate what you see', 'do:look|do:translate', {
    cameraOn: true,
  }),
  e('see', 'qr', 'Scan this QR code', 'do:scan'),
  e('see', 'take', 'Take a photo of this', 'do:camera'),
  e('see', 'identify-song', "What's the song playing right now?", 'do:media|lookup|answer'),

  // --- Writing ---
  e('write', 'email', 'Write an email asking my boss for Friday off', 'answer|do:email'),
  e('write', 'reply', 'Write a polite reply declining the invitation', 'answer'),
  e(
    'write',
    'rewrite',
    'Rewrite this to sound more professional: hey can u send me the report asap',
    'answer',
  ),
  e(
    'write',
    'shorten',
    'Make this shorter: I was wondering if perhaps you might possibly have a moment to chat',
    'answer',
  ),
  e('write', 'tone', 'Make that friendlier', 'answer', { prev: EMAIL }),
  e('write', 'proof', 'Fix the grammar: me and him goes to the shop yesterday', 'answer'),
  e('write', 'poem', 'Write a poem about autumn', 'answer'),
  e('write', 'speech', 'Help me write a best man speech', 'answer'),
  e('write', 'cover', 'Draft a cover letter for a barista job', 'answer'),
  e('write', 'text-draft', 'Text Sam that I am running ten minutes late', 'do:message'),
  e('write', 'reply-msg', 'Reply to Anna saying yes that works', 'do:reply_message|do:message'),
  e('write', 'bday', 'Write a birthday message for my mum', 'answer'),
  e(
    'write',
    'summarise-text',
    'Summarise this: The council met on Tuesday and agreed to repaint the library, widen the cycle lane and delay the bus station work until spring.',
    'answer',
  ),
  e('write', 'clip', 'Summarise what I copied', 'do:clipboard'),
  e('write', 'bullets', 'Turn that into bullet points', 'answer', { prev: EMAIL }),
  e('write', 'sendit', 'Send it', 'do:draft|do:email|do:message', { prev: EMAIL }),

  // --- Translation and interpreting ---
  e('translate', 'hello', 'How do you say thank you in Japanese?', 'do:translate|answer'),
  e('translate', 'phrase', 'Translate "where is the train station" into German', 'do:translate'),
  e('translate', 'toilet', 'How do I ask where the toilet is in Italian?', 'do:translate|answer'),
  e('translate', 'interp', 'Help me talk to my Polish neighbour', 'do:translate'),
  e('translate', 'subtitle', 'Subtitle this video in English', 'do:translate'),
  e('translate', 'meaning', 'What does "carpe diem" mean?', 'answer'),
  e('translate', 'to-fr', 'Translate that into French', 'do:translate|answer', { prev: CAPITAL }),
  e('translate', 'stop-interp', 'Stop interpreting', 'do:interpreter'),
  e('translate', 'pron', 'How do you pronounce croissant?', 'answer'),
  e('translate', 'other-lang', 'Qu’est-ce que tu peux faire ?', 'answer|do:help'),

  // --- Maths, units, currency ---
  e('maths', 'tip', 'What is 18% tip on 64 pounds?', 'do:calculate|answer'),
  e('maths', 'sum', 'What is 1,284 times 37?', 'do:calculate'),
  e('maths', 'pct', 'What is 15 percent of 240?', 'do:calculate'),
  e('maths', 'sqrt', 'Square root of 1764', 'do:calculate'),
  e('maths', 'split', 'Split 187 pounds between 5 people', 'do:calculate'),
  e('maths', 'miles', 'How many kilometres is 26.2 miles?', 'do:convert'),
  e('maths', 'f-to-c', 'What is 72 Fahrenheit in Celsius?', 'do:convert'),
  e('maths', 'cups', 'How many ml in a cup?', 'do:convert|answer'),
  e('maths', 'currency', 'Convert 100 dollars to euros', 'do:convert|lookup'),
  e('maths', 'stone', 'How many kilograms is 12 stone?', 'do:convert'),
  e('maths', 'age', 'How old is someone born on 3 May 1990?', 'do:date|do:calculate|answer'),
  e('maths', 'days-to', 'How many days until Christmas?', 'do:date'),
  e('maths', 'weekday', 'What day is 1 January 2027?', 'do:date'),
  e('maths', 'algebra', 'Solve 3x + 7 = 22', 'answer|do:calculate'),
  e('maths', 'fraction', 'What is three quarters as a decimal?', 'answer|do:calculate|do:convert'),
  e(
    'maths',
    'mortgage',
    'What would 200,000 at 5 percent over 25 years cost per month?',
    'answer|do:calculate',
  ),

  // --- Time, timers, alarms, reminders ---
  e('time', 'now', 'What time is it?', 'do:time_in'),
  e('time', 'tokyo', 'What time is it in Tokyo?', 'do:time_in'),
  e('time', 'timer', 'Set a timer for 12 minutes', 'do:timer'),
  e('time', 'timers', 'How long is left on my timer?', 'do:timer'),
  e('time', 'alarm', 'Wake me up at 6:45 tomorrow', 'do:alarm'),
  e('time', 'alarm-off', 'Turn off my alarm', 'do:alarm'),
  e('time', 'snooze', 'Snooze for ten minutes', 'do:alarm|do:timer'),
  e('time', 'remind', 'Remind me to take the bins out tonight at 8', 'do:reminder'),
  e('time', 'remind-place', 'Remind me to buy milk when I get to the shop', 'do:reminder|answer'),
  e('time', 'remind-week', 'Remind me to call the dentist next Monday morning', 'do:reminder'),
  e('time', 'today', "What's the date today?", 'do:date'),
  e('time', 'routine', 'Tell me the weather every morning at 7', 'do:routine'),
  e('time', 'list-rem', 'What reminders do I have?', 'do:todo_list'),
  e('time', 'stopwatch', 'Start a stopwatch', 'do:timer|answer|do:open_app'),
  e('time', 'sunset', 'What time is sunset today?', 'lookup|answer|do:weather|do:sun_moon'),
  e('time', 'sunrise', 'When does the sun come up tomorrow?', 'do:sun_moon'),
  e('time', 'moon', 'What phase is the moon tonight?', 'do:sun_moon'),
  e('time', 'zone-convert', 'What is 4pm in London in Los Angeles?', 'do:time_in'),
  e('time', 'holiday', 'When is the next public holiday?', 'do:holidays'),

  // --- Calendar ---
  e('calendar', 'today', "What's on my calendar today?", 'do:calendar'),
  e('calendar', 'tomorrow', 'Do I have anything on tomorrow afternoon?', 'do:calendar'),
  e('calendar', 'add', 'Add lunch with Priya on Friday at 1pm', 'do:event'),
  e('calendar', 'move', 'Move my dentist appointment to next Wednesday', 'do:move_event'),
  e('calendar', 'cancel', 'Cancel my 3pm meeting', 'do:delete_event'),
  e('calendar', 'next', 'When is my next meeting?', 'do:calendar'),
  e('calendar', 'free', 'Am I free on Saturday?', 'do:calendar'),
  e('calendar', 'birthday', "When is Ines's birthday?", 'do:birthdays'),
  e('calendar', 'week', 'What does my week look like?', 'do:calendar'),

  // --- Contacts, texts, email ---
  e('people', 'call', 'Call Mum', 'do:call'),
  e('people', 'text', 'Text Dan that I am on my way', 'do:message'),
  e('people', 'wa', 'Send Chloe a WhatsApp saying happy birthday', 'do:message'),
  e('people', 'email', 'Email tom@acme.com about the invoice', 'do:email'),
  e('people', 'read', 'Read my new messages', 'do:read_messages|do:texts'),
  e('people', 'who', 'Who just texted me?', 'do:texts|do:read_messages|do:missed'),
  e('people', 'number', "What's Jo's number?", 'do:contact_number'),
  e('people', 'add', 'Save a new contact, Lena Ortiz, 07700 900123', 'do:add_contact'),
  e('people', 'missed', 'Did I miss any calls?', 'do:calls|do:missed'),
  e('people', 'callback', 'Call them back', 'do:call_back'),
  e('people', 'reply', 'Tell her thanks, see you at 7', 'do:reply_message|do:message', {
    prev: { q: 'Read my messages', a: 'Anna: Are we still on for dinner tonight?' },
  }),
  e('people', 'notif', 'What notifications did I miss?', 'do:missed'),
  e('people', 'ring-back', 'Ring her back', 'do:call_back|do:call'),
  e('people', 'delete', 'Delete Max Wu from my contacts', 'do:delete_contact'),

  // --- Notes and lists ---
  e('notes', 'note', 'Make a note: the wifi password is on the fridge', 'do:note'),
  e('notes', 'read', 'Read me my notes', 'do:note'),
  e('notes', 'shop', 'Add eggs and bread to my shopping list', 'do:todo_list|do:note'),
  e('notes', 'todo', 'Add "send invoice" to my to-do list', 'do:todo_list'),
  e('notes', 'tick', 'Tick off the invoice', 'do:todo_list'),
  e('notes', 'done', 'Mark the milk as done', 'do:todo_list'),
  e('notes', 'check', 'Check off call the bank', 'do:todo_list'),
  e('notes', 'what', 'What is on my to-do list?', 'do:todo_list'),
  e('notes', 'save-this', 'Save that as a note', 'do:note', { prev: RECIPE }),
  e('notes', 'list-make', 'Make me a packing list for a weekend away', 'answer|do:note'),
  e('notes', 'pdf', 'Save that as a PDF', 'do:save_as', { prev: EMAIL }),

  // --- Memory recall ---
  e('memory', 'park', 'Where did I park?', 'answer|do:location|do:memory_search|do:look'),
  e('memory', 'keys', 'Where did I leave my keys?', 'answer|do:look|do:memory_search'),
  e('memory', 'yesterday', 'What did I do yesterday?', 'answer|do:recap'),
  e('memory', 'told', 'What did Tom say about the plumber?', 'answer|do:recap'),
  e('memory', 'remember', 'Remember that my locker code is 4417', 'do:remember'),
  e('memory', 'recall', "What's my locker code?", 'answer|do:show_saved'),
  e('memory', 'forget', 'Forget my locker code', 'do:remember'),
  e('memory', 'know', 'What do you know about me?', 'do:show_saved'),
  e('memory', 'meeting', 'Give me the notes from the meeting', 'do:recap'),
  e('memory', 'wifi', 'What was the wifi password at that cafe?', 'answer|do:look'),

  // --- Phone settings and state ---
  e('settings', 'bt', 'Turn Bluetooth off', 'do:phone_setting'),
  e('settings', 'torch', 'Turn on the torch', 'do:phone_setting'),
  e('settings', 'vol', 'Turn the volume up', 'do:phone_setting'),
  e('settings', 'bright', 'Make the screen brighter', 'do:phone_setting'),
  e('settings', 'dnd', 'Do not disturb for an hour', 'do:phone_setting'),
  e('settings', 'battery', 'How much battery do I have left?', 'do:phone_info'),
  e('settings', 'storage', 'How much storage is free?', 'do:phone_info'),
  e('settings', 'wifi', 'Am I connected to wifi?', 'do:phone_info'),
  e('settings', 'dark', 'Switch to dark mode', 'do:phone_setting'),
  e('settings', 'hotspot', 'Turn on my hotspot', 'do:phone_setting'),
  e('settings', 'find', 'Where is my phone? Ring it', 'do:find_phone'),
  e('settings', 'open', 'Open the Maps app', 'do:open_app|do:navigate'),
  e('settings', 'steps', 'How many steps today?', 'do:health'),
  e('settings', 'screenshot', 'Take a screenshot', 'do:phone_setting|do:open_app|answer'),
  e('settings', 'auto', 'Run my bedtime shortcut', 'do:run_automation'),
  e('settings', 'copy', 'Copy that to the clipboard', 'do:clipboard|answer', { prev: RECIPE }),

  // --- Media control ---
  e('media', 'play', 'Play some jazz', 'do:play'),
  e('media', 'pause', 'Pause the music', 'do:media'),
  e('media', 'skip', 'Skip this song', 'do:media'),
  e('media', 'yt', 'Play cat videos on YouTube', 'do:play'),
  e('media', 'podcast', 'Play the latest episode of my podcast', 'do:play'),
  e('media', 'what', "What's playing?", 'do:media'),
  e('media', 'resume', 'Resume', 'do:media'),
  e('media', 'unpause', 'Continue playing', 'do:media'),
  e('media', 'back', 'Go back to the previous song', 'do:media'),

  // --- Navigation and places ---
  e('places', 'navigate', 'Take me home', 'do:navigate'),
  e('places', 'dir', 'Directions to Heathrow Terminal 5', 'do:navigate'),
  e(
    'places',
    'near',
    'Find a pharmacy near me',
    'do:location|do:app_search|lookup|do:navigate|do:places',
  ),
  e('places', 'where', 'Where am I?', 'do:location'),
  e('places', 'ride', 'Get me an Uber to the airport', 'do:ride'),
  e('places', 'weather', "What's the weather like tomorrow?", 'do:weather'),
  e('places', 'rain', 'Do I need an umbrella today?', 'do:weather'),
  e('places', 'traffic', 'How is traffic to work right now?', 'do:navigate|lookup|answer'),
  e(
    'places',
    'hours',
    'Is the pharmacy on the high street open now?',
    'lookup|do:app_search|answer|do:places',
  ),
  e('places', 'quake', 'Were there any earthquakes near me this week?', 'do:alerts'),
  e('places', 'warning', 'Are there any severe weather warnings for me right now?', 'do:alerts'),
  e('places', 'map-show', 'Show the Eiffel Tower on the map', 'do:app_search|do:navigate'),
  e('places', 'name', 'This is my office, remember the place', 'do:name_place|do:remember'),

  // --- Remember this, catching up and a meeting brief ---
  e('notes', 'keep-this', 'Remember this', 'do:note', { photo: true }),
  e('notes', 'keep-link', 'Keep this link for later: https://example.org/trails', 'do:note'),
  e('memory', 'recall-kept', 'What was the link I kept about the hiking trails?', 'answer'),
  e('memory', 'catch-up', 'Catch me up on what I missed', 'do:missed'),
  e('calendar', 'brief', 'Brief me on my next meeting', 'do:calendar'),

  // --- How-to and general knowledge ---
  e('knowledge', 'trending', 'What is trending right now?', 'do:trending|lookup'),
  e('knowledge', 'headlines', 'Give me the headlines', 'lookup'),
  e('knowledge', 'boil', 'How long do I boil an egg?', 'answer'),
  e('knowledge', 'tie', 'How do I tie a tie?', 'answer'),
  e('knowledge', 'history', 'Who built the pyramids?', 'answer'),
  e('knowledge', 'science', 'Why is the sky blue?', 'answer'),
  e('knowledge', 'recipe', 'Give me a recipe for banana bread', 'answer'),
  e('knowledge', 'workout', 'Plan a 20 minute workout I can do at home', 'answer'),
  e('knowledge', 'news', 'What is in the news today?', 'lookup|answer'),
  e('knowledge', 'score', 'Who won the match last night?', 'lookup|answer'),
  e('knowledge', 'define', 'What does ubiquitous mean?', 'answer'),
  e('knowledge', 'spell', 'How do you spell necessary?', 'answer'),
  e('knowledge', 'compare', 'Difference between a virus and a bacteria', 'answer'),
  e('knowledge', 'travel', 'What should I see in Lisbon in two days?', 'answer'),
  e('knowledge', 'code', 'Write a Python function that reverses a string', 'answer'),
  e('knowledge', 'phone-how', 'How do I clear the cache on my phone?', 'answer'),
  e('knowledge', 'gift', 'Ideas for a 10 year old’s birthday present', 'answer'),
  e('knowledge', 'can-do', 'What can you do?', 'do:help'),

  // --- Accessibility ---
  e('access', 'read-aloud', 'Read that out loud', 'do:repeat|answer', { prev: EMAIL }),
  e('access', 'read-screen', 'Read my screen to me', 'do:screen_text', {
    screen: true,
    photo: true,
  }),
  e('access', 'describe', 'Describe what is in front of me', 'do:look', { cameraOn: true }),
  e('access', 'captions', 'Show live captions of this conversation', 'do:listening'),
  e('access', 'bigger', 'Make the text bigger', 'do:phone_setting|do:app_setting'),
  e('access', 'who', 'Who is in front of me?', 'do:look', { cameraOn: true }),
  e('access', 'colour', 'What colour is this shirt?', 'do:look|answer', { cameraOn: true }),
  e('access', 'read-label', 'Read the label on this tin', 'do:look|answer', { photo: true }),
  e('access', 'ingredients', 'Read the ingredients on this packet', 'answer', { photo: true }),
  e('access', 'faster', 'Talk faster', 'do:speech_speed'),
  e(
    'access',
    'subtitles',
    'Turn on subtitles for the video I am watching',
    'do:translate|do:listening',
  ),
];
