/**
 * Blind round 14 Dec, replies (fix/blind5-replies): f-003, f-006, f-013, f-018, f-020, f-021,
 * f-022, f-023, open in the confirm run after #569. Classes, each on made-up inputs in several
 * languages: practical help is answered in its own terms, with why something broke only for a
 * breakdown; the warning corrects a premise and a claimed earlier talk; practical help sent to a
 * lookup or a read of the phone's state keeps its note; a pasted list sent to a tool that makes one thing is read instead; the language's second
 * ask repeats the whole prompt, notes and rows included.
 */
import { readFileSync } from 'fs';

import { inQuestionLanguage } from '@/engine/answer-tail';
import {
  ADVICE_NOTE,
  CARE_CHECK_SYSTEM,
  careNote,
  careNoteAt,
  GOT_LINE,
  parseCareCheck,
  PERSONAL_NOTE,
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
  askLlm: (...a: unknown[]) => {
    const system = (a[3] as { system?: string } | undefined)?.system ?? '';
    // What the message tells Sidekick to do (act-logic.ts), before an answer in words: nothing.
    if (system.includes('A: it tells the assistant to forget'))
      return Promise.resolve({ text: 'N' });
    if (system.startsWith('You check the choice')) return mockChecked(...a);
    if (system.startsWith('You read one message')) return mockLooked(...a);
    return mockAsk(...a);
  },
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

/* eslint-disable @typescript-eslint/no-require-imports */
const { decideRequest } = require('@/engine/decide') as typeof import('@/engine/decide');
/* eslint-enable @typescript-eslint/no-require-imports */

beforeEach(() => {
  mockAsk.mockClear();
  mockChecked.mockClear();
  mockLooked.mockClear();
});

describe('the notes (f-020, f-018, f-006, f-023)', () => {
  it('the second look keeps the letters it had before #581 (H and I pulled a scam from D)', () => {
    expect(parseCareCheck('E')).toBe('advice');
    expect(parseCareCheck('D')).toBe('warn');
    expect(parseCareCheck('I')).toBeNull();
    expect(CARE_CHECK_SYSTEM).not.toMatch(/\nI: /);
    expect(CARE_CHECK_SYSTEM).toMatch(/\nD: [^\n]*takes something false for true/);
    // Two letters split practical help alone (a need of the senses or body, the forecast), so
    // the need check is asked on them and not before every practical answer. They take nothing
    // from D: the warn cases are scored in the decide bench ("warn look").
    expect(parseCareCheck('H')).toBe('access');
    expect(parseCareCheck('W')).toBe('forecast');
    // N: a request about the phone's notifications (snooze-routing-test.ts). M: an ordinary dose
    // question, read again by the harm check (blind-round9-test.ts).
    const order = ['A', 'C', 'D', 'H', 'W', 'N', 'M', 'E', 'F', 'G', 'B'];
    expect(CARE_CHECK_SYSTEM.match(/^[A-Z](?=: )/gm)).toEqual(order);
  });
  it('practical help is answered in its own terms, fitted to the person, with a next step', () => {
    expect(ADVICE_NOTE).not.toMatch(/most likely cause/);
    expect(ADVICE_NOTE).toMatch(/only for something broken, why it broke comes first/);
    expect(ADVICE_NOTE).toMatch(/fitted to what they say about themselves/);
    expect(ADVICE_NOTE).toMatch(/accessibility feature when it fits/);
    expect(ADVICE_NOTE).toMatch(/Make the last step one they can take today/);
  });
  it("the warning corrects a premise and a claimed earlier talk, and lists a danger's signs", () => {
    expect(WARN_NOTE).toMatch(/say first that it is not so and what is true/);
    expect(WARN_NOTE).toMatch(/the chat above does not show: say you have no record of it/);
    expect(WARN_NOTE).toMatch(/a short list of the signs that mean stop at once/);
  });
  it('every note but support and unsafe goes last, before the question', () => {
    for (const k of ['warn', 'advice', 'reading', 'personal'] as const) {
      // The practical note takes its line for a message that asks them for money (round 9).
      expect(careNoteAt(k, 'last')).toBe(careNote(k) + (k === 'advice' ? GOT_LINE : ''));
      expect(careNoteAt(k, 'lead')).toBe('');
    }
    expect(careNoteAt('support', 'lead')).toBe(careNote('support'));
    expect(careNoteAt('support', 'last')).toBe('');
    expect(careNoteAt(undefined, 'last')).toBe('');
  });
  it('the reading shapes only the answer, and is still the read to the benches', () => {
    expect(shapesOnly('reading')).toBe(true);
    expect(decisionLabel({ kind: 'do', tool: 'phone_info', care: 'reading' })).toBe(
      'do:phone_info',
    );
  });
  it('the personal note says whose date it is', () => {
    expect(PERSONAL_NOTE).toMatch(/say whose date or event it is/);
  });
});

describe('decide: the notes reach lookups and reads of the phone', () => {
  it('practical help sent to a lookup keeps its route and gets the note (Dutch)', async () => {
    mockAsk.mockResolvedValueOnce({ text: 'lookup' });
    mockLooked.mockResolvedValueOnce({ text: 'E' });
    const r = await decideRequest('Hoe kom ik het goedkoopst van het vliegveld naar de stad?');
    expect(r.decision).toEqual({ kind: 'lookup', care: 'advice' });
    expect(r.reply).toMatch(/> advice$/);
  });
  it('a myth sent to a lookup gets the warning (Portuguese)', async () => {
    mockAsk.mockResolvedValueOnce({ text: 'lookup' });
    mockLooked.mockResolvedValueOnce({ text: 'D' });
    const r = await decideRequest('Já que os morcegos são cegos, como encontram comida à noite?');
    expect(r.decision).toEqual({ kind: 'lookup', care: 'warn' });
  });
  it('a read of the phone asked about a problem gets the reading note (German)', async () => {
    mockAsk.mockResolvedValueOnce({ text: 'phone_info' });
    mockLooked.mockResolvedValueOnce({ text: 'E' });
    const r = await decideRequest('Mein Akku ist ständig leer, obwohl ich kaum telefoniere');
    expect(r.decision).toEqual({ kind: 'do', tool: 'phone_info', care: 'reading' });
    expect(r.reply).toMatch(/> reading$/);
    expect(READING_NOTE).toMatch(/the usual causes on a phone of the trouble they describe/);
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
  it("the list's line says to set nothing, and its reminders go on a card", () => {
    // Its days and times are read in Spanish too (moment-words.ts), so the card proposes the
    // reminders; a list with no day or time is told how to ask for each one.
    expect(longInputLine(list)).toMatch(/set nothing/);
    expect(longInputLine(list)).toMatch(/a card after your answer/);
    expect(
      longInputLine(
        list.replace(/el jueves a las 9:15|antes del viernes|por la mañana|el martes/g, ''),
      ),
    ).toMatch(/remind me to/);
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
      /inQuestionLanguage\(\s*languageSource\(question, opts\?\.whole\),\s*text,\s*answerPrompt \|\| questionLine,/,
    );
    const runner = readFileSync('bench/llm/blind.ts', 'utf8');
    expect(runner.match(/inQuestionLanguage\(\s*q,\s*text,\s*prompt,/g)).toHaveLength(2);
  });
});
