/**
 * Phone run 1221b (Pixel 5, 21 Dec, second run): the action rows that failed, as classes. The
 * sentences, names and numbers here are made up for these tests.
 */
import { PARKED_SAID, runPlan } from '@/engine/agent-run';
import { answerNotes } from '@/engine/answer-tail';
import { personOf, unknownWhoReason } from '@/engine/clarify-logic';
import { pickedLine } from '@/engine/decide-logic';
import { parseScreenGrab } from '@/engine/entry-points';
import { CARRIED_SYSTEM, TEXT_SYSTEM } from '@/engine/carried';
import { fillCall } from '@/engine/fill-call';
import { SEND_WHEN_SYSTEM } from '@/engine/send-when';
import { WHO_NAMED_SYSTEM } from '@/engine/who-named';
import { languageSource } from '@/engine/written-language';
import {
  ENTRY_GIVE_UP_MS,
  ENTRY_READY_MAX_MS,
  entryListenStep,
  type EntryHeard,
} from '@/features/ask/entry-listen-logic';

const now = new Date(2026, 11, 21, 15, 30);

describe('a message to someone the request only points at', () => {
  const contacts = async (name: string) => (/^(noor haddad|bram)$/i.test(name) ? 1 : 0);
  test('a recipient that is no contact is asked once more, told who the chat was about', async () => {
    const prompts: string[] = [];
    const replies = ['{"to":"her","text":"running late"}', '{"to":"Noor Haddad"}'];
    let told = 0;
    const g = await fillCall('Message her that I am running late', 'message', {
      now,
      contacts,
      people: ['Noor Haddad'],
      onWhoAsked: () => told++,
      ask: async (p, system) => {
        // The short pass for a time to send is not the argument pass (send-when.ts).
        if (system === SEND_WHEN_SYSTEM) return 'now';
        // What the message is to carry is its own pass (carried.ts), not the argument step's.
        if (system === CARRIED_SYSTEM || system === TEXT_SYSTEM) return 'A';
        prompts.push(p);
        return replies.shift() ?? '';
      },
    });
    expect(prompts).toHaveLength(2);
    expect(prompts[1]).toContain(unknownWhoReason('to', 'Noor Haddad'));
    expect(g?.args).toMatchObject({ to: 'Noor Haddad', text: 'running late' });
    expect(g?.error).toBeUndefined();
    expect(told).toBe(1);
  });
  test('the retry keeps the name as said: the first reply stands', async () => {
    const replies = ['{"to":"Grandpa","text":"happy birthday"}', '{"to":"Grandpa"}'];
    const g = await fillCall('Message Grandpa happy birthday', 'message', {
      now,
      contacts,
      people: ['Noor Haddad'],
      ask: async () => replies.shift() ?? '',
    });
    expect(g?.args).toMatchObject({ to: 'Grandpa', text: 'happy birthday' });
  });
  test('a contact, a number, or nobody the chat was about: asked once', async () => {
    for (const [reply, people] of [
      ['{"to":"Bram","text":"ok"}', ['Noor Haddad']],
      ['{"to":"07700 900222","text":"ok"}', ['Noor Haddad']],
      ['{"to":"her","text":"ok"}', undefined],
    ] as [string, string[] | undefined][]) {
      let asks = 0;
      await fillCall('Message them ok', 'message', {
        now,
        contacts,
        people,
        ask: async (_p, system) => {
          if (system === CARRIED_SYSTEM || system === TEXT_SYSTEM) return 'A';
          // Whether it names anyone is its own short pass (who-named.ts), not the argument step's.
          if (system === WHO_NAMED_SYSTEM) return 'A';
          asks++;
          return reply;
        },
      });
      expect(asks).toBe(1);
    }
  });
  test('who a call is about: a name, never a number or a pointing word', () => {
    expect(personOf('contact_number', { name: 'Noor Haddad' })).toBe('Noor Haddad');
    expect(personOf('message', { to: ' Bram ', text: 'x' })).toBe('Bram');
    expect(personOf('call', { to: '07700 900222' })).toBeNull();
    expect(personOf('message', { to: 'it' })).toBeNull();
    expect(personOf('timer', { minutes: 5 })).toBeNull();
  });
});

describe('quieting notifications is not a phone setting', () => {
  test('the phone settings line says what it cannot do, so the check can say C', () => {
    const line = pickedLine({ kind: 'do', tool: 'phone_setting' });
    expect(line).toContain('; it cannot ');
    expect(line).toMatch(/snooze/);
  });
});

describe('a request planned one step at a time, with a card waiting', () => {
  const base = { stopped: () => false, judge: async () => true };
  test('the next steps are asked for and run while the first waits for its tap', async () => {
    const order: string[] = [];
    let tap: () => void = () => {};
    const tapped = new Promise<void>((r) => (tap = r));
    const later = [
      { tool: 'message', do: 'tell Ines the table is booked' },
      { tool: 'part', do: 'how long is the Danube?' },
    ];
    const seenByPlanner: string[][] = [];
    const out = await runPlan([{ tool: 'timer', do: 'a timer for 12 minutes' }], {
      ...base,
      next: async (done) => {
        seenByPlanner.push(done.map((d) => `${d.n}:${d.state}:${d.result?.text ?? ''}`));
        return later.shift() ?? null;
      },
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
    });
    expect(order).toEqual([
      'start timer',
      'start message',
      'end message',
      'start part',
      'end part',
      'end timer',
    ]);
    // The planner was told the first step waits for a tap, in step order.
    expect(seenByPlanner[0]).toEqual([`1:waiting:${PARKED_SAID}`]);
    expect(seenByPlanner[1][0]).toBe(`1:waiting:${PARKED_SAID}`);
    expect(out.map((o) => [o.n, o.state])).toEqual([
      [1, 'done'],
      [2, 'done'],
      [3, 'done'],
    ]);
  });
  test('the planner gives the waiting step again: asked again once the tap is in', async () => {
    const asked: number[] = [];
    let runs = 0;
    const out = await runPlan([{ tool: 'timer', do: 'a timer for 12 minutes' }], {
      ...base,
      next: async (done) => {
        asked.push(done.filter((d) => d.state === 'done').length);
        return asked.length === 1 ? { tool: 'timer', do: 'A timer for 12 minutes' } : null;
      },
      exec: async (_step, _request, input) => {
        runs++;
        input.parked?.();
        await new Promise((r) => setTimeout(r, 20));
        return { result: { text: 'set', items: [] } };
      },
    });
    expect(runs).toBe(1);
    expect(asked).toEqual([0, 1]);
    expect(out).toHaveLength(1);
  });
});

describe('a part of a request is answered in the request’s language', () => {
  const whole = '¿Cuántas patas tiene una hormiga y cuánto es nueve por seis?';
  test('a step the planner wrote in English takes the whole request’s language', () => {
    expect(languageSource('what is nine times six', whole)).toBe(whole);
    expect(answerNotes('what is nine times six', whole)).toContain('Spanish');
    expect(answerNotes('what is nine times six')).not.toContain('Spanish');
  });
  test('a step with a language of its own, or an English request, keeps its own', () => {
    const step = 'Wie viele Beine hat eine Ameise und warum ist das so?';
    expect(languageSource(step, whole)).toBe(step);
    expect(
      languageSource('what is nine times six', 'How many legs and what is nine times six'),
    ).toBe('what is nine times six');
  });
});

describe('the assist key', () => {
  const heard = (o: Partial<EntryHeard>): EntryHeard => ({
    startedAt: 0,
    firstWordAt: null,
    lastWordAt: null,
    text: '',
    ...o,
  });
  test('the listening does not give up while speech-to-text still loads', () => {
    const loading = heard({ readyAt: null });
    expect(entryListenStep({ heard: loading, now: ENTRY_GIVE_UP_MS + 10, engaged: false })).toBe(
      'wait',
    );
    // Ready at 5.8 s: the give-up time counts from then.
    const ready = heard({ readyAt: 5800 });
    expect(entryListenStep({ heard: ready, now: 6000, engaged: false })).toBe('wait');
    expect(entryListenStep({ heard: ready, now: 5800 + ENTRY_GIVE_UP_MS, engaged: false })).toBe(
      'drop',
    );
    // It never comes: no waiting for ever.
    expect(entryListenStep({ heard: loading, now: ENTRY_READY_MAX_MS, engaged: false })).toBe(
      'drop',
    );
    // Not told (iPhone, older builds): as before.
    expect(entryListenStep({ heard: heard({}), now: ENTRY_GIVE_UP_MS, engaged: false })).toBe(
      'drop',
    );
  });
  test('over Sidekick’s own screen: the grab says so, and is not attached', () => {
    const at = Date.now();
    const json = (own: unknown) => JSON.stringify({ shot: null, text: 'Chat', at, own });
    expect(parseScreenGrab(json(true), at)?.own).toBe(true);
    expect(parseScreenGrab(json(false), at)?.own).toBeUndefined();
    expect(parseScreenGrab(json('yes'), at)?.own).toBeUndefined();
  });
});
