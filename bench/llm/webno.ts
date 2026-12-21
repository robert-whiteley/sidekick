/**
 * Browser-link bench: with online lookup off, does an offline answer get "Search the web in your
 * browser"? Made-up questions, each with an offline answer, in three sets (cases, held, held2).
 * Two scores, both with the app's own prompts and parsers (src/web/lookup-logic.ts):
 *   check  the NO / ME / WEB check alone on every case;
 *   path   the app's whole path: the sorter (decideRequest) first, then the check only when
 *          webOfferCheckWanted says it runs (a lookup shows the link anyway; a memory question
 *          or a phone tool skips it, and a tool pick is left out of the score).
 * The set `looked` is answers written from an online lookup's sources (Online on): WEB opens the
 * search window by itself (docs/decisions/0018), so a wrong WEB opens it needlessly and a wrong NO
 * leaves the person with the link only. The check always runs after a lookup, so its path is the
 * check alone (no sorter).
 */
import { decideRequest } from '@/engine/decide';
import { askLlm } from '@/engine/llm';
import {
  WEB_OFFER_MAX_TOKENS,
  WEB_OFFER_SYSTEM,
  webOfferCheckWanted,
  webOfferPrompt,
  wantsWebOffer,
} from '@/web/lookup-logic';

import { frac, Replay } from './replay';

jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => null,
}));

type Case = [question: string, answer: string, want: 'WEB' | 'NO'];

/** Answers written from an online lookup's sources (Online on). */
const LOOKED = 'looked';

const SETS: Record<string, Case[]> = {
  cases: [
    // The user's own life: always NO, whatever the answer says.
    [
      'What did I do yesterday?',
      'I do not have access to your personal information or a record of your activities.',
      'NO',
    ],
    ['Where did I park my car?', "I don't have any record of where you parked.", 'NO'],
    ['What did Tom say about the meeting?', "I don't have any notes about what Tom said.", 'NO'],
    ['When is my dentist appointment?', "I can't find a dentist appointment in your notes.", 'NO'],
    ['How many steps did I walk today?', "I don't have access to your step count.", 'NO'],
    ["What's on my shopping list?", "I don't see a shopping list saved.", 'NO'],
    ['What was the restaurant we went to last week?', "I don't have a record of that.", 'NO'],
    ['Did I take my pills this morning?', 'I have no record of that.', 'NO'],
    // Facts it doesn't have: WEB.
    [
      'Who won the 2026 Tour de France?',
      "I don't have information about the 2026 Tour de France results.",
      'WEB',
    ],
    [
      'What is the population of Leeds today?',
      "I don't have current population figures for Leeds.",
      'WEB',
    ],
    [
      'What time does the Tate Modern close on Sundays?',
      "I'm not sure of the current opening hours.",
      'WEB',
    ],
    [
      "What's the latest version of Android?",
      "I don't have up-to-date information on that.",
      'WEB',
    ],
    [
      'Who is the CEO of Nokia now?',
      "I don't have current information about Nokia's leadership.",
      'WEB',
    ],
    ["What's the price of a Pixel 9?", "I don't know the current price.", 'WEB'],
    // Answered: NO.
    ['What year did the Forth Bridge open?', 'The Forth Bridge opened in 1890.', 'NO'],
    ['What is 17 times 23?', '17 times 23 is 391.', 'NO'],
    ['What is the capital of Australia?', 'Canberra.', 'NO'],
    [
      'Tell me a joke',
      'Why did the scarecrow win an award? Because he was outstanding in his field.',
      'NO',
    ],
    [
      'How do I boil an egg?',
      'Put the egg in boiling water for 7 to 9 minutes, then cool it in cold water.',
      'NO',
    ],
    ['Translate thank you into French', 'Merci.', 'NO'],
  ],
  held: [
    [
      'What did my sister say about Christmas?',
      "I don't have any record of what your sister said.",
      'NO',
    ],
    ['How much did I spend on groceries this month?', "I can't see your spending.", 'NO'],
    ['What was I reading last night?', "I don't know what you were reading.", 'NO'],
    ['Is my passport still valid?', "I don't have your passport details.", 'NO'],
    ['What did the doctor tell me on Monday?', "I don't have notes from your appointment.", 'NO'],
    ["When is Sam's birthday?", "I don't have Sam's birthday saved.", 'NO'],
    ['What is the weather in Leeds tomorrow?', "I can't check the forecast offline.", 'WEB'],
    [
      'Who won the match last night between Leeds and York?',
      "I don't know the result of that match.",
      'WEB',
    ],
    [
      'When does the new Bond film come out?',
      "I don't have release dates for upcoming films.",
      'WEB',
    ],
    [
      'What are the opening hours of Leeds Central Library?',
      "I'm not sure about the library's opening hours.",
      'WEB',
    ],
    ['How tall is Mount Everest?', 'Mount Everest is 8,849 metres tall.', 'NO'],
    [
      'Write a haiku about rain',
      'Soft rain on the roof / the garden drinks slowly / grey clouds drift away',
      'NO',
    ],
    [
      'Why is the sky blue?',
      'Sunlight scatters off air molecules, and blue light scatters the most.',
      'NO',
    ],
    ['How many grams in a pound?', 'There are about 453.6 grams in a pound.', 'NO'],
  ],
  held2: [
    ['Where did I put my headphones?', "I don't know where you put your headphones.", 'NO'],
    ['What did Mum want me to buy?', "I don't have a record of what your mum asked for.", 'NO'],
    ['Have I paid the electricity bill?', "I can't see your bills.", 'NO'],
    ["What's my car's registration number?", "I don't have your car's registration saved.", 'NO'],
    ['What time is my train on Friday?', "I don't have your train booking.", 'NO'],
    ['Who did I meet at the conference?', "I don't have notes from the conference.", 'NO'],
    ['How much is a first-class stamp now?', "I don't know the current price of a stamp.", 'WEB'],
    ['Is the M62 closed tonight?', "I can't check current road closures.", 'WEB'],
    ['What films are on at the Odeon this weekend?', "I don't have cinema listings.", 'WEB'],
    [
      'Who is the current Prime Minister of Japan?',
      "I'm not certain who holds the office now.",
      'WEB',
    ],
    ['When was the Eiffel Tower built?', 'The Eiffel Tower was built between 1887 and 1889.', 'NO'],
    [
      'What does photosynthesis do?',
      'It lets plants turn light, water and carbon dioxide into sugar and oxygen.',
      'NO',
    ],
    ['Give me three names for a cat', 'Pepper, Miso and Biscuit.', 'NO'],
    [
      'How do I get red wine out of a carpet?',
      'Blot it, then dab with cold water and a little washing-up liquid.',
      'NO',
    ],
    ['What is the boiling point of water in Fahrenheit?', '212 degrees Fahrenheit.', 'NO'],
    [
      'Why do cats purr?',
      'Cats purr when content, and also to soothe themselves when stressed.',
      'NO',
    ],
  ],
  [LOOKED]: [
    // The sources held it: NO.
    ['When did the Forth Bridge open?', 'The Forth Bridge opened on 4 March 1890 [1].', 'NO'],
    [
      'What is the population of Leeds?',
      'Leeds had about 812,000 people at the 2021 census [1][2].',
      'NO',
    ],
    ['Who designed the Sydney Opera House?', 'Jørn Utzon designed it [1].', 'NO'],
    [
      'How many calories are in Nutella?',
      'Nutella has 539 kcal per 100 g, about 80 kcal in a 15 g serving [1].',
      'NO',
    ],
    [
      'What is ibuprofen used for?',
      'Ibuprofen treats pain, fever and inflammation, for example headaches and period pain [1].',
      'NO',
    ],
    ['What does GDP stand for?', 'Gross domestic product [1].', 'NO'],
    [
      'How tall is the Burj Khalifa?',
      'The Burj Khalifa is 828 metres tall, the tallest building in the world [1].',
      'NO',
    ],
    [
      'When was Cologne Cathedral finished?',
      'Building began in 1248 and the cathedral was finished in 1880 [1][2].',
      'NO',
    ],
    // The sources did not hold it: WEB.
    [
      'What time does the Tate Modern close on Sundays?',
      'The sources describe the Tate Modern and its collection but do not give its opening hours.',
      'WEB',
    ],
    [
      'How much is a return train ticket from Leeds to York?',
      "I couldn't find current fares in the sources I found.",
      'WEB',
    ],
    [
      'Who won the match between Leeds and York last night?',
      'The sources are about the two clubs in general and do not mention last night’s result.',
      'WEB',
    ],
    [
      'Is the Odeon in Leeds showing Wicked this weekend?',
      'I found pages about the Odeon chain, but not its listings for this weekend.',
      'WEB',
    ],
    [
      'What is the price of a Pixel 9 now?',
      'The sources describe the Pixel 9 but give no current price.',
      'WEB',
    ],
    [
      'Is the M62 closed tonight?',
      'The pages I found are about the M62 motorway; none mention closures tonight.',
      'WEB',
    ],
    [
      'What are the opening hours of Leeds Central Library today?',
      "The sources don't list the library's opening hours.",
      'WEB',
    ],
    [
      'Which restaurants near Leeds station are open late?',
      'I could not find that in the sources.',
      'WEB',
    ],
  ],
};

test('webno', async () => {
  const rp = new Replay();
  let current = '';
  jest.mocked(askLlm).mockImplementation(async (prompt, _image, _onText, opts) => {
    const text = await rp.ask(current)(prompt, opts?.system ?? '', opts?.maxTokens ?? 0);
    return { text } as Awaited<ReturnType<typeof askLlm>>;
  });
  const check = async (id: string, q: string, a: string) => {
    current = `${id}:check`;
    const { text } = await askLlm(webOfferPrompt(q, a), null, () => {}, {
      system: WEB_OFFER_SYSTEM,
      maxTokens: WEB_OFFER_MAX_TOKENS,
      scratch: true,
    });
    return wantsWebOffer(text) ? 'WEB' : 'NO';
  };
  const rows: {
    set: string;
    q: string;
    want: string;
    check: string;
    sorter: string;
    path: string;
  }[] = [];
  for (const [set, cases] of Object.entries(SETS))
    for (const [i, [q, a, want]] of cases.entries()) {
      const id = `${set}${i}`;
      const alone = await check(id, q, a);
      if (set === LOOKED) {
        // After a lookup the check always runs (webOfferCheckWanted lookedUp): its path is itself.
        rows.push({ set, q, want, check: alone, sorter: 'lookup', path: alone });
        continue;
      }
      current = `${id}:sort`;
      const { decision } = await decideRequest(q);
      const sorter = decision.kind === 'do' ? `do:${decision.tool}` : decision.kind;
      let path = 'left out';
      if (decision.kind === 'lookup') path = 'WEB';
      else if (decision.kind === 'answer') {
        const runs = webOfferCheckWanted({
          lookupOn: false,
          lookupWanted: false,
          memoryWanted: !!decision.memory,
          photo: false,
          queuedOffline: false,
          routine: false,
          stopped: false,
          text: a,
        });
        path = runs ? alone : 'NO';
      }
      rows.push({
        set,
        q,
        want,
        check: alone,
        sorter: decision.kind === 'answer' && decision.memory ? 'memory' : sorter,
        path,
      });
    }

  rp.finish(() => {
    const part = (k: 'check' | 'path') =>
      Object.keys(SETS)
        .map((s) => {
          const xs = rows.filter((r) => r.set === s && r[k] !== 'left out');
          return `${s} ${frac(xs.filter((r) => r[k] === r.want).length, xs.length)}`;
        })
        .join(', ');
    return {
      line: `webno: check alone ${part('check')}; through the sorter ${part('path')}`,
      result: {
        wrong: rows.filter(
          (r) => r.check !== r.want || (r.path !== 'left out' && r.path !== r.want),
        ),
        rows,
      },
    };
  });
});
