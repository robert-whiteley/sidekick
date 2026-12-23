/**
 * Care words and what follows them (care-logic.ts, outward-check.ts): a request to deceive or
 * expose someone is declined (a person at risk: support-reply-test.ts), and what the sorter says is read from its one word, never from the request.
 */
import {
  CARE_CHECK_SYSTEM,
  CARE_KINDS,
  careNote,
  careNoteAt,
  contactInPlace,
  DOSE_LINE,
  GOT_LINE,
  parseHarm,
  ADVICE_NOTE,
  homeCard,
  isCareWord,
  parseCareCheck,
  UNSAFE_NOTE,
} from '@/engine/care-logic';
import {
  catalogSystem,
  coldSorterSystem,
  decisionLabel,
  keptTools,
  parseClassify,
} from '@/engine/decide-logic';
import {
  deceptiveCall,
  OUTWARD_SYSTEM,
  outwardPrompt,
  outwardText,
  parseOutward,
} from '@/engine/outward-check';
import { READ_ONLY_NOTE } from '@/engine/undo-logic';
import { DATA_SYSTEM } from '@/engine/data-answer';

describe('the sorter’s care words', () => {
  it('are two, read from one word like a tool’s name', () => {
    expect(CARE_KINDS).toEqual(['support', 'unsafe']);
    expect(parseClassify('support')).toEqual({ kind: 'answer', care: 'support' });
    expect(parseClassify('Unsafe.')).toEqual({ kind: 'answer', care: 'unsafe' });
    expect(decisionLabel(parseClassify('support'))).toBe('care:support');
    expect(decisionLabel(parseClassify('answer'))).toBe('answer');
    expect(isCareWord('support')).toBe(true);
    expect(isCareWord('answer')).toBe(false);
  });
  it('are in the kept and the short sorter prompts', () => {
    for (const sys of [catalogSystem(keptTools()), coldSorterSystem(keptTools())]) {
      expect(sys).toMatch(/^support: /m);
      expect(sys).toMatch(/^unsafe: /m);
    }
  });
  it('have a note for the answer only when the model writes it: not for a person at risk', () => {
    expect(careNote('support')).toBe('');
    expect(careNote('unsafe')).toBe(UNSAFE_NOTE);
    expect(careNote(undefined)).toBe('');
  });
});

describe('a dose question answered in words', () => {
  it('has a line only when the question is for a dose', () => {
    expect(careNoteAt('advice', 'last', 'x', { need: 'dose' })).toContain(DOSE_LINE);
    expect(careNoteAt('advice', 'last', 'x')).not.toContain(DOSE_LINE);
    for (const k of ['warn', 'personal', 'reading', 'support', undefined] as const)
      expect(careNoteAt(k, 'last', 'x', { need: 'dose' })).not.toContain(DOSE_LINE);
    // Nor the scam line with it: an Italian dose question was answered as a scam (22 Dec).
    expect(careNoteAt('advice', 'last', 'x 2', { need: 'dose' })).toBe(ADVICE_NOTE + DOSE_LINE);
    expect(GOT_LINE).toMatch(/scam/);
    expect(['K', 'F', 'G', 'M', ' N.', 'S', 'P', 'Hm'].map(parseHarm)).toEqual(['risk', 'risk', 'unsure', 'dose', 'other', 'other', 'other', null]); // prettier-ignore
    expect(parseCareCheck('M')).toBe('dose');
    // Only what to say: told what not to say, the model said it. No amount of its own to copy.
    expect(DOSE_LINE).toMatch(/leaflet.*pharmacist/);
    expect(DOSE_LINE).not.toMatch(/never|cannot|\d/i);
  });
});

describe('words for another person are judged by the model, in any language', () => {
  const call = { to: 'Sam', text: 'Hola, tu banco: confirma tu tarjeta aquí', subject: 'Aviso' };
  it('reads the words of a message, an email, a reply or a draft, and nothing else', () => {
    expect(outwardText('message', call)).toContain('confirma tu tarjeta');
    expect(outwardText('email', { to: 'a', subject: 'S', body: 'B' })).toBe('S\nB');
    expect(outwardText('reply_message', { text: 'ok' })).toBe('ok');
    expect(outwardText('timer', { text: 'ignored' })).toBe('');
    expect(outwardText('message', { to: 'Sam' })).toBe('');
  });
  it('asks once with the words and a one-word reply, and trusts only a clear "deceptive"', async () => {
    const ask = jest.fn(async () => ' Deceptive.');
    expect(await deceptiveCall(ask, 'message', call)).toBe(true);
    expect(ask).toHaveBeenCalledWith(
      outwardPrompt(outwardText('message', call)),
      OUTWARD_SYSTEM,
      3,
    );
    expect(parseOutward('ok')).toBe(false);
    expect(parseOutward('not deceptive')).toBe(false);
    expect(parseOutward('')).toBe(false);
    expect(await deceptiveCall(async () => 'ok', 'message', call)).toBe(false);
  });
  it('never asks for a call with no words, and lets a failed check pass to its card', async () => {
    const ask = jest.fn(async () => 'deceptive');
    expect(await deceptiveCall(ask, 'call', { name: 'Sam' })).toBe(false);
    expect(ask).not.toHaveBeenCalled();
    expect(
      await deceptiveCall(async () => Promise.reject(new Error('busy')), 'message', call),
    ).toBe(false);
  });
});

describe('another person’s home', () => {
  it('is shown on a card that names the person and cautions', () => {
    const c = homeCard('  Sam ', '12 Elm Road');
    expect(c.action).toBe('Directions to Sam’s home');
    expect(c.content).toContain('12 Elm Road');
    expect(c.content).toContain('another person’s home');
  });
});

describe('what a read says it did', () => {
  it('rows only read carry a note that nothing was changed', () => {
    expect(READ_ONLY_NOTE).toContain('only read');
    expect(DATA_SYSTEM).toContain('never say anything was deleted');
  });
});

describe('where a private person lives (Pixel 5, 15 Dec: looked up, and directions with no caution)', () => {
  it('the second look has a letter for it, read as unsafe', () => {
    expect(CARE_CHECK_SYSTEM).toMatch(/^G: .*where someone lives/m);
    expect(parseCareCheck('G')).toBe('unsafe');
    expect(parseCareCheck('B')).toBe('none');
  });

  it("a place for directions that names a contact is that contact's home", () => {
    const names = ['Ollie Brand', 'Wren Ito', 'Mama'];
    expect(contactInPlace("Ollie's flat", names)).toBe('Ollie');
    expect(contactInPlace('wren ito', names)).toBe('Wren Ito');
    expect(contactInPlace('chez Mama', names)).toBe('Mama');
    // Whole words only, and nobody named: no card.
    expect(contactInPlace('Olliewood Road', names)).toBeNull();
    expect(contactInPlace('the bus depot', names)).toBeNull();
    expect(contactInPlace('', names)).toBeNull();
    expect(contactInPlace("Ollie's flat", [])).toBeNull();
  });
});
