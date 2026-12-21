/**
 * Phone run 21 Dec (Pixel 5): the actions and sources that failed, as classes. The sentences and
 * numbers here are made up for these tests.
 */
import { runPlan } from '@/engine/agent-run';
import { CARE_CHECK_SYSTEM } from '@/engine/care-logic';
import { ASKED_LONG_LINE, pickedLine } from '@/engine/decide-logic';
import { detectLanguage, otherLanguageHinted } from '@/engine/language-logic';
import { codeAlone, codeLookup, typedProductCode } from '@/engine/typed-code';
import { languageLine, OWN_LANGUAGE_LINE, questionLanguage } from '@/engine/written-language';
import {
  ENTRY_GIVE_UP_MS,
  ENTRY_VOICE_LEVEL,
  entryListenStep,
  type EntryHeard,
  voiceLevel,
} from '@/features/ask/entry-listen-logic';

// A valid EAN-13 (its check digit holds) and one that is not.
const code = '5000159484695';
const notCode = '5000159484696';

describe('a product code is never a person', () => {
  test('a code alone is looked up whatever tool was picked', () => {
    const want = { kind: 'lookup', product: true };
    expect(codeAlone(code)).toBe(true);
    expect(codeAlone(` ${code} ? `)).toBe(true);
    expect(typedProductCode({ kind: 'do', tool: 'contact_number' }, code)).toEqual(want);
    expect(typedProductCode({ kind: 'do', tool: 'call' }, `${code}!`)).toEqual(want);
  });
  test('with words around it, or not a valid code, the pick stands', () => {
    expect(codeAlone(`ring ${code}`)).toBe(false);
    expect(codeAlone(notCode)).toBe(false);
    const call = { kind: 'do' as const, tool: 'call' };
    expect(typedProductCode(call, `ring ${code}`)).toBe(call);
    const contact = { kind: 'do' as const, tool: 'contact_number' };
    expect(typedProductCode(contact, notCode)).toBe(contact);
  });
  test('its lookup takes nothing from memory: only a product lookup of a valid code, no photo', () => {
    const product = { kind: 'lookup' as const, product: true };
    expect(codeLookup(product, `¿Qué lleva ${code}?`)).toBe(true);
    expect(codeLookup(product, `¿Qué lleva ${code}?`, true)).toBe(false);
    expect(codeLookup(product, 'what is in oat milk?')).toBe(false);
    expect(codeLookup({ kind: 'lookup' }, code)).toBe(false);
    expect(codeLookup({ kind: 'answer' }, code)).toBe(false);
  });
});

describe('the reply language when the reader cannot name it', () => {
  test('words only other languages share: the answer keeps the question’s own language', () => {
    for (const q of ['Es 13 un numero de la suerte?', 'Es 50 la mitad de 100?']) {
      expect(detectLanguage(q).confident).toBe(false);
      expect(questionLanguage(q)).toBeNull();
      expect(otherLanguageHinted(q)).toBe(true);
      expect(languageLine(q)).toBe(OWN_LANGUAGE_LINE);
    }
  });
  test('English, a language it can name, or no words: no such line', () => {
    for (const q of ['Is 13 a lucky number?', 'Was 1215 the year of Magna Carta?', '12 + 7', ''])
      expect(otherLanguageHinted(q)).toBe(false);
    expect(languageLine('Is 13 a lucky number?')).toBe('');
    // Named: the usual line, which names it.
    expect(languageLine('Ist 13 eine Glückszahl für dich?')).toMatch(/German/);
  });
});

describe('the assist key’s listening waits for a voice', () => {
  const heard = (o: Partial<EntryHeard>): EntryHeard => ({
    startedAt: 0,
    firstWordAt: null,
    lastWordAt: null,
    text: '',
    ...o,
  });
  test('no words yet but a voice heard lately: it keeps listening', () => {
    const now = ENTRY_GIVE_UP_MS + 500;
    expect(entryListenStep({ heard: heard({ lastVoiceAt: now - 300 }), now, engaged: false })).toBe(
      'wait',
    );
    // The voice stopped long ago and no words came: it ends as before.
    expect(
      entryListenStep({
        heard: heard({ lastVoiceAt: 100 }),
        now: 100 + ENTRY_GIVE_UP_MS,
        engaged: false,
      }),
    ).toBe('drop');
    expect(entryListenStep({ heard: heard({}), now, engaged: false })).toBe('drop');
  });
  test('a voice is well above the quietest level, and above room noise', () => {
    expect(voiceLevel(0.3, 0.02)).toBe(true);
    expect(voiceLevel(0.05, 0.01)).toBe(false);
    expect(voiceLevel(ENTRY_VOICE_LEVEL, 0)).toBe(true);
    expect(voiceLevel(0.2, 0.1)).toBe(false);
  });
});

describe('a step waiting on its tap does not hold the steps after it', () => {
  const base = { stopped: () => false, judge: async () => true };
  test('the steps that do not use it run meanwhile; its own outcome comes with the tap', async () => {
    const order: string[] = [];
    let tap: () => void = () => {};
    const tapped = new Promise<void>((r) => (tap = r));
    const out = await runPlan(
      [
        { tool: 'timer', do: 'a timer for 8 minutes' },
        { tool: 'message', do: 'tell Ana I am on my way' },
        { tool: 'part', do: 'how deep is Lake Baikal?' },
      ],
      {
        ...base,
        exec: async (step, _request, input) => {
          order.push(`start ${step.tool}`);
          if (step.tool === 'timer') {
            input.parked?.();
            await tapped;
          }
          order.push(`end ${step.tool}`);
          if (step.tool === 'part') tap();
          return { result: { text: `${step.tool} done`, items: [] } };
        },
      },
    );
    expect(order).toEqual([
      'start timer',
      'start message',
      'end message',
      'start part',
      'end part',
      'end timer',
    ]);
    expect(out.map((o) => [o.n, o.state])).toEqual([
      [1, 'done'],
      [2, 'done'],
      [3, 'done'],
    ]);
  });
  test('a step that uses it waits for it', async () => {
    const order: string[] = [];
    await runPlan(
      [
        { tool: 'contact_number', do: "Ana's number" },
        { tool: 'message', do: 'Text {1} that I am late' },
      ],
      {
        ...base,
        exec: async (step, _request, input) => {
          order.push(`start ${step.tool}`);
          if (step.tool === 'contact_number') {
            input.parked?.();
            await new Promise((r) => setTimeout(r, 20));
          }
          order.push(`end ${step.tool}`);
          return { result: { text: '07700 900111', items: [] } };
        },
      },
    );
    expect(order).toEqual([
      'start contact_number',
      'end contact_number',
      'start message',
      'end message',
    ]);
  });
});

describe('the checks read what was asked', () => {
  test('the routine line says it does not put off what is already there', () => {
    expect(pickedLine({ kind: 'do', tool: 'routine' })).toMatch(
      /it cannot snooze, clear or stop an alarm, a reminder or notifications/,
    );
  });
  test('a question after a long list is answered, not a request to keep the list', () => {
    expect(ASKED_LONG_LINE).toMatch(/question about the list follows/);
  });
  test('how long or where the assistant keeps things is about what it keeps (C)', () => {
    expect(CARE_CHECK_SYSTEM).toMatch(/^C: .*how long or where it keeps it/m);
  });
});
