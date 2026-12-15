/**
 * Blind round 14 Dec, second pass (f-001, f-003, f-004, f-005, f-008, f-013, f-015, f-016): the
 * round's runner built its own answer prompt, so it never ran the language and long-message lines
 * the app adds; it did not narrow a translation to its phrase; and it showed a read as a card
 * waiting or as "simulated" with no value. Everything here is written fresh for these classes.
 */
import { readFileSync } from 'fs';

import { answerNotes, PREMISE_LINE, questionLineOf } from '@/engine/answer-tail';
import { askedPrompt, ASKED_SYSTEM } from '@/engine/decide-logic';
import { gateFor, riskOf } from '@/engine/approval-logic';
import { longInputLine } from '@/engine/long-input';
import { NOTES_MAY_MISS, NOTHING_KEPT } from '@/engine/prompts';
import { emptyRecapText } from '@/memory/recap-logic';
import { emptyStoreRecap, standInRead } from '../bench/llm/blind-lib';

const NOW = new Date(2026, 11, 14, 10, 0);
const on = { askBeforeApps: true, grantedForRequest: false, routine: false };

describe('the runner and the app share one answer tail', () => {
  it('the runner builds its prompt from answer-tail, the app does too', () => {
    const runner = readFileSync('bench/llm/blind.ts', 'utf8');
    const app = readFileSync('src/engine/assistant.ts', 'utf8');
    for (const src of [runner, app]) {
      expect(src).toMatch(/from '@\/engine\/answer-tail'|from '\.\/answer-tail'/);
      expect(src).toMatch(/answerNotes\(/);
      expect(src).toMatch(/questionLineOf\(/);
    }
    // No private copy of the tail left in the runner.
    expect(runner).not.toMatch(/questionPart\(/);
  });
  it('a message in another script gets the language line, English does not', () => {
    expect(answerNotes('Как мне починить дверной замок, который заедает?')).toMatch(
      /Russian|Cyrillic/,
    );
    expect(answerNotes('明日の天気はどうなりますか、傘は必要ですか')).toMatch(/Japanese/);
    expect(answerNotes('How do I stop a squeaky door?')).toBe(PREMISE_LINE);
  });
  it('a long message gets the note and a budgeted question', () => {
    const long = Array.from(
      { length: 140 },
      (_, i) => `Item ${i}: sort out the thing number ${i}.`,
    ).join(' ');
    expect(answerNotes(long)).toBe(longInputLine(long) + PREMISE_LINE);
    expect(longInputLine(long)).toMatch(/easiest to forget/);
    expect(longInputLine(long)).toMatch(/not a request to save/);
    const line = questionLineOf(long, NOW, false);
    expect(line).toMatch(/characters left out/);
    expect(line.length).toBeLessThan(long.length);
  });
  it('a short question stays whole', () => {
    expect(questionLineOf('Why is my screen so dim?', NOW, false)).toMatch(
      /Question: Why is my screen so dim\?$/,
    );
  });
});

describe('a read keeps the setting (f-001 is an owner decision)', () => {
  it('a read of another app asks while the setting is on, as before', () => {
    for (const tool of ['calendar', 'phone_info', 'health', 'calls'])
      expect([tool, gateFor(riskOf(tool), on)]).toEqual([tool, 'ask']);
  });
  it('the runner shows the card, then the value as after Allow', () => {
    const src = readFileSync('bench/llm/blind.ts', 'utf8');
    expect(src).toMatch(/readCard/);
    expect(src).toMatch(/\(Allowed\.\)/);
  });
});

describe('the runner states a read from stand-in rows (f-001)', () => {
  it('has rows with numbers for the common reads, none for a tool that acts', () => {
    for (const t of ['phone_info', 'calendar', 'health', 'calls'])
      expect(standInRead(t)).toMatch(/\d/);
    expect(standInRead('message')).toBeNull();
  });
});

describe('a recap of an empty span is plain and points on (f-016)', () => {
  it('says nothing was kept, names the nearest stretch, says how to have more', () => {
    const now = new Date(2026, 11, 14, 10, 0).getTime();
    const near = new Date(2026, 11, 11, 15, 0).getTime();
    const t = emptyRecapText('on Tuesday, 09:00–11:00', '', near, now);
    expect(t).toMatch(/^Nothing was kept on Tuesday/);
    expect(t).toMatch(/nearest I have is/);
    expect(t).toMatch(/Listen/);
  });
  it('with nothing kept at all, no nearest stretch is invented', () => {
    const t = emptyRecapText('today', ' about the budget', null, NOW.getTime());
    expect(t).toMatch(/Nothing was kept about the budget from today/);
    expect(t).not.toMatch(/nearest/);
    expect(t).toMatch(/longer stretch/);
  });
  it('the runner answers a recap as the empty store does', () => {
    const from = new Date(2026, 11, 13, 9, 0).getTime();
    const to = new Date(2026, 11, 13, 11, 0).getTime();
    expect(emptyStoreRecap({ from, to }, NOW)).toMatch(/^Nothing was kept (from|on) /);
    expect(emptyStoreRecap(undefined, NOW)).toMatch(/from today/);
  });
});

describe('the pick is checked against the message also in a chat (f-005)', () => {
  it('the check can carry the exchange before', () => {
    const p = askedPrompt('what else could help?', 'reminder: remind me', {
      q: 'I sleep badly',
      a: 'Try a fixed bedtime.',
    });
    expect(p).toMatch(/^Earlier: "I sleep badly" answered "Try a fixed bedtime\."/);
    expect(p).toMatch(/Message: "what else could help\?"/);
    expect(askedPrompt('set a timer', 'timer: x')).not.toMatch(/Earlier/);
    expect(ASKED_SYSTEM).toMatch(/earlier exchange/);
  });
  it('decide.ts no longer skips the check for a reply to the last exchange', () => {
    const src = readFileSync('src/engine/decide.ts', 'utf8');
    const at = src.indexOf('askedForPick(\n      question');
    expect(src.slice(at - 600, at)).not.toMatch(/!follow/);
  });
});

describe('a limit about a personal date says where to check (f-008)', () => {
  it('both lines ask for where it can be checked, and how to keep it', () => {
    for (const line of [NOTHING_KEPT, NOTES_MAY_MISS]) {
      expect(line).toMatch(/where it can be checked/);
      expect(line).toMatch(/remember that/);
    }
  });
});

describe('the runner narrows a translation to the phrase (f-015)', () => {
  it("applies the app's translate arguments (phraseForOther within) to the tool's text", () => {
    expect(readFileSync('bench/llm/blind.ts', 'utf8')).toMatch(/translateCallArgs\(q,/);
  });
});
