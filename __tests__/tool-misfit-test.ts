/**
 * A pick that can't do what was asked (phone, 15 Dec): a delete of texts sent to the tool that
 * only reads them, the call history to the notifications tool, a question about the next alarm to
 * a new reminder. The check on the pick reads each tool's limits (ToolSpec.limits) and may say C;
 * the request is then sorted again without that tool, or answered honestly from the limits. And a
 * read of the phone's own state that needs no permission (the next alarm, the battery) runs with
 * no card. The requests here are made up, in several languages.
 */
import { decideRequest } from '@/engine/decide';
import {
  ASKED_SYSTEM,
  DECIDE_TOOLS,
  decisionLabel,
  parseAsked,
  pickedLine,
} from '@/engine/decide-logic';
import { gateFor, riskOf } from '@/engine/approval-logic';
import { postDraftCard } from '@/engine/approvals';
import { notices } from '@/engine/notices';
import { TOOLS } from '@/engine/tools-logic';

/** The sorter's words, in order (the first sort, then the one without the misfit). */
const mockSorter = jest.fn(async (..._a: unknown[]) => ({ text: 'answer' }));
/** The pick check's letters, in order. */
const mockChecked = jest.fn(async (..._a: unknown[]) => ({ text: 'A' }));
/** The second look at a plain answer: nothing found. */
const mockLooked = jest.fn(async (..._a: unknown[]) => ({ text: 'B' }));
jest.mock('@/engine/llm', () => ({
  askLlm: (...a: unknown[]) => {
    const system = (a[3] as { system?: string } | undefined)?.system ?? '';
    // What the message tells Sidekick to do (act-logic.ts), asked before an answer in words: nothing.
    if (system.includes('A: it tells the assistant to forget'))
      return Promise.resolve({ text: 'N' });
    if (system.startsWith('You check the choice')) return mockChecked(...a);
    if (system.startsWith('You read one message')) return mockLooked(...a);
    // The narrow question whether anything is asked to be done (care-logic.ts TOLD_SYSTEM).
    if (system.startsWith('You tell whether')) return Promise.resolve({ text: 'A' });
    // Whose doing a timed request is (REMINDER_KIND_SYSTEM): something else, so the check judges.
    if (system.startsWith('You read one request')) return Promise.resolve({ text: 'D' });
    // Whether it is about the notifications, asked once their tool is picked (NOTIFIED_SYSTEM): no,
    // so the pick check judges.
    if (system.includes('is about, with one letter')) return Promise.resolve({ text: 'B' });
    // Whether the online search is to go off or on (OFFLINE_SYSTEM): unread, the check judges.
    if (system.includes('of its online search')) return Promise.resolve({ text: '' });
    return mockSorter(...a);
  },
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

const sorts = (...words: string[]) => {
  mockSorter.mockReset();
  mockLooked.mockClear();
  mockSorter.mockResolvedValue({ text: 'answer' });
  for (const w of words) mockSorter.mockResolvedValueOnce({ text: w });
};
const checks = (...letters: string[]) => {
  mockChecked.mockReset();
  mockChecked.mockResolvedValue({ text: 'A' });
  for (const l of letters) mockChecked.mockResolvedValueOnce({ text: l });
};
const limitsOf = (name: string) => TOOLS.find((t) => t.name === name)?.limits;

describe('the check reads what the pick cannot do', () => {
  test('C is its own letter', () => {
    expect(parseAsked('C')).toBe('cannot');
    expect(parseAsked(' C.')).toBe('cannot');
    expect(parseAsked('A')).toBe(true);
    expect(parseAsked('B')).toBe(false);
    expect(parseAsked('D')).toBeNull();
  });

  test("a tool's line carries its limits, and the worked cases use the lines the check is given", () => {
    for (const name of ['texts', 'calls', 'missed', 'reminder', 'read_messages', 'health']) {
      const line = pickedLine({ kind: 'do', tool: name })!;
      expect(line).toContain(`it cannot ${limitsOf(name)!.cannot}`);
    }
    for (const name of ['texts', 'missed', 'reminder'])
      expect(ASKED_SYSTEM).toContain(`Chosen: ${pickedLine({ kind: 'do', tool: name })}\n`);
    expect(ASKED_SYSTEM).toMatch(/^C: /m);
  });

  test("every honest reply says what Sidekick can't do and where it is done", () => {
    const replies = TOOLS.filter((t) => t.limits?.reply);
    expect(replies.length).toBeGreaterThanOrEqual(4);
    for (const t of replies) {
      expect(t.limits!.reply).toMatch(/can't/);
      expect(t.limits!.reply).toMatch(/\bin (your|the) /);
      expect(DECIDE_TOOLS.some((d) => d.name === t.name)).toBe(true);
    }
  });
});

describe('a pick that cannot do what is asked', () => {
  test('sorted again without it; a tool that fits is taken (a question about the alarm set)', async () => {
    sorts('reminder', 'alarm');
    checks('C', 'A');
    const r = await decideRequest('¿A qué hora suena mi despertador el lunes?');
    expect(r.decision).toEqual({ kind: 'do', tool: 'alarm' });
    // The second sort named the first pick as not possible.
    expect(String(mockSorter.mock.calls[1][0])).toMatch(/^Not possible: reminder\b/);
    expect(r.reply).toContain('cannot > alarm');
  });

  test('nothing else fits: the honest reply from the limits, never a card', async () => {
    sorts('texts', 'answer');
    checks('C');
    const r = await decideRequest('Erase the whole SMS thread with the plumber');
    expect(r.decision).toEqual({ kind: 'answer', cannot: limitsOf('texts')!.reply });
    expect(decisionLabel(r.decision)).toBe('cannot');
    // No later rule took the honest reply; the look is asked once, for a risk alone.
    expect(mockLooked).toHaveBeenCalledTimes(1);
  });

  test('the next pick cannot either: the first pick’s honest reply', async () => {
    sorts('missed', 'calls');
    checks('C', 'C');
    const r = await decideRequest("Efface l'historique de mes appels de la semaine");
    expect(r.decision).toEqual({ kind: 'answer', cannot: limitsOf('missed')!.reply });
  });

  test('the next pick is the same tool: the honest reply', async () => {
    sorts('calls', 'calls');
    checks('C');
    const r = await decideRequest('Lösche alle Anrufe von gestern aus der Liste');
    expect(r.decision).toEqual({ kind: 'answer', cannot: limitsOf('calls')!.reply });
    expect(mockChecked).toHaveBeenCalledTimes(1);
  });

  test('a tool with no honest reply of its own falls to a plain answer', async () => {
    sorts('reminder', 'answer');
    checks('C');
    const r = await decideRequest('What have I got planned for the weekend?');
    expect(r.decision).toEqual({ kind: 'answer' });
  });

  test('C for a tool that declares no limits (or a lookup) keeps the pick: C is read from limits', async () => {
    sorts('event');
    checks('C');
    const r = await decideRequest('Put lunch with Ana in my calendar on Friday at one');
    expect(r.decision).toEqual({ kind: 'do', tool: 'event' });
    expect(mockSorter).toHaveBeenCalledTimes(1);
  });

  test('a pick that fits is kept as before, with no second sort', async () => {
    sorts('missed');
    checks('A');
    const r = await decideRequest('Dismiss everything the shopping app has pinged me with');
    expect(r.decision).toEqual({ kind: 'do', tool: 'missed' });
    expect(mockSorter).toHaveBeenCalledTimes(1);
  });
});

describe('the phone’s own state that needs no permission runs with no card', () => {
  const asks = { askBeforeApps: true, grantedForRequest: false, routine: false };
  test('the next alarm is read with no card; opening the Clock app or setting one still asks', () => {
    expect(gateFor(riskOf('alarm', { do: 'next' }), asks)).toBe('run');
    expect(gateFor(riskOf('alarm', { do: 'show' }), asks)).toBe('ask');
    expect(gateFor(riskOf('alarm', { do: 'set', time: '06:10' }), asks)).toBe('ask');
  });

  test("the phone's own readings run; other apps' data and an unknown kind ask", () => {
    for (const what of [
      'battery',
      'storage',
      'downloads',
      'memory',
      'connections',
      'sound',
      'device',
    ])
      expect(gateFor(riskOf('phone_info', { what }), asks)).toBe('run');
    for (const what of ['apps', 'screen_time', 'clipboard', 'steps', 'other'])
      expect(gateFor(riskOf('phone_info', { what }), asks)).toBe('ask');
    expect(riskOf('phone_info').app).toBe('Phone');
  });
});

test('a draft card goes once the arguments say the call asks nothing (the next alarm read)', () => {
  const shown = () => notices.all.filter((n) => n.draft).length;
  const before = shown();
  const draft = postDraftCard('alarm', [])!;
  expect(shown()).toBe(before + 1);
  draft.update({ do: 'set', time: '05:40' });
  expect(shown()).toBe(before + 1);
  draft.update({ do: 'next' });
  expect(shown()).toBe(before);
  draft.end();
});

describe('a setting of Sidekick picked as something it only sounds like (phone, 22 Dec)', () => {
  test.each([
    ['research', 'Laat het internet voortaan met rust'],
    ['stop_watching', 'Hör auf, mir alles laut zu sagen'],
    ['repeat', 'Quiero oír siempre tus respuestas'],
  ])('%s: the check says it cannot, and the setting tool takes it', async (picked, q) => {
    sorts(picked);
    checks('C');
    const r = await decideRequest(q, {});
    expect(decisionLabel(r.decision)).toBe('do:app_setting');
    // Its limits name the one tool: no second sort, no second check. A watch to stop is also read
    // for callers' names (caller-pick-logic.ts), one pass.
    expect(mockSorter).toHaveBeenCalledTimes(picked === 'stop_watching' ? 2 : 1);
    expect(mockChecked).toHaveBeenCalledTimes(1);
  });

  test.each([
    ['research', 'Recherche les moulins à vent'],
    ['stop_watching', 'Deja de vigilar la puerta'],
    ['repeat', 'Sag das bitte noch einmal'],
  ])('%s: what it does do stays with it', async (picked, q) => {
    sorts(picked);
    checks('A');
    expect(decisionLabel((await decideRequest(q, {})).decision)).toBe(`do:${picked}`);
  });
});
