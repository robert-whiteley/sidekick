/**
 * What the phone has of the kind a tool sets (alarms, reminders, events), for a request whose pick
 * stood and made no call: the tool's own reading, so the answer starts from the state and never
 * from the model's guess. `text`: said by the app as it is (nothing is set); `data`: rows for the
 * answer (for timers, that Android's Clock lets no app read them, and what a new one needs).
 * Null: nothing of that kind can be read. Tested in __tests__/kept-state-test.ts.
 */
import { t } from '@/i18n';

import { runTool } from './tools';

const READS: Record<string, { tool: string; args: Record<string, unknown> }> = {
  alarm: { tool: 'alarm', args: { do: 'next' } },
  reminder: { tool: 'todo_list', args: { do: 'show' } },
  todo_list: { tool: 'todo_list', args: { do: 'show' } },
  event: { tool: 'calendar', args: {} },
  timer: { tool: 'timer', args: { do: 'left' } },
};

export async function keptState(
  tool: string,
  question: string,
): Promise<{ text: string } | { data: string } | null> {
  const read = READS[tool];
  if (!read) return null;
  const o = await runTool(read.tool, read.args, question, {});
  if (o?.kind === 'answer' && o.data) return { data: o.data };
  // Alarms: with none set, that is the whole answer; a request for one that named no time gets
  // what it needs with it.
  if (o?.kind === 'reply' && tool === 'alarm')
    return {
      text:
        o.text === t('No alarm is set.') ? `${o.text} ${t('To set one, say the time.')}` : o.text,
    };
  if (o?.kind === 'reply') return null;
  if (o?.kind === 'plan' && o.plan.kind === 'reply' && o.plan.text)
    return {
      data: `Read from the phone just now:\n${o.plan.text}\n${tool === 'timer' ? 'A new timer needs its length.\n' : ''}`,
    };
  return null;
}
