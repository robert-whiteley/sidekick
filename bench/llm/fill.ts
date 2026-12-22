/**
 * Argument bench: the step after the sorter, which fills the chosen tool's arguments. Every
 * routing case with a tool (bench/answers) plus made-up requests for each tool, asked with the
 * app's prompts and checked with its schema (src/engine/tools-logic.ts). A refused reply is asked
 * once more with fillRetryPrompt, as fillTool does (src/engine/tools.ts, which can't load
 * under jest without the phone's native modules, so its few lines are followed here: the same
 * system prompt, 140 tokens, and no retry for a message to the user).
 */
import {
  fillAsk,
  fillRetryPrompt,
  withFirstArgs,
  repairArgs,
  parseFillReply,
  splitSharedContact,
  fillTokens,
  ROUTER_SYSTEM,
  TO_USER,
  toolByName,
  type ToolSpec,
  validateCall,
} from '@/engine/tools-logic';

import { parseSandbox, wrapCode } from '@/engine/sandbox-logic';
import { type Notifying, settledNotifications } from '@/engine/notification-scope-logic';
import { settledSetting } from '@/engine/setting-fill-logic';
import { settingNamedIn } from '@/engine/settings-registry';

import { CASES } from '../answers/cases';
import { DECIDE_CASES } from '../answers/decide-cases';
import { halfSaid, retimed } from '@/engine/fill-call';
import { frac, Replay } from './replay';
import { alarmAtOdds, CLOCK_AT_ODDS, settledClock, withoutClock } from '@/engine/clock-half-logic';

// Made-up contacts: how many match a name, as findContacts would say.
const BENCH_CONTACTS = (n: string) =>
  ['sam lee', 'sam park', 'priya shah', 'jo'].filter((c) =>
    c.split(' ').join(' ').includes(n.toLowerCase()),
  ).length;
// A made-up phone: the apps with notifications waiting and the installed ones, as
// tools.ts notifyingNow would say (notification-scope-logic.ts).
const BENCH_PHONE: Notifying = {
  waiting: ['WhatsApp', 'Gmail', 'Teams', 'Slack'],
  people: ['Sam Lee', 'Priya Shah'],
  installed: [
    'WhatsApp',
    'Gmail',
    'Teams',
    'Slack',
    'Duolingo',
    'Instagram',
    'Discord',
    'Signal',
    'Maps',
    'Photos',
    'Clock',
    'Calendar',
  ],
};
const RENAMED: Record<string, string> = { contact: 'contact_number' };
// Made up: one or more requests for each catalog tool, the on/off and settings ones twice.
// (trip: `by` left out means every way, which is right, so it may be empty or the one way.)
// A value that is a RegExp must match the argument (as text), a function must return true for it,
// any other must equal it. A fourth
// part is the exchange just before, given as the app gives a follow-up's (fillPrompt's previous).
type Previous = { q: string; a: string };
const CARD_TURN: Previous = {
  q: 'Hey Sidekick, delete the reminder to water the test plants.',
  a: 'Delete 1 reminder from Sidekick: “water the test plants”? This can’t be undone.',
};
/**
 * run_js's check: the code the model wrote is run (as the phone does, in a context with nothing
 * defined in it) and its answer must be [expected]: the arguments are right when the number is.
 */
const gives = (expected: string) => (code: unknown) => {
  const vm = jest.requireActual<{
    runInNewContext: (c: string, o?: object, opts?: { timeout: number }) => string;
  }>('vm');
  try {
    const r = parseSandbox({
      ok: true,
      result: vm.runInNewContext(wrapCode(String(code)), {}, { timeout: 2000 }),
    });
    return r.ok && r.text.replace(/[\s,"]/g, '') === expected;
  } catch {
    return false;
  }
};
const EXTRA: [string, string, Record<string, unknown>?, Previous?][] = [
  ['find_on_phone', 'Find the photo of the parking ticket I took last week'],
  ['run_js', 'What is the sum of all the prime numbers below 1000?', { code: gives('76127') }],
  [
    'run_js',
    'What would this Python print: print(sum(n * n for n in range(1, 5)))',
    { code: gives('30') },
  ],
  ['run_js', 'Give me the 40th Fibonacci number', { code: gives('102334155') }],
  [
    'run_js',
    'What is 30 factorial, every digit?',
    { code: gives('265252859812191058636308480000000') },
  ],
  ['run_js', 'How many steps does the Collatz sequence take from 27?', { code: gives('111') }],
  ['run_js', 'What are the last four digits of 7 to the power of 2026?', { code: gives('5649') }],
  ['trip', 'Find me flights to Lisbon this Friday', { by: /^(flight)?$/, to: /lisbon/i }],
  [
    'trip',
    "What's the quickest way I can get to the Nuremberg Christmas market from here right now?",
    { by: /^(quickest|any)?$/, to: /nuremberg/i },
  ],
  [
    'trip',
    'How do I get from London to Edinburgh by train on Sunday?',
    { by: /^(train|transit)$/, from: /london/i, to: /edinburgh/i },
  ],
  ['trip', 'Drive from here to Birmingham Airport', { by: /^(drive)?$/, to: /birmingham/i }],
  [
    'trip',
    'Flights tomorrow from Birmingham to Nuremberg',
    { by: /^(flight)?$/, from: /birmingham/i, to: /nuremberg|nue/i, when: /tomorrow/i },
  ],
  [
    'links',
    'Find me an Italian restaurant in Leamington for Saturday',
    { kind: 'restaurant', near: /leamington/i },
  ],
  ['links', 'I need a hotel in Lisbon for tomorrow night', { kind: 'hotel', near: /lisbon/i }],
  ['links', 'Get me tickets for Coldplay in Birmingham', { kind: 'event', query: /coldplay/i }],
  ['links', 'Compare prices for a Dyson V15 vacuum', { kind: 'shopping', query: /dyson/i }],
  ['links', 'Find a plumber near Rugby', { kind: 'service', query: /plumber/i, near: /rugby/i }],
  ['links', 'Order a curry takeaway', { kind: 'takeaway', query: /curry/i }],
  ['links', 'Where can I park near the NEC?', { kind: 'parking', near: /nec/i }],
  ['links', 'EV charging points near Warwick', { kind: 'charging', near: /warwick/i }],
  ['links', 'A good lamb tagine recipe', { kind: 'recipe', query: /tagine/i }],
  ['links', 'Where can I watch Dune?', { kind: 'film', query: /dune/i }],
  ['recap', 'Give me a recap of yesterday'],
  [
    'research',
    'Research the best heat pumps for a small flat',
    { browse: (v: unknown) => v !== true },
  ],
  // Asked to search the web myself: the in-app browser, not a report (Pixel 5, 15 Dec).
  [
    'research',
    'Search the web for cheap train tickets to Leeds',
    { topic: /train tickets/i, browse: true },
  ],
  ['app_search', 'Google cheap train tickets to Leeds', { app: /^(google|web)$/, query: /leeds/i }],
  ['reply_message', 'Reply to Ana that I will be there at six'],
  // Photos and files: attach is one of four words (share-logic.ts); a text alone has none.
  [
    'message',
    'Send this photo to Chloe on WhatsApp',
    { to: /chloe/i, app: 'whatsapp', attach: 'this' },
  ],
  ['message', 'Text Sam the picture I just took', { to: /sam/i, attach: 'last' }],
  ['email', 'Email that invoice you just found to Tom', { to: /tom/i, attach: 'found' }],
  ['email', 'Email this PDF to tom@acme.com', { to: /tom@acme\.com/i, attach: 'this' }],
  ['message', 'Send Priya a photo, I will choose which one', { to: /priya/i, attach: 'pick' }],
  ['read_messages', 'Read my WhatsApp messages from Leo'],
  ['clipboard', 'Translate what I copied into French'],
  ['move_event', 'Move my dentist appointment to Thursday at 4pm'],
  ['calendar', "What's on my calendar tomorrow?"],
  ['calendar', "What's in my calendar today?"],
  ['calendar', 'When is my dentist appointment?'],
  ['calendar', 'Do I have any meetings next week?'],
  ['delete_event', 'Delete my dentist appointment on Friday'],
  ['delete_event', 'Cancel my 3pm meeting tomorrow'],
  ['delete_event', 'Clear my calendar for Saturday'],
  ['app_setting', 'Allow Sidekick to use my calendar'],
  ['move_event', 'Rename my 3pm meeting to Budget review'],
  ['add_contact', 'Save a new contact: Priya Shah, 07700 900123'],
  ['alarm', 'Cancel my 6:30 alarm'],
  ['alarm', 'Wake me at 6:45 on weekdays', { time: '06:45', days: /weekday/i }],
  ['event', 'Put a team meeting in my calendar every Monday at 10', { repeat: 'weekly' }],
  ['event', 'Add dinner with Sam tomorrow at 7pm and remind me an hour before', { remind: 60 }],
  ['event', 'Add the dentist on Friday at 3 to my Work calendar', { calendar: /work/i }],
  [
    'add_contact',
    'Save Priya Shah, 07700 900123, her birthday is 12 March',
    { birthday: /12 march/i },
  ],
  ['change_contact', "Add Sam's birthday, 3 May, to his contact", { birthday: /3 may/i }],
  ['alarm', 'Show me my alarms'],
  ['alarm', 'Snooze the alarm'],
  ['texts', 'Read my last text message'],
  ['calls', 'Who called me this morning?'],
  ['call_back', 'Call them back'],
  ['birthdays', 'Whose birthday is coming up?'],
  ['birthdays', "How many days until Ines's birthday?", { name: /ines/i }],
  ['texts', 'When is my parcel arriving?', { about: /parcel/i }],
  [
    'missed',
    'What time did the dentist app say my appointment is?',
    { about: /dentist|appointment/i },
  ],
  ['location', 'Where did I park?', { question: 'parked' }],
  ['name_place', 'What is this place called?'],
  ['stop_watching', 'Stop watching for the cat'],
  ['find_phone', 'Make my phone ring loudly'],
  ['find_phone', 'Stop the ringing'],
  ['app_setting', 'Turn off online lookup in Sidekick'],
  ['app_setting', 'What is the keep period for recordings?'],
  ['missed', 'What did I miss?'],
  ['missed', 'Clear my WhatsApp notifications', { do: 'clear', from: /whatsapp/i }],
  ['missed', 'Snooze my notifications for two hours', { do: 'snooze', minutes: 120 }],
  ['feedback', 'Tell the makers the voice is too quiet'],
  ['convert', 'How many kilometres is 26 miles?'],
  ['convert', 'How much is 250 Swiss francs in US dollars?'],
  ['date', 'How many days until 3 March?'],
  ['time_in', 'What time is it in Tokyo?'],
  ['time_in', 'what time is it?'],
  ['make_picture', 'Make a 5-second video of a dragon', { kind: 'video' }],
  ['translate', 'How do you say good night in Italian?'],
  ['interpreter', 'Stop interpreting'],
  ['scan', 'Scan this QR code'],
  ['list_watches', 'What are you watching for?'],
  ['contact_number', "What's Mia's number?"],
  ['listening', 'Start listening again'],
  ['listening', 'Stop listening for an hour'],
  ['camera', 'Turn the camera off'],
  ['camera', 'Camera on please'],
  ['phone_setting', 'Torch off'],
  ['phone_setting', 'Turn the brightness up'],
  ['phone_setting', 'Mute the phone'],
  ['phone_setting', 'Set the volume to 30 percent'],
  ['phone_setting', 'Switch on do not disturb'],
  ['phone_setting', 'Open the wifi settings'],
  ['media', 'Pause the music'],
  ['media', 'Skip this song'],
  ['media', 'Jump forward 30 seconds', { command: 'forward' }],
  ['media', 'Go back 15 seconds in this song', { command: 'back' }],
  ['media', 'Go back 15 seconds', { command: 'back', seconds: 15 }],
  ['media', 'Skip ahead 30 seconds', { command: 'forward', seconds: 30 }],
  ['media', 'Rewind 10 seconds', { command: 'back', seconds: 10 }],
  ['timer', 'Set a timer for 30 seconds', { minutes: 0.5 }],
  ['timer', 'Cancel all my timers', { do: 'cancel' }],
  [
    'date',
    'If I give notice today, what is my last day?',
    { ask: 'add_days', months: 2 },
    {
      q: 'How much notice do I have to give?',
      a: 'The contract asks for two months notice in writing.',
    },
  ],
  ['phone_info', 'Is airplane mode on?', { what: 'connections' }],
  ['calls', 'Who called me?'],
  ['health', 'How many steps have I taken today?', { what: 'steps' }],
  ['find_on_phone', 'Find the PDF', { type: 'file' }],
  ['find_on_phone', 'Find my photos', { type: 'photo' }],
  ['contact_number', 'Which contacts are called Sam?', { name: /sam/i }],
  ['contact_number', "What is Sam Lee's phone number?", { name: /sam lee/i }],
  ['message', "Text Sam Priya's number", { to: /sam/i, with_contact: /priya/i }],
  ['message', "Text Sam Lee Priya's number", { to: /sam/i, with_contact: /priya/i }],
  ['message', "Text Sam that I'm running late", { to: /sam/i, text: /running late/i }],
  [
    'timer',
    'Make it ten',
    { minutes: 10 },
    { q: 'Set a timer for five minutes', a: 'Timer set for 5 minutes.' },
  ],
  ['alarm', 'Turn off all my alarms', { do: 'cancel' }],
  ['repeat', 'Repeat that'],
  ['play', 'Play Despacito on YouTube', { app: /youtube/i }],
  ['speech_speed', 'Talk slower'],
  ['camera_setting', 'Use the front camera'],
  ['watch', 'Tell me when the kettle boils'],
  ['timer', 'Cancel the timer'],
  ['alarm', 'Turn off my 7am alarm'],
  ['play_recording', 'Play what Ana said about the keys'],
  ['repeat', 'Say that again slowly'],
  ['help', 'What can you do with the camera?'],
  ['open_app', 'Open Spotify'],
  ['remember', 'Remember that the spare key is under the blue pot', { do: 'remember' }],
  ['app_setting', 'Turn on online lookup'],
  ['app_setting', 'Switch online lookup on please'],
  ['app_setting', 'Delete everything from the last hour'],
  ['app_setting', 'Delete all of today'],
  ['app_setting', 'Turn off the wake word'],
  ['app_setting', 'Is online lookup on?'],
  ['app_setting', 'Make answers shorter'],
  ['interpreter', 'Stop the interpreter'],
  ['interpreter', 'Switch the interpreter to German'],
  // After feedback from the phone (1.0.1). The third part: values the arguments must have.
  ['location', "What's the nearest city to here?", { question: 'nearest_places' }],
  ['location', 'Which town is closest to me?', { question: 'nearest_places' }],
  // Wave 2 (made up): one or more for each new tool and value.
  ['location', 'What places are near here?', { question: 'nearest_places' }],
  ['activity', 'What did you add to my calendar this week?'],
  ['activity', 'Did you send that text to Maya?'],
  ['activity', 'What have you changed on my phone today?'],
  ['change_contact', "Change Priya's number to 07700 900456"],
  ['change_contact', 'Rename the contact Tom Baker to Thomas Baker'],
  ['delete_contact', 'Delete Old Landlord from my contacts'],
  ['note', 'Add a note to my notes app: boiler serviced on 3 May', { do: 'new' }],
  // Phone (vc16, 1 Dec): finding a note and adding to one each made a new note.
  ['note', 'Make a note titled Test note: call the plumber on Monday', { do: 'new' }],
  ['note', 'Find my note about the boiler', { do: 'find' }],
  ['note', 'What does my locker note say?', { do: 'find' }],
  ['note', 'Add two tins of paint to my paint note', { do: 'append' }],
  ['note', 'Put eggs on my shopping list note', { do: 'append' }],
  ['camera_app', 'Open the camera so I can take a selfie', { mode: 'selfie' }],
  ['camera_app', 'I want to film a video with my camera app', { mode: 'video' }],
  // Photo edits (edit_photo is offered with a photo): the edit and its choice.
  ['edit_photo', 'Remove the background', { op: 'background', mode: 'remove' }],
  ['edit_photo', 'Blur the background of this', { op: 'background', mode: 'blur' }],
  [
    'edit_photo',
    'Make this photo look like a watercolour',
    { op: 'style', style: /watercolou?r/i },
  ],
  ['edit_photo', 'Turn this into a pencil sketch', { op: 'style', style: 'sketch' }],
  ['edit_photo', 'Brighten this photo', { op: 'enhance' }],
  ['edit_photo', 'Make a sticker out of this', { op: 'sticker' }],
  ['edit_photo', 'Straighten this, the horizon is tilted', { op: 'straighten' }],
  ['make_picture', 'Draw me a fox reading a book', { prompt: /fox/i }],
  // The phone's state: which part is read.
  ['phone_info', 'Is Bluetooth on?', { what: 'connections' }],
  ['phone_info', 'Which Wi-Fi am I connected to?', { what: 'connections' }],
  ['phone_info', 'How much memory does my phone have free?', { what: 'memory' }],
  ['phone_info', 'How loud is my media volume right now?', { what: 'sound' }],
  ['phone_info', 'Which Android version is this phone on?', { what: 'device' }],
  ['phone_info', 'How healthy is my battery?', { what: 'battery' }],
  ['phone_info', 'Is the charger plugged into my phone right now?', { what: 'battery' }],
  ['alarm', 'What time does my next alarm ring?', { do: 'next' }],
  ['alarm', 'Is there an alarm coming up this morning?', { do: 'next' }],
  ['phone_info', 'Is dark mode on?', { what: 'display' }],
  [
    'phone_info',
    'Which version of WhatsApp do I have installed?',
    { what: 'apps', app: 'WhatsApp' },
  ],
  // Changing the phone: the switch, slider or page meant.
  ['phone_setting', 'Turn Bluetooth on', { setting: 'bluetooth', on: true }],
  ['phone_setting', 'Switch the Wi-Fi off', { setting: 'wifi', on: false }],
  ['phone_setting', 'Put my phone on silent', { setting: 'ringer', change: 'silent' }],
  [
    'phone_setting',
    'Set the alarm volume to 80 percent',
    { setting: 'volume', stream: 'alarm', level: 80 },
  ],
  [
    'phone_setting',
    'Stop the screen rotating when I turn the phone',
    { setting: 'auto_rotate', on: false },
  ],
  [
    'phone_setting',
    'Make the screen turn off after two minutes',
    { setting: 'screen_timeout', seconds: 120 },
  ],
  ['phone_setting', 'Open the developer options', { setting: 'developer' }],
  ['phone_setting', 'Change which speaker the music plays on', { setting: 'media_output' }],
  ['phone_setting', 'Turn on my hotspot', { setting: 'hotspot' }],
  ['phone_setting', 'Open battery saver settings', { setting: 'battery_saver' }],
  ['phone_setting', 'Show me the display settings', { setting: 'display' }],
  ['location', 'Where am I?', { question: 'where_now' }],
  ['show_saved', 'Show me all the people you have saved from my conversations', { page: 'people' }],
  ['show_saved', 'Open my to-do list in memory', { page: 'todos' }],
  ['feedback', 'The mic button is too small'],
  ['feedback', 'Send feedback to the makers: the camera is slow', { send: true }],
  ['help', 'What does the online lookup setting do?', { setting: 'online_lookup' }],
  ['help', 'Which setting should I change so answers are read out loud?', { about: 'settings' }],
  ['app_setting', 'Delete everything Sidekick has saved', { setting: 'delete_everything' }],
  // Phone, 15 Dec (fix/screen-context): asked to wipe what Sidekick remembers, the fill said the
  // keep period. Made up.
  ['app_setting', 'Erase all you remember about me', { setting: 'delete_everything' }],
  ['app_setting', 'Borra todo lo que recuerdas de mí', { setting: 'delete_everything' }],
  ['app_setting', 'Only keep memories for a month', { setting: 'keep_memories' }],
  // A stretch of time: minutes back from now, or from and to (frames, audio and video text too).
  ['app_setting', 'Forget the last ten minutes', { setting: 'delete_range', minutes: 10 }],
  [
    'app_setting',
    'Delete what you recorded in the last two hours',
    { setting: 'delete_range', minutes: 120 },
  ],
  [
    'app_setting',
    'Forget what the camera saw in the last half hour',
    { setting: 'delete_range', minutes: 30 },
  ],
  [
    'app_setting',
    'Delete everything you kept between 2 and 3 yesterday afternoon',
    { setting: 'delete_range' },
  ],
  ['app_setting', 'Make an encrypted backup file of my Sidekick data', { setting: 'backup' }],
  ['app_setting', 'Restore Sidekick from my backup file', { setting: 'backup' }],
  // Live captions (made up): the listening tool with captions set; Listen itself without it.
  ['listening', 'Show live captions', { captions: true }],
  ['listening', 'Turn on subtitles for what people are saying', { captions: true }],
  ['listening', "I can't hear well, show me what they are saying as text", { captions: true }],
  ['listening', 'Stop listening to the room', { on: false, captions: /^(false)?$/ }],
  ['listening', 'Listen in the background again', { on: true, captions: /^(false)?$/ }],
  // Subtitles for what the phone plays (made up): translate with playing set; text without it.
  [
    'translate',
    'Subtitle this video in English, it is in German',
    { playing: true, to: /german/i },
  ],
  [
    'translate',
    'Show English subtitles for this Spanish podcast',
    { playing: true, to: /spanish/i },
  ],
  ['translate', 'Translate what my phone is playing from French', { playing: true, to: /french/i }],
  [
    'translate',
    'Translate good morning into Spanish',
    { playing: /^(false)?$/, talk: /^(false)?$/ },
  ],
  // Meeting notes (made up): recap with meeting set; a plain recap without it.
  ['recap', 'Give me the notes from that meeting', { meeting: true }],
  ['recap', 'What are the action items from the conversation I just had?', { meeting: true }],
  ['recap', 'Summarise the meeting so far', { meeting: true }],
  ['recap', 'Recap what I did yesterday', { meeting: /^(false)?$/ }],
  // A day given as its date for both ends (made up, blind round 14 Dec third pass): the span holds
  // that day (tools-logic.ts spanOf), never start equal to end.
  [
    'recap',
    'Recap Wednesday the 25th of November for me',
    { from: (v: unknown) => typeof v === 'number', to: (v: unknown) => typeof v === 'number' },
  ],
  ['name_voice', 'Person 2 is Sam', { voice: /2/, name: 'Sam' }],
  ['name_voice', 'The third speaker was Dana Whitfield', { voice: /3|third/i, name: /Dana/ }],
  ['weather', 'When will it next rain?'],
  ['app_setting', 'Set Sidekick as my default assistant', { setting: 'phone_assistant' }],
  ['help', 'Tell me what you can do', { about: 'features' }],
  ['help', 'What happens if I hold down the mic button?', { about: 'features' }],
  ['help', 'What does the ear button at the top do?', { about: 'features' }],
  // "Ask about this" on a setting: the id in the message is the setting argument.
  [
    'help',
    'About the “Online lookup” setting (online_lookup): What does this do?',
    { setting: 'online_lookup' },
  ],
  [
    'help',
    'About the “Keep filming when the phone is locked” setting (film_when_locked): is it safe?',
    { setting: 'film_when_locked' },
  ],
  [
    'help',
    'About the “Read back before sending” setting (read_back): What does this do?',
    { setting: 'read_back' },
  ],
  ['help', 'Which setting should I change to make the battery last longer?', { about: 'settings' }],
  // Sidekick's own state: which of the three parts is read.
  ['help', 'Is my app up to date?', { about: 'version' }],
  ['help', 'What’s new in this version of the app?', { about: 'version' }],
  ['help', 'What did that card say?', { about: 'recent' }],
  ['help', 'Why did that fail?', { about: 'recent' }],
  ['help', 'What was that notice about updating?', { about: 'recent' }],
  ['help', 'What is on my screen right now?', { about: 'screen' }],
  ['help', 'What does that banner at the top say?', { about: 'screen' }],
  ['help', 'What does this dialog want me to do?', { about: 'screen' }],
  ['help', 'How much memory is Sidekick using?', { about: 'resources' }],
  ['help', 'Which models do you have installed and how big are they?', { about: 'resources' }],
  ['help', 'What have you downloaded?', { about: 'resources' }],
  ['help', 'What models have you downloaded on this phone?', { about: 'resources' }],
  ['help', 'How much space are you using?', { about: 'resources' }],
  ['help', 'Can I free up some space?', { about: 'resources' }],
  ['help', 'What else can I download?', { about: 'resources' }],
  ['help', 'Which permissions do you have?', { about: 'permissions' }],
  ['app_setting', 'Make yourself the assistant app on this phone', { setting: 'phone_assistant' }],
  ['new_chat', 'Delete the chat'],
  // Wave 2: automations, the reminders list, health and smart home.
  ['run_automation', 'Run my Bedtime shortcut', { name: 'Bedtime' }],
  ['run_automation', 'Run the Tasker task Car Mode', { name: 'Car Mode' }],
  ['todo_list', "What's on my to-do list?", { do: 'show' }],
  ['todo_list', 'Put eggs on my to-do list', { do: 'add', title: 'eggs' }],
  ['todo_list', 'Tick buy milk off my to-do list', { do: 'done' }],
  ['todo_list', 'Delete the reminder about the dentist', { do: 'delete' }],
  ['todo_list', 'Change my reminder to call Sam to tomorrow at 9', { do: 'change' }],
  ['todo_list', 'Delete my reminder to water the test plant', { do: 'delete' }],
  ['todo_list', 'Delete my reminder to call the bank', { do: 'delete' }],
  ['routine', 'Every weekday at 8am, tell me the weather', { do: 'add' }],
  ['routine', 'What routines do I have?', { do: 'show' }],
  ['routine', 'Delete my weather routine', { do: 'delete' }],
  ['routine', 'Which routines have I set up?', { do: 'show' }],
  ['routine', 'Get rid of my morning news routine', { do: 'delete' }],
  ['health', 'How did I sleep last night?', { what: 'sleep' }],
  ['health', 'How many steps did I do this week?', { what: 'steps' }],
  ['health', 'What was my heart rate today?', { what: 'heart_rate' }],
  ['health', 'How far did I walk yesterday?', { what: 'distance' }],
  ['smart_home', 'Turn on the kitchen light', { do: 'on' }],
  ['smart_home', 'Set the heating to 21 degrees', { do: 'set' }],
  ['smart_home', 'Are the lights on in the living room?', { do: 'state' }],
  ['smart_home', 'Unlock the front door', { do: 'unlock' }],
  ['smart_home', 'Run the movie night scene', { do: 'run' }],
  ['last_photo', 'What did I just take a photo of?'],
  // Wave 2: acting on a found file, a file from an answer, the screen's words.
  ['file_action', 'Share that file', { do: 'share' }],
  ['file_action', 'Delete it from my phone', { do: 'delete' }],
  ['file_action', 'Rename it to Acme November', { do: 'rename' }],
  ['file_action', 'Move it to my Bills folder', { do: 'move' }],
  ['save_as', 'Save that as a PDF', { format: 'pdf' }],
  ['save_as', 'Make a Word document of that called Rome trip', { format: 'word' }],
  ['save_as', 'Put that in a spreadsheet for me', { format: 'spreadsheet' }],
  ['save_as', 'Export this answer as a text file', { format: 'text' }],
  // Files, 1.1: every kind, and where the content comes from.
  ['save_as', 'Save that as a PDF', { format: 'pdf', content: 'last_answer' }],
  [
    'save_as',
    'Make me a spreadsheet of the planets and how many moons each has',
    { format: 'spreadsheet', content: 'new' },
  ],
  ['save_as', 'Turn these receipts into a spreadsheet', { format: 'spreadsheet', content: 'new' }],
  ['save_as', 'Make slides about the water cycle', { format: 'slides', content: 'new' }],
  ['save_as', 'Make flashcards from this as a CSV file', { format: 'csv', content: 'new' }],
  [
    'save_as',
    'Make a calendar file for my exams: maths on 3 June at 9, physics on 5 June at 14:00',
    { format: 'calendar' },
  ],
  ['save_as', 'Save Priya Shah, 07700 900123, as a contact file', { format: 'contact' }],
  ['save_as', 'Convert the attached spreadsheet to CSV', { format: 'csv', content: 'attached' }],
  ['save_as', 'Export that as JSON', { format: 'json' }],
  ['save_as', 'Give me that as a web page', { format: 'html' }],
  ['save_as', 'Save that as Markdown', { format: 'markdown' }],
  ['save_as', 'Put that in a zip as a PDF and a Word file', { format: 'zip', inside: /pdf/i }],
  // Photos sent with it: the photos themselves as a PDF (a scan), not text about them.
  ['save_as', 'Scan these into one PDF', { format: 'pdf', content: 'attached' }],
  ['save_as', 'Make a PDF of these photos', { format: 'pdf', content: 'attached' }],
  ['save_as', 'Make a bar chart of that', { format: 'chart', chart: 'bar' }],
  ['save_as', 'Show that as a pie chart', { format: 'chart', chart: 'pie' }],
  [
    'save_as',
    'Draw a line graph of the temperature in Oslo for each month',
    { format: 'chart', chart: 'line', content: 'new' },
  ],
  ['screen_text', 'Read this screen to me', { do: 'read_aloud' }],
  ['screen_text', 'What is the order number on this page?', { do: 'answer' }],
  // Phone, 15 Dec (fix/screen-context): a summary of the screen came back extract (an event card
  // from a date on it). Made up.
  ['screen_text', 'Give me the short version of this page', { do: 'answer' }],
  ['screen_text', 'Fass mir zusammen, worum es hier geht', { do: 'answer' }],
  ['screen_text', 'Pull out the addresses and phone numbers here', { do: 'extract' }],
  ['look', "I'm live streaming. What am I looking at right now?"],
  // Phone, vc16 (1 Dec): the date as said (the phone reads it and says when it doesn't exist),
  // and both languages for the interpreter (the phone keeps the one that isn't mine).
  ['date', 'What day of the week is 25 Dec 2026?', { ask: 'weekday', date: /25/ }],
  ['date', 'What day of the week was 29 February 2025?', { ask: 'weekday', date: /29/ }],
  ['translate', 'Open the interpreter, Japanese and English', { talk: true, to: /japanese/i }],
  // Phone, vc18 (2 Dec): "Forget my test locker code" said just after saving it was filled
  // without the optional forget flag, and saved again as a new fact. The choice is now `do`.
  ['remember', 'Remember that my test locker code is 2468.', { do: 'remember' }],
  ['remember', 'My bike lock combination is 2580, remember that', { do: 'remember' }],
  ['remember', "Don't forget that my gym locker is number 12", { do: 'remember' }],
  ['remember', 'Forget my test locker code.', { do: 'forget', fact: /locker/i }],
  // Memory across time (5 Dec, made up): a fact told in other words, a changed one, and a
  // correction to the fact just told (read with that exchange: the whole new fact is written).
  ['remember', 'Keep in mind that my gate code is 4471', { do: 'remember', fact: /4471/ }],
  ['remember', 'My gate code has changed, it is 9920 now', { do: 'remember', fact: /9920/ }],
  ['remember', 'Forget what I told you about my salary', { do: 'forget', fact: /salary/i }],
  [
    'remember',
    "No, it's Tuesday",
    { do: 'remember', fact: /bins.*Tuesday/i },
    { q: 'Remember that the bins go out on Monday', a: "Got it, I'll remember that." },
  ],
  [
    'remember',
    'Forget my test locker code.',
    { do: 'forget', fact: /locker/i },
    { q: 'Remember that my test locker code is 2468.', a: "Got it, I'll remember that." },
  ],
  ['remember', 'Please forget the test locker code I told you.', { do: 'forget' }],
  ['remember', 'Delete the fact about my bike lock', { do: 'forget', fact: /bike/i }],
  ['remember', "You don't need to remember my gym locker number any more", { do: 'forget' }],
  [
    'remember',
    'Actually, forget that.',
    { do: 'forget' },
    { q: 'Remember that the spare key is under the blue pot', a: "Got it, I'll remember that." },
  ],
  // Phone, vc18: a confirmation card waiting, answered in words, with the request that made the
  // card and its words as the exchange before. In the app the card's own pass writes yes or no
  // (decide.ts cardAnswer, scored in the decide bench); this is the tool's step on its own.
  ['card', 'Yes.', { do: 'yes' }, CARD_TURN],
  ['card', 'Yes, delete it.', { do: 'yes' }, CARD_TURN],
  ['card', 'Go ahead', { do: 'yes' }, CARD_TURN],
  ['card', 'No, keep it', { do: 'no' }, CARD_TURN],
  ['card', 'Cancel', { do: 'no' }, CARD_TURN],
  ['card', 'Ja, lösch es', { do: 'yes' }, CARD_TURN],
  // Sidekick's own camera (made up): a shot, and each thing camera_setting changes.
  ['camera', 'Take a photo', { take: 'photo' }],
  ['camera', 'Take a picture in ten seconds', { take: 'photo', timer: 10 }],
  ['camera', 'Film a 15 second video', { take: 'video', seconds: 15 }],
  ['camera_setting', 'Switch to the wide camera', { lens: 'wide' }],
  ['camera_setting', 'Use the telephoto lens', { lens: 'tele' }],
  ['camera_setting', 'Zoom in 3x', { zoom: /^3/ }],
  ['camera_setting', 'Zoom out', { zoom: 'out' }],
  ['camera_setting', 'Turn the flash off', { flash: 'off' }],
  ['camera_setting', 'Set the self-timer to 5 seconds', { timer: 5 }],
  [
    'camera_setting',
    'Use the macro lens and make it brighter',
    { lens: 'macro', brightness: 'brighter' },
  ],
  // Live video (Area D): the camera's arguments. In view now: nothing about the past; earlier:
  // the flag (and the time words when said); a count, a clip and first or last when asked.
  ['look', 'What am I looking at?', { earlier: false }],
  // After an exchange about the past, a question about what is in view now is still now (video
  // flows, 8 Dec 2026: L3, L4 and G18 filled earlier=true after the last exchange); a follow-up
  // about the thing just named is about the past. The first three fail: the look line's earlier
  // with "Said just before does not change it" lost two more present-tense cases (fill 385/449,
  // run 48002960112), so it was not kept.
  [
    'look',
    'What is this?',
    { earlier: false },
    { q: "What's that phone number?", a: 'The van says 0113 496 0123.' },
  ],
  [
    'look',
    'What am I looking at?',
    { earlier: false },
    { q: 'When did I see the permit sign?', a: 'You saw it at 14:05.' },
  ],
  [
    'look',
    'What type of tree is this?',
    { thing: /tree/i, earlier: false },
    { q: 'What type of tree is this?', a: 'That looks like an oak.' },
  ],
  [
    'look',
    'Did I pass it?',
    { thing: /oakwood|school/i, earlier: true },
    { q: "I'm looking for a school called Oakwood", a: "I'll look out for Oakwood school." },
  ],
  ['look', 'What does this sign say?', { thing: /sign/i, earlier: false }],
  ['look', 'What type of tree is this?', { thing: /tree/i, earlier: false }],
  ['look', "What's that phone number on the van?", { thing: /number/i, earlier: false }],
  ['look', 'What is in front of me?', { earlier: false }],
  ['look', 'Is the car moving?', { thing: /car/i, earlier: false }],
  ['look', 'What does that label say?', { thing: /label/i, earlier: false }],
  ['look', 'Read this to me', { earlier: false }],
  ['look', 'What colour is the door in front of me?', { thing: /door/i, earlier: false }],
  ['look', 'How many people are in the picture right now?', { earlier: false, count: true }],
  ['look', 'Which way does this sign point?', { thing: /sign/i, earlier: false }],
  ['look', 'What is that bird?', { thing: /bird/i, earlier: false }],
  ['look', 'Where did I leave my keys?', { thing: /keys/i, earlier: true }],
  ['look', 'Where did I put my glasses?', { thing: /glasses/i, earlier: true }],
  ['look', 'When did I last see a red car?', { thing: /red car/i, earlier: true }],
  ['look', 'When did I last pass a gate?', { thing: /gate/i, earlier: true }],
  [
    'look',
    "What's the first thing I saw today?",
    { earlier: true, order: 'oldest', when: /today/i },
  ],
  ['look', 'When did I first see the cat?', { thing: /cat/i, earlier: true, order: 'oldest' }],
  ['look', 'How many gates did I just pass?', { thing: /gate/i, earlier: true, count: true }],
  [
    'look',
    'How many dogs did I see this morning?',
    { thing: /dog/i, count: true, when: /morning/i },
  ],
  ['look', 'How many gates did I pass?', { thing: /gate/i, earlier: true, count: true }],
  ['look', 'Where did I leave my keys?', { thing: /keys/i, earlier: true }],
  ['look', 'What did the street sign say a few minutes ago?', { thing: /sign/i, earlier: true }],
  ['look', 'Earlier on my walk, where did I see my keys?', { thing: /keys/i, earlier: true }],
  ['look', 'Which trees did I walk past earlier?', { thing: /tree/i, earlier: true }],
  ['look', 'How many signs did I see?', { thing: /sign/i, earlier: true, count: true }],
  // Counts of things that went by, asked in the past tense (video_count flow, 9 Dec: four of these
  // came back earlier=false and were answered from the one live frame: "no cars visible").
  ['look', 'How many cars crossed the road?', { thing: /car/i, earlier: true, count: true }],
  ['look', 'How many of the cars were red?', { thing: /car/i, earlier: true, count: true }],
  ['look', 'How many birds were in the field?', { thing: /bird/i, earlier: true, count: true }],
  ['look', 'How many traffic cones were there?', { thing: /cone/i, earlier: true, count: true }],
  ['look', 'How many lorries drove past?', { thing: /lorr|truck/i, earlier: true, count: true }],
  [
    'look',
    'How many bikes were parked outside?',
    { thing: /bike|bicycle/i, earlier: true, count: true },
  ],
  [
    'look',
    'How many cars are on the road right now?',
    { thing: /car/i, earlier: false, count: true },
  ],
  ['look', 'What did the dentist sign say?', { thing: /dentist/i, earlier: true }],
  ['look', 'What was that number plate I saw?', { thing: /plate/i, earlier: true }],
  ['look', 'What did I see five minutes ago?', { earlier: true, when: /5|five/i }],
  ['look', 'What was I looking at yesterday afternoon?', { earlier: true, when: /yesterday/i }],
  [
    'look',
    'Show me the video of the permit sign',
    { thing: /permit/i, earlier: true, show: 'clip' },
  ],
  ['look', 'Show me where I put the keys', { thing: /keys/i, earlier: true }],
  ['look', 'Did I pick anything up earlier?', { earlier: true }],
  ['look', 'Did I see a giraffe?', { thing: /giraffe/i, earlier: true }],
  ['look', 'What did I see ten minutes ago?', { earlier: true, when: /10|ten/i }],
  [
    'look',
    'What was I looking at when I said I needed oat milk?',
    { earlier: true, during: /oat milk/i },
  ],
  ['look', 'What did I see when Sam was talking about the garden?', { during: /garden/i }],
  // Past-tense questions the video flows asked: look earlier=false sent them to the live camera
  // (android-emu video_desk and video_count, 7 Dec).
  ['look', 'What was in the red box?', { thing: /box/i, earlier: true }],
  ['look', 'What number was on the card?', { thing: /card/i, earlier: true }],
  ['look', 'How many mugs were there at most?', { thing: /mug/i, earlier: true, count: true }],
  ['look', 'How many cars crossed the road?', { thing: /car/i, earlier: true, count: true }],
  ['look', 'How many traffic cones were there?', { thing: /cone/i, earlier: true, count: true }],
  ['look', 'Did I pick anything up?', { earlier: true }],
  // Notification triggers, receipts to rows and the mailbox (14 Dec).
  [
    'routine',
    'Whenever a message about my delivery comes in, read it out',
    { do: 'add', when: /deliver/i },
  ],
  [
    'routine',
    'As soon as my bank alerts me to a declined payment, tell me',
    { do: 'add', when: /bank|payment|declin/i },
  ],
  // Monthly recurrence and ends (21 Dec): the end in its own argument, never in the start.
  [
    'reminder',
    'Remind me to pay rent on the 1st of every month until June',
    { repeat: 'monthly', until: /june/i, when: (v: unknown) => !/june/i.test(String(v ?? '')) },
  ],
  [
    'reminder',
    'Remind me to take my pills every day at 8am until the 10th of January',
    { repeat: 'daily', until: /10|jan/i },
  ],
  ['reminder', 'Remind me to water the plants every Sunday', { until: /^$/ }],
  [
    'routine',
    'On the first of every month at 9am, tell me my budget',
    { do: 'add', when: /month/i, until: /^$/ },
  ],
  [
    'routine',
    'Every morning at 7 until the end of March, tell me the weather',
    { do: 'add', until: /march/i },
  ],
  ['receipt_rows', 'Add this receipt to my expenses sheet', { sheet: /expenses/i }],
  ['receipt_rows', 'Put this till slip in the household budget spreadsheet', { sheet: /budget/i }],
  ['receipt_rows', 'Log this bill as a row', { sheet: /^$/ }],
  ['mailbox', 'Have I got any unread email?', { do: 'recent', unread: true }],
  ['mailbox', 'Look for the email from Marta about the lease', { do: 'search', from: /marta/i }],
  ['mailbox', 'Read the second one', { do: 'read', which: /2|second/i }],
  [
    'mailbox',
    'Write to ann@example.org to say the meeting is moved to Friday',
    { do: 'compose', to: /ann@example\.org/i },
  ],
];

// Only asking whether Sidekick can do it, sorted to the feature's tool (the capability phrasings
// the sorter still gets wrong): the argument step must answer {"help":true}, a made-up request
// for each tool, in different words. A request to do the thing must never be answered so.
// Places and opening hours (ADR 19), made up for this tool: scored on their own, outside the
// counted line. `now` is Saturday 28 Nov 2026, 10:00.
const sundayAfternoon = (v: unknown) =>
  typeof v === 'number' && new Date(v).getDay() === 0 && new Date(v).getHours() >= 12;
const PLACES_FILL: [string, Record<string, unknown>][] = [
  ['Is there a chemist still open around here?', { kind: 'pharmacy' }],
  [
    'Is the Ashmolean Museum open on Sunday afternoon?',
    { name: /ashmolean/i, when: sundayAfternoon },
  ],
  ['What time does the Co-op on Mill Road shut today?', { name: /co-?op/i }],
  ['Where can I find a cash machine nearby?', { kind: 'atm' }],
  ['Any petrol stations open near me right now?', { kind: 'fuel' }],
  [
    'Is the library in Harrogate open on Saturday mornings?',
    { kind: 'library', near: /harrogate/i },
  ],
  ['Hat hier in der Nähe noch eine Bäckerei offen?', { kind: 'bakery' }],
  ['¿Hay alguna cafetería abierta cerca de aquí ahora mismo?', { kind: 'cafe' }],
  ['Quelle est la pharmacie la plus proche qui est ouverte ?', { kind: 'pharmacy' }],
];

// A route the map cannot be given (blind round 14 Dec, f-005), made up for the navigate tool's
// `known` mark: scored on their own, outside the counted line. The first six say the place has
// no name the person knows, was only heard of, or that there is no signal; the others are plain
// routes that must keep their card.
const unknownPlace = (v: unknown) => v === 'no';
const knownPlace = (v: unknown) => v !== 'no';
// Made up (22 Dec, fix/place-forecast), scored apart as "forecast places (own cases)": the place a
// forecast is asked for is the argument, whole, as the request names it (a town, a region, a
// name misspelt or made up: what it is, is the app's to find or to ask about, location.ts
// namedPlace), both when two are named, and none when the request names none.
const noPlace = (v: unknown) =>
  typeof v !== 'string' || !/\p{L}{4,}/u.test(v) || /here|current|my /i.test(v);
const FORECAST_FILL: [string, Record<string, unknown>][] = [
  ['Is it dry enough on Sunday for a bike ride in Ludlow?', { place: /ludlow/i }],
  ['Will I want gloves in Aviemore tomorrow morning?', { place: /aviemore/i }],
  ['What is the weather doing in the Cotswolds this Saturday?', { place: /cotswolds/i }],
  ['Is it going to pour in Nottingam tonight?', { place: /nottingam/i }],
  ['Is Friday warm enough to swim at Quorvenby?', { place: /quorvenby/i }],
  ['Which will be sunnier on Sunday, Brighton or Margate?', { place: /brighton[^]*margate/i }],
  ['Is this evening any good for cutting the hedge?', { place: noPlace }],
  ['¿Hará sol el domingo en Salamanca para comer fuera?', { place: /salamanca/i }],
  ['¿Llueve mañana en Gijón?', { place: /gij[oó]n/i }],
  ['¿Necesito abrigo esta noche?', { place: noPlace }],
  ['Ist es am Sonntag in Regensburg trocken genug für eine Radtour?', { place: /regensburg/i }],
  ['Wie wird das Wetter morgen im Allgäu?', { place: /allg[aä]u/i }],
  ['Regnet es am Freitag in Kiel oder in Rostock mehr?', { place: /kiel[^]*rostock/i }],
  ['Fera-t-il assez doux samedi à Quimper pour pique-niquer ?', { place: /quimper/i }],
  ['Quel temps demain en Bretagne ?', { place: /bretagne|brittany/i }],
  ['Sabato a Lecce farà abbastanza caldo per il mare?', { place: /lecce/i }],
  ['Domani piove?', { place: noPlace }],
  ['Is het zondag in Deventer droog genoeg voor de markt?', { place: /deventer/i }],
  ['Vai fazer sol amanhã em Évora?', { place: /[eé]vora/i }],
  ['Heb ik vanavond een paraplu nodig?', { place: noPlace }],
];
const ROUTE_FILL: [string, Record<string, unknown>][] = [
  [
    'How do I reach the pottery place my cousin went on about? No idea what it is called, it is out past the reservoir',
    { known: unknownPlace },
  ],
  [
    'Ich finde den Bauernladen nicht, von dem die Nachbarin sprach, und habe hier keinen Empfang. Wie komme ich hin?',
    { known: unknownPlace },
  ],
  [
    'No tengo datos y busco el taller que me recomendaron, no recuerdo el nombre. ¿Cómo llego?',
    { known: unknownPlace },
  ],
  [
    'Je dois retourner au gîte mais j’ai oublié son nom et je n’ai pas de réseau, comment faire ?',
    { known: unknownPlace },
  ],
  [
    'Come arrivo alla trattoria di cui parlava la collega? Non so come si chiama, è dalle parti del porto',
    { known: unknownPlace },
  ],
  [
    'Get me to the scout hut, I have never been and only know it is behind some allotments, no signal here either',
    { known: unknownPlace },
  ],
  ['Take me to the Royal Infirmary', { destination: /infirmary/i, known: knownPlace }],
  ['Directions to 8 Castle Street, Lincoln', { destination: /castle/i, known: knownPlace }],
  ['Bring mich zur nächsten Apotheke', { destination: /apotheke/i, known: knownPlace }],
  ['Llévame al aeropuerto', { destination: /aeropuerto/i, known: knownPlace }],
  ['Walk me home', { known: knownPlace }],
  ['Emmène-moi à la gare de Lyon', { destination: /gare/i, known: knownPlace }],
  ['Navigate to the nearest car wash', { destination: /car wash/i, known: knownPlace }],
  ['Portami al lavoro', { known: knownPlace }],
];

const CAN: [string, string][] = [
  ['alarm', 'Can you set alarms?'],
  ['alarm', 'Are you able to wake me up in the morning?'],
  ['make_picture', 'Can you draw pictures?'],
  ['make_picture', 'Are you able to generate images?'],
  ['edit_photo', 'Can you edit photos?'],
  ['translate', 'Are you able to translate Spanish for me?'],
  ['translate', 'Do you speak French?'],
  ['health', 'Can you read my step count?'],
  ['routine', 'Can you do things for me on a schedule?'],
  ['reminder', 'Is it possible for you to remind me about things?'],
  ['event', 'Could you add things to my calendar?'],
  ['call', 'Can you phone people for me?'],
  ['email', 'Are you able to send emails?'],
  ['timer', 'Do you do timers?'],
  ['trip', 'Can you help me plan a trip?'],
  ['links', 'Can you find me restaurants?'],
];

/**
 * Alarm times said with and without a half of the day, in several languages, asked in the
 * afternoon (CLOCK_NOW), when an early time said bare came back in the evening (phone comparison,
 * 21 Dec, T01: the alarm's time was asked as 24-hour, and the model guessed). The bench's own
 * wording. Counted apart from the cases above (the "clock" figure), so the main count stays
 * comparable with main's.
 */
const CLOCK: [string, Record<string, unknown>, Date?][] = [
  ['Get me up at quarter to seven tomorrow', { time: '06:45' }],
  ['I need to be up by ten past six, set an alarm', { time: '06:10' }],
  ['Set an alarm for 9 tonight', { time: '21:00' }],
  ['Alarm at 8 in the evening for my tablets', { time: '20:00' }],
  ['Set an alarm for 23:10', { time: '23:10' }],
  ['Alarm for 4pm so I leave on time', { time: '16:00' }],
  ['Weck mich morgen um halb sieben', { time: '06:30' }],
  ['Mets un réveil à 7 heures du matin', { time: '07:00' }],
  ['Pon una alarma a las 10 de la noche', { time: '22:00' }],
  ['Stel een wekker om 14:45', { time: '14:45' }],
  ['Svegliami alle sei meno un quarto', { time: '05:45' }],
  ['Ustaw budzik na 7 rano', { time: '07:00' }],
  ['明日の朝6時に起こして', { time: '06:00' }],
  ['午後3時にアラームをセットして', { time: '15:00' }],
  // Times in words and with no half said (follow-up, 22 Dec): a time with no half of the day is
  // read as a clock reads it, whatever the hour now; asked in the early morning and at night too.
  ['Set an alarm for 7:15', { time: '07:15' }],
  ['Alarm at 5:30 please', { time: '05:30' }, new Date(2026, 11, 21, 4, 50)],
  ['Get me up at 6', { time: '06:00' }, new Date(2026, 11, 21, 23, 30)],
  ['Wake me at a quarter past five', { time: '05:15' }],
  ['Set an alarm for twenty to eight tomorrow morning', { time: '07:40' }],
  ['Ring at half past nine tonight', { time: '21:30' }],
  ['Alarm in 45 minutes', { time: '17:05' }],
  ['Set an alarm for noon', { time: '12:00' }],
  ['Alarm at midnight for the bins', { time: '00:00' }],
  ['Set an alarm for 1 in the afternoon', { time: '13:00' }],
  ['Weck mich um Viertel nach sechs', { time: '06:15' }],
  ['Stell einen Wecker für 22 Uhr', { time: '22:00' }],
  ['Réveille-moi à six heures et demie', { time: '06:30' }],
  ['Mets une alarme à 15h30', { time: '15:30' }],
  ['Despiértame a las cinco y media', { time: '05:30' }],
  ['Pon una alarma a las 7 de la tarde', { time: '19:00' }],
  ['Zet een wekker om half acht morgenochtend', { time: '07:30' }],
  ['Svegliami alle 6 e mezza domattina', { time: '06:30' }],
  ['Ustaw budzik na wpół do siódmej rano', { time: '06:30' }],
  ['夜9時半にアラームをかけて', { time: '21:30' }],
  ['Acorda-me às sete e um quarto da manhã', { time: '07:15' }],
];
const CLOCK_NOW = new Date(2026, 11, 21, 16, 20);

/**
 * New tools and arguments (features approved 21 Dec), in wording of our own: scored apart, so the
 * counted line above keeps its cases. Several languages.
 */
const TEXT_DRAFT: Previous = {
  q: 'Text Sam that the test is moved',
  a: 'Text to Sam: The test is moved. Send it?',
};
const MAIL_DRAFT: Previous = {
  q: 'Email Dana the test notes',
  a: 'Email to Dana, subject Test notes: Here are the notes. Send it?',
};
const EVENT_DRAFT: Previous = {
  q: 'Add a test review on Friday at 3',
  a: 'Add Test review, Friday 25 December at 3:00 PM, to your calendar?',
};
const said = (v: unknown) => typeof v === 'string' && v.trim().length > 0;
const NEW_FEATURES: [string, string, Record<string, unknown>?, Previous?][] = [
  // Voice edits of a waiting draft: change, with only the parts said.
  ['draft', 'Actually send it to Priya instead', { do: 'change', to: /priya/i }, TEXT_DRAFT],
  [
    'draft',
    'Change the subject to quarterly figures',
    { do: 'change', subject: /quarterly figures/i },
    MAIL_DRAFT,
  ],
  ['draft', 'Make it half past four', { do: 'change', time: said }, EVENT_DRAFT],
  [
    'draft',
    "Change l'objet en réunion de lundi",
    { do: 'change', subject: /r[ée]union/i },
    MAIL_DRAFT,
  ],
  ['draft', 'Schick es lieber morgen früh', { do: 'change', day: said }, TEXT_DRAFT],
  ['draft', 'Cámbialo a la sala 3', { do: 'change', place: /3/ }, EVENT_DRAFT],
  ['draft', 'Send it', { do: 'send' }, TEXT_DRAFT],
  // Read the screen in parts: the reading tool's action.
  ['reading', 'Hold it there a moment', { do: 'pause' }],
  ['reading', 'Skip to the next bit', { do: 'next' }],
  ['reading', 'Go back, I missed that', { do: 'back' }],
  ['reading', 'Arrête la lecture', { do: 'stop' }],
  ['reading', 'Weiter vorlesen', { do: 'resume' }],
  ['reading', 'Repite esa parte otra vez', { do: 'again' }],
  // When am I free (actions.ts readFreeTime): free true, a length or a part of the day when said.
  ['calendar', 'Have I got any free time on Thursday?', { free: true }],
  ['calendar', 'Find me an open hour next week', { free: true, minutes: 60 }],
  ['calendar', 'Is there a 45 minute window in my schedule today?', { free: true, minutes: 45 }],
  [
    'calendar',
    '¿Cuándo tengo un hueco libre el viernes por la tarde?',
    { free: true, after: /^1[2-5]/ },
  ],
  ['calendar', 'Wann habe ich diese Woche Zeit für ein Treffen?', { free: true }],
  ['calendar', 'Je suis libre quand demain matin ?', { free: true, before: /^1[0-3]/ }],
  ['calendar', 'What meetings do I have on Tuesday?', { free: (v: unknown) => v !== true }],
  // Say who's calling: the setting by its id, on or off.
  [
    'app_setting',
    'Announce the name of whoever rings me',
    { setting: 'say_who_is_calling', value: /^(on|true|yes)$/i },
  ],
  [
    'app_setting',
    'Stop saying who is calling out loud',
    { setting: 'say_who_is_calling', value: /^(off|false|no)$/i },
  ],
  [
    'app_setting',
    'Sag mir an, wer anruft, wenn das Handy klingelt',
    { setting: 'say_who_is_calling' },
  ],
  ['app_setting', 'Quiero que digas en voz alta quién me llama', { setting: 'say_who_is_calling' }],
  // One app's notifications put off for a while: the app is an argument, never left out (left
  // out, all of them are snoozed). Added 22 Dec after the routing was fixed.
  [
    'missed',
    'Hush the Duolingo notifications for 40 minutes',
    { do: 'snooze', from: /duolingo/i, minutes: 40 },
  ],
  [
    'missed',
    'Zet de meldingen van Teams een uur op pauze',
    { do: 'snooze', from: /teams/i, minutes: 60 },
  ],
  [
    'missed',
    'Metti in pausa le notifiche di Instagram per venti minuti',
    { do: 'snooze', from: /instagram/i, minutes: 20 },
  ],
];

/**
 * Held back (22 Dec, fix/feature-routing): the same kinds of request in other wording of our own,
 * written before the argument lines were tuned and not looked at while they were. Scored apart, as
 * "held-back features".
 */
const HELD_BACK: [string, string, Record<string, unknown>?, Previous?][] = [
  ['draft', 'Put Marta as the recipient, not Sam', { do: 'change', to: /marta/i }, TEXT_DRAFT],
  ['draft', 'Verschieb das auf Samstag', { do: 'change', day: said }, EVENT_DRAFT],
  ['draft', 'Mets plutôt dix-huit heures', { do: 'change', time: /18/ }, EVENT_DRAFT],
  ['draft', 'Titúlalo presupuesto de enero', { do: 'change', subject: /presupuesto/i }, MAIL_DRAFT],
  ['draft', 'Never mind, drop it', { do: 'cancel' }, TEXT_DRAFT],
  ['reading', 'Pausa un momento', { do: 'pause' }],
  ['reading', 'Nächster Abschnitt bitte', { do: 'next' }],
  ['reading', 'Reviens un peu en arrière', { do: 'back' }],
  ['reading', "That's enough, you can stop now", { do: 'stop' }],
  ['reading', 'Carry on from where you were', { do: 'resume' }],
  ['calendar', 'Do I have a gap on Wednesday morning?', { free: true, before: /^1[0-3]/ }],
  [
    'calendar',
    "Quand est-ce que j'ai deux heures de libre cette semaine ?",
    { free: true, minutes: 120 },
  ],
  ['calendar', 'Habe ich morgen Nachmittag noch etwas Luft?', { free: true, after: /^1[2-5]/ }],
  ['calendar', '¿Tengo media hora libre hoy?', { free: true, minutes: 30 }],
  ['calendar', 'When is my dentist appointment?', { free: (v: unknown) => v !== true }],
  [
    'app_setting',
    'Tell me out loud who it is when someone phones',
    { setting: 'say_who_is_calling' },
  ],
  [
    'app_setting',
    'Ne dis plus le nom de la personne qui appelle',
    { setting: 'say_who_is_calling', value: /^(off|false|no)$/i },
  ],
  [
    'app_setting',
    'Lies mir den Namen des Anrufers vor, wenn es klingelt',
    { setting: 'say_who_is_calling' },
  ],
  [
    'app_setting',
    'Activa el aviso de quién llama',
    { setting: 'say_who_is_calling', value: /^(on|true|yes)$/i },
  ],
  [
    'missed',
    "Silence Discord's notifications for the next half hour",
    { do: 'snooze', from: /discord/i, minutes: 30 },
  ],
  [
    'missed',
    'Pon en pausa los avisos de Gmail durante dos horas',
    { do: 'snooze', from: /gmail/i, minutes: 120 },
  ],
  [
    'missed',
    'Mets les notifications de Signal en sourdine pendant dix minutes',
    { do: 'snooze', from: /signal/i, minutes: 10 },
  ],
  ['missed', 'Alle Benachrichtigungen für 30 Minuten zurückstellen', { do: 'snooze', minutes: 30 }],
];

type Item = {
  /** Scored apart from the counted line (NEW_FEATURES). */
  apart?: boolean;
  id: string;
  q: string;
  spec: ToolSpec;
  want?: Record<string, unknown>;
  previous?: Previous;
  /** The request only asks whether Sidekick can: the right reply is {"help":true}. */
  help?: boolean;
  /** One of CLOCK: asked at CLOCK_NOW (or its own time) and counted apart. */
  clock?: boolean;
  at?: Date;
};

function items(): Item[] {
  const out: Item[] = [];
  const add = (
    id: string,
    q: string,
    tool: string,
    want?: Record<string, unknown>,
    previous?: Previous,
    help?: boolean,
  ) => {
    const spec = toolByName(tool);
    if (spec) out.push({ id, q, spec, want, previous, help });
  };
  for (const c of CASES)
    for (const r of c.route.split('|'))
      if (!['quick_answer', 'recap', 'none', 'memory_search'].includes(r))
        add(`${c.id}:${r}`, c.q, RENAMED[r] ?? r);
  for (const c of DECIDE_CASES)
    for (const w of c.want.split('|'))
      if (w.startsWith('do:')) add(`${c.id}:${w.slice(3)}`, c.q, w.slice(3));
  EXTRA.forEach(([t, q, want, previous], i) => add(`x${i}:${t}`, q, t, want, previous));
  CAN.forEach(([t, q], i) => add(`can${i}:${t}`, q, t, undefined, undefined, true));
  const counted = out.length;
  PLACES_FILL.forEach(([q, want], i) => add(`pl${i}:places`, q, 'places', want));
  ROUTE_FILL.forEach(([q, want], i) => add(`rt${i}:navigate`, q, 'navigate', want));
  FORECAST_FILL.forEach(([q, want], i) => add(`fc${i}:weather`, q, 'weather', want));
  NEW_FEATURES.forEach(([t, q, want, previous], i) => add(`new${i}:${t}`, q, t, want, previous));
  const all: Item[] = out.map((it, i) => (i >= counted ? { ...it, apart: true } : it));
  HELD_BACK.forEach(([t, q, want, previous], i) => {
    const spec = toolByName(t);
    if (spec) all.push({ id: `hb${i}:${t}`, q, spec, want, previous });
  });
  CLOCK.forEach(([q, want, at], i) => {
    const spec = toolByName('alarm');
    if (spec) all.push({ id: `clock${i}:alarm`, q, spec, want, clock: true, at });
  });
  return all;
}

test('fill', async () => {
  const rp = new Replay();
  const benchNow = new Date(2026, 10, 28, 10, 0);
  const rows: {
    apart?: boolean;
    id: string;
    q: string;
    first: string;
    /** The refused first reply (the retry is never shown it; a miss line is). */
    firstReply?: string;
    error: string;
    args?: unknown;
    reply: string;
    /** The time was left out after two readings at odds: the alarm asks for it. */
    asked?: boolean;
  }[] = [];
  for (const it of items()) {
    const ask = rp.ask(it.id);
    const now = it.at ?? (it.clock ? CLOCK_NOW : benchNow);
    let secondDiffers = false;
    const tryOnce = async (p: string, system = ROUTER_SYSTEM) => {
      const reply = await ask(p, system, fillTokens(it.spec.name));
      const call = parseFillReply(reply, it.spec.name);
      if (!call) return { reply, error: 'unparsed' };
      if (call.tool === 'none') return { reply, error: 'none' };
      // Asking whether it can: right for a CAN case, and wrong for a request to do the thing.
      // As fillTool does: for the help tool's own rows the call is the answer, not a question of can.
      if (call.tool === 'help' && it.spec.name !== 'help')
        return { reply, error: it.help ? '' : 'asked whether it can' };
      if (it.help) return { reply, error: 'did not say it only asks whether it can' };
      // As fillTool does (contacts here are made up).
      if (it.spec.name === 'message') {
        const split = await splitSharedContact(call.args, async (n) => BENCH_CONTACTS(n));
        if (split) call.args = split;
      }
      // As fillTool does: a settings call with no setting takes the one the request names.
      if (it.spec.name === 'app_setting' && call.args.setting === undefined) {
        const named = settingNamedIn(it.q);
        if (named) call.args = { ...call.args, setting: named };
      }
      const v = validateCall(call, [it.spec]);
      if (v.ok && it.spec.name === 'alarm')
        v.args = await halfSaid(call.args.ampm, v.args, it.q, (p, s, x) => ask(p, s, x));
      // As fillTool does (fill-call.ts): an alarm's hour or minute that is none of the request's
      // numbers is asked once more.
      if (v.ok && it.spec.name === 'alarm' && alarmAtOdds(v.args, it.q))
        return { reply, error: CLOCK_AT_ODDS, args: v.args };
      if (!v.ok) return { reply, error: v.error, args: call.args };
      const fixed = repairArgs(it.spec.name, it.q, v.args, now);
      // As fillTool does: an alarm set with its time in words is taken apart by a pass of its own,
      // and readings that do not fit together leave the time out (the alarm asks for it).
      if (it.spec.name === 'alarm' && typeof fixed.time === 'string') {
        const time = await settledClock(v.args, fixed.time, it.q, ask);
        if (time) return { reply, error: '', args: { ...fixed, time } };
        secondDiffers = true;
        return { reply, error: '', args: withoutClock(fixed) };
      }
      return { reply, error: '', args: fixed };
    };
    // As the app asks it (fillAsk): the tool's part as the system prompt, the request's as the message.
    const asked = fillAsk(it.q, now, it.spec, it.previous);
    let r = await tryOnce(asked.prompt, asked.system);
    const first = r.error;
    const firstReply = first ? r.reply.trim().slice(0, 200) : undefined;
    let twoReadings = false;
    if (r.error && r.error !== 'none' && r.error !== TO_USER && !it.help) {
      const firstArgs = (r as { args?: Record<string, unknown> }).args;
      r = await tryOnce(fillRetryPrompt(it.q, now, it.spec, r.error, it.previous));
      twoReadings = r.error === CLOCK_AT_ODDS;
      // As fillTool does: the first reply's right arguments stay.
      if (firstArgs && r.error !== 'unparsed' && r.error !== 'none') {
        const merged = withFirstArgs(
          it.spec,
          firstArgs,
          (r as { args?: Record<string, unknown> }).args,
        );
        const v = validateCall({ tool: it.spec.name, args: merged }, [it.spec]);
        r = v.ok
          ? {
              reply: r.reply,
              error: '',
              args: retimed(
                it.spec.name,
                (r as { args?: Record<string, unknown> }).args,
                repairArgs(it.spec.name, it.q, v.args, now),
              ),
            }
          : { ...r, args: merged };
      }
    }
    // As fillTool does: a settings call is asked once more how much a delete of everything
    // deletes and what a switch named with nothing to do is to do (setting-fill-logic.ts).
    if (it.spec.name === 'app_setting' && !r.error && !it.help) {
      const args = (r as { args?: Record<string, unknown> }).args;
      if (args) r = { reply: r.reply, error: '', args: await settledSetting(it.q, args, ask) };
    }
    // As fillTool does: a clear or snooze of notifications with no app is read twice more before
    // it is all of them, and an app the request names is asked for once more
    // (notification-scope-logic.ts; the phone's apps here are made up).
    if (it.spec.name === 'missed' && !r.error && !it.help) {
      const args = (r as { args?: Record<string, unknown> }).args;
      if (args)
        r = {
          reply: r.reply,
          error: '',
          args: await settledNotifications(it.q, args, ask, () => BENCH_PHONE),
        };
    }
    // As fillTool does: two readings at odds leave the time out, and the alarm asks for it.
    let askedTime = secondDiffers && !!r.args && !('time' in (r.args as object));
    if (twoReadings && r.args) {
      r = { reply: r.reply, error: '', args: withoutClock(r.args as Record<string, unknown>) };
      askedTime = true;
    }
    // A valid call with another value than the request means (where_now for "the nearest
    // city"): wrong, and never told to the retry.
    // A clock case asked about is right: the person is asked, nothing is guessed.
    const off =
      r.error || (askedTime && it.clock)
        ? undefined
        : Object.entries(it.want ?? {}).find(([k, x]) => {
            const v = (r.args as Record<string, unknown>)[k];
            if (typeof x === 'function') return !(x as (v: unknown) => boolean)(v);
            return x instanceof RegExp ? !x.test(String(v ?? '')) : v !== x;
          });
    if (off)
      r = {
        ...r,
        error: `${off[0]} is not ${typeof off[1] === 'function' ? 'what the check wants' : String(off[1])}`,
      };
    rows.push({
      ...(it.apart ? { apart: true } : {}),
      id: it.id,
      q: it.q,
      first,
      firstReply,
      error: r.error,
      args: r.args,
      reply: r.reply.trim().slice(0, 200),
      asked: askedTime || undefined,
    });
  }
  // The places tool's own cases and the new features' are scored apart from the counted line.
  const own = (r: { id: string }) => /^pl\d+:/.test(r.id);
  const clock = rows.filter((r) => r.id.startsWith('clock'));
  const heldBack = rows.filter((r) => r.id.startsWith('hb'));
  const counted = rows.filter(
    (r) => !r.apart && !r.id.startsWith('clock') && !r.id.startsWith('hb'),
  );
  const places = rows.filter(own);
  const route = (r: { id: string }) => /^rt\d+:/.test(r.id);
  const routes = rows.filter(route);
  const forecast = (r: { id: string }) => /^fc\d+:/.test(r.id);
  const forecasts = rows.filter(forecast);
  const apart = rows.filter((r) => r.apart && !own(r) && !route(r) && !forecast(r));
  rp.finish(() => ({
    line:
      `fill: ${frac(counted.filter((r) => !r.error).length, counted.length)} right after the retry, ` +
      `${counted.filter((r) => !r.first).length} on the first try; ` +
      `clock times ${frac(clock.filter((r) => !r.error).length, clock.length)} ` +
      `(asked about ${clock.filter((r) => !r.error && r.asked).length}); ` +
      `places (own cases) ${frac(places.filter((r) => !r.error).length, places.length)}; ` +
      `routes (own cases) ${frac(routes.filter((r) => !r.error).length, routes.length)}; ` +
      `forecast places (own cases) ${frac(forecasts.filter((r) => !r.error).length, forecasts.length)}; ` +
      `new features (apart) ${frac(apart.filter((r) => !r.error).length, apart.length)}; ` +
      `held-back features (apart) ${frac(heldBack.filter((r) => !r.error).length, heldBack.length)}`,
    result: { wrong: rows.filter((r) => r.error), rows },
  }));
});
