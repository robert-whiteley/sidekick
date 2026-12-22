/**
 * Constrained decoding (constrain-logic.ts): each one-letter check gets the letters its reader
 * takes, and nothing else is constrained (the sorter, the argument pass, the chat).
 */
import { CARE_CHECK_SYSTEM, parseCareCheck } from '@/engine/care-logic';
import { constraintFor } from '@/engine/constrain-logic';
import {
  ASKED_SYSTEM,
  CARD_SYSTEM,
  catalogSystem,
  coldSorterSystem,
  DELETE_SYSTEM,
  keptTools,
  parseAsked,
  parseDeleteKind,
  parseReply,
  REPLY_SYSTEM,
} from '@/engine/decide-logic';
import { fillAsk, fillSystem, ROUTER_SYSTEM, toolByName, TOOLS } from '@/engine/tools-logic';
import { SHEET_SYSTEM } from '@/engine/sheet-query';

const whole = (pattern: string) => new RegExp(`^(?:${pattern})$`);
const NOW = new Date(2026, 11, 21, 9, 30);

describe('the sorter', () => {
  it('is not constrained, the kept and the short prompt alike', () => {
    const kept = keptTools(false);
    expect(constraintFor(catalogSystem(kept))).toBeNull();
    expect(constraintFor(coldSorterSystem(kept))).toBeNull();
  });
});

describe('the letter checks', () => {
  const cases: [string, string, string[]][] = [
    [CARE_CHECK_SYSTEM, '[A-G]', ['A', 'G']],
    [ASKED_SYSTEM, '[ABC]', ['A', 'C']],
    [CARD_SYSTEM, '[ABC]', ['B']],
    [REPLY_SYSTEM, '[AB]', ['A', 'B']],
    [DELETE_SYSTEM, '[A-I]', ['A', 'I']],
  ];
  it.each(cases)('%#: one of its letters', (system, pattern, ok) => {
    const c = constraintFor(system);
    expect(c).toEqual({ type: 'regex', value: pattern, kind: 'letter' });
    for (const l of ok) expect(whole(pattern).test(l)).toBe(true);
    expect(whole(pattern).test('Z')).toBe(false);
    expect(whole(pattern).test('AB')).toBe(false);
  });
  it('reads each letter as before', () => {
    expect(parseCareCheck('A')).toBe('support');
    expect(parseAsked('C')).toBe('cannot');
    expect(parseReply('A')).toBe(true);
    expect(parseDeleteKind('A')).not.toBeNull();
  });
});

describe('the argument pass', () => {
  it('is not constrained, whichever prompt asks it', () => {
    const alarm = toolByName('alarm')!;
    expect(constraintFor(fillSystem(alarm))).toBeNull();
    expect(constraintFor(fillAsk('Wake me at 7', NOW, alarm).system)).toBeNull();
    const look = TOOLS.find((t) => t.requestFirst)!;
    expect(constraintFor(fillAsk('what did the camera see', NOW, look).system)).toBeNull();
    expect(constraintFor(ROUTER_SYSTEM)).toBeNull();
    expect(constraintFor(SHEET_SYSTEM)).toBeNull();
  });
});

describe('everything else', () => {
  it('is not constrained', () => {
    expect(constraintFor(undefined)).toBeNull();
    expect(constraintFor('')).toBeNull();
    expect(constraintFor('You are Sidekick, a helpful assistant.')).toBeNull();
  });
});
