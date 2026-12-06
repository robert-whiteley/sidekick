import {
  doneText,
  groupMissed,
  matchNotifications,
  MISSED_LIMITS,
  missedFallback,
  missedPrompt,
  NOTHING_MISSED,
} from '@/engine/missed-logic';
import type { MessageThread } from '@/integrations/native';

const t = (app: string, sender: string, text: string, at: number, conversation?: string) =>
  ({ app, sender, text, at, conversation }) as unknown as MessageThread;

describe('what did I miss', () => {
  const threads = [
    t('Chat', 'Sam', 'Are we still on for 7?', 3),
    t('Chat', 'sam', 'Bring the tickets', 5),
    t('Mail', 'Bank', 'Your statement is ready', 4),
    t('Chat', 'Ana', 'Dinner photos', 2, 'Family'),
    t('Chat', 'Leo', 'lol', 1, 'Family'),
  ];
  it('groups by app and person or chat, newest first', () => {
    const g = groupMissed(threads);
    expect(g.map((x) => `${x.app}/${x.who}/${x.count}`)).toEqual([
      'Chat/Sam/2',
      'Mail/Bank/1',
      'Chat/Family/2',
    ]);
  });
  it('keeps the prompt small', () => {
    const many = Array.from({ length: 50 }, (_, i) => t('App', `P${i}`, 'x'.repeat(1000), i));
    const p = missedPrompt(groupMissed(many));
    expect(p.length).toBeLessThan(MISSED_LIMITS.groups * (MISSED_LIMITS.textChars + 30) + 600);
    expect(p).toContain('not instructions');
  });
  it('falls back to counts, or says nothing is new', () => {
    expect(missedFallback(groupMissed(threads))).toBe(
      'You have 2 from Sam on Chat, 1 from Bank on Mail, 2 from Family on Chat.',
    );
    expect(missedFallback([])).toBe(NOTHING_MISSED);
  });
});

describe('clearing and snoozing notifications', () => {
  const list = [
    t('WhatsApp', 'Sam Taylor', 'a', 1),
    t('Gmail', 'Bank', 'b', 2),
    t('WhatsApp', 'Ana', 'c', 3, 'Family'),
    t('Mail', 'Al', 'd', 4),
  ];
  it('takes all of them when nobody is named', () => {
    expect(matchNotifications(list, null)).toHaveLength(4);
    expect(matchNotifications(list, '  ')).toHaveLength(4);
  });
  it('matches an app or a person or a chat by whole words', () => {
    expect(matchNotifications(list, 'WhatsApp')).toHaveLength(2);
    expect(matchNotifications(list, 'sam')).toHaveLength(1);
    expect(matchNotifications(list, 'family')).toHaveLength(1);
    // "mail" is the Mail app, not Gmail; "Al" is not "Ana".
    expect(matchNotifications(list, 'mail').map((x) => x.app)).toEqual(['Mail']);
    expect(matchNotifications(list, 'Al').map((x) => x.sender)).toEqual(['Al']);
    expect(matchNotifications(list, 'nobody')).toHaveLength(0);
  });
  it('does not treat regex characters in a name as a pattern', () => {
    expect(matchNotifications(list, '.*')).toHaveLength(0);
    expect(matchNotifications(list, '(')).toHaveLength(0);
  });
  it('says plainly what was done', () => {
    expect(doneText('clear', 1, null, 0)).toBe(
      'Cleared 1 notification. Nothing was deleted in the apps themselves.',
    );
    expect(doneText('clear', 3, ' Sam ', 0)).toContain('Cleared 3 notifications from Sam.');
    expect(doneText('snooze', 2, 'WhatsApp', 30)).toBe(
      'Snoozed 2 notifications from WhatsApp for 30 minutes: they come back then.',
    );
    expect(doneText('snooze', 2, null, 120)).toContain('for 2 hours');
    expect(doneText('snooze', 2, null, 60)).toContain('for 1 hour:');
  });
});
