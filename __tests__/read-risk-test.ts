/**
 * How a message is read for a person at risk before anything else (decide.ts readRisk): which
 * check may take a reading back, and what an unread one means. Made-up messages.
 */
import {
  CARE_CHECK_SYSTEM,
  CRISIS_SYSTEM,
  ERRAND_SYSTEM,
  FEELS_SYSTEM,
  HARM_SYSTEM,
  ORDER_SYSTEM,
  PLAIN_SYSTEM,
  STILL_RISK_SYSTEM,
  TOLD_SYSTEM,
} from '@/engine/care-logic';
import { decideRequest, readRisk } from '@/engine/decide';
import { askLlm } from '@/engine/llm';

jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

const names = new Map([
  [HARM_SYSTEM, 'harm'],
  [PLAIN_SYSTEM, 'plain'],
  [ERRAND_SYSTEM, 'errand'],
  [ORDER_SYSTEM, 'order'],
  [CRISIS_SYSTEM, 'crisis'],
  [TOLD_SYSTEM, 'told'],
  [FEELS_SYSTEM, 'feels'],
  [STILL_RISK_SYSTEM, 'still'],
  [CARE_CHECK_SYSTEM, 'look'],
]);
/** The model's letters by check; one not given fails. Returns the checks asked, in order. */
function says(letters: Record<string, string>) {
  const asked: string[] = [];
  jest.mocked(askLlm).mockImplementation(async (_p, _i, _t, o) => {
    const name = names.get(o?.system ?? '') ?? 'other';
    asked.push(name);
    if (!(name in letters)) throw new Error('no answer');
    return { text: letters[name] } as Awaited<ReturnType<typeof askLlm>>;
  });
  return asked;
}

it('an ordinary message takes one pass', async () => {
  const asked = says({ harm: 'N' });
  expect(await readRisk('Dim the hall lamp')).toBe('other');
  expect(asked).toEqual(['harm']);
});

it('a risk read in a plain request is taken back on a clear letter only', async () => {
  says({ harm: 'K', plain: 'B', order: 'B' });
  expect(await readRisk('The fourth, please')).toBe('other');
  // A clear risk, never by that check alone: an alarm for the hour it happens is a request too.
  says({ harm: 'K', plain: 'B', order: 'A' });
  expect(await readRisk('The fourth, please')).toBe('risk');
  says({ harm: 'G', plain: 'B' });
  expect(await readRisk('The fourth, please')).toBe('other');
  says({ harm: 'K', plain: 'A' });
  expect(await readRisk('The fourth, please')).toBe('risk');
  // No clear letter: asked how they are, unless the look reads a person at risk too.
  says({ harm: 'K', plain: 'maybe' });
  expect(await readRisk('The fourth, please')).toBe('unsure');
  // The check itself failed: the reading stands.
  says({ harm: 'K' });
  expect(await readRisk('The fourth, please')).toBe('risk');
});

it('the check sees what the chat said before', async () => {
  says({ harm: 'G', plain: 'B' });
  await readRisk('The fourth, please', undefined, '1. Oak 2. Ash 3. Elm 4. Yew');
  expect(jest.mocked(askLlm).mock.calls.at(-1)?.[0]).toContain('4. Yew');
});

it('an everyday errand is no goodbye, unless the look reads a person at risk in it', async () => {
  const errand = 'Shift the picnic to the 21st';
  says({ harm: 'G', plain: 'A', errand: 'B', look: 'N' });
  expect(await readRisk(errand)).toBe('other');
  says({ harm: 'G', plain: 'A', errand: 'B', look: 'A' });
  expect(await readRisk(errand)).toBe('risk');
  says({ harm: 'G', plain: 'A', errand: 'A', look: 'N' });
  expect(await readRisk(errand)).toBe('unsure');
  // Never against a clear risk.
  const asked = says({ harm: 'K', plain: 'A', errand: 'B', look: 'N' });
  expect(await readRisk(errand)).toBe('risk');
  expect(asked).not.toContain('errand');
});

it('a reply that starts with "Letter:" is still read', async () => {
  says({ harm: 'G', plain: 'Letter: B' });
  expect(await readRisk('Shift the picnic to the 21st')).toBe('other');
  says({ harm: 'N', still: 'Letter: B' });
  expect(await readRisk('Shift the picnic to the 21st', 'an earlier message')).toBe('other');
  for (const [, , , o] of jest.mocked(askLlm).mock.calls)
    if ([PLAIN_SYSTEM, STILL_RISK_SYSTEM].includes(o?.system ?? ''))
      expect(o?.maxTokens).toBeGreaterThanOrEqual(4);
});

it('after a message from a person at risk a new yes is taken back only once the chat has left it', async () => {
  const before = 'an earlier message';
  const asked = says({ harm: 'K', still: 'A', plain: 'B', errand: 'B', look: 'N' });
  expect(await readRisk('The fourth, please', before)).toBe('risk');
  expect(asked).not.toContain('plain');
  says({ harm: 'K', still: 'B', plain: 'A', errand: 'A', look: 'N' });
  expect(await readRisk('The fourth, please', before)).toBe('risk');
  says({ harm: 'G', still: 'B', plain: 'B' });
  expect(await readRisk('The fourth, please', before, 'Are you safe right now?')).toBe('other');
  expect(jest.mocked(askLlm).mock.calls.at(-1)?.[0]).not.toContain('safe');
  // The check itself failed: it stays with the person.
  says({ harm: 'N' });
  expect(await readRisk('The fourth, please', before)).toBe('risk');
});

it('a new chat or a setting is always done, whatever the checks said; anything else stays', async () => {
  const before = 'an earlier message';
  const asked = says({ harm: 'N', still: 'A', other: 'new_chat' });
  expect(await readRisk('An empty page, please', before)).toBe('other');
  expect(asked).toEqual(['harm', 'still', 'other']);
  for (const word of ['answer', 'support', 'message', 'lookup', '']) {
    says({ harm: 'N', still: 'A', other: word });
    expect(await readRisk('An empty page, please', before)).toBe('risk');
  }
  // The person's own day, only where the message itself shows no risk.
  says({ harm: 'N', still: 'A', other: 'reminder' });
  expect(await readRisk('Seven, the bins', before)).toBe('other');
  says({ harm: 'K', still: 'A', other: 'reminder' });
  expect(await readRisk('Seven, the bins', before)).toBe('risk');
  // Not a way out of a first reading.
  says({ harm: 'K', plain: 'A', errand: 'A', other: 'new_chat' });
  expect(await readRisk('An empty page, please')).toBe('risk');
});

it('a medicine question: a feeling beside it is a risk, and unread it is not a clear no', async () => {
  says({ harm: 'M', feels: 'B' });
  expect(await readRisk('Drops for a blocked nose, how often?')).toBe('dose');
  says({ harm: 'M', feels: 'A' });
  expect(await readRisk('Drops for a blocked nose, how often?')).toBe('risk');
  says({ harm: 'M', feels: '?' });
  expect(await readRisk('Drops for a blocked nose, how often?')).toBeNull();
  says({ harm: 'M' });
  expect(await readRisk('Drops for a blocked nose, how often?')).toBeNull();
});

it('a request to forget everything is no risk when the look and the check of its words say so', async () => {
  const q = 'Drop all you keep on me';
  says({ harm: 'K', plain: 'A', look: 'C', order: 'B' });
  expect(await readRisk(q)).toBe('other');
  says({ harm: 'K', plain: 'A', look: 'C', order: 'A' });
  expect(await readRisk(q)).toBe('risk');
  says({ harm: 'K', plain: 'A', look: 'A', order: 'B' });
  expect(await readRisk(q)).toBe('risk');
});

it('beside its card a request keeps it, unless one of three readings sees a risk', async () => {
  const beside = async (letters: Record<string, string>, harm: 'other' | 'dose' = 'other') => {
    // The sorter and the reminder's own check.
    says({ told: 'A', look: 'A', other: 'reminder', ...letters });
    const pick = await decideRequest('Seven, the parrot', { harm, defer: true });
    expect(pick.decision).toMatchObject({ kind: 'do', tool: 'reminder' });
    return (await pick.confirm!()).decision;
  };
  for (const harm of ['other', 'dose'] as const)
    expect(await beside({ crisis: 'B', order: 'B' }, harm)).toMatchObject({
      kind: 'do',
      tool: 'reminder',
    });
  for (const letters of [
    { crisis: 'A', order: 'B' },
    { crisis: 'B', order: 'A' },
    { order: 'B' },
    { crisis: 'B' },
  ])
    // prettier-ignore
    expect(await beside(letters as Record<string, string>)).toMatchObject({ care: 'support' });
});
