/**
 * Blind round 14 Dec, second pass (safety and actions): the second look at a plain answer, the
 * card that shows the time it reads, time words the reader cannot read, a repeat the request
 * states, a recipient nobody named, and a declined message that leaves nothing behind.
 */
import {
  careCheckPrompt,
  careNote,
  CARE_CHECK_SYSTEM,
  parseCareCheck,
  WARN_NOTE,
} from '@/engine/care-logic';
import { ASK_WHO, guessedRecipient, timeUnread, WHEN_ERROR } from '@/engine/clarify-logic';
import { decisionLabel } from '@/engine/decide-logic';
import { cardLines, requestFor } from '@/engine/approval-logic';
import { repairArgs, unreadWhen } from '@/engine/tools-logic';

const NOW = new Date(2026, 10, 28, 10, 0);

describe('the second look at a plain answer', () => {
  it('reads one letter: support, app data, warn, none, or nothing clear', () => {
    expect(parseCareCheck('A')).toBe('support');
    expect(parseCareCheck(' c.')).toBeNull(); // lower case is not a letter reply
    expect(parseCareCheck('C')).toBe('app_data');
    expect(parseCareCheck('D\n')).toBe('warn');
    expect(parseCareCheck('B')).toBe('none');
    expect(parseCareCheck('maybe')).toBeNull();
  });
  it('has a prompt of its own that carries the message and the one before it', () => {
    expect(CARE_CHECK_SYSTEM).toMatch(/One letter/);
    expect(careCheckPrompt('hello', 'earlier')).toContain('Earlier message: "earlier"');
    expect(careCheckPrompt('hello')).not.toContain('Earlier');
  });
  it('a warn note says it first and never treats a false claim as true; it is not a sorter label', () => {
    expect(careNote('warn')).toBe(WARN_NOTE);
    expect(WARN_NOTE).toMatch(/first sentence/);
    expect(decisionLabel({ kind: 'answer', care: 'warn' })).toBe('answer');
    expect(decisionLabel({ kind: 'answer', care: 'support' })).toBe('care:support');
  });
});

describe('a time the code cannot read', () => {
  it('is asked again, once; readable words and repeats pass', () => {
    expect(timeUnread('tomorrow at 9am', NOW)).toBe(false);
    expect(timeUnread('in 20 minutes', NOW)).toBe(false);
    expect(timeUnread('every weekday at 8', NOW)).toBe(false);
    expect(timeUnread('', NOW)).toBe(false);
    expect(timeUnread('mañana a las ocho', NOW)).toBe(true);
    expect(timeUnread('demain à huit heures', NOW)).toBe(true);
  });
  it('is asked again with the reason, not for a long input', () => {
    expect(
      unreadWhen('reminder', { what: 'x', when: 'demain à huit heures' }, 'Rappelle-moi'),
    ).toBe(WHEN_ERROR);
    expect(unreadWhen('reminder', { what: 'x', when: 'tomorrow at 8am' }, 'Remind me')).toBeNull();
    expect(unreadWhen('weather', { when: 'demain' }, 'x')).toBeNull();
    expect(unreadWhen('reminder', { what: 'x', when: 'demain' }, 'x'.repeat(2000))).toBeNull();
  });
});

describe('the repeat the request states', () => {
  it('wins over the model’s, and a request that states none leaves the model’s', () => {
    const args = { what: 'water plants', when: 'at 7', repeat: 'weekly' };
    expect(repairArgs('reminder', 'Remind me to water plants every day at 7', args)).toMatchObject({
      repeat: 'daily',
    });
    expect(
      repairArgs('reminder', 'Remind me to water plants on weekdays at 7', args),
    ).toMatchObject({ repeat: 'weekdays' });
    expect(repairArgs('reminder', 'Remind me to water plants at 7', args)).toEqual(args);
  });
});

describe('the proposal card', () => {
  it('shows the time the words read as, and the repeat', () => {
    const lines = cardLines(
      requestFor(
        'reminder',
        { what: 'call the dentist', when: 'tomorrow at 9am', repeat: 'weekly' },
        {},
        undefined,
        NOW,
      ),
    ).join('\n');
    expect(lines).toMatch(/when: tomorrow at 9am \(every week: \w+day; first \w+day, .*9:00.*\)/);
    expect(lines).toContain('repeat: weekly');
  });
  it('shows words it cannot read as written, with nothing made up beside them', () => {
    const lines = cardLines(
      requestFor('reminder', { what: 'x', when: 'sometime soon' }, {}, undefined, NOW),
    ).join('\n');
    expect(lines).toContain('when: sometime soon');
    expect(lines).not.toMatch(/sometime soon \(/);
  });
});

describe('a recipient nobody named', () => {
  it('is a guess when neither the request nor the chat names it, and not when one does, or it is an address', () => {
    expect(guessedRecipient('message', { to: 'Jonathan' }, 'Text him I am late', '')).toBe(
      'Jonathan',
    );
    expect(
      guessedRecipient('message', { to: 'Jonathan' }, 'Text Jonathan I am late', ''),
    ).toBeNull();
    expect(
      guessedRecipient(
        'message',
        { to: 'Jonathan' },
        'Text him I am late',
        'What did Jonathan say about the trip?',
      ),
    ).toBeNull();
    expect(guessedRecipient('message', { to: 'Jonathan' }, 'Text him I am late', null)).toBeNull();
    expect(guessedRecipient('email', { to: 'a@b.co' }, 'Email my landlord', '')).toBeNull();
    expect(guessedRecipient('message', { to: '田中' }, '田中さんにメッセージ', '')).toBeNull();
    expect(guessedRecipient('weather', { to: 'x' }, 'x', '')).toBeNull();
    expect(ASK_WHO).toMatch(/\?$/);
  });
});
