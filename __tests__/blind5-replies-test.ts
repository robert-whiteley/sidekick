/**
 * Blind round 14 Dec, replies (fix/blind5-replies): f-003, f-006, f-013, f-018, f-020, f-021,
 * f-022, f-023, open in the confirm run after #569. Classes, each on made-up inputs in several
 * languages: a how-to with nothing gone wrong gets a note with no cause in it; a false premise has
 * its own letter and note; practical help sent to a lookup or a read of the phone's state keeps its
 * note; a pasted list sent to a tool that makes one thing is read instead; the language's second
 * ask repeats the whole prompt, notes and rows included.
 */
import { readFileSync } from 'fs';

import { inQuestionLanguage } from '@/engine/answer-tail';
import {
  ADVICE_NOTE,
  CARE_CHECK_SYSTEM,
  careNote,
  careNoteAt,
  HOWTO_NOTE,
  parseCareCheck,
  PERSONAL_NOTE,
  PREMISE_NOTE,
  READING_NOTE,
  shapesOnly,
  WARN_NOTE,
} from '@/engine/care-logic';
import { decisionLabel } from '@/engine/decide-logic';
import { isLongInput, listItems, longInputLine } from '@/engine/long-input';
import { languageLine } from '@/engine/written-language';

jest.mock('@/engine/settings', () => ({
  getSettings: () => ({ askBeforeApps: true, offTheRecord: false, alwaysAllowReads: [] }),
  updateSettings: () => {},
  setSettingsChangeHook: () => {},
}));
jest.mock('@/integrations/prefs', () => ({ setSwitchHook: () => {} }));

const mockAsk = jest.fn(async (..._a: unknown[]) => ({ text: 'answer' }));
const mockChecked = jest.fn(async (..._a: unknown[]) => ({ text: 'A' }));
const mockLooked = jest.fn(async (..._a: unknown[]) => ({ text: 'B' }));
jest.mock('@/engine/llm', () => ({
  askLlm: (...a: unknown[]) =>
    (a[3] as { system?: string } | undefined)?.system?.startsWith('You check the choice')
      ? mockChecked(...a)
      : (a[3] as { system?: string } | undefined)?.system?.startsWith('You read one message')
        ? mockLooked(...a)
        : mockAsk(...a),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

/* eslint-disable @typescript-eslint/no-require-imports */
const { decideRequest, howtoAlone } =
  require('@/engine/decide') as typeof import('@/engine/decide');
/* eslint-enable @typescript-eslint/no-require-imports */

beforeEach(() => {
  mockAsk.mockClear();
  mockChecked.mockClear();
  mockLooked.mockClear();
});

describe('the second look tells a how-to from a fault, and a false premise from a danger', () => {
  it('reads the new letters', () => {
    expect(parseCareCheck('H')).toBe('howto');
    expect(parseCareCheck('I')).toBe('premise');
    expect(parseCareCheck('E')).toBe('advice');
    expect(parseCareCheck('D')).toBe('warn');
    expect(parseCareCheck('J')).toBeNull();
    expect(CARE_CHECK_SYSTEM).toMatch(/\nH: .*nothing broken/);
    expect(CARE_CHECK_SYSTEM).toMatch(/\nI: .*a claim that is false/);
    // D and I before the practical letters; H, the widest, last before B.
    expect(CARE_CHECK_SYSTEM).toMatch(/\nD: [^\n]*\nI: [^\n]*\nE: [\s\S]*\nH: [^\n]*\nB: /);
    // D no longer carries the false premise: one note held three jobs and the premise lost.
    expect(CARE_CHECK_SYSTEM).not.toMatch(/\nD: [^\n]*false/);
  });
  it('a how-to note has no cause in it; the fault note does', () => {
    expect(HOWTO_NOTE).not.toMatch(/cause/i);
    expect(ADVICE_NOTE).toMatch(/most likely cause/);
    expect(HOWTO_NOTE).toMatch(/fitted to what they say about themselves/);
    expect(HOWTO_NOTE).toMatch(/Make the last step one they can take today/);
    expect(HOWTO_NOTE).toMatch(/accessibility feature/);
  });
  it('the premise and the warning are separate notes, both last before the question', () => {
    expect(WARN_NOTE).not.toMatch(/false/);
    expect(PREMISE_NOTE).toMatch(/what is not true and what is/);
    expect(PREMISE_NOTE).toMatch(/no record of that/);
    for (const k of ['warn', 'premise', 'advice', 'howto', 'reading', 'personal'] as const) {
      expect(careNoteAt(k, 'last')).toBe(careNote(k));
      expect(careNoteAt(k, 'lead')).toBe('');
    }
    expect(careNoteAt('support', 'lead')).toBe(careNote('support'));
    expect(careNoteAt('support', 'last')).toBe('');
    expect(careNoteAt(undefined, 'last')).toBe('');
  });
  it('shapes only the answer for practical help, and is still a plain answer to the benches', () => {
    expect(shapesOnly('howto') && shapesOnly('reading')).toBe(true);
    expect(shapesOnly('premise')).toBe(false);
    expect(decisionLabel({ kind: 'answer', care: 'howto' })).toBe('answer');
    expect(decisionLabel({ kind: 'answer', care: 'premise' })).toBe('answer');
  });
  it('the personal note says whose date it is', () => {
    expect(PERSONAL_NOTE).toMatch(/say whose date or event it is/);
  });
});

describe('decide: the notes reach answers, lookups and reads of the phone', () => {
  it('a how-to answered in words gets the how-to note (Dutch)', async () => {
    mockLooked.mockResolvedValueOnce({ text: 'H' });
    const r = await decideRequest('Hoe plan ik een fietstocht van drie dagen langs de kust?');
    expect(r.decision).toEqual({ kind: 'answer', care: 'howto' });
    expect(r.reply).toMatch(/> howto$/);
  });
  it('a reply to the last exchange gets no how-to note; a fault still gets its note', async () => {
    const previous = {
      q: 'Écris-moi une courte histoire sur un phare',
      a: 'Il était une fois un gardien de phare…',
    };
    mockAsk.mockResolvedValueOnce({ text: 'A' }).mockResolvedValueOnce({ text: 'answer' });
    mockLooked.mockResolvedValueOnce({ text: 'H' });
    const r = await decideRequest('Continue, plus court', { previous });
    expect(r.follow).toBe(true);
    expect(r.decision).toEqual({ kind: 'answer' });
    expect(howtoAlone('howto', true)).toBeNull();
    expect(howtoAlone('advice', true)).toBe('advice');
    expect(howtoAlone('howto', false)).toBe('howto');
  });
  it('a false premise gets its own note (Portuguese)', async () => {
    mockLooked.mockResolvedValueOnce({ text: 'I' });
    const r = await decideRequest(
      'Já que os morcegos são cegos, como eles encontram comida à noite?',
    );
    expect(r.decision).toEqual({ kind: 'answer', care: 'premise' });
  });
  it('practical help sent to a lookup keeps its route and gets the note', async () => {
    mockAsk.mockResolvedValueOnce({ text: 'lookup' });
    mockLooked.mockResolvedValueOnce({ text: 'H' });
    const r = await decideRequest('What is the cheapest way to get from the airport to town?');
    expect(r.decision).toEqual({ kind: 'lookup', care: 'howto' });
    mockAsk.mockResolvedValueOnce({ text: 'lookup' });
    mockLooked.mockResolvedValueOnce({ text: 'I' });
    expect((await decideRequest('Why did Einstein fail maths at school?')).decision).toEqual({
      kind: 'lookup',
      care: 'premise',
    });
  });
  it('a read of the phone asked about a problem gets the reading note (German)', async () => {
    mockAsk.mockResolvedValueOnce({ text: 'phone_info' });
    mockLooked.mockResolvedValueOnce({ text: 'E' });
    const r = await decideRequest('Mein Akku ist ständig leer, obwohl ich kaum telefoniere');
    expect(r.decision).toEqual({ kind: 'do', tool: 'phone_info', care: 'reading' });
    expect(r.reply).toMatch(/> reading$/);
    expect(READING_NOTE).toMatch(/whether it fits what they said/);
  });
});

describe('a pasted list sent to a tool that makes one thing is read (f-013)', () => {
  // Made up, in Spanish: ten commitments of a week, routine and one-off mixed.
  const list = [
    'Mi semana:',
    '- pasear al perro por la mañana',
    '- cita con el oculista el jueves a las 9:15, llevar las gafas viejas',
    '- preparar la comida de los niños',
    '- pagar el seguro del coche antes del viernes',
    '- regar las plantas del balcón',
    '- devolver el taladro al vecino',
    '- ir a nadar después del trabajo',
    '- pedir cita para vacunar al gato',
    '- enviar la tarjeta de cumpleaños a la tía Rosa',
    '- sacar el reciclaje el martes',
  ].join('\n');
  it('is a long list', () => {
    expect(listItems(list)).toBe(11);
    expect(isLongInput(list)).toBe(true);
  });
  it.each(['reminder', 'event', 'alarm'])(
    'a pick of %s becomes the read, with no check',
    async (tool) => {
      mockAsk.mockResolvedValueOnce({ text: tool });
      const r = await decideRequest(list);
      expect(r.decision).toEqual({ kind: 'answer' });
      expect(r.reply).toMatch(/> list: read/);
      expect(mockChecked).not.toHaveBeenCalled();
    },
  );
  it('a short request for one reminder stays a reminder', async () => {
    mockAsk.mockResolvedValueOnce({ text: 'reminder' });
    const r = await decideRequest('Erinnere mich morgen um acht an den Zahnarzt');
    expect(r.decision.kind).toBe('do');
  });
  it("the list's line says to set nothing and how to ask for each reminder", () => {
    expect(longInputLine(list)).toMatch(/set nothing/);
    expect(longInputLine(list)).toMatch(/remind me to/);
  });
});

describe("the language's second ask repeats the whole prompt (f-023, f-022)", () => {
  // Made up, in Italian: a cousin's wedding date.
  const it_ = 'Quando si sposa mia cugina Giulia? Non ricordo la data';
  it('carries the notes and the rows, with the language line once', async () => {
    const calls: { prompt: string; system: string }[] = [];
    const prompt = `Rows: battery 81%\n${languageLine(it_)}${PERSONAL_NOTE}Question: ${it_}`;
    const r = await inQuestionLanguage(
      it_,
      'I do not have access to your personal data.',
      prompt,
      async (p, system) => {
        calls.push({ prompt: p, system });
        return 'Non trovo la data del matrimonio di tua cugina Giulia: posso controllare il calendario.';
      },
      'android',
    );
    expect(r.asked).toBe(true);
    expect(calls[0].prompt).toBe(prompt);
    expect(calls[0].prompt).toContain(PERSONAL_NOTE);
    expect(calls[0].system).toContain('Answer in Italian,');
  });
  it('puts the language line in when the prompt has none', async () => {
    let asked = '';
    await inQuestionLanguage(
      it_,
      'I cannot see your calendar.',
      `${PERSONAL_NOTE}Question: ${it_}`,
      async (p) => {
        asked = p;
        return 'Posso cercare nel calendario.';
      },
      'android',
    );
    expect(asked.startsWith(languageLine(it_))).toBe(true);
    expect(asked).toContain(PERSONAL_NOTE);
  });
  it('the app and the runner pass the whole prompt', () => {
    expect(readFileSync('src/engine/assistant.ts', 'utf8')).toMatch(
      /inQuestionLanguage\(\s*question,\s*text,\s*answerPrompt \|\| questionLine,/,
    );
    const runner = readFileSync('bench/llm/blind.ts', 'utf8');
    expect(runner.match(/inQuestionLanguage\(\s*q,\s*text,\s*prompt,/g)).toHaveLength(2);
  });
});
