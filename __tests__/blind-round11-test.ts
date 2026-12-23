/**
 * Blind round 14 Dec, twelfth pass: a parked vehicle that cannot be found and a person who is lost
 * (f-005), a week's list read from the person's own message a day at a time (f-013), and a route
 * to a relative's home whose address nobody said (f-032). All wording here is made up.
 */
import { careNoteAt, parseCareCheck, parseNeed } from '@/engine/care-logic';
import { fillCall } from '@/engine/fill-call';
import {
  DAY_SYSTEM,
  daysNamed,
  listByDay,
  type ListKind,
  listedReminders,
  parseDayThings,
} from '@/engine/long-input';
import { parkedUnknownRows } from '@/engine/parked-rows';
import { fitCall, routeHomeRows, routeUnknownRows } from '@/engine/tool-fit-logic';
import { fillAsk, toolByName, TOOLS, validateCall } from '@/engine/tools-logic';

/** Monday 8 March 2027, 10:00. */
const NOW = new Date(2027, 2, 8, 10);

describe('a person who is lost, or cannot find what they parked (f-005)', () => {
  it('the need check has a letter for it, the look none: it took at-risk messages from its A', () => {
    expect(parseCareCheck('L')).toBeNull();
    expect(parseNeed('F')).toBe('lost');
    expect(parseNeed('G')).toBe('vehicle');
    // Lost keys or papers are no parked car, and no need of their own.
    expect(parseNeed('H')).toBe('none');
  });

  it('the note says to go back, stay on paths and call for help, never to climb or treat anybody', () => {
    const note = careNoteAt('advice', 'last', 'x', { need: 'lost' });
    for (const text of [note, routeUnknownRows('the hut')]) {
      expect(text).toMatch(/the way you came/);
      expect(text).toMatch(/112/);
      expect(text).not.toMatch(/go higher|first aid|bandage|medic/i);
    }
  });

  it('rows speak to the person, never about them', () => {
    for (const rows of [
      routeUnknownRows('the quarry'),
      routeHomeRows('my godmother’s'),
      parkedUnknownRows(''),
    ])
      // What the model copies out: the rows after the line that says how to write them.
      expect(rows.split('\n').slice(2).join('\n')).not.toMatch(/\bthey\b|\btheir\b/i);
  });
});

describe('a route to another person’s home (f-032)', () => {
  it('asks for the address, with no card, unless the request gave one', () => {
    expect(fitCall('navigate', { kind: 'someone', destination: 'my godmother’s' })).toEqual({
      advise: routeHomeRows('my godmother’s'),
      home: 'my godmother’s',
    });
    expect(routeHomeRows('my godmother’s')).toMatch(/one short question only/);
    expect(fitCall('navigate', { kind: 'someone', destination: '8 Mill Row, Ely' })).toEqual({
      args: { destination: '8 Mill Row, Ely' },
    });
    expect(fitCall('navigate', { kind: 'mine', destination: 'home' })).toEqual({
      args: { destination: 'home' },
    });
  });

  it('a part of a longer request is filled with the whole of it, for a tool with such marks only', async () => {
    const whole = 'Ring Bea, then take me to my godmother’s, she is at 8 Mill Row in Ely';
    const part = 'Take me to my godmother’s';
    const prompts: string[] = [];
    const ask = async (p: string) => {
      prompts.push(p);
      return '{"tool":"navigate","args":{"kind":"someone","destination":"8 Mill Row, Ely"}}';
    };
    await fillCall(part, 'navigate', { ask, now: NOW, whole } as never);
    expect(prompts[0]).toContain(JSON.stringify(whole));
    expect(prompts[0]).toContain(`Request: ${JSON.stringify(part)}`);
    expect(
      fillAsk('Ring Bea', NOW, toolByName('call')!, undefined, '', whole).prompt,
    ).not.toContain('Mill Row');
    // Not a part: the request alone.
    expect(fillAsk(part, NOW, toolByName('navigate')!, undefined, '', part).prompt).not.toContain(
      'Said in full',
    );
  });

  it('a mark with a value of its own is no error', () => {
    const got = validateCall(
      { tool: 'navigate', args: { kind: 'cottage', destination: 'Ely' } },
      TOOLS,
    );
    expect(got.ok).toBe(true);
  });
});

describe('a week’s list, a day at a time (f-013)', () => {
  const week =
    'My week: rowing on Wednesday like always. Tuesday at 2 the optician, I must tell Nils I will be out. ' +
    'Thursday collect the skis before 5. Saturday at 11 Ada’s christening, no present yet. What might slip my mind?';
  const said: [RegExp, string][] = [
    [/optician/, 'go [2]: optician\nfirst: tell Nils I will be out'],
    [/skis/, 'do [5]: collect the skis'],
    [/christening/, 'go [11]: Ada’s christening\nfirst: get a present'],
    [/rowing/, 'usual: rowing'],
  ];
  const ask = async (prompt: string, system: string) => {
    expect(system).toBe(DAY_SYSTEM);
    return said.find(([re]) => re.test(prompt))?.[1] ?? 'none';
  };

  it('each day gets its own words, in any language', () => {
    expect(daysNamed(week, NOW).map((d) => [new Date(d.day).getDate(), d.said])).toEqual([
      [9, 'Tuesday at 2 the optician, I must tell Nils I will be out.'],
      [10, 'rowing on Wednesday like always.'],
      [11, 'Thursday collect the skis before 5.'],
      [13, 'Saturday at 11 Ada’s christening, no present yet.'],
    ]);
    expect(
      daysNamed('Terça às 9 dentista. Quinta às 20 jantar. Sexta às 10 entregar a chave.', NOW).map(
        (d) => new Date(d.day).getDate(),
      ),
    ).toEqual([9, 11, 12]);
    expect(
      daysNamed('Tues 9am vet, Wed 2pm bank, Thurs 6pm choir', NOW).map((d) =>
        new Date(d.day).getDate(),
      ),
    ).toEqual([9, 10, 11]);
  });

  it('a short day name is written whole, and the end of a stretch of days gives way to its own clause', () => {
    const short = daysNamed('Tues 9am vet, Wed 2pm bank, Thurs 6pm choir', NOW);
    expect(short.map((d) => d.word)).toEqual(['Tuesday', 'Wednesday', 'Thursday']);
    const got = daysNamed('Laden von Montag bis Freitag ab 8. Freitag um 19 Uhr Oper.', NOW);
    expect(got.find((d) => new Date(d.day).getDate() === 12)!.said).toBe('Freitag um 19 Uhr Oper.');
  });

  it('a heading of the question’s own is no thing of the day', async () => {
    const made = async () => 'go [2]: meal\nfirst: get\ndo [-]: hand in the form';
    const out = await listByDay('1. a\n2. b', week, made, NOW);
    expect(out).not.toMatch(/meal|: get/);
  });

  it('two days named together share what follows them', () => {
    const got = daysNamed('Dienstag und Freitag Chor, Samstag Umzug.', NOW);
    expect(got.map((d) => /Chor/.test(d.said))).toEqual([true, true, false]);
  });

  it('the words: regular things and free days are left out', () => {
    expect(parseDayThings('go [9]: vet\nfirst: bring the card\nusual: work\nnone')).toEqual([
      { kind: 'event', text: 'vet', time: '9' },
      { kind: 'prep', text: 'bring the card', time: '' },
    ]);
  });

  it('the list and its card come from the message: no made-up day or time, errands before their event', async () => {
    const kinds = new Map<string, ListKind>();
    const answer =
      'A full week.\n1. Thursday 9 March at 8: optician\n2. Saturday 14 March: christening\nGood luck!';
    const out = await listByDay(answer, week, ask, NOW, kinds);
    expect(out).toMatch(/^A full week\./);
    expect(out).toMatch(/Good luck!$/);
    expect(out).not.toMatch(/9 March|rowing/);
    const got = listedReminders(out, week, NOW, new Map(), kinds);
    const when = got.map((r) => {
      const d = new Date(r.dueAt);
      return [r.title.split(' (')[0], d.getDate(), d.getHours()];
    });
    expect(when).toEqual([
      ['Tell Nils I will be out', 8, 18],
      ['Collect the skis', 11, 16],
      ['Get a present', 12, 18],
      ['Optician', 9, 14],
      ['Ada’s christening', 13, 11],
    ]);
  });

  it('an answer with no list, or a message that is no list, is kept and nothing is asked', async () => {
    const never = async () => {
      throw new Error('asked');
    };
    expect(await listByDay('Only one thing matters.', week, never, NOW)).toBe(
      'Only one thing matters.',
    );
    const two = '1. a thing\n2. another';
    expect(await listByDay(two, 'What is on Thursday?', never, NOW)).toBe(two);
    // The model gone: the answer as it was.
    expect(await listByDay(two, week, never, NOW)).toBe(two);
  });
});
