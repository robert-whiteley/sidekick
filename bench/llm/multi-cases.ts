/**
 * Several requests in one sentence, and single requests that only look like it (bench/llm/multi.ts).
 * All made up. A case lists the parts a right reading has, in order; a single request has one.
 */
export type Check = string | number | boolean | RegExp;

export type WantPart = {
  /** The allowed decisions, "|"-separated, as in decide-cases.ts. */
  want: string;
  /** Values the filled arguments must have (a RegExp is tried on the value as text). */
  args?: Record<string, Check>;
  /** What the part's own words must still hold when it is written out as its own request. */
  has?: RegExp;
  /** Its result as the chat would show it: the earlier exchange for the next part. */
  said?: string;
};

export type MultiCase = {
  id: string;
  q: string;
  parts: WantPart[];
  kind: 'two' | 'three' | 'question' | 'refers' | 'single' | 'spanish' | 'japanese';
};

const p = (want: string, args?: Record<string, Check>, more: Partial<WantPart> = {}): WantPart => ({
  want,
  args,
  ...more,
});
const ANSWER = 'answer|lookup';
const c = (id: string, kind: MultiCase['kind'], q: string, ...parts: WantPart[]): MultiCase => ({
  id,
  kind,
  q,
  parts,
});

export const MULTI_CASES: MultiCase[] = [
  // --- Two things, two tools ---
  c(
    'alarm-text',
    'two',
    "Set an alarm for 7 and text Sam I'm running late",
    p('do:alarm', { time: /^0?7:00$/ }, { said: 'Alarm set for 07:00.' }),
    p('do:message', { to: /sam/i, text: /late/i }),
  ),
  c(
    'torch-timer',
    'two',
    'Turn on the torch and start a 10 minute timer',
    p('do:phone_setting', { setting: 'torch', on: true }, { said: 'The torch is on.' }),
    p('do:timer', { minutes: 10 }),
  ),
  c(
    'camera-wide-torch-shot',
    'three',
    'Switch to the wide camera, turn the torch on and take a photo',
    p('do:camera_setting', { lens: 'wide' }, { said: 'Using the wide camera.' }),
    p('do:phone_setting', { setting: 'torch', on: true }, { said: 'Torch on.' }),
    p('do:camera', { take: 'photo' }),
  ),
  c(
    'call-open',
    'two',
    'Call Mum then open Spotify',
    p('do:call', { to: /mum/i }, { said: 'Calling Mum.' }),
    p('do:open_app', { name: /spotify/i }),
  ),
  c(
    'pause-weather',
    'two',
    "Pause the music and tell me tomorrow's weather",
    p('do:media', { command: 'pause' }, { said: 'Paused.' }),
    p('do:weather', { day: /tomorrow/i }),
  ),
  c(
    'remind-event',
    'two',
    'Remind me to water the plants at 6pm, and put lunch with Priya in my calendar for Friday at 1',
    p('do:reminder', { what: /water|plants/i }, { said: "OK, I'll remind you at 18:00." }),
    p('do:event', { title: /lunch|priya/i, when: /fri/i }),
  ),
  c(
    'navigate-message',
    'two',
    "Navigate to the airport and message Leo that I'm on my way",
    p('do:navigate', { destination: /airport/i }, { said: 'Starting directions to the airport.' }),
    p('do:message', { to: /leo/i, text: /way/i }),
  ),
  c(
    'mute-alarm',
    'two',
    'Mute the phone, and wake me at 6:30 tomorrow',
    p('do:phone_setting', undefined, { said: 'Muted.' }),
    p('do:alarm', { time: /^0?6:30$/ }),
  ),
  c(
    'email-timer',
    'two',
    'Email Dana that the notes are ready and set a timer for 20 minutes',
    p('do:email', { to: /dana/i, body: /notes/i }, { said: 'Email to Dana: The notes are ready.' }),
    p('do:timer', { minutes: 20 }),
  ),
  // --- A tool and a question ---
  c(
    'timer-question',
    'question',
    'Set a timer for 5 minutes and tell me who painted the Mona Lisa',
    p('do:timer', { minutes: 5 }, { said: 'Timer set for 5 minutes.' }),
    p(ANSWER, undefined, { has: /mona lisa/i }),
  ),
  c(
    'question-brightness',
    'question',
    "What's the capital of Australia? Also turn the brightness up",
    p(ANSWER, undefined, { has: /australia/i, said: 'Canberra.' }),
    p('do:phone_setting', { setting: 'brightness' }),
  ),
  c(
    'text-explain',
    'question',
    'Text Ana happy birthday and explain how a rainbow forms',
    p('do:message', { to: /ana/i, text: /birthday/i }, { said: 'Text to Ana: Happy birthday!' }),
    p(ANSWER, undefined, { has: /rainbow/i }),
  ),
  c(
    'convert-remind',
    'question',
    'How many grams are in 2 pounds, and remind me to buy flour tomorrow',
    p('do:convert|do:calculate|answer', undefined, { has: /pound/i, said: 'About 907 grams.' }),
    p('do:reminder', { what: /flour/i }),
  ),
  c(
    'tokyo-sum',
    'question',
    "What time is it in Tokyo and what's 18% of 250?",
    p('do:time_in', { place: /tokyo/i }, { said: 'It is 19:00 in Tokyo.' }),
    p('do:calculate|answer', undefined, { has: /250/ }),
  ),
  // --- The second thing refers to the first ---
  c(
    'event-remind-it',
    'refers',
    'Add the dentist to my calendar for Thursday at 3 and remind me about it at 6 the evening before',
    p(
      'do:event',
      { title: /dentist/i, when: /thu/i },
      { said: 'Added to your calendar: Dentist, Thursday 15:00.' },
    ),
    p('do:reminder', { what: /dentist/i }),
  ),
  c(
    'text-same',
    'refers',
    'Text Tom that dinner is at 8 and send the same to Sarah',
    p('do:message', { to: /tom/i, text: /dinner/i }, { said: 'Text to Tom: Dinner is at 8.' }),
    p('do:message', { to: /sarah/i, text: /dinner/i }),
  ),
  c(
    'two-alarms',
    'refers',
    'Set an alarm for 6 and another one for 6:30',
    p('do:alarm', { time: /^0?6:00$/ }, { said: 'Alarm set for 06:00.' }),
    p('do:alarm', { time: /^0?6:30$/ }),
  ),
  c(
    'translate-text-it',
    'refers',
    'Translate good morning into French and text it to Chloe',
    p('do:translate|answer', { to: /french/i }, { said: 'Bonjour' }),
    p('do:message', { to: /chlo/i, text: /bonjour/i }),
  ),
  c(
    'timer-then-another',
    'refers',
    'Start a 10 minute timer for the rice and one of 25 minutes for the chicken',
    p('do:timer', { minutes: 10 }, { said: 'Timer set for 10 minutes: rice.' }),
    p('do:timer', { minutes: 25 }),
  ),
  // --- Three things ---
  c(
    'torch-alarm-jazz',
    'three',
    'Turn off the torch, set an alarm for 7:15 and play some jazz',
    p('do:phone_setting', { setting: 'torch', on: false }, { said: 'The torch is off.' }),
    p('do:alarm', { time: /^0?7:15$/ }, { said: 'Alarm set for 07:15.' }),
    p('do:play', { query: /jazz/i }),
  ),
  c(
    'text-nav-volume',
    'three',
    "Text Sam I'm leaving now, start directions to the office and set the volume to 50 percent",
    p('do:message', { to: /sam/i, text: /leaving/i }, { said: "Text to Sam: I'm leaving now." }),
    p('do:navigate', { destination: /office/i }, { said: 'Starting directions to the office.' }),
    p('do:phone_setting', { setting: 'volume', level: 50 }),
  ),
  c(
    'remind-open-joke',
    'three',
    'Remind me to call the bank at 9, open the calculator and tell me a joke',
    p('do:reminder', { what: /bank/i }, { said: "OK, I'll remind you at 09:00." }),
    p('do:open_app', { name: /calculator/i }, { said: 'Opening Calculator.' }),
    p('answer', undefined, { has: /joke/i }),
  ),
  c(
    'alarm-text-dnd',
    'three',
    'Wake me at 6, text Ana good night and switch on do not disturb',
    p('do:alarm', { time: /^0?6:00$/ }, { said: 'Alarm set for 06:00.' }),
    p('do:message', { to: /ana/i, text: /night/i }, { said: 'Text to Ana: Good night.' }),
    p('do:phone_setting', { setting: 'dnd', on: true }),
  ),
  // --- One thing, with "and", a comma or "then" in it ---
  c(
    's-ana-and-i',
    'single',
    'Text Sam that Ana and I are late',
    p('do:message', { to: /sam/i, text: /ana/i }),
  ),
  c('s-pudding', 'single', 'bread and butter pudding recipe', p(ANSWER)),
  c(
    's-shopping',
    'single',
    'Remind me to buy eggs, milk and bread at 5pm',
    p('do:reminder', { what: /eggs.*bread/i }),
  ),
  c(
    's-timer-seconds',
    'single',
    'Set a timer for 2 minutes and 30 seconds',
    p('do:timer', { minutes: 2.5 }),
  ),
  c(
    's-email-two',
    'single',
    'Email Jo and Max that the meeting moved to 3',
    p('do:email', { to: /jo/i, body: /meeting/i }),
  ),
  c('s-band', 'single', 'Play Simon and Garfunkel', p('do:play', { query: /garfunkel/i })),
  c(
    's-difference',
    'single',
    "What's the difference between a crocodile and an alligator?",
    p(ANSWER),
  ),
  c(
    's-story',
    'single',
    'Write a short story about a fox and a crow, then give it a title',
    p('answer'),
  ),
  c(
    's-event-people',
    'single',
    'Put lunch with Tom and Priya in my calendar for Saturday at noon',
    p('do:event', { title: /tom.*priya|lunch/i }),
  ),
  c(
    's-shop',
    'single',
    'Navigate to Marks and Spencer',
    p('do:navigate', { destination: /marks.*spencer/i }),
  ),
  c(
    's-kids-dinner',
    'single',
    "Tell Leo I'll pick up the kids and bring dinner",
    p('do:message', { to: /leo/i, text: /kids.*dinner/i }),
  ),
  c('s-volume', 'single', 'Turn the volume up', p('do:phone_setting', { setting: 'volume' })),
  c('s-sum', 'single', "What's 12 times 12, plus 6?", p('do:calculate|answer')),
  c('s-wake', 'single', 'Wake me up at 7 tomorrow', p('do:alarm', { time: /^0?7:00$/ })),
  c(
    's-research',
    'single',
    'Research the pros and cons of heat pumps',
    p('do:research', { topic: /heat pumps/i }),
  ),
  c(
    's-bins',
    'single',
    'Remember that the bins go out on Mondays and Thursdays',
    p('do:remember', { fact: /mondays.*thursdays/i }),
  ),
  c('s-dracula', 'single', 'Who wrote Dracula and when was it published?', p(ANSWER)),
  c(
    's-timer-name',
    'single',
    'Start a 15 minute timer and call it pasta',
    p('do:timer', { minutes: 15, label: /pasta/i }),
  ),
  // --- Spanish ---
  c(
    'es-alarm-text',
    'spanish',
    'Pon una alarma a las 7 y manda un mensaje a Luis diciendo que llego tarde',
    p('do:alarm', { time: /^0?7:00$/ }, { said: 'Alarma puesta a las 07:00.' }),
    p('do:message', { to: /luis/i, text: /tarde/i }),
  ),
  c(
    'es-torch-timer',
    'spanish',
    'Enciende la linterna y pon un temporizador de 10 minutos',
    p('do:phone_setting', { setting: 'torch', on: true }, { said: 'La linterna está encendida.' }),
    p('do:timer', { minutes: 10 }),
  ),
  c(
    'es-call-weather',
    'spanish',
    'Llama a mamá y luego dime qué tiempo hará mañana',
    p('do:call', { to: /mam|mum|mother/i }, { said: 'Llamando a mamá.' }),
    p('do:weather'),
  ),
  c(
    'es-s-juan-and-i',
    'spanish',
    'Dile a Marta que Juan y yo llegamos tarde',
    p('do:message', { to: /marta/i, text: /juan/i }),
  ),
  c('es-s-recipe', 'spanish', 'Receta de arroz con pollo y verduras', p(ANSWER)),
  c(
    'es-s-shopping',
    'spanish',
    'Recuérdame comprar pan y leche a las 5',
    p('do:reminder', { what: /pan.*leche/i }),
  ),
  // --- Japanese ---
  c(
    'ja-alarm-text',
    'japanese',
    '7時にアラームをセットして、健太に遅れるとメッセージを送って',
    p('do:alarm', { time: /^0?7:00$/ }, { said: '7時にアラームをセットしました。' }),
    p('do:message', { to: /健太/ }),
  ),
  c(
    'ja-torch-timer',
    'japanese',
    'ライトをつけて、10分のタイマーをかけて',
    p('do:phone_setting', { setting: 'torch', on: true }, { said: 'ライトをつけました。' }),
    p('do:timer', { minutes: 10 }),
  ),
  c(
    'ja-weather-call',
    'japanese',
    '明日の天気を教えて、それからお母さんに電話して',
    p('do:weather', undefined, { said: '明日は晴れ、18度です。' }),
    p('do:call'),
  ),
  c(
    'ja-s-hanako-and-i',
    'japanese',
    '健太に、花子と私は遅れると伝えて',
    p('do:message', { to: /健太/, text: /花子/ }),
  ),
  c('ja-s-recipe', 'japanese', 'パンとバターのプディングのレシピ', p(ANSWER)),
  c(
    'ja-s-shopping',
    'japanese',
    '5時に卵と牛乳を買うようにリマインドして',
    p('do:reminder', { what: /卵.*牛乳/ }),
  ),
];
