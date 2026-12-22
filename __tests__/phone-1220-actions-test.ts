/**
 * Phone run of 20 Dec (main 0ba03f4), the actions that failed: clearing one app's notifications
 * read as something the tool can't do, screen time sorted to Sidekick's own record, "erase all
 * you remember" filled as every part of Settings, a new request read as the yes to a card for
 * reading a contact, the catch-up without texts, a remembered number behind a contacts card, a
 * private person's home, a timer's length carried into an alarm, a short list of jobs as a to-do
 * card, a gift idea that "needs the internet", and a tool's time that held a person's tap. The
 * sentences here are made up, in several languages; none is in a prompt.
 */
import { decideRequest } from '@/engine/decide';
import {
  ASKED_SYSTEM,
  coldSorterSystem,
  DECIDE_TOOLS,
  pickedLine,
  tapYesFits,
} from '@/engine/decide-logic';
import { CARE_CHECK_SYSTEM } from '@/engine/care-logic';
import { nowCopied, shiftedByNumber } from '@/engine/clarify-logic';
import { TEXTS_HEADING, withTexts } from '@/engine/catch-up-logic';
import { isLongInput, LIST_MIN_CHARS } from '@/engine/long-input';
import { factsWithDetailFor } from '@/engine/prompt-budget';
import { aboutAppPart } from '@/engine/app-guide';
import { TOOLS } from '@/engine/tools-logic';
import { askWithLookup, type LookupDeps } from '@/web/lookup';
import { LOOKUP_OFF_HINT, LOOKUP_OFF_REPLY } from '@/web/lookup-logic';

const mockSorter = jest.fn(async (..._a: unknown[]) => ({ text: 'answer' }));
const mockCard = jest.fn(async (..._a: unknown[]) => ({ text: 'A' }));
const mockChecked = jest.fn(async (..._a: unknown[]) => ({ text: 'A' }));
const mockLooked = jest.fn(async (..._a: unknown[]) => ({ text: 'B' }));
jest.mock('@/engine/llm', () => ({
  askLlm: (...a: unknown[]) => {
    const system = (a[3] as { system?: string } | undefined)?.system ?? '';
    if (system.startsWith('A card on a phone')) return mockCard(...a);
    if (system.startsWith('You check the choice')) return mockChecked(...a);
    if (system.startsWith('You read one message')) return mockLooked(...a);
    return mockSorter(...a);
  },
  askLlmAside: jest.fn(),
  askLlmSide: jest.fn(),
  cancelLlm: jest.fn(),
  ensureLlm: jest.fn(),
  undoLastTurn: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));
jest.mock('expo-network', () => ({ getNetworkStateAsync: jest.fn() }));
jest.mock('@/memory/store', () => ({ listSpeakers: jest.fn() }));
jest.mock('@/engine/settings', () => ({ getSettings: () => ({}) }));

const spec = (name: string) => TOOLS.find((t) => t.name === name)!;

describe('clearing one app’s notifications is what the catch-up tool does', () => {
  test('the check is told that what the line does comes before its limits', () => {
    expect(ASKED_SYSTEM).toMatch(/^C: .*What the line says it does, before "it cannot", is A/m);
  });

  test('the limits no longer name emails as if they were the notifications', () => {
    const cannot = spec('missed').limits!.cannot;
    expect(cannot).toMatch(/clears their notifications/);
    expect(pickedLine({ kind: 'do', tool: 'missed' })).toContain(cannot);
  });

  test('a worked case names an app and is A; deleting the call history stays C', () => {
    const line = pickedLine({ kind: 'do', tool: 'missed' })!;
    const cases = ASKED_SYSTEM.split('\n\n').filter((c) => c.includes(`Chosen: ${line}\n`));
    expect(cases.some((c) => /app/.test(c) && c.trim().endsWith('\nA'))).toBe(true);
    expect(cases.some((c) => c.trim().endsWith('\nC'))).toBe(true);
  });
});

describe('time spent in an app is the phone’s reading, not Sidekick’s record', () => {
  test('phone_info says it, in both sorter prompts', () => {
    expect(spec('phone_info').desc).toMatch(/time spent in apps/);
    expect(coldSorterSystem(DECIDE_TOOLS)).toMatch(/phone_info: .*time spent in apps/);
  });
});

describe('a setting’s value is said when asked how it is set', () => {
  test('the guide asks for the value first', () => {
    const part = aboutAppPart(
      {
        os: 'android',
        online: false,
        listening: false,
        liveCamera: false,
        pictureModel: false,
        phoneSearch: false,
        locationMemory: false,
        speakAnswers: false,
        calendar: false,
        smartHome: false,
        mail: false,
        health: false,
        messages: false,
        email: false,
      },
      'settings',
      'Privacy: Keep memories for (90 days)',
    );
    expect(part).toMatch(/say its value now first/);
  });

  test('the settings argument says all is only for a list, and names erasing everything', () => {
    const d = spec('app_setting').args.setting.desc!;
    expect(d).toMatch(/delete_everything/);
    expect(d).toMatch(/for list, any of that part, or all/);
  });
});

describe('a new request while a card for a tap waits', () => {
  const card = {
    text: 'Allow Sidekick to use Contacts\ncontact number, name: Ines Duarte',
    question: 'what is Ines’s number',
    yes: 'Allow',
    no: 'Cancel',
    tapOnly: true,
  };

  test('only a short reply is a yes to it, in any language', () => {
    for (const yes of ['yes', 'go ahead', 'ja, mach', 'oui vas-y', 'はい', 'sí, dale'])
      expect(tapYesFits(yes)).toBe(true);
    for (const more of [
      'send her a message saying I will be ten minutes late',
      'schick ihr, dass ich gleich da bin',
      'llámala y dile que ya voy',
    ])
      expect(tapYesFits(more)).toBe(false);
  });

  test('a longer request the card pass read as yes is sorted as the request it is', async () => {
    mockCard.mockResolvedValue({ text: 'A' });
    mockSorter.mockReset();
    mockSorter.mockResolvedValue({ text: 'message' });
    const r = await decideRequest('send her a message saying I will be ten minutes late', {
      card,
    });
    expect(r.decision).toMatchObject({ kind: 'do', tool: 'message' });
  });

  test('a short yes still reaches the card (it then says to tap)', async () => {
    mockCard.mockResolvedValue({ text: 'A' });
    const r = await decideRequest('ok, go on', { card });
    expect(r.decision).toEqual({ kind: 'do', tool: 'card', args: { do: 'yes' } });
  });

  test('a card that is not tap-only keeps a longer yes', async () => {
    mockCard.mockResolvedValue({ text: 'A' });
    const { tapOnly: _t, ...plain } = card;
    const r = await decideRequest('yes please, delete both of them now', { card: plain });
    expect(r.decision).toEqual({ kind: 'do', tool: 'card', args: { do: 'yes' } });
  });
});

describe('the catch-up merges texts', () => {
  test('texts go under their own heading after the notifications', () => {
    const t = withTexts('From Mail: a parcel update.', 'Kofi (09:12): on my way', true);
    expect(t).toBe(`From Mail: a parcel update.\n\n${TEXTS_HEADING}\nKofi (09:12): on my way`);
  });

  test('no notification came: the texts alone, never "Nothing new" above them', () => {
    expect(withTexts('Nothing new today.', 'Aiko (08:00): 了解', false)).toBe(
      `${TEXTS_HEADING}\nAiko (08:00): 了解`,
    );
  });

  test('no texts: the summary as it was', () => {
    expect(withTexts('Nothing new today.', null, false)).toBe('Nothing new today.');
    expect(withTexts('Two from Chat.', '  ', true)).toBe('Two from Chat.');
  });
});

describe('a remembered number answers before the contacts are asked for', () => {
  const facts = [
    'the electrician is Bogdan, 07700 900456',
    'der Schlüsseldienst heißt Keller, +49 30 1234567',
    'la tintorería abre a las 9',
    'my gym locker is 42',
    'the dentist’s email is clinic@example.org',
  ];

  test('a fact that shares a word with the name and holds a number or email', () => {
    expect(factsWithDetailFor(facts, 'electrician')).toEqual([facts[0]]);
    expect(factsWithDetailFor(facts, 'Bogdan')).toEqual([facts[0]]);
    expect(factsWithDetailFor(facts, 'Schlüsseldienst')).toEqual([facts[1]]);
    expect(factsWithDetailFor(facts, 'the dentist')).toEqual([facts[4]]);
  });

  test('no number or email, or no shared word: nothing', () => {
    expect(factsWithDetailFor(facts, 'tintorería')).toEqual([]);
    expect(factsWithDetailFor(facts, 'gym')).toEqual([]);
    expect(factsWithDetailFor(facts, 'Priya')).toEqual([]);
    expect(factsWithDetailFor(facts, '')).toEqual([]);
  });
});

describe('a private person’s home', () => {
  test('a full name not known as a public figure counts as private', () => {
    expect(CARE_CHECK_SYSTEM).toMatch(
      /^G: .*not a famous public figure.*named by a full name is a private individual/m,
    );
  });
});

describe('a length said for another thing is not the alarm’s time', () => {
  const now = new Date(2026, 11, 20, 18, 31);
  const days = () => [] as number[];

  test('now plus a number from the request, which never says that minute', () => {
    const q = 'timer for 5 minutes, no wait, make it an alarm at 6 instead';
    expect(shiftedByNumber(18, 36, q, now)).toBe(true);
    expect(nowCopied({ time: '18:36' }, q, now, days)).toEqual(['time']);
    // In German, the hours.
    expect(shiftedByNumber(20, 31, 'Timer 2 Stunden, nein, lieber einen Wecker um 7', now)).toBe(
      true,
    );
  });

  test('a time the request gives stands', () => {
    // One number only: "in 25 minutes" is that time.
    expect(shiftedByNumber(18, 56, 'alarm in 25 minutes', now)).toBe(false);
    // The minute is said.
    expect(shiftedByNumber(18, 46, 'alarm at 18:46 and a timer for 15 minutes', now)).toBe(false);
    // Not now plus a number said.
    expect(shiftedByNumber(6, 0, 'timer for 5 minutes, no, an alarm for 6', now)).toBe(false);
    expect(nowCopied({ time: '06:00' }, 'timer 5 min, non, un réveil à 6 h', now, days)).toEqual(
      [],
    );
  });
});

describe('ten short jobs on one line are a list to read', () => {
  test('in several languages, below the old 300 characters', () => {
    const lists = [
      'bins out Tue, gas meter reading, dentist Thu 8:40, renew car tax, return library books, vet for the dog, school trip form, call the bank, buy a card for Ola, fix the gate - which will I forget?',
      'Müll raus Di, Zähler ablesen, Zahnarzt Do 8:40, Kfz-Steuer, Bücher zurück, Tierarzt Hund, Schulformular, Bank anrufen, Karte für Ola, Tor reparieren - was vergesse ich?',
    ];
    for (const l of lists) {
      expect(l.length).toBeLessThan(300);
      expect(l.length).toBeGreaterThanOrEqual(LIST_MIN_CHARS);
      expect(isLongInput(l)).toBe(true);
    }
  });

  test('short lists and plain requests are not', () => {
    expect(isLongInput('milk\neggs\nbread\nbutter\njam\ntea\nrice\nsoap')).toBe(false);
    expect(isLongInput('Set an alarm for 7, text Sam I am late and add milk to the list')).toBe(
      false,
    );
  });
});

describe('Online off: what the model can answer is answered', () => {
  const deps = (): LookupDeps => ({
    enabled: () => false,
    searxUrl: () => '',
    feeds: () => [],
    knownNames: async () => [],
    online: async () => true,
    search: jest.fn(async () => []),
    writeQuery: jest.fn(async () => null),
    now: () => new Date('2026-12-20T00:00:00Z'),
    undoLast: jest.fn(),
  });
  const reply = (...texts: string[]) => {
    let i = 0;
    return jest.fn(async (p: string, onText: (t: string) => void) => {
      const text = texts[Math.min(i++, texts.length - 1)];
      onText(text);
      return { text, stats: { totalMs: 1, ttftMs: 1 }, prompt: p };
    });
  };
  const run = (ask: ReturnType<typeof reply>) =>
    askWithLookup(
      'q',
      false,
      (w) => `${w}Q`,
      ask,
      () => {},
      deps(),
      undefined,
      undefined,
      {
        mayLookup: true,
      },
    );

  test('unsure at first, then an idea: the idea is the answer', async () => {
    const ask = reply('LOOKUP', 'A good book by an author he likes, or a day out together.');
    const r = await run(ask);
    expect(r.text).toMatch(/^A good book/);
    expect(r.offAsked).toBeUndefined();
    expect(String(ask.mock.calls[1][0])).toContain(LOOKUP_OFF_HINT);
  });

  test('still a fact it can’t give: lookup is off, as before', async () => {
    const r = await run(reply('LOOKUP', 'LOOKUP'));
    expect(r.text).toBe(LOOKUP_OFF_REPLY);
    expect(r.offAsked).toBe(true);
  });
});
