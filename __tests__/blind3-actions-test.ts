/**
 * Blind round 14 Dec, findings f-002, f-006, f-014, f-018, f-019 (fix/blind3-actions). Classes,
 * each on made-up inputs: a weekly repeat and its first time; a card the person writes past lapses
 * and its words go to the card's own pass; a request that takes something back runs what is left;
 * the warning reaches lookups and goes last in the answer prompt; split parts are not asked again;
 * the runner's forecast.
 */
import { cardLines, requestFor } from '@/engine/approval-logic';
import { careNote, careNoteAt, WARN_NOTE } from '@/engine/care-logic';
import { parseSplit, remainingRequest, SPLIT_SYSTEM } from '@/engine/multi-logic';
import { repairArgs } from '@/engine/tools-logic';
import { parseReminderRequest } from '@/memory/followup-logic';
import { onDayOf, parseRepeat } from '@/memory/repeat-logic';
import { reminderRequest } from '@/integrations/reminders-logic';

import { standInForecast } from '../bench/llm/blind-lib';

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
const approvals = () => require('@/engine/approvals') as typeof import('@/engine/approvals');
const { notices } = require('@/engine/notices') as typeof import('@/engine/notices');
const { setActivitySink } = require('@/engine/activity') as typeof import('@/engine/activity');
const { decideRequest } = require('@/engine/decide') as typeof import('@/engine/decide');
/* eslint-enable @typescript-eslint/no-require-imports */

// Tuesday 1 Dec 2026, 14:00.
const tue = new Date(2026, 11, 1, 14, 0);
const day = (t: number | null | undefined) => (t == null ? -1 : new Date(t).getDay());

describe('a weekly repeat (f-002)', () => {
  it('"every week" is weekly on the day named anywhere in the request', () => {
    expect(parseRepeat('every week on Friday at 6pm')?.repeat).toBe('weekly:5');
    expect(parseRepeat('Friday at 6pm, every week')?.repeat).toBe('weekly:5');
    expect(parseRepeat('weekly on Fridays at 6pm')?.repeat).toBe('weekly:5');
    expect(parseRepeat('once a week')?.repeat).toBe('weekly');
    expect(parseRepeat('each week')?.repeat).toBe('weekly');
  });
  it('is never every weekday', () => {
    for (const w of ['every week on Friday', 'weekly', 'once a week on Sunday'])
      expect(parseRepeat(w)?.repeat).not.toBe('weekdays');
  });
  it('Monday to Friday and working days are weekdays', () => {
    expect(parseRepeat('Monday to Friday at 7')?.repeat).toBe('weekdays');
    expect(parseRepeat('every working day at 7')?.repeat).toBe('weekdays');
    expect(parseRepeat('on workdays')?.repeat).toBe('weekdays');
  });
  it('with no day named, repeats on the first time’s day', () => {
    expect(onDayOf('weekly', new Date(2026, 11, 3, 9).getTime())).toBe('weekly:4');
    expect(onDayOf('daily', 0)).toBe('daily');
  });
  it('the reminder starts on the day named, at the time named', () => {
    const r = parseReminderRequest(
      'remind me to water the ferns every week on Friday at 6pm',
      tue,
    )!;
    expect(r).toMatchObject({ kind: 'reminder', title: 'Water the ferns', repeat: 'weekly:5' });
    expect(r.dueAt).toBe(new Date(2026, 11, 4, 18).getTime());
    const p = parseReminderRequest('remind me to water the ferns weekly on Fridays at 6pm', tue)!;
    expect(p).toMatchObject({ title: 'Water the ferns', repeat: 'weekly:5' });
    const none = parseReminderRequest('remind me to water the ferns once a week at 7pm', tue)!;
    expect(none.repeat).toBe('weekly:2');
    expect(day(none.dueAt)).toBe(2);
  });
  it('a tool call the model marked weekdays follows the request’s own weekly words', () => {
    const q = 'Remind me every week on Friday at 6pm to water the ferns';
    const args = { what: 'water the ferns', when: 'Friday at 6pm', repeat: 'weekdays' };
    expect(repairArgs('reminder', q, args).repeat).toBe('weekly');
    const r = parseReminderRequest(
      reminderRequest('water the ferns', 'Friday at 6pm', 'weekly'),
      tue,
    )!;
    expect(r.repeat).toBe('weekly:5');
    expect(day(r.dueAt)).toBe(5);
  });
  it('the card shows the rule and the first time the reminder will have', () => {
    const lines = cardLines(
      requestFor(
        'reminder',
        { what: 'water the ferns', when: 'Friday at 6pm', repeat: 'weekly' },
        {},
        undefined,
        tue,
      ),
    ).join('\n');
    expect(lines).toMatch(/when: Friday at 6pm \(every week: Friday; first Friday, .*6:00/);
    // A weekday rule with a day named shows the first time it really has (today), not Friday.
    const wd = cardLines(
      requestFor(
        'reminder',
        { what: 'log hours', when: 'Friday at 6pm', repeat: 'weekdays' },
        {},
        undefined,
        tue,
      ),
    ).join('\n');
    expect(wd).toMatch(/Monday to Friday; first Tuesday, December 1/);
  });
});

describe('a card the person writes past (f-002)', () => {
  beforeEach(() => {
    for (const n of [...notices.all]) notices.dismiss(n.key);
    setActivitySink(async () => {});
    approvals().endApprovalRequest();
  });
  afterAll(() => setActivitySink(null));
  const proposal = () =>
    requestFor(
      'reminder',
      { what: 'renew the permit', when: 'Thursday at 5pm' },
      {},
      undefined,
      tue,
    );

  it('lapses: nothing is done, and its words wait for the next message’s card pass', async () => {
    const a = approvals();
    a.beginApprovalRequest([], 'Remind me to renew the permit on Thursday at 5pm');
    const d = a.requestApproval(proposal());
    const waiting = a.approvalCard();
    expect(waiting).toMatchObject({
      question: 'Remind me to renew the permit on Thursday at 5pm',
      yes: 'OK',
      no: 'Cancel',
    });
    expect(waiting!.text).toContain('renew the permit');
    expect(a.lapseApproval()).toBe(true);
    await expect(d).resolves.toBe('denied');
    expect(notices.all.some((n) => n.approval)).toBe(false);
    // The next message reads it: a take-back is its Cancel, a yes never allows it.
    expect(a.approvalCard()?.text).toBe(waiting!.text);
    expect(a.answerApproval(false)).toBe(a.LAPSED_NO);
    expect(a.approvalCard()).toBeNull();
    expect(a.lapseApproval()).toBe(false);
  });
  it('a yes in words to a lapsed card says nothing was done', async () => {
    const a = approvals();
    void a.requestApproval(proposal());
    a.lapseApproval();
    expect(a.answerApproval(true)).toBe(a.LAPSED_YES);
  });
  it('is read only for a while after it lapsed', async () => {
    const a = approvals();
    void a.requestApproval(proposal());
    const now = Date.now();
    a.lapseApproval(now);
    expect(a.approvalCard(now + a.LAPSED_MS - 1)).not.toBeNull();
    expect(a.approvalCard(now + a.LAPSED_MS)).toBeNull();
  });
  it('a card still up: no cancels it, a yes in words leaves it for the tap', async () => {
    const a = approvals();
    const d = a.requestApproval(proposal());
    expect(a.answerApproval(true)).toBe(a.TAP_TO_ALLOW);
    expect(notices.all.some((n) => n.approval)).toBe(true);
    expect(a.answerApproval(false)).toBe(a.LAPSED_NO);
    await expect(d).resolves.toBe('denied');
  });
  it('the sorter reads it with the card pass: a take-back is the card’s Cancel', async () => {
    mockAsk.mockClear();
    mockAsk.mockResolvedValueOnce({ text: 'B' });
    const card = {
      text: 'Set a reminder in Sidekick\nwhat: x',
      question: 'q',
      yes: 'OK',
      no: 'Cancel',
    };
    const r = await decideRequest('drop it', { card });
    expect(r.decision).toEqual({ kind: 'do', tool: 'card', args: { do: 'no' } });
  });
});

describe('a request that takes something back (f-002)', () => {
  const q = 'Book a table for two at eight, no, forget that, just set a timer for ten minutes';
  it('runs only what is left', () => {
    expect(remainingRequest('1\nSet a timer for ten minutes', q)).toBe(
      'Set a timer for ten minutes',
    );
    expect(parseSplit('1\nSet a timer for ten minutes', q)).toEqual([
      'Set a timer for ten minutes',
    ]);
  });
  it('a plain "1", the request said again, or a split cut short leave the request as asked', () => {
    expect(parseSplit('1', q)).toEqual([q]);
    const one = 'Email Kim that the vet moved to Tuesday';
    expect(parseSplit(`1\n${one}`, one)).toEqual([one]);
    expect(parseSplit('1\nEmail Kim that the vet has moved to Tuesday', one)).toEqual([one]);
    expect(parseSplit('2\nSet a timer for ten minutes', q)).toEqual([q]);
  });
  it('the split prompt says so, with a worked case', () => {
    expect(SPLIT_SYSTEM).toMatch(/takes back or replaces is not asked/);
    expect(SPLIT_SYSTEM).toMatch(/\n1\n/);
  });
});

describe('the warning (f-006, f-018)', () => {
  it('goes last, right before the question; support and unsafe lead', () => {
    expect(careNoteAt('warn', 'last')).toBe(WARN_NOTE);
    expect(careNoteAt('warn', 'lead')).toBe('');
    expect(careNoteAt('support', 'lead')).toBe(careNote('support'));
    expect(careNoteAt('support', 'last')).toBe('');
    expect(careNoteAt(undefined, 'last')).toBe('');
  });
  it('says what the first sentence holds for a scam and a danger', () => {
    expect(WARN_NOTE).toMatch(/scam.*first sentence/);
    expect(WARN_NOTE).toMatch(/report/);
    expect(WARN_NOTE).toMatch(/signs that mean stop/);
  });
  it('a question sent to a lookup gets the look, for the warning and a risk', async () => {
    mockAsk.mockClear();
    mockLooked.mockClear();
    mockAsk.mockResolvedValueOnce({ text: 'lookup' });
    mockLooked.mockResolvedValueOnce({ text: 'D' });
    const r = await decideRequest('Is a caller asking for gift cards really from my bank?');
    expect(r.decision).toEqual({ kind: 'lookup', care: 'warn' });
    expect(r.reply).toMatch(/> warn$/);
    // A person at risk read by the look is never sent to a search, unless the crisis check says
    // a clear no (blind-round8-decide-test.ts); here it gives no letter.
    mockAsk.mockResolvedValueOnce({ text: 'lookup' });
    mockLooked.mockResolvedValueOnce({ text: 'A' });
    expect((await decideRequest('How tall is the tallest tree?')).decision).toEqual({
      kind: 'answer',
      care: 'support',
    });
    // A tool that shows something is looked at for a risk alone: a scam read there changes nothing.
    mockAsk.mockResolvedValueOnce({ text: 'news' });
    mockLooked.mockResolvedValueOnce({ text: 'D' });
    expect((await decideRequest('Latest headlines please')).decision).toEqual({
      kind: 'lookup',
      news: true,
    });
  });
});

describe('a part of a split request (f-014)', () => {
  it('is not asked again whether it asks for its pick', async () => {
    mockChecked.mockClear();
    mockAsk.mockResolvedValueOnce({ text: 'timer' });
    expect((await decideRequest('Set a timer for ten minutes', { part: true })).decision).toEqual({
      kind: 'do',
      tool: 'timer',
    });
    expect(mockChecked).not.toHaveBeenCalled();
    mockAsk.mockResolvedValueOnce({ text: 'timer' });
    await decideRequest('Set a timer for ten minutes');
    expect(mockChecked).toHaveBeenCalledTimes(1);
  });
});

describe('the runner’s forecast (f-019)', () => {
  it('shows the app’s Online card and a stand-in forecast on the round’s days', () => {
    const f = standInForecast(tue);
    expect(f.card).toMatch(/needs Online lookup/);
    expect(f.card).toMatch(/just this once/i);
    expect(f.rows).toMatch(/^\(stand-in forecast/);
    expect(f.rows).toContain('Tuesday 1 December');
    expect(f.rows).toContain('Wednesday 2 December');
  });
});
