/** No card shows an argument's own description or type (src/engine/spec-words.ts). */
import { cardLines, draftFields, draftRequest, requestFor } from '@/engine/approval-logic';
import { fillCall } from '@/engine/fill-call';
import { isSpecWords, withoutSpecWords } from '@/engine/spec-words';
import { toolByName, TOOLS } from '@/engine/tools-logic';

jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: {} }));

const NOW = new Date(2026, 10, 28, 10, 0);
/** Every free-text argument with a description, of every tool. */
const all = TOOLS.flatMap((t) =>
  Object.entries(t.args)
    .filter(([, a]) => a.type === 'string' && !a.values && a.desc)
    .map(([name, a]) => ({ tool: t, name, desc: a.desc! })),
);
const shapes = (name: string, desc: string) => [
  desc,
  `string (${desc})`,
  `String (${desc.slice(0, Math.max(6, desc.length - 4))}`,
  `${name}: string (${desc})`,
  `${name}?: string (${desc})`,
];

describe('an argument filled with its own line', () => {
  it('is on no card, for every tool and argument', () => {
    expect(all.length).toBeGreaterThan(60);
    for (const { tool, name, desc } of all)
      for (const v of shapes(name, desc)) {
        const args = { [name]: v };
        for (const r of [
          requestFor(tool.name, args, {}, tool.risk, NOW),
          draftRequest(tool.name, draftFields(tool), args, tool.risk, NOW),
        ])
          expect({ tool: tool.name, card: cardLines(r).join('\n') }).toEqual({
            tool: tool.name,
            card: expect.not.stringContaining(v),
          });
      }
  });

  it('is no value of the call either: the list of calls is for everyone', async () => {
    const shown: Record<string, unknown>[] = [];
    const g = await fillCall('Who has rung me?', 'calls', {
      now: NOW,
      ask: async (_p, _s, _m, onText) => {
        const reply = '{"from": "string (person, as said)", "missed": true}';
        onText?.(reply);
        return reply;
      },
      onArgs: (a) => shown.push(a),
    });
    expect(g).toMatchObject({ tool: 'calls', args: { missed: true } });
    expect(g!.args.from).toBeUndefined();
    expect(shown).toEqual([{ missed: true }]);
  });

  it('the bare type is a value only when the request says that word', () => {
    const spec = toolByName('todo_list')!;
    const args = { do: 'add', title: 'string' };
    expect(withoutSpecWords(spec, args, 'Put string on my list')).toEqual(args);
    expect(withoutSpecWords(spec, args, 'Put milk on my list')).toEqual({ do: 'add' });
  });

  it('real values stay', () => {
    const from = toolByName('calls')!.args.from;
    for (const v of ['Sam', 'a person at work', 'String Quartet', 'person'])
      expect(isSpecWords('from', from, v, 'who called')).toBe(false);
    const what = toolByName('reminder')!.args.what;
    expect(isSpecWords('what', what, 'tell Bo what to do', 'x')).toBe(false);
  });
});
