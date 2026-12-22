/**
 * Blind round 14 Dec, the findings open after run 51052380147 (fix/blind-round10): a route to a
 * place the request cannot name, or asked with no signal, answered in words (f-005); which
 * things of a week's list get a reminder, and a week written with short weekday names (f-013);
 * a question whose answer depends on the forecast, sorted as a plain answer (f-019). The model
 * is faked by system prompt; every request is made up.
 */
import { CARE_CHECK_SYSTEM, namesDay, NEED_SYSTEM } from '@/engine/care-logic';
import { ASKED_SYSTEM } from '@/engine/decide-logic';
import { needArgs } from '@/engine/fill-call';
import {
  isListInput,
  LIST_EVENT_ROOM,
  LIST_REMINDER_ITEMS,
  type ListKind,
  listedReminders,
  listHalves,
  parseListKind,
  PREP_EVENING_HOUR,
  REGULAR_SYSTEM,
  withoutRegular,
} from '@/engine/long-input';
import { fitCall, routeUnknownRows } from '@/engine/tool-fit-logic';
import { toolByName } from '@/engine/tools-logic';
import { marksIn, momentCount, SHORT_WEEKDAYS_TOGETHER } from '@/memory/moment-words';

let mockWords: Record<string, string> = {};
let mockSystems: string[] = [];
jest.mock('@/engine/llm', () => ({
  askLlm: async (_p: string, _i: unknown, _o: unknown, opts?: { system?: string }) => {
    const s = opts?.system ?? '';
    mockSystems.push(s);
    const key = Object.keys(mockWords).find((k) => k !== 'sorter' && s === k);
    return { text: key ? mockWords[key] : mockWords.sorter };
  },
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { decideRequest } = require('@/engine/decide') as typeof import('@/engine/decide');

const asked = (system: string) => mockSystems.filter((s) => s === system).length;
/** Monday 21 December 2026, 10:00. */
const NOW = new Date(2026, 11, 21, 10, 0);
const at = (t: number) => [new Date(t).getDate(), new Date(t).getHours(), new Date(t).getMinutes()];

beforeEach(() => {
  mockSystems = [];
});

describe('an answer that depends on the forecast (f-019)', () => {
  it('a day or a part of a day is read in any of the app’s languages; a clock time alone is none', () => {
    for (const q of [
      'Is Thursday any good for clearing the gutters?',
      '¿Puedo dejar las sillas fuera esta noche?',
      'Kann ich morgen die Tomaten rausstellen?',
      'Est-ce une bonne idée de tondre samedi ?',
    ])
      expect(namesDay(q)).toBe(true);
    expect(namesDay('The show starts at 19:40 and lasts 80 minutes, when does it end?')).toBe(
      false,
    );
    expect(namesDay('How do I get candle wax out of a jumper?')).toBe(false);
  });

  it('the need check’s forecast with a day named needs no pick check', async () => {
    // The pick check would say no: the message asks what to do, not for a forecast.
    mockWords = {
      sorter: 'advice',
      [CARE_CHECK_SYSTEM]: 'E',
      [NEED_SYSTEM]: 'A',
      [ASKED_SYSTEM]: 'B',
    };
    const r = await decideRequest('Is Thursday any good for clearing the gutters?', {});
    expect(r.decision).toEqual({ kind: 'do', tool: 'weather', needed: true });
    expect(r.reply).toMatch(/need: weather$/);
    expect(asked(ASKED_SYSTEM)).toBe(0);
  });

  it('with no day read, the pick check still has to agree', async () => {
    mockWords = {
      sorter: 'advice',
      [CARE_CHECK_SYSTEM]: 'E',
      [NEED_SYSTEM]: 'A',
      [ASKED_SYSTEM]: 'B',
    };
    const kept = await decideRequest('Will the paint on the shed dry properly out there?', {});
    expect(kept.decision).toEqual({ kind: 'answer', care: 'advice' });
    expect(asked(ASKED_SYSTEM)).toBe(1);
    mockWords = { ...mockWords, [ASKED_SYSTEM]: 'A' };
    const r = await decideRequest('Will the paint on the shed dry properly out there?', {});
    expect(r.decision).toEqual({ kind: 'do', tool: 'weather', needed: true });
  });

  it('a plain answer the look read nothing in is asked when it names a day, and only then', async () => {
    mockWords = { sorter: 'answer', [CARE_CHECK_SYSTEM]: 'B', [NEED_SYSTEM]: 'A' };
    const r = await decideRequest('Kann ich morgen die Tomaten rausstellen?', {});
    expect(r.decision).toEqual({ kind: 'do', tool: 'weather', needed: true });
    expect(asked(NEED_SYSTEM)).toBe(1);
    // No day named: no pass more than before.
    mockSystems = [];
    const plain = await decideRequest('Which river runs through Vienna?', {});
    expect(plain.decision).toEqual({ kind: 'answer' });
    expect(asked(NEED_SYSTEM)).toBe(0);
    // A day named and the need check says none: the plain answer, with no note it did not have.
    mockWords = { ...mockWords, [NEED_SYSTEM]: 'E' };
    const none = await decideRequest('Which day comes after tomorrow?', {});
    expect(none.decision).toEqual({ kind: 'answer' });
    // A need of the body named there changes nothing either: the look read no practical help.
    mockWords = { ...mockWords, [NEED_SYSTEM]: 'B' };
    expect((await decideRequest('Which day comes after tomorrow?', {})).decision).toEqual({
      kind: 'answer',
    });
  });

  it('a question for something kept, or an answer the look gave a note, is not asked that way', async () => {
    mockWords = { sorter: 'memory', [CARE_CHECK_SYSTEM]: 'B', [NEED_SYSTEM]: 'A' };
    const kept = await decideRequest('What did I say about tomorrow’s delivery?', {});
    expect(kept.decision).toMatchObject({ kind: 'answer', memory: true });
    expect(asked(NEED_SYSTEM)).toBe(0);
  });

  it('the argument step’s decline does not undo a settled pick: the day is read by code', () => {
    const weather = toolByName('weather')!;
    expect(needArgs(weather, 'Est-ce une bonne idée de tondre samedi ?', NOW)).toEqual({
      day: 'Saturday',
    });
    expect(needArgs(weather, 'Kann ich morgen die Tomaten rausstellen?', NOW)).toEqual({
      day: 'tomorrow',
    });
    expect(needArgs(weather, 'Will the paint on the shed dry properly out there?', NOW)).toEqual(
      {},
    );
    // A tool that needs an argument is never called without it.
    expect(needArgs(toolByName('navigate')!, 'tomorrow', NOW)).toBeNull();
  });
});

describe('a week written with short weekday names (f-013)', () => {
  const days = (q: string) => marksIn(q).flatMap((m) => (m.kind === 'weekday' ? [m.weekday] : []));

  it('several short names of one language, in a list’s shape, are days', () => {
    expect(SHORT_WEEKDAYS_TOGETHER).toBe(3);
    expect(days('Mon 8am boiler man, Tue: hand in the keys, Thu 6pm quiz')).toEqual([1, 2, 4]);
    expect(days('Mo 8 Uhr Heizung. Di. Schlüssel abgeben. Do 18 Uhr Quiz.')).toEqual([1, 2, 4]);
    expect(days('lun 9 gestor, mar: entregar llaves, jue 18 concurso')).toEqual([1, 2, 4]);
    const week =
      'Full week. Mon 8am the boiler man. Tue I must hand in the keys. Wed 2pm optician. Thu 6pm quiz, bring the answer sheets. Fri: pay the deposit for the hall. Sat 11 football with the under-nines.';
    expect(momentCount(week, NOW)).toBeGreaterThanOrEqual(4);
    expect(isListInput(week)).toBe(true);
  });

  it('one or two alone, or as everyday words in a sentence, are not', () => {
    expect(days('Remind me to ring Sam, Thu is fine')).toEqual([]);
    expect(days('So do you think the sun sat on the hill')).toEqual([]);
    expect(days('The sun was out, so we sat by the mar and I wed her')).toEqual([]);
    expect(days('Vorrei venire ma di sera non posso, do il meglio di me')).toEqual([]);
    // A long name is read as before, alone too.
    expect(days('See you on Thursday')).toEqual([4]);
  });
});

describe('which things of a list get a reminder (f-013)', () => {
  const week =
    'A lot on: Tuesday at 3 the chiropodist, Wednesday I have to return the drill to Olu, Thursday at 7 the school concert and I promised to bring the raffle prizes, Friday at 10 the car goes in for its service, Saturday at 9 breakfast with the walking group and I must print the route first. What will slip my mind?';
  const answer = [
    'Your week:',
    '1. Tuesday at 3: chiropodist',
    '2. Wednesday: return the drill to Olu',
    '3. Thursday at 7: school concert, bring the raffle prizes',
    '4. Friday at 10: car service',
    '5. Saturday at 9: breakfast with the walking group, print the route',
  ].join('\n');
  const kinds = new Map<string, ListKind>([
    ['Tuesday at 3: chiropodist', 'event'],
    ['Wednesday: return the drill to Olu', 'todo'],
    ['Thursday at 7: school concert, bring the raffle prizes', 'prep'],
    ['Friday at 10: car service', 'event'],
    ['Saturday at 9: breakfast with the walking group, print the route', 'prep'],
  ]);

  it('reads one letter of four', () => {
    expect(parseListKind('A')).toBe('regular');
    expect(parseListKind(' B.')).toBe('event');
    expect(parseListKind('C')).toBe('todo');
    expect(parseListKind('D')).toBe('prep');
    expect(parseListKind('Both')).toBeNull();
    expect(parseListKind('')).toBeNull();
    expect(REGULAR_SYSTEM).toMatch(/One letter\./);
  });

  it('the things to do come first, and each is reminded of before it is too late', () => {
    const halves = new Map([['Thursday at 7: school concert, bring the raffle prizes', 'pm']]);
    const got = listedReminders(answer, week, NOW, halves as never, kinds);
    expect(got.map((r) => r.title)).toEqual([
      'Return the drill to Olu',
      'School concert, bring the raffle prizes (7:00 PM)',
      'Breakfast with the walking group, print the route (Sat 9:00 AM)',
      'Chiropodist',
      'Car service',
    ]);
    // A thing to do with no hour: its day. To get ready for an evening: that morning, not the
    // hour it starts. For a morning: the evening before.
    expect(got.slice(0, 3).map((r) => [...at(r.dueAt), r.allDay])).toEqual([
      [23, 9, 0, true],
      [24, 9, 0, true],
      [25, PREP_EVENING_HOUR, 0, false],
    ]);
    // What is only turned up for keeps its hour: one to six with nothing said is the afternoon.
    expect(got.slice(3).map((r) => at(r.dueAt))).toEqual([
      [22, 15, 0],
      [25, 10, 0],
    ]);
  });

  it('things only to turn up for fill the card to five, never past the things to do', () => {
    const many = Array.from({ length: 7 }, (_, n) => `Friday at ${n + 1}pm: visit ${n + 1}`);
    const long = `${week} Friday at 1pm, 2pm, 3pm, 4pm, 5pm, 6pm and 7pm visits.`;
    const lines = [
      '1. Wednesday: return the drill to Olu',
      ...many.map((m, n) => `${n + 2}. ${m}`),
    ];
    const k = new Map<string, ListKind>([
      ['Wednesday: return the drill to Olu', 'todo'],
      ...many.map((m) => [m, 'event'] as [string, ListKind]),
    ]);
    const got = listedReminders(lines.join('\n'), long, NOW, undefined, k);
    expect(got).toHaveLength(LIST_EVENT_ROOM);
    expect(got[0].title).toBe('Return the drill to Olu');
    // With no kinds given (no model at hand), as before: the lines in order, a week's worth.
    expect(listedReminders(lines.join('\n'), long, NOW)).toHaveLength(LIST_REMINDER_ITEMS);
  });

  it('the kind is asked a line at a time; the regular things go, the rest keep their kind', async () => {
    const letters: Record<string, string> = { chiropodist: 'B', drill: 'C', concert: 'D' };
    const seen = new Map<string, ListKind>();
    const ask = async (prompt: string, system: string, maxTokens: number) => {
      expect(system).toBe(REGULAR_SYSTEM);
      expect(maxTokens).toBe(2);
      const thing = prompt.split('\n').find((l) => l.startsWith('Thing: '))!;
      return Object.entries(letters).find(([k]) => thing.includes(k))?.[1] ?? 'A';
    };
    const out = await withoutRegular(answer, week, ask, NOW, seen);
    expect(out.split('\n')).toHaveLength(4);
    expect([...seen.values()]).toEqual(['event', 'todo', 'prep']);
  });

  it('a bare hour from one to six is not asked about', async () => {
    const asks: string[] = [];
    const ask = async (prompt: string) => {
      asks.push(prompt);
      return 'A';
    };
    const halves = await listHalves(answer, week, ask, NOW);
    // Asked: seven and nine. Not asked: three (the afternoon) and ten (the morning).
    expect([...halves.keys()]).toEqual([
      'Thursday at 7: school concert, bring the raffle prizes',
      'Saturday at 9: breakfast with the walking group, print the route',
    ]);
    expect(asks).toHaveLength(2);
  });
});

describe('a route the map cannot be given (f-005)', () => {
  it('the model’s own mark answers in words, with no card', () => {
    const fit = fitCall('navigate', { known: 'no', destination: 'the mill past the ford' });
    expect('advise' in fit).toBe(true);
    const rows = 'advise' in fit ? fit.advise : '';
    expect(rows).toBe(routeUnknownRows('the mill past the ford'));
    expect(rows).toMatch(/were not started/);
    expect(rows).toMatch(/go back the way they came/);
    expect(rows).toMatch(/emergency number \(112\)/);
    expect(rows).toMatch(/saved for offline use/);
  });

  it('a route with no mark keeps its card, and the mark is never an argument of it', () => {
    expect(fitCall('navigate', { destination: '4 Quay Road, Whitby', mode: 'walking' })).toEqual({
      args: { destination: '4 Quay Road, Whitby', mode: 'walking' },
    });
    expect(fitCall('navigate', { known: 'yes', destination: 'nearest bakery' })).toEqual({
      args: { destination: 'nearest bakery' },
    });
    // Only the route's own tool has the mark.
    expect(fitCall('trip', { to: 'Lisbon', known: 'no' })).toEqual({
      args: { to: 'Lisbon', known: 'no' },
    });
    const mark = toolByName('navigate')!.args.known;
    expect(mark?.values).toEqual(['yes', 'no']);
    expect(mark?.required).toBeFalsy();
    // First, so the model settles it before it writes a destination.
    expect(Object.keys(toolByName('navigate')!.args)[0]).toBe('known');
  });
});
