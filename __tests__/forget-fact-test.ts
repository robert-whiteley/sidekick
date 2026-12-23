/**
 * A request to forget one saved fact (forget-fact-logic.ts, decide.ts, forget-tool.ts): which
 * saved facts a request names, in any script; the one question asked of the model; and the tool's
 * end: exactly the fact named on the card, a card each when several fit, and nothing offered when
 * the request names none. The sentences are this file's own.
 */
import { ACT_SYSTEM } from '@/engine/act-logic';
import { decideRequest } from '@/engine/decide';
import {
  CALENDAR_ENTRY_SYSTEM,
  factsNamed,
  factWords,
  FORGET_FACT_SYSTEM,
  forgetFactPrompt,
  parseForgetFact,
} from '@/engine/forget-fact-logic';
import { forgetTool } from '@/engine/forget-tool';
import { askLlm } from '@/engine/llm';
import { FORGET_WHICH, forgetCard, forgetWhich, NOTHING_NAMED } from '@/integrations/forget-logic';

const mockSetting = jest.fn(async (..._a: unknown[]) => 'sheet');
jest.mock('@/engine/app-settings', () => ({
  appSettingTool: (...a: unknown[]) => mockSetting(...a),
}));
jest.mock('react-native', () => ({ Platform: { OS: 'android' } }));
jest.mock('@/integrations/open-item', () => ({
  screenLink: (label: string, href: string) => ({ label, href }),
}));
jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));
const mockFacts = jest.fn();
const mockDelete = jest.fn(async (_id: number) => {});
jest.mock('@/memory/store', () => ({
  savedFacts: () => mockFacts(),
  deleteFact: (id: number) => mockDelete(id),
  saveFact: jest.fn(),
}));
jest.mock('@/engine/activity', () => ({ record: jest.fn() }));
const mockContinue = jest.fn();
jest.mock('@/engine/continue-request', () => ({
  continueAfter: (c: unknown) => mockContinue(c),
}));
jest.mock('@/engine/notices', () => ({ notices: { post: jest.fn() } }));

const FACTS = [
  'The alarm code for the shed is 7731',
  'My ring size is 17',
  'The bike is locked up behind the bakery',
  'Dr. Okafor is my dentist',
  'The alarm code for the office is 2209',
];
const saved = (texts: string[]) => texts.map((text, i) => ({ id: i + 1, text, status: 'saved' }));
type Card = { key: string; text: string; byVoice?: boolean; run: () => Promise<boolean> };
const cards = () => mockContinue.mock.calls.map((c) => c[0] as Card);

beforeEach(() => {
  mockContinue.mockClear();
  mockDelete.mockClear();
  mockFacts.mockResolvedValue(saved(FACTS));
});

describe('which saved facts a request names', () => {
  const named = (q: string, facts = FACTS) => factsNamed(q, facts).map((n) => n.index);

  test('shared words, however the request is put; none for a request about something else', () => {
    expect(named('Forget my ring size')).toEqual([1]);
    expect(named('Stop keeping where the bike is locked up')).toEqual([2]);
    expect(named('What is my ring size?')).toEqual([1]);
    expect(named('Who is my dentist?')).toEqual([3]);
    expect(named('Set a timer for the pasta')).toEqual([]);
    expect(named('Never mind, leave it')).toEqual([]);
    expect(named('Delete everything you kept')).toEqual([]);
    expect(named('Forget it')).toEqual([]);
    // A short fact said whole is named by its one word; two short words of a longer one are not.
    expect(named('Forget my PIN', ['My PIN is 4410', 'The car is in bay 12 for the week'])).toEqual(
      [0],
    );
    expect(
      named('Book a car for the weekend', ['My PIN is 4410', 'The car is in bay 12 for the week']),
    ).toEqual([]);
    expect(named('Forget my ring size', [])).toEqual([]);
  });

  test('two facts as near as each other are both named, the nearer one alone', () => {
    expect(named('Forget the alarm code')).toEqual([0, 4]);
    expect(named('Forget the alarm code for the shed')).toEqual([0]);
    expect(named('Forget the office alarm code')).toEqual([4]);
  });

  test('a word most saved facts have names none of them', () => {
    const many = ['Password for mail is a1', 'Password for bank is b2', 'Password for wifi is c3', 'Password for work is d4']; // prettier-ignore
    expect(named('Change my password', many)).toEqual([]);
    expect(named('Forget the bank password', many)).toEqual([1]);
  });

  test('word forms, accents and case; scripts without spaces by their characters', () => {
    expect(named('LOESCH MEINE SCHUHGROESSE', ['Meine Schuhgroesse ist 45'])).toEqual([0]);
    expect(named('Oublie ou la moto est garee', ['La moto est garée derrière la gare'])).toEqual([0]); // prettier-ignore
    expect(named('Forget the door codes', ['The door code is 1470'])).toEqual([0]);
    expect(named('自転車の鍵の番号を消して', ['自転車の鍵の番号は3391', '母の誕生日は5月2日'])).toEqual([0]); // prettier-ignore
    expect(named('母の誕生日はいつ？', ['自転車の鍵の番号は3391', '母の誕生日は5月2日'])).toEqual([1]); // prettier-ignore
    expect(named('ลืมรหัสตู้เซฟ', ['รหัสตู้เซฟคือ 4821'])).toEqual([0]);
    // Grammar alone (two kana, a two-letter word) names nothing.
    expect(named('それをやめてください', ['それは明日の予定です'])).toEqual([]);
    expect(named('Is it on?', ['It is on the shelf'])).toEqual([]);
    expect(factWords('The code is 4410')).toEqual(['the', 'code']);
  });
});

describe('the question asked of the model', () => {
  test('the fact beside the message; only a yes is a yes', () => {
    const p = forgetFactPrompt('Forget my ring size', FACTS[1]);
    expect(p).toContain(JSON.stringify(FACTS[1]));
    expect(p).toContain(JSON.stringify('Forget my ring size'));
    expect(p).toMatch(/yes or no:$/);
    // The worked cases end as the prompt does, with their answer after.
    expect(FORGET_FACT_SYSTEM).toMatch(/yes or no: (yes|no)$/);
    expect(parseForgetFact(' Yes.')).toBe(true);
    expect(parseForgetFact('no')).toBe(false);
    expect(parseForgetFact('note')).toBeNull();
    expect(parseForgetFact('')).toBeNull();
  });
});

describe('the sorter’s step (decideRequest)', () => {
  /** The model: the sorter says [sorted]; the forget question gets [forgets]; other checks A. */
  const model = (sorted: string, forgets: string) => {
    const asked: string[] = [];
    jest.mocked(askLlm).mockImplementation(async (prompt, _image, _onText, opts) => {
      const system = opts?.system ?? '';
      asked.push(system === FORGET_FACT_SYSTEM ? `forget? ${prompt}` : 'other');
      const text =
        system === FORGET_FACT_SYSTEM
          ? forgets
          : system === ACT_SYSTEM
            ? 'N'
            : asked.length === 1
              ? sorted
              : 'B';
      return { text } as Awaited<ReturnType<typeof askLlm>>;
    });
    return asked;
  };

  test('a yes for a request that names a saved fact is the forget tool’s, whatever was sorted', async () => {
    for (const sorted of ['memory', 'todo_list', 'location', 'answer']) {
      const asked = model(sorted, 'yes');
      const onPick = jest.fn();
      const r = await decideRequest('Stop keeping where the bike is locked up', {
        facts: FACTS,
        onPick,
      });
      // The sorter's own pick draws no draft card: the forget card is the one that comes.
      expect(onPick).not.toHaveBeenCalled();
      expect(r.decision).toEqual({
        kind: 'do',
        tool: 'remember',
        args: { do: 'forget', fact: 'Stop keeping where the bike is locked up', judged: true },
      });
      expect(r.reply).toBe(`${sorted} > forget fact`);
      // The sorter and the one question: no argument pass, no other check.
      expect(asked).toEqual(['other', `forget? ${forgetFactPrompt('Stop keeping where the bike is locked up', FACTS[2])}`]); // prettier-ignore
    }
  });

  test('given to the calendar’s delete: one more question, and a calendar entry stays there', async () => {
    const run = async (entry: string) => {
      const asked: string[] = [];
      jest.mocked(askLlm).mockImplementation(async (_p, _i, _t, opts) => {
        const system = opts?.system ?? '';
        const which =
          system === FORGET_FACT_SYSTEM ? 'forget' : system === CALENDAR_ENTRY_SYSTEM ? 'entry' : 'other'; // prettier-ignore
        asked.push(which);
        const text =
          which === 'forget' ? 'yes' : which === 'entry' ? entry : asked.length === 1 ? 'delete_event' : 'A'; // prettier-ignore
        return { text } as Awaited<ReturnType<typeof askLlm>>;
      });
      const r = await decideRequest('Take the bakery trip off Friday', { facts: FACTS });
      return { r, asked };
    };
    const stays = await run('yes');
    expect(stays.asked.slice(0, 3)).toEqual(['other', 'forget', 'entry']);
    expect(stays.r.decision).not.toMatchObject({ tool: 'remember' });
    expect(stays.r.reply).toMatch(/^delete_event > calendar entry/);
    const forgets = await run('no');
    expect(forgets.asked).toEqual(['other', 'forget', 'entry']);
    expect(forgets.r.decision).toMatchObject({ tool: 'remember', args: { do: 'forget' } });
  });

  test('a no leaves the sorter’s way as it was', async () => {
    model('memory', 'no');
    const r = await decideRequest('What is my ring size?', { facts: FACTS });
    expect(r.decision.kind).toBe('answer');
    expect(r.reply).toMatch(/^memory > fact kept/);
  });

  test('not asked: no fact named, no facts given, a photo or a file with it, a card waiting', async () => {
    for (const [q, opts] of [
      ['Set a timer for the pasta', { facts: FACTS }],
      ['Forget my ring size', {}],
      ['Forget my ring size', { facts: [] }],
      ['Forget my ring size', { facts: FACTS, photo: true }],
      ['Forget my ring size', { facts: FACTS, file: true }],
    ] as [string, Parameters<typeof decideRequest>[1]][]) {
      const asked = model('answer', 'yes');
      const r = await decideRequest(q, opts);
      expect([q, asked.some((a) => a.startsWith('forget?'))]).toEqual([q, false]);
      expect(r.decision.kind).toBe('answer');
    }
  });
});

describe('the forget tool', () => {
  const ask = (forgets: string, pick = '{"items":[1]}') =>
    jest.fn(async (_p: string, system: string) => (system === FORGET_FACT_SYSTEM ? forgets : pick));

  test('judged by the sorter’s step: the one fact named goes on the card, with no pass', async () => {
    const a = ask('no');
    const out = await forgetTool('Forget my ring size', 'Forget my ring size', a, { judged: true });
    expect(out).toMatchObject({ text: expect.stringContaining('“My ring size is 17”') });
    expect(a).not.toHaveBeenCalled();
    expect(cards()).toHaveLength(1);
    expect(cards()[0].text).toBe(forgetCard(['My ring size is 17']).card);
    expect(mockDelete).not.toHaveBeenCalled();
    await cards()[0].run();
    expect(mockDelete.mock.calls).toEqual([[2]]);
  });

  test('not judged yet (the argument pass said forget): the question is asked here', async () => {
    const yes = ask('yes');
    await forgetTool('ring size', 'Forget my ring size', yes);
    expect(yes).toHaveBeenCalledTimes(1);
    expect(cards()).toHaveLength(1);
    mockContinue.mockClear();
    // A no: nothing offered, said plainly.
    const out = await forgetTool('ring size', 'What is my ring size again?', ask('no'));
    expect(out).toMatchObject({ kind: 'reply', text: NOTHING_NAMED });
    expect(cards()).toHaveLength(0);
  });

  test('several fit: the model’s one pick, or a card each and nothing removed', async () => {
    const out = await forgetTool('', 'Forget the alarm code', ask('yes', '{"items":[2]}'), {
      judged: true,
    });
    expect(out).toMatchObject({ text: expect.stringContaining('“The alarm code for the office is 2209”') }); // prettier-ignore
    expect(cards().map((c) => c.text)).toEqual([forgetCard([FACTS[4]]).card]);
    mockContinue.mockClear();
    // No one pick (both, none, unread): asked which, each fact on a card of its own.
    for (const pick of ['{"items":[1,2]}', '{"items":[]}', 'hm']) {
      mockContinue.mockClear();
      const which = await forgetTool('', 'Forget the alarm code', ask('yes', pick), {
        judged: true,
      });
      expect(which).toMatchObject({ text: forgetWhich([FACTS[0], FACTS[4]]) });
      expect(cards().map((c) => c.text)).toEqual([forgetCard([FACTS[0]]).card, forgetCard([FACTS[4]]).card]); // prettier-ignore
      // Each under its own key (one does not replace the other), and none answered by voice.
      expect(new Set(cards().map((c) => c.key)).size).toBe(2);
      expect(cards().every((c) => !c.byVoice)).toBe(true);
      expect(mockDelete).not.toHaveBeenCalled();
    }
    // A tap removes that one alone.
    await cards()[1].run();
    expect(mockDelete.mock.calls).toEqual([[5]]);
  });

  test('the request names no saved fact: nothing offered, whatever the argument pass wrote', async () => {
    // "Forget it" after a question about the ring size was filled with that question.
    const a = ask('yes');
    const out = await forgetTool('What is my ring size?', 'Oh forget it, never mind', a);
    expect(out).toMatchObject({ kind: 'reply', text: NOTHING_NAMED });
    // Asked once whether it means all of it, or the fact just told (act-logic.ts): neither.
    expect(a).toHaveBeenCalledTimes(1);
    expect(cards()).toHaveLength(0);
    // A thing never saved, named in the request: said by its name.
    const none = await forgetTool('my blood type', 'Forget my blood type', a);
    expect(none).toMatchObject({ text: expect.stringMatching(/^I have no saved fact about “my blood type”, so nothing was forgotten/) }); // prettier-ignore
    expect(cards()).toHaveLength(0);
    expect(mockDelete).not.toHaveBeenCalled();
  });

  test('"forget that" right after an answer from a saved fact: that fact, on a card', async () => {
    const last = { q: 'What is my ring size?', a: 'It is 17.' };
    const out = await forgetTool('', 'Forget that', ask('yes', 'B'), { last });
    expect(out).toMatchObject({ text: expect.stringContaining('“My ring size is 17”') });
    expect(cards()).toHaveLength(1);
    expect(mockDelete).not.toHaveBeenCalled();
  });

  test('"forget that" with nothing it can mean: asked which, nothing offered', async () => {
    const last = { q: 'How far is the moon?', a: 'About 384,000 km.' };
    for (const o of [{ last }, {}]) {
      const out = await forgetTool('', 'Forget that', ask('yes', 'B'), o);
      expect(out).toMatchObject({ text: FORGET_WHICH });
    }
    expect(cards()).toHaveLength(0);
    expect(mockDelete).not.toHaveBeenCalled();
  });

  test('"never mind" after it: nothing is offered', async () => {
    const last = { q: 'What is my ring size?', a: 'It is 17.' };
    const out = await forgetTool('', 'Forget it', ask('yes', 'N'), { last });
    expect(out).toMatchObject({ text: NOTHING_NAMED });
    expect(cards()).toHaveLength(0);
  });

  test('everything: the Delete everything sheet, and nothing deleted', async () => {
    const out = await forgetTool('', 'Forget it all', ask('yes', 'A'));
    expect(mockSetting).toHaveBeenCalledWith({ setting: 'delete_everything', do: 'set' });
    expect(out).toMatchObject({ text: 'sheet' });
    expect(cards()).toHaveLength(0);
    expect(mockDelete).not.toHaveBeenCalled();
  });
});
