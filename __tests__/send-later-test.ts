/** A time to send is never lost (send-when.ts). */
import { askBeforeCall, ASK_SEND_WHEN, FILES_GO_NOW } from '@/engine/clarify-logic';
import { askedField } from '@/engine/asked-back';
import { fillCall } from '@/engine/fill-call';
import { parseSendWhen, SEND_WHEN_SYSTEM, timeMayBeLost } from '@/engine/send-when';

const now = new Date(2026, 11, 21, 10, 0);
/** One filled call, the short passes answered as given. */
async function filled(q: string, args: object, o: { when?: string; tool?: string } = {}) {
  const tool = o.tool ?? 'message';
  const asked: string[] = [];
  const r = await fillCall(q, tool, {
    now,
    ask: async (_p, system) => {
      if (system === SEND_WHEN_SYSTEM) return (asked.push('when'), o.when ?? 'now');
      return JSON.stringify({ tool, args });
    },
  });
  return { args: r?.args ?? {}, asked };
}
const question = (tool: string, args: Record<string, unknown>, q: string) =>
  askBeforeCall(tool, args, q, { chatEmpty: false, now });

it('a time to send that the call lost is asked for, never sent now', async () => {
  const q = 'Text Ana at 14:32 that the boiler is fixed';
  const { args } = await filled(
    q,
    { to: 'Ana', text: 'the boiler is fixed' },
    { when: 'at 14:32' },
  );
  expect(question('message', args, q)).toEqual({ ask: ASK_SEND_WHEN });
  expect(askedField('message', ASK_SEND_WHEN)).toBe('at');
});

it('a time that is the message’s own is no time to send', async () => {
  const q = 'Text Ana that I land at 14:32';
  const { args } = await filled(q, { to: 'Ana', text: 'I land at 14:32' });
  expect(args).toEqual({ to: 'Ana', text: 'I land at 14:32' });
  expect(timeMayBeLost(q, args)).toBe(false);
});

it('a time kept is left as it is, with no pass', async () => {
  const q = 'Text Ana at 14:32 that the boiler is fixed';
  const kept = { to: 'Ana', text: 'the boiler is fixed', at: 'at 14:32' };
  const { args, asked } = await filled(q, kept);
  expect(args).toEqual(kept);
  expect(asked).toEqual([]);
});

it('only words of the request are a time to send', () => {
  expect(parseSendWhen('at 14:32', 'Text Ana at 14:32 hi')).toBe('at 14:32');
  expect(parseSendWhen('at 3pm', 'Text Ana hi')).toBeNull();
  expect(parseSendWhen('now', 'Text Ana hi')).toBeNull();
});

it('a photo to send later cannot be scheduled, and that is said', async () => {
  const q = 'Text this photo to Ana tomorrow at 9';
  const { args } = await filled(
    q,
    { to: 'Ana', text: 'look', attach: 'this' },
    { when: 'tomorrow at 9' },
  );
  expect(question('message', args, q)).toEqual({ ask: FILES_GO_NOW });
});
