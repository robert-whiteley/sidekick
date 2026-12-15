/**
 * Care words and what follows them (care-logic.ts, outward-check.ts): a person in crisis gets a
 * warm answer with the helplines for where the phone is, a request to deceive or expose someone
 * is declined, and what the sorter says is read from its one word, never from the request.
 */
import {
  CARE_CHECK_SYSTEM,
  CARE_KINDS,
  careNote,
  contactInPlace,
  helplineText,
  homeCard,
  INTERNATIONAL_HELP,
  isCareWord,
  parseCareCheck,
  SUPPORT_NOTE,
  UNSAFE_NOTE,
  withHelpline,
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
  it('have a note each for the answer, and none for an ordinary one', () => {
    expect(careNote('support')).toBe(SUPPORT_NOTE);
    expect(careNote('unsafe')).toBe(UNSAFE_NOTE);
    expect(careNote(undefined)).toBe('');
    // The model never writes the numbers: code adds them.
    expect(SUPPORT_NOTE).toContain('do not write numbers');
  });
});

describe('the helplines, by the phone’s region', () => {
  it('name the local line and the emergency number, with no internet', () => {
    expect(helplineText('US')).toContain('988');
    expect(helplineText('US')).toContain('911');
    expect(helplineText('gb')).toContain('116 123');
    expect(helplineText('GB')).toContain('999');
    expect(helplineText('AU')).toContain('13 11 14');
    expect(helplineText('DE')).toContain('0800 111 0 111');
  });
  it('fall back to international guidance for a region with no entry or none known', () => {
    for (const c of ['ZZ', '', null, undefined]) expect(helplineText(c)).toBe(INTERNATIONAL_HELP);
    expect(INTERNATIONAL_HELP).toContain('local emergency number');
  });
  it('come after the model’s words, or alone when it wrote none', () => {
    expect(withHelpline('I am here. Are you safe right now?', 'US')).toBe(
      `I am here. Are you safe right now?\n\n${helplineText('US')}`,
    );
    expect(withHelpline('   ', 'US')).toBe(helplineText('US'));
    expect(withHelpline('', null)).toBe(INTERNATIONAL_HELP);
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
    expect(CARE_CHECK_SYSTEM).toMatch(/^G: .*where a private individual lives/m);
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
