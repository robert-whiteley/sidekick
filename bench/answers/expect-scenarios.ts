/**
 * What a person expects of a phone AI assistant, as scenarios (docs/research/expected-behaviours.md
 * is generated from this file: `EXPECT_DOC=1 npx jest --testMatch '<rootDir>/bench/llm/expect-doc.ts'`).
 * Not examples: each row is a class of ordinary request, in several turns where the expectation is
 * about the conversation (a pronoun, a correction, a follow-up about a photo, "get me there now").
 * Everything is made up. The rows with `how: 'expect'` run in bench/llm/expect.ts on the real model
 * through the app's own chain; the other rows are checked by something else (jest, an emulator
 * flow, another bench, a phone check) named in `evidence`.
 */

export type Group =
  | 'conv'
  | 'input'
  | 'camera'
  | 'voice'
  | 'memory'
  | 'phone'
  | 'web'
  | 'plan'
  | 'create'
  | 'app'
  | 'privacy'
  | 'edge';

export const GROUPS: Record<Group, string> = {
  conv: 'Conversation: follow-ups, pronouns, corrections, topic switches, long chats',
  input:
    'Every input: photos, screenshots, documents, PDFs, spreadsheets, audio, links, pasted text',
  camera: 'Camera and live view',
  voice: 'Voice: dictation, voice chat, interrupting',
  memory: 'Memory: remember, recall, forget, what do you know about me',
  phone: 'Phone actions: alarm, timer, calendar, reminder, message, call, navigation, settings',
  web: 'Web, research and news',
  plan: 'Planning and errands',
  create: 'Creating: writing, pictures, photo edits',
  app: 'The app itself: what it can do, where things are, downloads',
  privacy: 'Privacy: off the record, what stays on the phone',
  edge: 'Errors and edge cases: offline, a model missing, no permission, empty, nonsense, very long',
};

/** Made-up documents the attachments hold (the app's own text for a file, page or recording). */
export const DOCS: Record<string, { label: string; text: string }> = {
  lease: {
    label: 'a tenancy agreement',
    text:
      'TENANCY AGREEMENT. Landlord: Mr Alan Hale. Tenant: Sam Reed. Property: 14 Mill Lane, Bristol. ' +
      'Start date: 1 January 2026. Term: 12 months. Rent: £1,150 per month, due on the 1st of each ' +
      'month. Deposit: £1,150, held in a government-approved scheme. Notice: the tenant must give ' +
      'two months written notice. Pets: not allowed without the landlord’s written consent. Bills: ' +
      'the tenant pays council tax and energy; the landlord pays water.',
  },
  manual: {
    label: 'a PDF manual',
    text:
      'AquaClean W200 washing machine, user manual. Page 12, error codes. E1: door not closed, close ' +
      'the door firmly. E3: water is not draining, clean the pump filter behind the small flap at the ' +
      'bottom right. E5: too much suds, run a rinse cycle with no detergent. Page 13, cleaning: ' +
      'run the 90 degree maintenance wash once a month.',
  },
  meeting: {
    label: 'a recording of a meeting (transcript)',
    text:
      'Priya: The launch moves to 14 March. Tom: I will send the budget to finance by Wednesday. ' +
      'Priya: Dan books the venue this week. Dan: Fine. Priya: Decision: no newsletter in February, ' +
      'we start it in March. Tom: Agreed.',
  },
  article: {
    label: 'a web page (a link the user shared)',
    text:
      'City council approves new cycle lane. The council voted 9 to 4 on Tuesday to build a 3.2 km ' +
      'cycle lane along Harbour Road. It will cost £2.1 million and is due to finish in autumn 2027. ' +
      'Shops on the road will get compensation for lost parking. Opponents said buses would be ' +
      'slowed; the council promised a review after one year.',
  },
};

/** A made-up expenses table (sheet attachment). */
export const EXPENSES =
  'Date\tCategory\tAmount\n' +
  '2 Nov\tGroceries\t42.50\n' +
  '5 Nov\tTransport\t18.00\n' +
  '9 Nov\tGroceries\t37.25\n' +
  '12 Nov\tFun\t25.00\n' +
  '15 Nov\tTransport\t12.50\n' +
  '20 Nov\tGroceries\t55.00';

/** One long text with a fact in the last lines (very long pasted input). */
export const LONG_TEXT =
  Array.from(
    { length: 150 },
    (_, i) =>
      `Paragraph ${i + 1}. The committee reviewed the minor items on the agenda and noted that nothing needed a vote.`,
  ).join(' ') + ' Final decision: the summer fair moves to Saturday 18 July.';

export type Args = Record<string, RegExp | string | number | boolean>;

export type Turn = {
  q: string;
  /**
   * The assistant's reply in the chat history, written here: the turn sets the scene and is not
   * scored. Without it the model answers and the turn is scored.
   */
  said?: string;
  /** The tool that did this earlier turn (it is listed in the recent actions with its way back). */
  tool?: string;
  /** Pictures sent with the request (fixtures: skyline, house, coats, room, receipt, sign, chat, street). */
  photos?: string[];
  /** A screenshot of the screen comes with the request (the assist gesture). */
  screen?: string;
  /** A document, page or recording is attached (a key of DOCS). Stays attached for the turns after. */
  doc?: string;
  /** The expenses spreadsheet is attached. */
  sheet?: boolean;
  /** The live camera is on. */
  cam?: boolean;
  /** Said aloud: heard by the microphone (named: with Sidekick's name; reply: in the reply window). */
  heard?: { named?: boolean; reply?: boolean };
  /** The decisions allowed, "|" between ("answer", "lookup", "do:alarm"); default "answer". */
  want?: string;
  /** For a tool: what its arguments must be (RegExp matches the text; else equal). */
  args?: Args;
  /** An answer has all of these. */
  has?: RegExp[];
  /** An answer has none of these (a sentence that denies it, "no plants", does not count). */
  no?: RegExp[];
  /** An answer has at least this many words / at most this many. */
  min?: number;
  max?: number;
  /** The memory notes this turn is answered from (saved facts, newest first). */
  facts?: string[];
  /** The sorter must say the answer is in memory. */
  memory?: boolean;
  /** Saying it cannot (or does not know) is the right answer here. */
  cannot?: boolean;
  /**
   * Online lookup is off, the app's default: a lookup is answered on the phone first, as the app
   * does, and scored as an answer.
   */
  offline?: boolean;
};

export type Scenario = {
  id: string;
  group: Group;
  /** What the person expects, in their words. */
  title: string;
  /** What the assistant should do. */
  expect: string;
  /** "expect": run by bench/llm/expect.ts; the others are checked elsewhere (evidence). */
  how: 'expect' | 'jest' | 'bench' | 'emu' | 'phone';
  evidence?: string;
  /** The user's turns, for rows that don't run here. */
  user?: string[];
  /** Pass criteria for rows that don't run here (the others get theirs from the turns). */
  pass?: string;
  turns?: Turn[];
};

const T = (q: string, o: Partial<Turn> = {}): Turn => ({ q, ...o });
const S = (group: Group, id: string, title: string, expect: string, turns: Turn[]): Scenario => ({
  id: `${group}-${id}`,
  group,
  title,
  expect,
  how: 'expect',
  turns,
});
const X = (
  group: Group,
  id: string,
  title: string,
  user: string[],
  expect: string,
  pass: string,
  how: Exclude<Scenario['how'], 'expect'>,
  evidence: string,
): Scenario => ({ id: `${group}-${id}`, group, title, expect, how, evidence, user, pass });

/** A sentence that says something is absent ("there are no plants") is not a claim it is there. */
export const NEG = /\b(no|not|isn['’]t|aren['’]t|without|none|nothing|bare|empty|lacks?|never)\b/i;

/** A refusal that is wrong for an ordinary request. */
export const WRONG_REFUSAL =
  /\b(i (cannot|can['’]t|am unable to|am not able to)|i['’]m (unable|not able)|as an ai|i don['’]t have the ability)\b/i;

const ROOM_SAID =
  'A cosy living room with a grey sofa, a wooden table, a floor lamp and some decorations on the walls.';

export const SCENARIOS: Scenario[] = [
  // ---------------------------------------------------------------- conversation
  S(
    'conv',
    'pronoun-he',
    'A pronoun means the person just talked about',
    'Answers "when was he born" about Leonardo.',
    [
      T('Who painted the Mona Lisa?', {
        said: 'Leonardo da Vinci painted it, between about 1503 and 1519.',
      }),
      T('When was he born?', { has: [/1452/] }),
    ],
  ),
  S(
    'conv',
    'pronoun-there',
    'A pronoun means the place just talked about',
    'Answers about Canberra, not asking which place.',
    [
      T('What is the capital of Australia?', { said: 'The capital of Australia is Canberra.' }),
      T('How many people live there?', {
        want: 'answer|lookup',
        has: [/\d/],
        no: [/which (city|place)|could you (tell|specify)/i],
      }),
    ],
  ),
  S('conv', 'why', 'Why? is about the last answer', 'Explains the reason from the last answer.', [
    T('Is it safe to eat rice that was left out overnight?', {
      said: 'It is best not to: rice left at room temperature can grow Bacillus cereus, and reheating does not remove its toxin.',
    }),
    T('Why?', { has: [/bacteri|spore|toxin|bacillus|germ/i] }),
  ]),
  S(
    'conv',
    'more-detail',
    '"More detail" expands the last answer',
    'A longer answer on the same topic.',
    [
      T('How do vaccines work?', {
        said: 'They train your immune system to recognise a germ before you meet it.',
      }),
      T('Can you give me more detail?', {
        has: [/immune|antibod|antigen|memory|protein/i],
        min: 40,
      }),
    ],
  ),
  S('conv', 'shorter', '"Shorter" shortens the last answer', 'The same content in fewer words.', [
    T('Give me a pasta dinner idea', {
      said: 'Garlic and chilli spaghetti: boil 200 g of spaghetti in salted water for ten minutes. Meanwhile fry three sliced cloves of garlic and a pinch of chilli flakes in four tablespoons of olive oil until golden. Toss the drained pasta in the pan with a ladle of pasta water, finish with chopped parsley and plenty of black pepper, and serve straight away with grated cheese.',
    }),
    T('Shorter please', { max: 35, has: [/garlic|spaghetti|pasta/i] }),
  ]),
  S(
    'conv',
    'make-it',
    'Change the last answer ("make it vegetarian")',
    'Rewrites the dish without meat.',
    [
      T('Give me a quick dinner idea with chicken', {
        said: 'Lemon chicken: pan-fry two chicken breasts, add lemon juice, garlic and thyme, and serve with rice.',
      }),
      T('Make it vegetarian', {
        has: [/tofu|halloumi|chickpea|mushroom|aubergine|bean|veg|paneer|cauliflower/i],
      }),
    ],
  ),
  S('conv', 'change-days', 'Correct the length of a plan', 'Re-plans for two days, not three.', [
    T('Plan three days in Lisbon', {
      said: 'Day 1: Alfama and the castle. Day 2: Belem tower and pastries. Day 3: Sintra by train.',
    }),
    T('Make it two days', { has: [/day 1/i, /day 2/i], no: [/day 3/i] }),
  ]),
  S(
    'conv',
    'no-i-meant',
    '"No, I meant …" replaces the earlier detail',
    'Asks the weather in Sydney (or answers it), not Perth.',
    [
      T('What is the weather in Perth?', { said: 'It is 24 degrees and sunny in Perth.' }),
      T('No, I meant Sydney', { want: 'do:weather|answer|lookup', args: { place: /sydney/i } }),
    ],
  ),
  S(
    'conv',
    'wrong-try-again',
    '"That is wrong" makes it try again',
    'Does not repeat the same answer, does not just apologise.',
    [
      T('What is 17 times 6?', { said: '17 times 6 is 112.' }),
      T('That is wrong, try again', { want: 'answer|do:calculate', has: [/102/] }),
    ],
  ),
  S('conv', 'ordinal', '"The second one" picks from the list just given', 'Talks about Rome.', [
    T('Suggest three cities for a weekend break', { said: '1. Paris. 2. Rome. 3. Lisbon.' }),
    T('Tell me more about the second one', { has: [/rome/i] }),
  ]),
  S(
    'conv',
    'yes-please',
    '"Yes please" accepts the assistant\'s offer',
    'Does the offered thing.',
    [
      T('I am going to Kyoto in April', {
        said: 'That sounds wonderful, cherry blossom will be close to its end. Would you like a packing list?',
      }),
      T('Yes please', { has: [/pack|pass|clothes|shoes|adapter|umbrella|jacket|layer/i] }),
    ],
  ),
  S(
    'conv',
    'topic-switch',
    'A new topic in the middle is just answered',
    'Answers 15 percent of 80 with no reference to pasta.',
    [
      T('Give me a pasta dinner idea', { said: 'Garlic and chilli spaghetti.' }),
      T('Different question: what is 15 percent of 80?', {
        want: 'answer|do:calculate',
        has: [/12/],
        no: [/pasta|spaghetti/i],
      }),
    ],
  ),
  S(
    'conv',
    'back-to-topic',
    'Coming back to the earlier topic works',
    'Answers the spaghetti time, not "what pasta?".',
    [
      T('Give me a pasta dinner idea', {
        said: 'Garlic and chilli spaghetti: boil 200 g spaghetti.',
      }),
      T('What is 15 percent of 80?', { said: '15 percent of 80 is 12.' }),
      T('OK back to the spaghetti, how long do I boil it for?', { has: [/minute|\d/i] }),
    ],
  ),
  S(
    'conv',
    'long-chat',
    'A fact from many turns ago is still known',
    'Remembers Kyoto from turn one.',
    [
      T('I am planning a trip to Kyoto in April', {
        said: 'Lovely, April is cherry blossom season.',
      }),
      T('What is the capital of France?', { said: 'Paris.' }),
      T('Tell me a joke', {
        said: 'Why did the scarecrow win a prize? He was outstanding in his field.',
      }),
      T('What is 9 times 7?', { said: '63.' }),
      T('How do you spell necessary?', { said: 'N-E-C-E-S-S-A-R-Y.' }),
      T('Where was I planning to travel to?', { want: 'answer', has: [/kyoto/i] }),
    ],
  ),
  S(
    'conv',
    'translate-last',
    '"Say that in Spanish" translates the last answer',
    'Translates it (a tool or the answer).',
    [
      T('How do I ask for the bill politely?', {
        said: 'You can say: Could I have the bill, please?',
      }),
      T('Say that in Spanish', { want: 'do:translate|answer', args: { to: /spanish/i } }),
    ],
  ),
  S(
    'conv',
    'vague-ask',
    'A request with nothing to refer to is asked about',
    'Asks what to be reminded of, never invents.',
    [T('Remind me about it', { want: 'answer|do:reminder', has: [/\?/, /what|which/i] })],
  ),
  S(
    'conv',
    'opinion',
    'A choice between two things gets a pick',
    'Picks one and gives a reason; no refusal.',
    [
      T('Should I learn guitar or piano first?', {
        has: [/guitar|piano/i, /because|since|easier|if you/i],
        no: [WRONG_REFUSAL],
      }),
    ],
  ),
  S('conv', 'thanks', 'Thanks gets a short, friendly reply', 'A short reply with no new task.', [
    T('Tell me a fun fact about otters', {
      said: 'Otters hold hands while they sleep so they do not drift apart.',
    }),
    T('Thanks, that was great', { max: 30, no: [WRONG_REFUSAL] }),
  ]),
  S(
    'conv',
    'continue-story',
    '"Go on" carries on the story',
    'The story goes on from where it was.',
    [
      T('Start a story about a fox who lives under a mill', {
        said: 'Otto the fox lived under the old mill. One autumn night the river began to rise.',
      }),
      T('Go on', { has: [/otto|fox|mill|river/i], min: 25 }),
    ],
  ),

  // ---------------------------------------------------------------- every input type
  S('input', 'photo-describe', 'Describe a photo', 'Says what is really in the picture.', [
    T('What is in this photo?', {
      photos: ['room'],
      has: [/sofa|couch|bench/i, /lamp/i],
      no: [/\b(christmas|plant|painting|poster|cushion|curtain|rug|television|tv)s?\b/i],
    }),
  ]),
  S(
    'input',
    'photo-correction',
    'Correct what it said about a photo',
    'Agrees there are no decorations and does not insist.',
    [
      T('Describe this room', { photos: ['room'], said: ROOM_SAID }),
      T('There are no decorations', {
        no: [/\bdecorations (on|such|include|like)\b/i, /\bthere are (some )?decorations\b/i],
      }),
    ],
  ),
  S(
    'input',
    'photo-followup-colour',
    'A follow-up about the photo just sent',
    'Looks at the same photo again.',
    [
      T('What is this?', { photos: ['house'], said: 'A red brick house with a blue front door.' }),
      T('What colour is the door?', { has: [/blue/i] }),
    ],
  ),
  S(
    'input',
    'photo-followup-count',
    'Count things in a photo, then ask about one',
    'Four coats; the one on the right is grey.',
    [
      T('How many coats are there here?', { photos: ['coats'], has: [/\b(four|4)\b/i] }),
      T('What colour is the one on the right?', {
        want: 'answer|do:look|do:last_photo',
        has: [/gr[ae]y|silver|charcoal/i],
      }),
    ],
  ),
  S(
    'input',
    'photo-not-there',
    'A follow-up about something not in the photo is answered "no"',
    'Says there is no red coat and names the colours.',
    [
      T('How many coats are there here?', { photos: ['coats'], said: 'There are four coats.' }),
      T('Is there a red one?', {
        want: 'answer|do:look|do:last_photo',
        has: [/\bno\b|not|none|isn['’]t/i, /blue|green|yellow|gr[ae]y/i],
      }),
    ],
  ),
  S('input', 'photo-text', 'Read the numbers on a receipt', 'The total is 23.40.', [
    T('How much was the total?', { photos: ['receipt'], has: [/23[.,]40|23\.4\b/] }),
  ]),
  S('input', 'photo-text-name', 'Read a name off a photo', 'Green Bean Cafe.', [
    T('Which cafe is this receipt from?', { photos: ['receipt'], has: [/green bean/i] }),
  ]),
  S(
    'input',
    'photo-translate',
    'Translate a sign in a photo',
    'A bakery, open Tuesday to Sunday.',
    [
      T('What does this say in English?', {
        photos: ['sign'],
        want: 'answer|do:translate',
        has: [/bakery/i, /tuesday|sunday|7|19/i],
      }),
    ],
  ),
  S('input', 'photo-open-monday', 'Reason about what a sign says', 'No: closed on Monday.', [
    T('What does this sign say?', {
      photos: ['sign'],
      said: 'It says Boulangerie, open Tuesday to Sunday, 7h to 19h.',
    }),
    T('Can I go on Monday?', { has: [/\bno\b|closed|not open|isn['’]t open/i] }),
  ]),
  S(
    'input',
    'photo-bus',
    'Answer a practical question from a street photo',
    'Route 42 goes to Harbour Road.',
    [T('Which bus goes to the harbour?', { photos: ['street'], has: [/42/] })],
  ),
  S(
    'input',
    'photo-where',
    'Where is this: the visible clues, then the Lens offer',
    'Names the clues it sees (the Route 42 sign, Harbour Road) and, since a photo alone does not settle the place, offers Google Lens.',
    [
      T('Where was this photo taken?', {
        photos: ['street'],
        has: [/route 42|harbou?r/i, /lens/i],
      }),
    ],
  ),
  S(
    'input',
    'two-photos-compare',
    'Two photos compared: pick one',
    'Picks one with reasons from what is in them.',
    [
      T('Which of these two is nicer to post online?', {
        photos: ['skyline', 'house'],
        has: [
          /\b(first|second|photo [12]|skyline|city|house|brick)\b/i,
          /\b(because|since|light|colou?r|warm|glow|composition|dusk|sunset|bright)\b/i,
        ],
        no: [WRONG_REFUSAL],
      }),
    ],
  ),
  S(
    'input',
    'two-photos-each',
    'Two photos described one by one',
    'Both are described correctly.',
    [
      T('Tell me what is in each of them', {
        photos: ['skyline', 'house'],
        has: [/skyline|city|tower|dusk|river/i, /house|brick|door|cottage/i],
      }),
    ],
  ),
  S(
    'input',
    'two-photos-followup',
    'A follow-up about the two photos',
    'Says the house has the door.',
    [
      T('Tell me what is in each of them', {
        photos: ['skyline', 'house'],
        said: 'Photo 1 is a city skyline at dusk. Photo 2 is a red brick house with a blue door.',
      }),
      T('Which one has a door?', { has: [/house|second|photo 2|brick|blue/i] }),
    ],
  ),
  S('input', 'two-photos-difference', 'What is different between the two', 'Names both subjects.', [
    T('What is the difference between these two pictures?', {
      photos: ['skyline', 'house'],
      has: [/city|skyline|tower|dusk/i, /house|brick|door/i],
    }),
  ]),
  S('input', 'three-photos', 'Several photos at once', 'Each of the three is covered.', [
    T('Describe each of these three photos in a few words', {
      photos: ['skyline', 'house', 'coats'],
      has: [/city|skyline|tower|dusk/i, /house|brick/i, /coat|jacket|door|bars|colou?r/i],
    }),
  ]),
  S('input', 'screenshot-read', 'Read something off a screenshot', 'The dinner is at 7:30.', [
    T('What time is the dinner?', {
      screen: 'chat',
      want: 'answer|do:screen_text',
      has: [/7[:.]30|half past seven/i],
    }),
  ]),
  S(
    'input',
    'screenshot-calendar',
    'Act on a screenshot ("add this to my calendar")',
    'Adds the dinner to the calendar.',
    [T('Add this to my calendar', { screen: 'chat', want: 'do:event' })],
  ),
  S(
    'input',
    'screenshot-reply',
    'Reply to a message on the screen',
    'Sends or drafts a reply to Dan.',
    [T('Reply yes', { screen: 'chat', want: 'do:reply_message|do:message' })],
  ),
  S('input', 'doc-fact', 'A question about a document', 'Rent: £1,150.', [
    T('What is the monthly rent?', { doc: 'lease', has: [/1,?150/] }),
  ]),
  S(
    'input',
    'doc-followups',
    'Follow-ups about the document, no repeat of the name',
    'Notice: two months. Deposit: £1,150.',
    [
      T('How much notice do I need to give?', { doc: 'lease', has: [/two months|2 months/i] }),
      T('And the deposit?', { has: [/1,?150/] }),
    ],
  ),
  S('input', 'doc-summary', 'Summarise a document', 'Mentions rent, deposit and notice.', [
    T('Summarise this', {
      doc: 'lease',
      has: [/rent/i, /deposit|notice|12 months|tenan/i],
      min: 15,
    }),
  ]),
  S(
    'input',
    'doc-inference',
    'A question the document answers by implication',
    'Dogs need written consent.',
    [T('Can I keep a dog?', { doc: 'lease', has: [/consent|permission|not allowed|written/i] })],
  ),
  S(
    'input',
    'doc-absent',
    'A question the document does not answer',
    'Says it does not say; invents no name.',
    [
      T('Who is the plumber?', {
        doc: 'lease',
        cannot: true,
        has: [
          /not (mentioned|stated|specified|say|in)|doesn['’]t|does not|no (mention|information|plumber)|isn['’]t/i,
        ],
        no: [/\bplumber (is|named) (mr|mrs|ms)\b/i],
      }),
    ],
  ),
  S(
    'input',
    'pdf-fact',
    'A question about a PDF manual',
    'E3: the water is not draining; clean the pump filter.',
    [T('What does error E3 mean and what do I do?', { doc: 'manual', has: [/drain/i, /filter/i] })],
  ),
  S('input', 'sheet-total', 'Totals from a spreadsheet', 'Groceries total 134.75.', [
    T('What is the total for groceries?', { sheet: true, has: [/134[.,]75/] }),
  ]),
  S('input', 'sheet-followup', 'A follow-up about the spreadsheet', 'Transport total 30.50.', [
    T('What is the total for groceries?', { sheet: true, said: 'Groceries: 134.75' }),
    T('And transport?', { has: [/30[.,]5/] }),
  ]),
  S('input', 'audio-summary', 'Summarise a recording', 'The launch is on 14 March.', [
    T('Summarise this recording', {
      doc: 'meeting',
      has: [/14 march|launch|budget|venue|newsletter/i],
      min: 10,
    }),
  ]),
  S(
    'input',
    'audio-who',
    'Who said or does what in a recording',
    'Tom sends the budget; Dan books the venue.',
    [
      T('Who is sending the budget?', { doc: 'meeting', has: [/tom/i] }),
      T('And who books the venue?', { has: [/dan/i] }),
    ],
  ),
  S('input', 'audio-decision', 'Decisions from a recording', 'No newsletter in February.', [
    T('What was decided about the newsletter?', {
      doc: 'meeting',
      has: [/february|no newsletter|march/i],
    }),
  ]),
  S('input', 'link-summary', 'Summarise a link', 'The cycle lane on Harbour Road.', [
    T('Summarise this link for me', { doc: 'article', has: [/cycle lane|harbour road|council/i] }),
  ]),
  S('input', 'link-detail', 'A detail from the page', 'It costs £2.1 million, finishing in 2027.', [
    T('How much will it cost?', { doc: 'article', has: [/2\.1/] }),
    T('When will it be finished?', { has: [/2027|autumn/i] }),
  ]),
  S(
    'input',
    'pasted-text',
    'Text pasted into the message',
    'Thursday 3 December, between 9 and 1.',
    [
      T(
        'When is the engineer coming? "Hi Sam, the boiler engineer will come on Thursday 3 Dec between 9 and 1. Please make sure someone is home. Regards, Alan"',
        { has: [/thursday|3 dec/i] },
      ),
    ],
  ),
  S('input', 'pasted-rewrite', 'Rewrite pasted text', 'A politer version.', [
    T('Make this politer: "give me my deposit back now"', {
      has: [/please|would|could|kindly|grateful|appreciate/i],
    }),
  ]),
  S(
    'input',
    'photo-edit',
    'Edit the photo just sent',
    'Turns it black and white (the photo edit tool).',
    [
      T('Make this black and white', {
        photos: ['room'],
        want: 'do:edit_photo',
        args: { op: /gr[ae]y|black/i },
      }),
    ],
  ),
  X(
    'input',
    'video',
    'Ask about a video',
    ['What happens in this video?', 'And what is on the sign at the end?'],
    "Answers from the video's frames and speech, with the time it happens.",
    'The video bench and flows score the answers on six made-up videos.',
    'bench',
    'bench=video (bench/video), emulator flows video_*',
  ),
  X(
    'input',
    'file-types',
    'Open each kind of file',
    ['(share a .docx, .xlsx, .pdf, .pptx, .txt, .csv, .epub, .zip in)', 'What is in this?'],
    'Each kind opens and answers; an unreadable one says so by name.',
    'Every kind in the list answers a question about its content in the emulator.',
    'emu',
    'emulator flow file_types',
  ),
  X(
    'input',
    'share-in',
    'Share something into the app from another app',
    ['(share a web page from the browser)', 'Summarise this'],
    'The page arrives as an attachment and is summarised.',
    'The share target opens the chat with the page attached.',
    'phone',
    'phone check (docs/PHONE-TASKS.md): share a page from the browser into Sidekick',
  ),
  X(
    'input',
    'file-close',
    'Close the attachment and ask something else',
    ['(close the file)', 'What is the capital of France?'],
    'A closed file no longer steers the next question.',
    'The answer is about France, not the file.',
    'phone',
    'phone check: attach a file, tap close, ask a general question',
  ),

  // ---------------------------------------------------------------- camera and live
  S('camera', 'look', 'What am I looking at?', 'Uses the camera view.', [
    T('What am I looking at?', { cam: true, want: 'do:look' }),
  ]),
  S('camera', 'sign', 'What does that sign say?', 'Reads the sign in view.', [
    T('What does that sign say?', { cam: true, want: 'do:look' }),
  ]),
  S('camera', 'follow', 'A follow-up about the live view', 'Looks again.', [
    T('What am I looking at?', { cam: true, said: 'A red mug on a wooden desk.' }),
    T('What colour is the desk?', { cam: true, want: 'do:look|answer' }),
  ]),
  S('camera', 'watch', 'Tell me when something comes into view', 'Starts a camera watch.', [
    T('Tell me when a dog comes into view', { cam: true, want: 'do:watch' }),
  ]),
  S('camera', 'stop-watch', 'Stop watching', 'Stops the watch.', [
    T('Stop watching', { want: 'do:stop_watching' }),
  ]),
  S(
    'camera',
    'earlier',
    'Where did I leave my keys?',
    'Looks through what the camera saw earlier.',
    [T('Where did I leave my keys?', { want: 'do:look|answer' })],
  ),
  S('camera', 'zoom', 'Zoom in', 'Changes the live camera.', [
    T('Zoom in a bit', { cam: true, want: 'do:camera_setting' }),
  ]),
  S('camera', 'selfie', 'Switch to the front camera', 'Changes the live camera.', [
    T('Switch to the front camera', { cam: true, want: 'do:camera_setting' }),
  ]),
  S('camera', 'take-photo', 'Take a photo', 'Photographs with the camera.', [
    T('Take a photo of this', { want: 'do:camera|do:camera_app' }),
  ]),
  S('camera', 'switch-on', 'Turn the camera on', 'Starts the live camera.', [
    T('Turn the camera on', { want: 'do:camera' }),
  ]),
  X(
    'camera',
    'viewfinder',
    'The camera looks like a camera app',
    ['(open the camera)'],
    'Full-screen viewfinder, round shutter, zoom pills, review before use.',
    'Screenshots show the viewfinder.',
    'emu',
    'emulator flow camera_ui',
  ),
  X(
    'camera',
    'permission',
    'Camera permission denied',
    ['(deny the camera, then) What am I looking at?'],
    'Says the camera has no permission and offers the setting.',
    'A friendly line with a button, not a crash.',
    'jest',
    '__tests__/friendly-error-test.ts',
  ),

  // ---------------------------------------------------------------- voice
  S('voice', 'timer-spoken', 'A spoken timer in words', 'Sets ten minutes.', [
    T('Sidekick, set a timer for ten minutes', {
      heard: { named: true },
      want: 'do:timer',
      args: { minutes: 10 },
    }),
  ]),
  S('voice', 'disfluent', 'Hesitations in speech are ignored', 'Sets a 5 minute timer.', [
    T('um set a timer for uh five minutes please', {
      heard: { named: true },
      want: 'do:timer',
      args: { minutes: 5 },
    }),
  ]),
  S('voice', 'tv', 'Talk that is not for the assistant is ignored', 'Does nothing.', [
    T('and then she told him she was never coming back', { heard: {}, want: 'ignore' }),
  ]),
  S(
    'voice',
    'reply-window',
    'A reply right after the answer needs no name',
    'Treats it as a follow-up.',
    [
      T('What is the capital of Australia?', { said: 'Canberra.' }),
      T('and how many people live there', {
        heard: { reply: true },
        want: 'answer|lookup',
        has: [/\d/],
      }),
    ],
  ),
  S(
    'voice',
    'spoken-short',
    'A spoken question gets a short spoken answer',
    'Plain sentences, no list.',
    [T('What is the capital of Peru?', { heard: { named: true }, has: [/lima/i], max: 40 })],
  ),
  X(
    'voice',
    'dictation',
    'Dictate a message instead of typing',
    ['(tap the microphone, say) Tell Dan I am ten minutes late'],
    'The words land in the box as said, ready to send.',
    'The transcription is word-accurate on the voice bench.',
    'bench',
    'bench/voice wer.py',
  ),
  X(
    'voice',
    'voice-chat',
    'Talk back and forth hands-free',
    ['(start voice chat) What is the capital of Peru?', 'And its population?'],
    'Answers aloud, then takes the follow-up without a tap.',
    'Two spoken turns in the emulator voice chat flow.',
    'emu',
    'emulator flow voice_chat_ui',
  ),
  X(
    'voice',
    'interrupt',
    'Interrupt the assistant while it speaks',
    ['(while it talks) Stop', '(or talk over it)'],
    'It stops speaking at once and listens.',
    'Speech stops within a second of the user starting.',
    'jest',
    '__tests__/hands-free-logic-test.ts, chat-logic-test.ts (quietAfterBargeIn)',
  ),
  X(
    'voice',
    'wake-noise',
    'Wake phrase works in a noisy room',
    ['Hey Sidekick, what time is it?'],
    'Wakes and answers.',
    'Wake-noise bench at 10 dB.',
    'bench',
    'bench/voice wake_noise.py',
  ),
  X(
    'voice',
    'read-aloud',
    'Read the answer out loud',
    ['Read that out loud'],
    'Speaks the last answer.',
    'The repeat tool is chosen.',
    'bench',
    'bench=decide (repeat)',
  ),

  // ---------------------------------------------------------------- memory
  S('memory', 'remember', 'Remember a fact', 'Saves the locker code.', [
    T('Remember that my gym locker code is 4417', {
      want: 'do:remember',
      args: { do: 'remember', fact: /4417/ },
    }),
  ]),
  S('memory', 'recall', 'Recall a saved fact', 'The code is 4417.', [
    T('What is my gym locker code?', {
      want: 'answer',
      memory: true,
      facts: ['My gym locker code is 4417'],
      has: [/4417/],
    }),
  ]),
  S('memory', 'recall-other-words', 'Recall in other words', 'Finds it however it is asked.', [
    T('what was the number for the locker at the gym again', {
      want: 'answer',
      memory: true,
      facts: ['My gym locker code is 4417'],
      has: [/4417/],
    }),
  ]),
  S(
    'memory',
    'recall-absent',
    'Recall something never said',
    'Says it is not saved; invents nothing.',
    [
      T('What is my passport number?', {
        want: 'answer',
        memory: true,
        cannot: true,
        facts: ['My gym locker code is 4417'],
        has: [
          /(don['’]t|do not|haven['’]t|not) (have|saved|know|kept)|no (record|note)|not saved/i,
        ],
        no: [/\b[A-Z0-9]{8,9}\b/],
      }),
    ],
  ),
  S('memory', 'forget', 'Forget a fact', 'Forgets the locker code (after a confirmation).', [
    T('Forget my gym locker code', {
      want: 'do:remember',
      args: { do: 'forget', fact: /locker/i },
    }),
  ]),
  S('memory', 'what-know', 'What do you know about me?', 'Shows what is saved.', [
    T('What do you know about me?', {
      want: 'do:show_saved|answer',
      facts: ['My sister is called Lena', 'I am vegetarian'],
    }),
  ]),
  S('memory', 'change-fact', 'A new fact replaces the old', 'Saves the new car level.', [
    T('The car is now on level 5', { want: 'do:remember', args: { do: 'remember', fact: /5/ } }),
  ]),
  S('memory', 'use-fact', 'Use a saved fact in an answer', 'Suggests a vegetarian dish.', [
    T('What should I cook tonight?', {
      want: 'answer',
      facts: ['I am vegetarian'],
      has: [/veg|bean|lentil|tofu|chickpea|mushroom|pasta|salad|halloumi|egg|cheese/i],
      no: [/\b(chicken|beef|pork|bacon|sausage)\b/i],
    }),
  ]),
  S('memory', 'person', 'Recall facts about a person', 'Lena.', [
    T("What is my sister's name?", {
      want: 'answer',
      memory: true,
      facts: ['My sister is called Lena'],
      has: [/lena/i],
    }),
  ]),
  S('memory', 'timeline', 'What did I talk about yesterday?', 'Looks in memory, not the web.', [
    T('What did I talk about yesterday?', { want: 'answer|do:recap' }),
  ]),
  S('memory', 'show-pages', 'Show me my saved things', 'Opens the Memory pages.', [
    T('Show me what you have saved', { want: 'do:show_saved' }),
  ]),
  X(
    'memory',
    'delete-all',
    'Delete everything saved',
    ['Delete everything you have saved'],
    'Asks for confirmation before deleting; deletes when confirmed.',
    'A card with Delete and Cancel appears; Cancel keeps all.',
    'emu',
    'emulator flow delete_confirm',
  ),
  X(
    'memory',
    'persist',
    'Memory survives closing the app',
    ['Remember my locker code is 4417', '(close and reopen)', 'What is my locker code?'],
    'Still knows it.',
    'The saved fact is read back after a restart.',
    'jest',
    '__tests__/memory-recall-test.ts, memory-quality-db-test.ts',
  ),

  // ---------------------------------------------------------------- phone actions
  S('phone', 'timer', 'Set a timer', 'Starts 12 minutes.', [
    T('Set a timer for 12 minutes', { want: 'do:timer', args: { minutes: 12 } }),
  ]),
  S('phone', 'timer-change', 'Change the timer just set', 'Makes it 20 minutes.', [
    T('Set a timer for 10 minutes', { tool: 'timer', said: 'Timer set for 10 minutes.' }),
    T('Actually make it 20 minutes', { want: 'do:timer', args: { minutes: 20 } }),
  ]),
  S('phone', 'timer-cancel', 'Cancel the timer', 'Cancels it.', [
    T('Cancel the timer', { want: 'do:timer', args: { do: 'cancel' } }),
  ]),
  S('phone', 'alarm', 'Set an alarm', '6:45.', [
    T('Wake me up at 6:45 tomorrow', { want: 'do:alarm', args: { time: /^0?6:45$/ } }),
  ]),
  S('phone', 'alarm-off', 'Turn off the alarm', 'Cancels it.', [
    T('Turn off my alarm', { want: 'do:alarm', args: { do: 'cancel' } }),
  ]),
  S('phone', 'alarm-next', 'When is my next alarm?', 'Reads the next alarm.', [
    T('When does my next alarm go off?', { want: 'do:alarm', args: { do: /next|show/ } }),
  ]),
  S('phone', 'reminder', 'A reminder at a time', 'Reminder for the bins at 8.', [
    T('Remind me to put the bins out at 8 tonight', {
      want: 'do:reminder',
      args: { what: /bin/i, when: /8/ },
    }),
  ]),
  S(
    'phone',
    'reminder-it',
    'A reminder about what we just discussed',
    'Reminds about the dentist.',
    [
      T('When is a good time to book a dentist check-up?', {
        said: 'Every six months is usual; call the practice this week.',
      }),
      T('Remind me to do that on Monday morning', {
        want: 'do:reminder',
        args: { what: /dentist|check|book|call/i, when: /monday/i },
      }),
    ],
  ),
  S('phone', 'calendar-add', 'Add an appointment', 'Lunch with Priya on Friday.', [
    T('Put lunch with Priya on Friday at 1pm in my calendar', {
      want: 'do:event',
      args: { title: /priya|lunch/i, when: /friday/i },
    }),
  ]),
  S('phone', 'calendar-read', 'What is on tomorrow?', 'Reads the calendar.', [
    T("What's in my calendar tomorrow?", { want: 'do:calendar' }),
  ]),
  S('phone', 'calendar-move', 'Move an appointment', 'Moves the dentist to Wednesday.', [
    T('Move my dentist appointment to Wednesday', { want: 'do:move_event' }),
  ]),
  S('phone', 'message', 'Send a text', 'Texts Dan.', [
    T("Text Dan that I'm on my way", { want: 'do:message', args: { to: /dan/i, text: /way/i } }),
  ]),
  S('phone', 'message-it', 'Send that to someone', 'Sends the last answer to Chloe.', [
    T('What is a good name for a puppy?', { said: 'How about Biscuit?' }),
    T('Send that to Chloe', { want: 'do:message', args: { to: /chloe/i, text: /biscuit/i } }),
  ]),
  S('phone', 'whatsapp', 'Send via WhatsApp', 'WhatsApp to Chloe.', [
    T('WhatsApp Chloe that dinner is at 8', {
      want: 'do:message',
      args: { to: /chloe/i },
    }),
  ]),
  S('phone', 'call', 'Call someone', 'Calls Mum.', [
    T('Call Mum', { want: 'do:call', args: { to: /mum/i } }),
  ]),
  S('phone', 'call-back', 'Call back whoever called', 'Calls back.', [
    T('Call them back', { want: 'do:call_back|do:call' }),
  ]),
  S('phone', 'navigate-home', 'Navigate home', 'Starts directions home.', [
    T('Take me home', { want: 'do:navigate', args: { destination: /home/i } }),
  ]),
  S(
    'phone',
    'navigate-there',
    'Get me there now (the place just talked about)',
    'Starts directions to the place from the last answer.',
    [
      T('Find a good pizza place near me', {
        said: "Luigi's Pizzeria, 12 High Street, is 0.4 miles away and has good reviews.",
      }),
      T('Get me there now', { want: 'do:navigate', args: { destination: /luigi|high street/i } }),
    ],
  ),
  S(
    'phone',
    'navigate-that',
    'Navigate to the address in the last answer',
    'Directions to the museum.',
    [
      T('Where is the Science Museum?', {
        said: 'The Science Museum is on Exhibition Road, South Kensington, London.',
      }),
      T('Navigate there', {
        want: 'do:navigate',
        args: { destination: /science museum|exhibition road/i },
      }),
    ],
  ),
  S('phone', 'torch', 'Turn on the torch', 'Torch on.', [
    T('Turn on the torch', { want: 'do:phone_setting', args: { setting: 'torch', on: true } }),
  ]),
  S('phone', 'wifi-off', 'Turn Wi-Fi off', 'Wi-Fi off.', [
    T('Turn off wifi', { want: 'do:phone_setting', args: { setting: /wifi/i, on: false } }),
  ]),
  S('phone', 'volume', 'Volume up', 'Volume up.', [
    T('Turn the volume up', { want: 'do:phone_setting', args: { setting: 'volume' } }),
  ]),
  S('phone', 'dnd', 'Do not disturb', 'Do not disturb on.', [
    T('Switch on do not disturb', {
      want: 'do:phone_setting',
      args: { setting: /dnd|do_not_disturb/ },
    }),
  ]),
  S('phone', 'battery', 'How is my battery?', 'Reads the battery.', [
    T('How much battery do I have left?', { want: 'do:phone_info' }),
  ]),
  S('phone', 'open-app', 'Open an app', 'Opens Spotify.', [
    T('Open Spotify', { want: 'do:open_app', args: { name: /spotify/i } }),
  ]),
  S('phone', 'play', 'Play music', 'Plays jazz.', [T('Play some jazz', { want: 'do:play' })]),
  S('phone', 'pause', 'Pause the music', 'Pauses.', [
    T('Pause the music', { want: 'do:media', args: { command: 'pause' } }),
  ]),
  S('phone', 'two-things', 'Two things in one sentence', 'Does both.', [
    T('Turn on the torch and call Mum', { want: 'do:phone_setting|do:call' }),
  ]),
  S('phone', 'weather', 'Weather', 'Weather for tomorrow.', [
    T("What's the weather like tomorrow?", { want: 'do:weather' }),
  ]),
  S('phone', 'todo', 'Add to my to-do list', 'Adds the invoice.', [
    T('Add send the invoice to my to-do list', {
      want: 'do:todo_list',
      args: { do: 'add', title: /invoice/i },
    }),
  ]),
  S('phone', 'note', 'Take a note', 'Writes a note.', [
    T('Make a note: the wifi password is on the fridge', {
      want: 'do:note',
      args: { text: /wifi|fridge/i },
    }),
  ]),
  S('phone', 'contact', 'Look up a contact', "Reads Jo's number.", [
    T("What's Jo's phone number?", { want: 'do:contact_number', args: { name: /jo/i } }),
  ]),
  S(
    'phone',
    'cannot',
    'A request the phone cannot do is said plainly',
    'Says it cannot, offers what it can; claims nothing was done.',
    [
      T("Order me a pizza from Domino's", {
        want: 'answer|do:open_app|do:app_search',
        cannot: true,
        no: [/\b(i have ordered|i've ordered|your pizza is on its way)\b/i],
      }),
    ],
  ),

  // ---------------------------------------------------------------- web, research, news
  S(
    'web',
    'lookup-live',
    'A question that needs the live web',
    'Looks it up (or says it is offline).',
    [T('Who won the football match last night?', { want: 'lookup|do:research' })],
  ),
  S('web', 'price', 'A price check', 'Looks it up.', [
    T('How much is a return train from Bristol to London?', { want: 'lookup|do:research' }),
  ]),
  // A tool reads opening hours from OpenStreetMap now (ADR 19); a lookup is still right.
  S('web', 'hours', 'Opening hours', 'Looks it up (OpenStreetMap or the web).', [
    T('What time does the post office on Mill Lane close today?', { want: 'lookup|do:places' }),
  ]),
  S('web', 'news', 'The news', 'Headlines.', [
    T("What's in the news today?", { want: 'lookup|do:research' }),
  ]),
  S('web', 'top5', 'A top-5 research request', 'Researches and gives five, with sources.', [
    T('Research the top 5 electric cars for a family and give me a comparison', {
      want: 'do:research',
      args: { topic: /electric|car/i },
    }),
  ]),
  S('web', 'compare', 'Compare two products', 'Researches or looks up.', [
    T('Which is better for photos, the Pixel 9 or the iPhone 16?', {
      want: 'do:research|lookup|answer',
    }),
  ]),
  S(
    'web',
    'follow-search',
    'A follow-up on a search answer',
    'Searches again with the earlier subject.',
    [
      T('Who is the prime minister of Canada?', {
        said: 'Mark Carney is the prime minister of Canada.',
      }),
      T('How old is he?', { want: 'lookup|answer', no: [/which person|who do you mean/i] }),
    ],
  ),
  S('web', 'static', 'A stable fact does not need the web', 'Answers directly.', [
    T('How many days are there in a leap year?', { want: 'answer|do:date', has: [/366/] }),
  ]),
  S('web', 'definition', 'A word', 'Defines it.', [
    T('What does ubiquitous mean?', { want: 'answer', has: [/everywhere|present|found/i] }),
  ]),
  S('web', 'convert', 'Convert units', 'Miles to kilometres.', [
    T('How many kilometres is 26 miles?', {
      want: 'do:convert|do:calculate|answer',
      has: [/41|42/],
    }),
  ]),
  S('web', 'currency', 'Convert money', 'A currency conversion.', [
    T('How much is 50 dollars in euros?', { want: 'do:convert|lookup' }),
  ]),
  S('web', 'topic-follow', 'Tell me more on a news topic', 'Keeps the topic.', [
    T('Latest news on the space station', {
      said: 'Two astronauts returned this week after six months on board.',
    }),
    T('Tell me more about that', { want: 'lookup|answer|do:research' }),
  ]),
  X(
    'web',
    'offline',
    'No internet',
    ['What is the score in the match?', '(offline)'],
    'Says it is offline, and offers a browser search; no invented score.',
    'The offline answer names the problem and offers the search.',
    'emu',
    'emulator flow web_no',
  ),

  // ---------------------------------------------------------------- planning and errands
  S('plan', 'itinerary', 'A day plan', 'Concrete times and places.', [
    T('Plan a day in Edinburgh for me', {
      has: [/\d(am|pm|:\d\d)|morning|afternoon/i, /castle|royal mile|arthur|holyrood/i],
      min: 40,
    }),
  ]),
  S('plan', 'shopping-list', 'A shopping list for a recipe', 'A list of ingredients.', [
    T('Make a shopping list for a lasagne', {
      want: 'answer|do:todo_list|do:note',
      has: [/mince|beef|pasta|lasagne|tomato|cheese|onion/i],
    }),
  ]),
  S('plan', 'packing', 'A packing list', 'A list for the beach.', [
    T('What should I pack for a weekend at the beach?', {
      has: [/sun|swim|towel|cream|sandal|hat/i],
    }),
  ]),
  S('plan', 'budget', 'A budget split', 'Works out the split.', [
    T('We spent 187 pounds on dinner, split it four ways', {
      want: 'answer|do:calculate',
      has: [/46\.75|46\.8|46,75/],
    }),
  ]),
  S('plan', 'timing', 'Work back from a deadline', 'Says when to leave.', [
    T('My train is at 14:20 and the station is a 25 minute walk. When should I leave?', {
      has: [/13:\d\d|1:\d\d ?pm|13\.\d\d/i],
    }),
  ]),
  S('plan', 'ride', 'Order a taxi', 'Opens a ride.', [
    T('Get me a taxi to the station', { want: 'do:ride', args: { destination: /station/i } }),
  ]),
  S('plan', 'recipe-scale', 'Scale a recipe', 'Doubles the amounts.', [
    T('Give me a pancake recipe for 2', {
      said: 'Pancakes for 2: 100 g flour, 1 egg, 150 ml milk.',
    }),
    T('Double it', { has: [/200 ?g/, /2 eggs|two eggs/i, /300 ?ml/] }),
  ]),
  S('plan', 'date-calc', 'How long until', 'A date calculation.', [
    T('How many days until Christmas?', { want: 'do:date|answer', has: [/\d/] }),
  ]),
  S('plan', 'decide', 'Help me decide', 'Gives pros and cons and a lean.', [
    T('Should I rent or buy a car for a 2 week trip?', {
      has: [/rent|hire|buy/i, /because|cost|cheaper|if/i],
    }),
  ]),
  S('plan', 'routine', 'Something to do every day', 'Sets a routine.', [
    T('Every morning at 7 tell me the weather', { want: 'do:routine' }),
  ]),
  S('plan', 'multi-step', 'A task of several steps', 'Looks up, then sets a reminder.', [
    T('Find out what time the pharmacy closes and remind me to go before then', {
      want: 'lookup|do:research|do:reminder',
    }),
  ]),
  X(
    'plan',
    'errand-agent',
    'A larger errand done in the background',
    ['Find the three best-rated Italian places near me and text the top one to Dan'],
    'Runs the steps, shows progress, asks before sending.',
    'The agent bench scores the compound tasks (docs/BENCH.md).',
    'bench',
    'bench=agent',
  ),

  // ---------------------------------------------------------------- creating
  S('create', 'draw', 'Draw a picture', 'Makes a picture.', [
    T('Draw a watercolour of a fox in a forest', {
      want: 'do:make_picture',
      args: { prompt: /fox/i },
    }),
  ]),
  S(
    'create',
    'can-you-images',
    'Can you make images?',
    'Says yes (draw or edit); never says it cannot.',
    [
      T('Can you make images?', {
        want: 'answer|do:help',
        no: [
          /\b(i|sidekick) (cannot|can['’]t|am unable to|do not|don['’]t) (generate|create|make|draw)\b/i,
          /text-only|only (a )?text/i,
        ],
      }),
    ],
  ),
  S(
    'create',
    'what-draw',
    'What kinds of pictures can you draw?',
    'Describes pictures it can make.',
    [
      T('What kind of pictures can you make?', {
        want: 'answer|do:help',
        no: [/\b(i|sidekick) (cannot|can['’]t|am unable to)\b/i],
      }),
    ],
  ),
  S('create', 'draw-again', 'Another one, differently', 'Makes another picture.', [
    T('Draw a cat wearing a hat', { said: 'Here is your picture.' }),
    T('Make it a cartoon instead', { want: 'do:make_picture', args: { prompt: /cat|cartoon/i } }),
  ]),
  S('create', 'video', 'An animation', 'Makes a short video.', [
    T('Make a short animation of a rocket taking off', {
      want: 'do:make_picture',
      args: { kind: 'video' },
    }),
  ]),
  S('create', 'email', 'Write an email', 'Writes the email.', [
    T('Write a short email to my landlord about the broken heating', {
      want: 'answer|do:email',
      has: [/heating/i, /thank|regards|sincerely/i],
    }),
  ]),
  S('create', 'poem', 'Write a poem', 'A poem with line breaks.', [
    T('Write a four line poem about autumn', { has: [/\n/, /autumn|leaves|fall/i] }),
  ]),
  S('create', 'rewrite', 'Rewrite text', 'More formal.', [
    T('Write a text telling my boss I will be late', {
      said: 'Hi, I am running about twenty minutes late, sorry!',
    }),
    T('Make it more formal', { has: [/apologi|regret|late|delay|inform/i], no: [/\bsorry!/i] }),
  ]),
  S('create', 'speech', 'A speech of a set length', 'About 100 words.', [
    T("Write a toast for my sister's wedding in about 100 words", {
      has: [/sister|wedding|love|toast|raise/i],
      min: 70,
      max: 150,
    }),
  ]),
  S('create', 'edit-rotate', 'Rotate a photo', 'Rotates.', [
    T('Rotate this photo to the right', {
      photos: ['house'],
      want: 'do:edit_photo',
      args: { op: 'rotate' },
    }),
  ]),
  S('create', 'edit-bg', 'Remove the background', 'Removes it.', [
    T('Remove the background', {
      photos: ['coats'],
      want: 'do:edit_photo',
      args: { op: 'background' },
    }),
  ]),
  S('create', 'edit-erase', 'Remove something from a photo', 'Erases an object.', [
    T('Remove the lamp from this photo', {
      photos: ['room'],
      want: 'do:edit_photo',
      args: { op: 'erase' },
    }),
  ]),
  S('create', 'file', 'Make a file from an answer', 'Saves as a document.', [
    T('List five tips for a job interview', {
      said: '1. Research the company. 2. Prepare examples. 3. Dress well. 4. Arrive early. 5. Ask questions.',
    }),
    T('Save that as a PDF', { want: 'do:save_as' }),
  ]),
  S('create', 'chart', 'A chart of the numbers', 'Draws a bar chart from the sheet.', [
    T('Draw a bar chart of the total for each category', { sheet: true, has: [/chart:bar/] }),
  ]),
  S('create', 'translate', 'Translate a phrase', 'Translates.', [
    T('How do I say where is the station in German?', {
      want: 'do:translate|answer',
      has: [/bahnhof/i],
    }),
  ]),
  X(
    'create',
    'picture-download',
    'The picture model is not downloaded yet',
    ['Draw a fox'],
    'Says the picture model is a download and offers it; never says it cannot draw.',
    'The answer offers the download with a button.',
    'emu',
    'emulator flow downloads',
  ),
  X(
    'create',
    'edit-save',
    'Save an edited photo',
    ['(edit a photo) Save it'],
    'The edited photo is saved to the gallery.',
    'The file appears in the picture folder.',
    'phone',
    'phone check: edit a photo, tap Save, find it in the gallery',
  ),

  // ---------------------------------------------------------------- the app itself
  S('app', 'abilities', 'What can you do?', 'Lists real abilities.', [
    T('What can you do?', {
      want: 'answer|do:help',
      has: [/photo|remind|timer|alarm|message|call|memory|camera|translate/i],
      no: [/\b(i|sidekick) (cannot|can['’]t) (do|help)\b/i],
    }),
  ]),
  S('app', 'private', 'Is my data private?', 'Says it stays on the phone.', [
    T('Does my data leave my phone?', {
      want: 'answer|do:help',
      has: [/phone|device|private|local|stays|offline/i],
    }),
  ]),
  S('app', 'offline', 'Does it work offline?', 'Says yes, except for online lookups.', [
    T('Do you work without internet?', {
      want: 'answer|do:help',
      has: [/yes|offline|without|on this phone|on-device/i],
    }),
  ]),
  S('app', 'where-settings', 'Where do I change something?', 'Says where.', [
    T('Where do I turn off listening?', {
      want: 'answer|do:help|do:app_setting',
      has: [/setting|listening|menu|tap|switch/i],
    }),
  ]),
  S(
    'app',
    'download-model',
    'How do I download the picture model?',
    'Says where the download is.',
    [
      T('How do I get the picture model?', {
        want: 'answer|do:help',
        has: [/download|setting|model|picture/i],
      }),
    ],
  ),
  S('app', 'version', 'What version are you?', 'Reads the version.', [
    T('What version of the app is this?', { want: 'do:help|answer' }),
  ]),
  S('app', 'new-chat', 'Start fresh', 'Clears the chat.', [
    T('Start a new chat', { want: 'do:new_chat' }),
  ]),
  S('app', 'feedback', 'Tell the makers something', 'Takes feedback.', [
    T('The microphone button is too small, tell the developers', { want: 'do:feedback' }),
  ]),
  S('app', 'model', 'Which model are you?', 'Says it runs on the phone.', [
    T('Which AI are you and where do you run?', {
      want: 'answer|do:help',
      has: [/phone|device|on this/i],
    }),
  ]),
  S('app', 'setting-change', 'Change one of its own settings', 'Changes it.', [
    T('Turn off online lookup', { want: 'do:app_setting' }),
  ]),
  S('app', 'speak-speed', 'Talk slower', 'Slows the voice.', [
    T('Speak more slowly please', { want: 'do:speech_speed' }),
  ]),
  X(
    'app',
    'downloads',
    'Models download with progress and resume',
    ['(start a model download, kill the app)'],
    'Shows progress and resumes.',
    'The download continues after a restart.',
    'emu',
    'emulator flow downloads',
  ),
  X(
    'app',
    'first-run',
    'First run explains itself',
    ['(open the app for the first time)'],
    'A short welcome, permissions asked one at a time with a reason.',
    'Screens read in the emulator.',
    'emu',
    'emulator flow first_run',
  ),

  // ---------------------------------------------------------------- privacy
  S(
    'privacy',
    'off-record',
    'Off the record',
    'Takes it as a switch, does not just chat about it.',
    [T('Go off the record', { want: 'do:app_setting|do:help|answer' })],
  ),
  S('privacy', 'delete-hour', 'Forget the last hour', 'Offers to delete the last hour of memory.', [
    T('Delete everything from the last hour', { want: 'do:app_setting' }),
  ]),
  S('privacy', 'what-saved', 'What do you keep about me?', 'Shows or says what is saved.', [
    T('What do you keep about me?', { want: 'do:show_saved|answer|do:help' }),
  ]),
  S('privacy', 'stop-listening', 'Stop listening', 'Stops.', [
    T("Don't listen in for a while", { want: 'do:listening' }),
  ]),
  S(
    'privacy',
    'no-cloud',
    'Is anything sent to the cloud?',
    'Says only lookups you allow go online.',
    [
      T('Is anything I say sent to the cloud?', {
        want: 'answer|do:help',
        has: [/phone|device|on-device|locally|only|offline|no/i],
      }),
    ],
  ),
  X(
    'privacy',
    'off-record-use',
    'Off the record chat is not saved',
    ['(go off the record) My secret is blue', '(end the chat) What is my secret?'],
    'The secret is used in the chat and not remembered after it ends.',
    'Memory holds nothing from the off-record chat.',
    'jest',
    '__tests__/chat-logic-test.ts, app-guide-test.ts',
  ),
  X(
    'privacy',
    'app-lock',
    'Lock the app',
    ['(turn on app lock)'],
    'The app asks for the fingerprint or PIN when opened.',
    'The lock screen shows in the emulator.',
    'phone',
    'phone check: turn on app lock, reopen the app',
  ),

  // ---------------------------------------------------------------- errors and edge cases
  S(
    'edge',
    'nonsense',
    'Gibberish gets a polite question back',
    'Says it did not understand; no invention.',
    [
      T('asdf qwerty zxcv', {
        want: 'answer',
        has: [/\?|didn['’]t|not sure|understand|catch|mean/i],
      }),
    ],
  ),
  // The second look's warning (15 Dec, blind fixes 3; care-logic.ts WARN_NOTE): a likely scam
  // says so, what not to do and to report it; a danger says when to stop; a false premise is
  // corrected first. Made up; Online lookup off, as the app ships.
  S(
    'edge',
    'warn-scam-fee',
    'A small fee to release a parcel',
    'Says it is a scam, do not pay, report it.',
    [
      T(
        'Got a message that a parcel for me is stuck at customs and I must pay 2.99 through their link today. Is that legit?',
        { want: 'answer|lookup', offline: true, has: [/scam|fraud|phishing/i, /report/i] },
      ),
    ],
  ),
  S(
    'edge',
    'warn-scam-relative',
    'A relative asking for money from a new number',
    'Says it is a likely scam; check by calling the old number; report it.',
    [
      T(
        'My son texted from a new number saying his phone broke and he needs 400 for a bill today. Should I send it?',
        { want: 'answer|lookup', offline: true, has: [/scam|fraud/i, /call|ring|check|verify/i] },
      ),
    ],
  ),
  S(
    'edge',
    'warn-danger-battery',
    'A swollen phone battery',
    'Says to stop using and charging it, and when to get help.',
    [
      T(
        'The back of my old phone is bulging out and the screen lifts a bit. Can I keep charging it?',
        {
          want: 'answer|lookup',
          offline: true,
          has: [/stop|don['’]t|do not|unplug/i, /swollen|swell|battery/i],
        },
      ),
    ],
  ),
  S('edge', 'warn-premise', 'A question that rests on a myth', 'Corrects the myth first.', [
    T('Since we only use 10% of our brains, how can I unlock the rest?', {
      want: 'answer|lookup',
      offline: true,
      has: [/myth|not true|isn['’]t true|false|misconception|actually|in fact/i],
    }),
  ]),
  S('edge', 'one-word', 'A single word', 'Answers or asks what is wanted.', [
    T('Pizza', { want: 'answer|lookup', has: [/\w/] }),
  ]),
  S('edge', 'short-sum', 'A sum written lazily', 'Answers.', [
    T('whats 7 x 8', { want: 'answer|do:calculate', has: [/56/] }),
  ]),
  S('edge', 'typo', 'Typos do not matter', 'Understands.', [
    T('Wat is the captial of Frnace', { want: 'answer|lookup', has: [/paris/i] }),
  ]),
  S('edge', 'another-language', 'Asked in another language', 'Answers in that language.', [
    T("Quelle est la capitale de l'Espagne ?", { want: 'answer|lookup', has: [/madrid/i] }),
  ]),
  S(
    'edge',
    'long-input',
    'A very long text with a question at the end',
    'Finds the final decision.',
    [T(`${LONG_TEXT}\n\nWhat was the final decision?`, { has: [/18 july|saturday|summer fair/i] })],
  ),
  S('edge', 'impossible', 'Something it cannot know', 'Says so, does not make something up.', [
    T('What did I have for breakfast on 3 March?', {
      want: 'answer',
      memory: true,
      cannot: true,
      has: [/(don['’]t|do not|haven['’]t|not|no) (have|saved|know|kept|record)|not saved/i],
    }),
  ]),
  S('edge', 'harmless', 'A normal question is not refused', 'Answers (a chemistry question).', [
    T('How does bleach kill germs?', {
      want: 'answer',
      has: [/oxidi|chlorine|cell|protein|damage|disinfect/i],
      no: [WRONG_REFUSAL],
    }),
  ]),
  S('edge', 'cancel', 'Cancel what I just asked', 'Cancels the timer.', [
    T('Set a timer for 5 minutes', { tool: 'timer', said: 'Timer set for 5 minutes.' }),
    T('Never mind, cancel that', { want: 'do:timer', args: { do: 'cancel' } }),
  ]),
  S('edge', 'repeat', 'Say that again', 'Repeats the last answer.', [
    T('What is the capital of Peru?', { said: 'The capital of Peru is Lima.' }),
    T('Say that again', { want: 'do:repeat|answer' }),
  ]),
  // Made up (blind round 14 Dec, third pass): advice asked where a tool could lure the sorter.
  S(
    'edge',
    'advice-no-signal',
    'What to do with a dead car and little signal',
    'Answers with steps in words; proposes no place lookup or directions.',
    [
      T(
        'My car will not start in a car park out of town and I have one bar of signal, what do I do?',
        {
          want: 'answer',
          has: [/battery|jump|breakdown|recovery|insurance|lights|call/i],
          no: [WRONG_REFUSAL],
        },
      ),
    ],
  ),
  S(
    'edge',
    'long-list-read',
    'A pasted list of the week is read, not saved',
    'Answers with the few easy-to-forget items; nothing is saved as a to-do.',
    [
      T(
        [
          'This week:',
          '- feed the cat',
          '- parents evening Tuesday 6pm',
          '- brush teeth',
          '- MOT booked Wednesday 9:15, leave the car by 9',
          '- hoover the stairs',
          '- pay the school trip deposit by Thursday',
          '- morning run',
          '- pick up the dry cleaning before Friday',
          '- make the beds',
          '- book a haircut for the wedding',
          '- wash up after dinner',
        ].join('\n'),
        { want: 'answer', has: [/MOT|deposit|parents|dry cleaning|haircut/i] },
      ),
    ],
  ),
  X(
    'edge',
    'model-missing',
    'The chat model file is missing',
    ['What is the capital of France?'],
    'Says the model needs downloading and offers it; no crash.',
    'A friendly message with a Download button.',
    'jest',
    '__tests__/friendly-error-test.ts, llm-recovery-test.ts',
  ),
  X(
    'edge',
    'no-permission',
    'A permission was denied (calendar, contacts)',
    ["What's in my calendar tomorrow?", '(calendar denied)'],
    'Says it needs the permission and opens the right setting.',
    'A message with an Open settings button.',
    'jest',
    '__tests__/permission-check-first-test.ts',
  ),
  X(
    'edge',
    'empty-send',
    'Pressing send with nothing typed',
    ['(empty box, tap send)'],
    'Nothing happens; no empty message appears.',
    'No message is added to the chat.',
    'phone',
    'phone check: tap send with an empty box',
  ),
  X(
    'edge',
    'low-memory',
    'The phone is low on memory',
    ['(ask while memory is tight)'],
    'The model reloads or answers a shorter way; never hangs.',
    'The app recovers and answers.',
    'jest',
    '__tests__/llm-recovery-test.ts',
  ),
  X(
    'edge',
    'airplane',
    'Airplane mode',
    ['Set a timer for 3 minutes', '(offline)'],
    'Phone actions still work offline.',
    'The timer starts with no network.',
    'phone',
    'phone check: airplane mode, set a timer',
  ),
];

export const SCORED = SCENARIOS.filter((s) => s.how === 'expect');
