/**
 * Budgets for every prompt that is always read by the model: each character of them delays
 * every answer on a phone (they are read before the first word comes out), so they may not grow
 * by accident. Each budget is a little above the prompt's size on the date given.
 *
 * Raising a budget is a decision, not a fix for a red test: run the cloud benches on the real
 * model (docs/BENCH.md, "Measuring"), record the run and the new sizes in docs/BENCH.md under
 * "Prompt budgets", then change the number and its date here.
 *
 * It also checks that nothing the user made (saved facts, notes, feedback) is written into
 * these prompts: memory is searched only when a request needs it (docs/PHILOSOPHY.md, 7).
 */
import { readFileSync } from 'fs';
import { join } from 'path';

import { aboutAppPart, type GuideState } from '@/engine/app-guide';
import {
  CARD_SYSTEM,
  catalogSystem,
  DECIDE_TOOLS,
  decidePrompt,
  REPLY_SYSTEM,
  sorterSystem,
  TURN_TOOLS,
} from '@/engine/decide-logic';
import { AGENT_SYSTEM, JUDGE_SYSTEM } from '@/engine/agent-logic';
import { ALL_SPOKEN, systemPrompt } from '@/engine/prompts';
import { EDIT_TOOL, PICTURE_TOOL, ROUTER_SYSTEM, SHEET_TOOL, TOOLS } from '@/engine/tools-logic';

declare const __dirname: string;

/** About four characters to a token for English prose (Gemma's tokenizer; an estimate). */
const tokens = (text: string) => Math.ceil(text.length / 4);

const RAISE =
  'Raising a prompt budget needs a bench run on the real model recorded in docs/BENCH.md ' +
  '("Prompt budgets"): run the model-benches workflow, write the scores and the new size ' +
  'there, then change the budget and its date in __tests__/prompt-sizes-test.ts.';

type Budget = {
  name: string;
  text: string;
  /** Most characters allowed; set a little above the size on [date]. */
  chars: number;
  /** The size it had on [date], and why it has that size. */
  date: string;
  why: string;
};

const guide: GuideState = {
  os: 'android',
  online: false,
  listening: false,
  liveCamera: false,
  pictureModel: false,
  phoneSearch: false,
  locationMemory: false,
  speakAnswers: false,
  calendar: false,
  messages: false,
  email: false,
};

/** Every tool the sorter can be offered at once: the catalog, with a photo and a picture. */
const ALL_OFFERED = [...new Set([...DECIDE_TOOLS, EDIT_TOOL, PICTURE_TOOL])];

const BUDGETS: Budget[] = [
  {
    name: 'chat system prompt (Android)',
    text: systemPrompt('android'),
    chars: 1740,
    date: '2026-12-14',
    why: '1,728 characters (with the honest-limit way forward from f-008): how to answer (the answer first), photos, notes, the working shown for a puzzle, and the blind round\'s advice and language lines (docs/BENCH.md, "Blind round 14 Dec").',
  },
  {
    name: 'chat system prompt (iPhone: with what the iPhone app cannot do)',
    text: systemPrompt('ios'),
    chars: 1980,
    date: '2026-12-14',
    why: '1,965 characters: the Android prompt and the iPhone part.',
  },
  {
    name: 'background listener addition',
    text: ALL_SPOKEN,
    chars: 70,
    date: '2026-11-29',
    why: '60 characters added for spoken answers with the app closed.',
  },
  {
    name: 'sorter catalog with every tool offered and online lookup on',
    text: catalogSystem(ALL_OFFERED, true),
    // 8 Dec (expectations): +190 characters, docs/BENCH.md "What people expect of an assistant".
    // 9 Dec (latency): +139 characters, the sentence saying what the list of recent things means (REFERENTS_NOTE), read once so each request reads a short header (about 45 tokens, 0.8 s on a Pixel 5); docs/BENCH.md "Latency".
    // 10 Dec (agent quality): +182 characters: the trip tool line (links to plan a journey) and one worked example of several steps (location, trip, trip) in the several line; bench in docs/BENCH.md "Agent quality, 10 Dec". First bench: Can you…? questions went to make_picture or alarm and “Take me to” to trip, so help takes whether it can and trip says what it is not (+10 net). Second round: +150 for three examples (a capability question goes to help; what to see somewhere is an answer, not trip). Third round (context bench on the real model): +88 for two more: “What is off the record?” was answered “I have no information” and the owner’s images question was handed to a task as make_picture.
    // 10 Dec (general assistant): +112 characters: the links tool line (find or book a table, hotel, tickets, price, trade, takeaway, parking, recipe, film as links) and trains in the trip line; bench in docs/BENCH.md "General assistant, 10 Dec".
    // 10 Dec (general assistant, second bench): +210 characters over the first: four worked examples that send a table, a hotel, a tradesman and tickets to links (the first decide bench sent them to lookup, trip and navigate); docs/BENCH.md "General assistant, 10 Dec".
    // 13 Dec (Remember this, catch me up, meeting brief): +462 characters over main in the note, recap, missed, calendar, remember, edit_photo, activity and save_as tool lines (the rare-state lines +21, the plan pass +12) (the note keeps what I sent or copied; a catch-me-up, a brief and a picture were each routed to a neighbouring tool in the first bench); the arguments (since, brief, of) are not in the sorter's catalog. Bench in docs/BENCH.md "Remember this, catch me up and the brief, 13 Dec".
    // 14 Dec (routing classes): +about 420 characters over main with the receipts and mail lines: lookup not for facts that stay the same, four examples (a catch-up on what came in, a briefing before a meeting, a public holiday abroad, a trigger), sharper recap, missed, holidays, routine, media and calendar lines, recipes in the links line; bench in docs/BENCH.md "Routing classes, 14 Dec".
    // 13 Dec (code sandbox): +290 characters over main: the run_js tool line, and calculate saying it is for one sum (the sorter picked calculate for primes, sequences and lists in the first bench; decide 216/252 after, docs/BENCH.md "Offline packs and code sandbox"); the plan pass +70, the rare-state lines unchanged.
    // 14 Dec (receipts to rows, mail): +219 characters: the receipt_rows and mailbox tool lines (offered only with a photo or a connected mailbox, so not in the kept prompt); docs/BENCH.md "Receipts, mail and notification triggers, 14 Dec".
    // 21 Dec (voice edits of drafts): the draft tool's line names a change (its person, subject, words, day, time or place; a rare state, read with the request only while a draft waits); docs/BENCH.md "Voice edits of drafts, 21 Dec".
    // 21 Dec (read the screen in parts): the reading tool's line (a rare state, read with the request only while a text is read aloud; +about 100 characters where every tool is listed); docs/BENCH.md "Read the screen in parts, 21 Dec".
    // 22 Dec (places merged with main): the places line and the lines main added on 21 Dec (reading in parts, voice edits of drafts) together; 16,565 characters; docs/BENCH.md "Places and opening hours".
    // 22 Dec (spoken requests for the 21 Dec features): +137 characters: two worked examples (the caller’s name said aloud is app_setting, free time is calendar) and “saying who is calling” in the app_setting line; bench in docs/BENCH.md “Spoken requests for the new features, 22 Dec”.
    chars: 16710,
    date: '2026-12-22',
    why:
      '12,684 characters (12,439 before remember, notes, texts and missed said how to tell a stated fact from a note and a question to look up in texts, 7 Dec): 12,439 characters (12,325 before the birthdays line named days until one and the date line sent a person’s birthday to birthdays, 7 Dec; texts and notifications took an `about`): 11,574 characters (11,531 before the listening line took in live captions, 6 Dec; 11,458 before phone_setting named the ringer, auto-rotate, the screen timeout and turning Bluetooth or Wi-Fi on or off, 5 Dec; 11,410 before the example of asking whether a switch is on, 5 Dec; 11,320 before phone_info and phone_setting said which reads and which changes, 5 Dec; 11,176 before the phone_info line named the phone’s state it reads: memory, Bluetooth, Wi-Fi and other switches, volume, brightness, model and system version, installed apps, 5 Dec; 11,086 before the help line named Sidekick’s own state: version, updates, what’s new, models, storage and memory use, permissions, 5 Dec; 10,983 before the card line, 2 Dec; 10,927 before the routine line named my routines and showing or deleting them and delete_event named appointments and meetings, 2 Dec; 10,805 before the sorter was told to reply with a word from the list and the date line said it gives the weekday of any date or ' +
      'that it does not exist, with an example of a weekday question; 10,685 before date and timer said what they do, add days and cancel, ' +
      'and look took in what a sign in view says): ' +
      'one line per tool and the worked examples, with all of wave 2 ' +
      'merged for 1.0.3 (w2-multi asks for a word for each thing asked) (8,960 on the record branch alone). Never read as one prompt now: the kept prompt below ' +
      'and the lines of a rare state with the request. Read once and kept in the ' +
      'prefix cache, so a request costs its own words only. docs/BENCH.md, "Prompt budgets". On 6 Dec the lookup line took in opening hours and terms the model does not know, and (all-tools rows) lens_search was added; bench in docs/BENCH.md. On 8 Dec the sorter took in seek, timer and alarm wording, contacts, calls, phone_info and make_picture wording, a timer kind in the delete pass, months in the date line and seven examples (+525 characters over main: the Pixel 5 phone check d00fc85 routing misses); bench in docs/BENCH.md. On 8 Dec (second change) the sorter’s wording was tightened across its tool lines and nine overlapping examples were dropped: 12,792 characters, below the 12,809 before the phone-check change; bench in docs/BENCH.md. On 8 Dec (language packs) the translate line took in "or download a language" (+24 characters): the model can fetch a language’s offline pack; docs/BENCH.md, "Language packs". On 8 Dec (compound tasks) the several line named a request that needs another thing done first and three examples were added (+270 characters); bench in docs/BENCH.md, "Compound tasks". On 13 Dec live general info added holidays, sun_moon, trending and alerts and two time_in arguments (about +400 characters on the kept sorter prompt, the tool lines naming what each is not); bench in docs/BENCH.md, "Live general info".' +
      ' On 14 Dec (blind fixes a) two care words, support and unsafe, were added to the sorter as two short lines with no examples (+about 140 characters; a first version with four examples, +560, overflowed the model’s context in the decide bench); bench in docs/BENCH.md, "Blind fixes a". On 21 Dec places and opening hours (OpenStreetMap, ADR 19) added the places tool line and took opening hours out of the lookup line; bench in docs/BENCH.md, "Places and opening hours".',
  },
  {
    name: 'sorter kept prompt (read in at load, the same in every state of the chat)',
    text: sorterSystem(false),
    // 8 Dec (expectations): +190 characters, docs/BENCH.md "What people expect of an assistant".
    // 9 Dec (latency): +139 characters, the sentence saying what the list of recent things means (REFERENTS_NOTE), read once so each request reads a short header (about 45 tokens, 0.8 s on a Pixel 5); docs/BENCH.md "Latency".
    // 10 Dec (agent quality): +152 characters: the trip tool line and the worked example; bench in docs/BENCH.md "Agent quality, 10 Dec". First bench: Can you…? questions went to make_picture or alarm and “Take me to” to trip, so help takes whether it can and trip says what it is not (+10 net). Second round: +150 for three examples (a capability question goes to help; what to see somewhere is an answer, not trip). Third round (context bench on the real model): +88 for two more: “What is off the record?” was answered “I have no information” and the owner’s images question was handed to a task as make_picture.
    // 10 Dec (general assistant): +112 characters: the links tool line (find or book a table, hotel, tickets, price, trade, takeaway, parking, recipe, film as links) and trains in the trip line; bench in docs/BENCH.md "General assistant, 10 Dec".
    // 10 Dec (general assistant, second bench): +210 characters over the first: four worked examples that send a table, a hotel, a tradesman and tickets to links (the first decide bench sent them to lookup, trip and navigate); docs/BENCH.md "General assistant, 10 Dec".
    // 13 Dec (Remember this, catch me up, meeting brief): +462 characters over main in the note, recap, missed, calendar, remember, edit_photo, activity and save_as tool lines (the rare-state lines +21, the plan pass +12) (the note keeps what I sent or copied; a catch-me-up, a brief and a picture were each routed to a neighbouring tool in the first bench); the arguments (since, brief, of) are not in the sorter's catalog. Bench in docs/BENCH.md "Remember this, catch me up and the brief, 13 Dec".
    // 22 Dec (spoken requests for the 21 Dec features): +137 characters: two worked examples (the caller’s name said aloud is app_setting, free time is calendar) and “saying who is calling” in the app_setting line; bench in docs/BENCH.md “Spoken requests for the new features, 22 Dec”.
    chars: 15260,
    date: '2026-12-22',
    why:
      '11,745 characters (11,500 before remember, notes, texts and missed said how to tell a stated fact from a note and a question to look up in texts, 7 Dec): 11,500 characters (11,386 before the birthdays line named days until one and the date line sent a person’s birthday to birthdays, 7 Dec; texts and notifications took an `about`): 11,124 characters (10,943 before the camera’s lines, 5 Dec; 10,790 before phone_setting named the ringer, auto-rotate, the screen timeout and turning Bluetooth or Wi-Fi on or off, 5 Dec; 10,742 before the example of asking whether a switch is on, 5 Dec; 10,652 before phone_info and phone_setting said which reads and which changes, 5 Dec; 10,508 before the phone_info line named the phone’s state, 5 Dec; 10,418 before the help line named Sidekick’s own state, 5 Dec; 10,315 before the card line: a yes or no to a confirmation card, which can act only while one waits, 2 Dec; 10,259 before the routine and delete_event lines, 2 Dec; 10,148 before the word-from-the-list line, the date line and its example, 1 Dec): the catalog without the two tools of a rare state (TURN_TOOLS: ' +
      'draft, edit_photo) and ' +
      'without smart_home. What the phone reads in after each load, ahead of the first question. On 6 Dec the lookup line took in opening hours and terms the model does not know (+76); bench in docs/BENCH.md. On 8 Dec the sorter took in seek, timer and alarm wording, contacts, calls, phone_info and make_picture wording, a timer kind in the delete pass, months in the date line and seven examples (+525 characters over main: the Pixel 5 phone check d00fc85 routing misses); bench in docs/BENCH.md. On 8 Dec (second change) the sorter’s wording was tightened across its tool lines and nine overlapping examples were dropped: 11,853 characters, below the 11,870 before the phone-check change; bench in docs/BENCH.md. On 8 Dec (language packs) the translate line took in "or download a language" (+24 characters): the model can fetch a language’s offline pack; docs/BENCH.md, "Language packs". On 8 Dec (compound tasks) the several line named a request that needs another thing done first and three examples were added (+270 characters); bench in docs/BENCH.md, "Compound tasks". On 13 Dec live general info added holidays, sun_moon, trending and alerts and two time_in arguments (+about 280 characters on the kept prompt); bench in docs/BENCH.md, "Live general info". On 13 Dec live general info added holidays, sun_moon, trending and alerts and two time_in arguments (about +400 characters on the kept sorter prompt, the tool lines naming what each is not); bench in docs/BENCH.md, "Live general info".' +
      ' On 14 Dec (blind fixes a) two care words, support and unsafe, were added to the sorter as two short lines with no examples (+about 140 characters; a first version with four examples, +560, overflowed the model’s context in the decide bench); bench in docs/BENCH.md, "Blind fixes a". On 21 Dec places and opening hours (OpenStreetMap, ADR 19) added the places tool line and took opening hours out of the lookup line; bench in docs/BENCH.md, "Places and opening hours".',
  },
  {
    name: 'sorter kept prompt with Smart home on',
    text: sorterSystem(true),
    // 8 Dec (expectations): +190 characters, docs/BENCH.md "What people expect of an assistant".
    // 9 Dec (latency): +139 characters, the sentence saying what the list of recent things means (REFERENTS_NOTE), read once so each request reads a short header (about 45 tokens, 0.8 s on a Pixel 5); docs/BENCH.md "Latency".
    // 10 Dec (agent quality): +152 characters: the trip tool line and the worked example; bench in docs/BENCH.md "Agent quality, 10 Dec". First bench: Can you…? questions went to make_picture or alarm and “Take me to” to trip, so help takes whether it can and trip says what it is not (+10 net). Second round: +150 for three examples (a capability question goes to help; what to see somewhere is an answer, not trip). Third round (context bench on the real model): +88 for two more: “What is off the record?” was answered “I have no information” and the owner’s images question was handed to a task as make_picture.
    // 10 Dec (general assistant): +112 characters: the links tool line (find or book a table, hotel, tickets, price, trade, takeaway, parking, recipe, film as links) and trains in the trip line; bench in docs/BENCH.md "General assistant, 10 Dec".
    // 10 Dec (general assistant, second bench): +210 characters over the first: four worked examples that send a table, a hotel, a tradesman and tickets to links (the first decide bench sent them to lookup, trip and navigate); docs/BENCH.md "General assistant, 10 Dec".
    // 13 Dec (Remember this, catch me up, meeting brief): +462 characters over main in the note, recap, missed, calendar, remember, edit_photo, activity and save_as tool lines (the rare-state lines +21, the plan pass +12) (the note keeps what I sent or copied; a catch-me-up, a brief and a picture were each routed to a neighbouring tool in the first bench); the arguments (since, brief, of) are not in the sorter's catalog. Bench in docs/BENCH.md "Remember this, catch me up and the brief, 13 Dec".
    // 22 Dec (spoken requests for the 21 Dec features): +137 characters: two worked examples (the caller’s name said aloud is app_setting, free time is calendar) and “saying who is calling” in the app_setting line; bench in docs/BENCH.md “Spoken requests for the new features, 22 Dec”.
    chars: 15500,
    date: '2026-12-22',
    why:
      '11,980 characters (11,735 before remember, notes, texts and missed said how to tell a stated fact from a note and a question to look up in texts, 7 Dec): 11,735 characters (11,621 before the birthdays line named days until one and the date line sent a person’s birthday to birthdays, 7 Dec; texts and notifications took an `about`): 11,359 characters (11,178 before the camera’s lines, 5 Dec): the same and the smart_home line and example. On 6 Dec as the kept prompt (+76). On 8 Dec the sorter took in seek, timer and alarm wording, contacts, calls, phone_info and make_picture wording, a timer kind in the delete pass, months in the date line and seven examples (+525 characters over main: the Pixel 5 phone check d00fc85 routing misses); bench in docs/BENCH.md. On 8 Dec (second change) the sorter’s wording was tightened across its tool lines and nine overlapping examples were dropped: 12,088 characters, below the 12,105 before the phone-check change; bench in docs/BENCH.md. On 8 Dec (language packs) the translate line took in "or download a language" (+24 characters): the model can fetch a language’s offline pack; docs/BENCH.md, "Language packs". On 8 Dec (compound tasks) the several line named a request that needs another thing done first and three examples were added (+270 characters); bench in docs/BENCH.md, "Compound tasks". On 13 Dec live general info added holidays, sun_moon, trending and alerts and two time_in arguments (about +400 characters on the sorter prompt, the tool lines naming what each is not); bench in docs/BENCH.md, "Live general info".' +
      ' On 14 Dec (blind fixes a) two care words, support and unsafe, were added to the sorter as two short lines with no examples (+about 140 characters; a first version with four examples, +560, overflowed the model’s context in the decide bench); bench in docs/BENCH.md, "Blind fixes a". On 21 Dec places and opening hours (OpenStreetMap, ADR 19) added the places tool line and took opening hours out of the lookup line; bench in docs/BENCH.md, "Places and opening hours".',
  },
  {
    name: 'sorter lines read with a request, every rare state at once',
    text: decidePrompt(
      '',
      undefined,
      false,
      false,
      false,
      ALL_OFFERED.filter((t) => TURN_TOOLS.has(t.name)),
    ),
    // 10 Dec (agent quality): +17 characters: lens_search also covers the place a photo shows; bench in docs/BENCH.md "Agent quality, 10 Dec".
    // 14 Dec (receipts to rows, mail): +298 characters: the receipt_rows and mailbox lines are read only with a photo or a connected mailbox; docs/BENCH.md "Receipts, mail and notification triggers, 14 Dec".
    // 21 Dec (voice edits of drafts): the draft tool's line names a change (its person, subject, words, day, time or place; a rare state, read with the request only while a draft waits), and the request says a draft waits (+42 with every rare state, the state word of the photo it stands in for); docs/BENCH.md "Voice edits of drafts, 21 Dec".
    // 21 Dec (read the screen in parts): the reading tool's line (a rare state, read with the request only while a text is read aloud; +about 100 characters where every tool is listed), and the request says a text is being read aloud (+about 30 with every rare state); docs/BENCH.md "Read the screen in parts, 21 Dec".
    chars: 1300,
    date: '2026-12-21',
    why:
      '465 characters (a photo and a draft at once; a draft alone adds about 70, a photo about ' +
      '370). Read with that request only. On 6 Dec lens_search is the third rare tool, read only with a photo: 648 characters with a photo and a draft (+170 for lens_search); bench in docs/BENCH.md.',
  },
  {
    name: 'sorter catalog without online lookup',
    text: catalogSystem(ALL_OFFERED, false),
    // 8 Dec (expectations): +190 characters, docs/BENCH.md "What people expect of an assistant".
    // 9 Dec (latency): +139 characters, the sentence saying what the list of recent things means (REFERENTS_NOTE), read once so each request reads a short header (about 45 tokens, 0.8 s on a Pixel 5); docs/BENCH.md "Latency".
    // 10 Dec (agent quality): +182 characters: the trip tool line and the worked example; bench in docs/BENCH.md "Agent quality, 10 Dec". First bench: Can you…? questions went to make_picture or alarm and “Take me to” to trip, so help takes whether it can and trip says what it is not (+10 net). Second round: +150 for three examples (a capability question goes to help; what to see somewhere is an answer, not trip). Third round (context bench on the real model): +88 for two more: “What is off the record?” was answered “I have no information” and the owner’s images question was handed to a task as make_picture.
    // 10 Dec (general assistant): +112 characters: the links tool line (find or book a table, hotel, tickets, price, trade, takeaway, parking, recipe, film as links) and trains in the trip line; bench in docs/BENCH.md "General assistant, 10 Dec".
    // 10 Dec (general assistant, second bench): +210 characters over the first: four worked examples that send a table, a hotel, a tradesman and tickets to links (the first decide bench sent them to lookup, trip and navigate); docs/BENCH.md "General assistant, 10 Dec".
    // 13 Dec (Remember this, catch me up, meeting brief): +462 characters over main in the note, recap, missed, calendar, remember, edit_photo, activity and save_as tool lines (the rare-state lines +21, the plan pass +12) (the note keeps what I sent or copied; a catch-me-up, a brief and a picture were each routed to a neighbouring tool in the first bench); the arguments (since, brief, of) are not in the sorter's catalog. Bench in docs/BENCH.md "Remember this, catch me up and the brief, 13 Dec".
    // 14 Dec (receipts to rows, mail): +223 characters: the same two tool lines; docs/BENCH.md "Receipts, mail and notification triggers, 14 Dec".
    // 21 Dec (read the screen in parts): the reading tool's line (a rare state, read with the request only while a text is read aloud; +about 100 characters where every tool is listed); docs/BENCH.md "Read the screen in parts, 21 Dec".
    // 21 Dec (voice edits of drafts): the draft tool's line names a change (+about 40 characters where every tool is listed); docs/BENCH.md "Voice edits of drafts, 21 Dec".
    // 22 Dec (places merged with main): the places line and the lines main added on 21 Dec (reading in parts, voice edits of drafts) together; 16,100 characters; docs/BENCH.md "Places and opening hours".
    // 22 Dec (spoken requests for the 21 Dec features): +137 characters: two worked examples (the caller’s name said aloud is app_setting, free time is calendar) and “saying who is calling” in the app_setting line; bench in docs/BENCH.md “Spoken requests for the new features, 22 Dec”.
    chars: 16250,
    date: '2026-12-22',
    why:
      '12,377 characters (12,132 before remember, notes, texts and missed said how to tell a stated fact from a note and a question to look up in texts, 7 Dec): 12,132 characters (12,018 before the birthdays line named days until one and the date line sent a person’s birthday to birthdays, 7 Dec; texts and notifications took an `about`): 11,668 characters (11,487 before the camera’s lines, 5 Dec): the same without the lookup and news lines and their examples. On 6 Dec the lookup line took in opening hours and terms the model does not know, and (all-tools rows) lens_search was added; bench in docs/BENCH.md. On 8 Dec the sorter took in seek, timer and alarm wording, contacts, calls, phone_info and make_picture wording, a timer kind in the delete pass, months in the date line and seven examples (+525 characters over main: the Pixel 5 phone check d00fc85 routing misses); bench in docs/BENCH.md. On 8 Dec (second change) the sorter’s wording was tightened across its tool lines and nine overlapping examples were dropped: 12,422 characters, below the 12,502 before the phone-check change; bench in docs/BENCH.md. On 8 Dec (language packs) the translate line took in "or download a language" (+24 characters): the model can fetch a language’s offline pack; docs/BENCH.md, "Language packs". On 8 Dec (compound tasks) the several line named a request that needs another thing done first and three examples were added (+270 characters); bench in docs/BENCH.md, "Compound tasks". On 13 Dec live general info added holidays, sun_moon, trending and alerts and two time_in arguments (about +400 characters on the sorter prompt, the tool lines naming what each is not); bench in docs/BENCH.md, "Live general info".' +
      ' On 14 Dec (blind fixes a) two care words, support and unsafe, were added to the sorter as two short lines with no examples (+about 140 characters; a first version with four examples, +560, overflowed the model’s context in the decide bench); bench in docs/BENCH.md, "Blind fixes a". On 21 Dec places and opening hours (OpenStreetMap, ADR 19) added the places tool line and took opening hours out of the lookup line; bench in docs/BENCH.md, "Places and opening hours".',
  },
  {
    name: 'plan pass (a request the sorter gave several words: the steps of a compound task)',
    text: AGENT_SYSTEM,
    // 10 Dec (agent quality): +95 characters: the trip tool and navigate lines in the plan’s tool list (first agent bench: a plan of several legs chose navigate or research, and one trip then ended it, so the lines say once per leg and one place); bench in docs/BENCH.md "Agent quality, 10 Dec".
    // 10 Dec (general assistant): +99 characters: the links tool line (find or book a table, hotel, tickets, price, trade, takeaway, parking, recipe, film as links) and trains in the trip line; bench in docs/BENCH.md "General assistant, 10 Dec".
    chars: 4320,
    date: '2026-12-21',
    why: 'The rules of a plan (one step at a time, or the whole plan) and a line for each tool a plan may name (the catalog shortened); the worked plans are picked for the request and sent with it, not in this prompt. Read once and kept in the prefix cache like the sorter, and only for a request the sorter gave several words. Bench in docs/BENCH.md, "Compound tasks". On 21 Dec places and opening hours (OpenStreetMap, ADR 19) added the places tool line and took opening hours out of the lookup line; bench in docs/BENCH.md, "Places and opening hours".',
  },
  {
    name: 'plan pass: the yes or no of a step that runs only if (agent-logic.ts)',
    text: JUDGE_SYSTEM,
    chars: 90,
    date: '2026-12-08',
    why: '76 characters; a result and the condition follow, three tokens come back. Bench in docs/BENCH.md, "Compound tasks".',
  },
  {
    name: 'reply pass (is this a reply to the last exchange?)',
    text: REPLY_SYSTEM,
    chars: 1250,
    date: '2026-11-29',
    why: '1,185 characters: the instruction and four worked cases.',
  },
  {
    name: 'card pass (does a request answer the card waiting?)',
    text: CARD_SYSTEM,
    chars: 1500,
    date: '2026-12-15',
    why: '1,465 characters: a change to what the card says is C, and two worked cases on a proposal card (OK, Cancel) that the person wrote past: giving it up is B, a change is C (blind round 14 Dec, f-002: the decide bench read "make it half past five instead" as a yes; the card pass now also reads approval cards). Read only while a card waits or just lapsed. Before (5 Dec): 1,145 characters: 1,145 characters: which of the card’s two buttons the reply chooses, and six short worked cases, one a said Cancel (phone, 5 Dec: "Cancel." confirmed a delete; 7.6–8.2 s a pass at 1,977). Before: 1,977 characters: the instruction and six worked cases, one yes in French (1,975 with an English yes, 3 Dec; 1,683 with five, before another contact while a contact card waits, 2 Dec). Read first while a card waits.',
  },
  {
    name: 'argument step system prompt',
    text: ROUTER_SYSTEM,
    chars: 110,
    date: '2026-11-29',
    why: '98 characters; the chosen tool’s own line is in the prompt, not here.',
  },
  {
    name: 'app guide, both parts (only for a question about the app)',
    text: aboutAppPart(guide),
    // 10 Dec (agent quality): +442 characters: the top bar and bottom row named as they are (Online pill, Off the record, spoken answers, Context, Tasks, More; voice chat), and trips as links; bench in docs/BENCH.md "Agent quality, 10 Dec".
    // 10 Dec (general assistant): +36 characters: the links tool line (find or book a table, hotel, tickets, price, trade, takeaway, parking, recipe, film as links) and trains in the trip line; bench in docs/BENCH.md "General assistant, 10 Dec".
    // 10 Dec (research handoff): +90 characters: research runs in the background, the same on Wi-Fi and mobile data, and the Tasks button shows progress (the handoff line no longer says it).
    // 10 Dec (reverse image search): +30 characters: Google Lens as a reverse image search, DuckDuckGo has none.
    // 22 Dec (places merged with main): the places line and the lines main added on 21 Dec (reading in parts, the guide's new features) together; 8,078 characters; docs/BENCH.md "Places and opening hours".
    chars: 8085,
    date: '2026-12-22',
    why:
      '6,773 characters (6,562 before the camera’s lines, 5 Dec) with everything switched off (its longest), all of wave 2 merged for ' +
      '1.0.3; also limited in app-guide-test.ts. On 13 Dec live general info added holidays, sun_moon, trending and alerts and two time_in arguments (+about 280 characters on the kept prompt); bench in docs/BENCH.md, "Live general info". On 13 Dec live general info added holidays, sun_moon, trending and alerts and two time_in arguments (about +400 characters on the kept sorter prompt, the tool lines naming what each is not); bench in docs/BENCH.md, "Live general info". On 21 Dec places and opening hours (OpenStreetMap, ADR 19) added the places tool line and took opening hours out of the lookup line; bench in docs/BENCH.md, "Places and opening hours".',
  },
  {
    name: 'app guide, what it can do',
    text: aboutAppPart(guide, 'abilities'),
    // 10 Dec (agent quality): +40 characters: trips as links; bench in docs/BENCH.md "Agent quality, 10 Dec".
    // 10 Dec (general assistant): +69 characters: the links tool line (find or book a table, hotel, tickets, price, trade, takeaway, parking, recipe, film as links) and trains in the trip line; bench in docs/BENCH.md "General assistant, 10 Dec".
    // 10 Dec (research handoff): +90 characters, as above.
    // 10 Dec (reverse image search): +33 characters, as above.
    // 22 Dec (places merged with main): the places line and the lines main added on 21 Dec (reading in parts, the guide's new features) together; 5,151 characters; docs/BENCH.md "Places and opening hours".
    chars: 5160,
    date: '2026-12-22',
    why: '4,282 characters (4,194 before the camera’s lines, 5 Dec) with everything switched off (1.0.3); also limited in app-guide-test.ts. On 13 Dec live general info added holidays, sun_moon, trending and alerts and two time_in arguments (about +400 characters on the kept sorter prompt, the tool lines naming what each is not); bench in docs/BENCH.md, "Live general info". On 21 Dec places and opening hours (OpenStreetMap, ADR 19) added the places tool line and took opening hours out of the lookup line; bench in docs/BENCH.md, "Places and opening hours".',
  },
  {
    name: 'app guide, buttons and screens',
    text: aboutAppPart(guide, 'controls'),
    // 10 Dec (agent quality): +402 characters: the Online pill, Off the record, spoken answers, Tasks and Voice chat buttons, which the model had no line for (it sent the user to Privacy settings for Off the record); bench in docs/BENCH.md "Agent quality, 10 Dec".
    chars: 3770,
    date: '2026-12-10',
    why: '3,158 characters (3,041 before the camera view’s buttons, 5 Dec); also limited in app-guide-test.ts.',
  },
];

describe('prompt budgets', () => {
  // PROMPT_SIZES=1 npx jest prompt-sizes prints today's sizes (for docs/BENCH.md).
  if (process.env.PROMPT_SIZES)
    console.log(
      BUDGETS.map(
        (b) => `${b.name}: ${b.text.length} chars, ~${tokens(b.text)} tokens (budget ${b.chars})`,
      ).join('\n'),
    );

  it.each(BUDGETS.map((b) => [b.name, b] as const))('%s', (_name, b) => {
    const size = b.text.length;
    if (size > b.chars)
      throw new Error(
        `"${b.name}" is ${size} characters (about ${tokens(b.text)} tokens); its budget is ` +
          `${b.chars} (about ${Math.ceil(b.chars / 4)} tokens), set on ${b.date}: ${b.why}\n${RAISE}`,
      );
    // A budget far above the prompt hides growth: it is at most a quarter above the size.
    expect(b.chars).toBeLessThanOrEqual(Math.ceil(size * 1.25) + 40);
  });

  it('the longest tool line of the argument step stays small', () => {
    // The argument step reads one tool's line with its arguments (fillPrompt); the settings
    // tool lists every setting id and is by far the longest.
    const line = (name: string) => {
      const t = [...TOOLS, SHEET_TOOL].find((x) => x.name === name)!;
      return JSON.stringify(t.args).length + t.desc.length;
    };
    const longest = [...TOOLS].sort((a, b) => line(b.name) - line(a.name))[0];
    expect(longest.name).toBe('app_setting');
    for (const t of TOOLS)
      if (t.name !== 'app_setting' && t.name !== 'help') expect(line(t.name)).toBeLessThan(1400);
  });
});

describe('nothing the user made is in an always-read prompt', () => {
  const src = (f: string) => readFileSync(join(__dirname, '..', f), 'utf8');

  it('the prompt builders read no memory, facts, notes or feedback', () => {
    // The modules that build these prompts are pure: they import nothing that holds user data.
    const builders = [
      'src/engine/prompts.ts',
      'src/engine/decide-logic.ts',
      'src/engine/tools-logic.ts',
      'src/engine/app-guide.ts',
    ];
    const userData =
      /from '(@\/memory\/(store|facts|sources|followups|activity|conversation-notes|people|recall)|\.\/feedback|@\/content\/feedback|\.\/activity)'/;
    for (const f of builders)
      expect({ f, hit: userData.exec(src(f))?.[0] ?? null }).toEqual({ f, hit: null });
  });

  it('the sorter, reply and argument prompts are the same whatever the user has saved', () => {
    // Built twice: constants and pure functions of the tool list only.
    expect(catalogSystem(ALL_OFFERED, true)).toBe(catalogSystem(ALL_OFFERED, true));
    expect(sorterSystem()).toBe(sorterSystem());
    for (const text of [
      catalogSystem(ALL_OFFERED, true),
      sorterSystem(true),
      REPLY_SYSTEM,
      CARD_SYSTEM,
      ROUTER_SYSTEM,
    ])
      expect(text).not.toMatch(/Saved fact|notes from|feedback from the user|How the user wants/i);
  });

  it('the chat prompt gets only the fixed text, the user’s own answer style and the chat so far', () => {
    // conversation.ts builds the chat's system prompt (chatPrompt): the fixed prompt, the
    // "How Sidekick answers" setting and the running summary of this chat. Saved facts, notes
    // and feedback are never read there; memory is searched for a question's prompt only when
    // the sorter says the request needs it (assistant.ts usesMemory). Without it, only the saved
    // facts that share a word with the question go in (prompt-budget.ts factsSharingWords).
    const conv = src('src/engine/conversation.ts');
    expect(conv).not.toMatch(/savedFacts|searchMemory|memoryContext|listNotes|feedback/);
    const assistant = src('src/engine/assistant.ts');
    const fetch = assistant.slice(assistant.indexOf('if (useMemory)\n      [sources, facts]'));
    expect(fetch.startsWith('if (useMemory)')).toBe(true);
    expect(assistant.match(/savedFacts\(\)/g)?.length).toBe(1);
    // A product code's lookup takes none (typed-code.ts codeLookup).
    expect(fetch).toMatch(/else if \(!photoNow && !codeAsked\) facts = factsSharingWords\(/);
  });
});
