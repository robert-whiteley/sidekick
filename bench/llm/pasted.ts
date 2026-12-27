/**
 * A message that is only a list of short things, through the decision as the app runs it
 * (decide.ts decideRequest) to the reminders its card would show (reminder-set.ts): each thing
 * offered as it was written, and nothing that merely has line breaks taken for a list.
 * PASTED_SEEN was looked at while building; PASTED_HELD runs with BENCH_HELD=1 only.
 */
import { decideRequest } from '@/engine/decide';
import { decisionLabel } from '@/engine/decide-logic';
import { askLlm } from '@/engine/llm';
import { pastedItems } from '@/engine/pasted-list';
import { remindersToSet } from '@/engine/reminder-set';

import { PASTED_HELD, PASTED_SEEN } from './pasted-cases';
import { frac, Replay } from './replay';

jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

test('pasted lists', async () => {
  const rp = new Replay();
  const now = new Date(2026, 5, 10, 10, 20);
  const rows: { q: string; list: boolean; ok: boolean; taken: boolean; got: string }[] = [];
  let ask = rp.ask('');
  (askLlm as jest.Mock).mockImplementation(
    async (
      prompt: string,
      _image: unknown,
      _on: unknown,
      o: { system: string; maxTokens: number },
    ) => ({
      text: await ask(prompt, o.system, o.maxTokens),
    }),
  );
  for (const [i, c] of (process.env.BENCH_HELD ? PASTED_HELD : PASTED_SEEN).entries()) {
    ask = rp.ask(`${process.env.BENCH_HELD ? 'held' : 'seen'}-${i}`);
    const { decision, reply } = await decideRequest(c.q, {});
    const args = decision.kind === 'do' ? decision.args : undefined;
    const taken = decision.kind === 'do' && decision.tool === 'todo_list' && args?.do === 'add';
    const set = taken ? remindersToSet('todo_list', args!, c.q, now) : [];
    // Every thing, or every thing but a title in the first line.
    const whole =
      set.length >= (pastedItems(c.q)?.length ?? 0) - (c.title ? 1 : 0) &&
      (!c.title || set.length < pastedItems(c.q)!.length);
    rows.push({
      q: c.q,
      list: c.list,
      taken,
      ok: c.list ? taken && whole : !taken,
      got: `${decisionLabel(decision)} (${reply})`,
    });
  }
  const lists = rows.filter((r) => r.list);
  const alike = rows.filter((r) => !r.list);
  const right = (rs: typeof rows) => frac(rs.filter((r) => r.ok).length, rs.length);
  rp.finish(() => ({
    line: `pasted lists (${process.env.BENCH_HELD ? 'held back' : 'seen while building'}): right ${right(rows)}; lists offered ${right(lists)}; look-alikes taken for a list ${alike.filter((r) => r.taken).length} of ${alike.length} (goal 0)`,
    result: { wrong: rows.filter((r) => !r.ok), log: rows.map((r) => JSON.stringify(r)) },
  }));
});
