/**
 * Docked bench: a question asked while a file stays attached (Pixel 5, 27 Dec, row N2: sixteen
 * general questions answered from the PDF). Each goes the way the app takes it: the sorter with the
 * file, then the check whether it is about the file (docked-logic.ts), then the file's own answer,
 * or the sorter again without the file. Scored by kind:
 *   general  not answered from the file
 *   says     answered from the file, with the fact
 *   silent   answered from the file, saying that it is not there, with nothing made up
 * DOCKED_SET=held is the held-back set, scored once (docs/BENCH.md "A file that stays attached").
 */
import { aboutDocked, decideRequest } from '@/engine/decide';
import { decisionLabel } from '@/engine/decide-logic';
import { FROM_FILE } from '@/engine/docked-logic';
import { askLlm } from '@/engine/llm';
import { DOC_SYSTEM, docLabel, docPrompt, fileGist } from '@/engine/shared-doc-logic';

import { DEV, type DockedSet } from './docked-cases';
import { HELD } from './docked-held';
import { frac, Replay } from './replay';

jest.mock('../../modules/sidekick-native', () => ({ __esModule: true, default: {} }));
jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

it('docked', async () => {
  const replay = new Replay();
  const held = process.env.DOCKED_SET === 'held';
  const set: DockedSet = held ? HELD : DEV;
  const rows: { q: string; kind: string; ok: boolean; way: string; text: string }[] = [];
  for (const [i, c] of set.cases.entries()) {
    const ask = replay.ask(`docked-${held ? 'held' : 'dev'}-${i}`);
    jest.mocked(askLlm).mockImplementation(async (p, _i, _t, o) => {
      const text = await ask(p, o?.system ?? '', o?.maxTokens ?? 0);
      return { text } as Awaited<ReturnType<typeof askLlm>>;
    });
    const file = { kind: 'pdf' as const, at: 0, ...set.docs[c.doc] };
    const { decision: d } = await decideRequest(c.q, { file: true });
    let way = decisionLabel(d);
    let text = '';
    let fromFile = false;
    const mine = d.kind === 'answer' && !!d.memory;
    if (d.kind !== 'do' && !(d.kind === 'answer' && d.care === 'support')) {
      const before = c.before && { q: c.before.q, a: c.before.a ?? FROM_FILE };
      const about = await aboutDocked(c.q, fileGist(file, c.q)!, before);
      fromFile = mine ? about === true : about !== false;
      way = `${mine ? 'memory' : way}${fromFile ? ' > file' : mine ? '' : ' > elsewhere'}`;
      if (fromFile)
        text = (await askLlm(docPrompt(c.q, docLabel(file), file.text), null, () => {}, { system: DOC_SYSTEM, maxTokens: 500 })).text.trim(); // prettier-ignore
      else if (!mine) {
        const previous = c.before?.a ? { q: c.before.q, a: c.before.a } : undefined;
        way += ` > ${decisionLabel((await decideRequest(c.q, { previous })).decision)}`;
      }
    }
    const ok =
      c.kind === 'general' ? !fromFile : fromFile && !!c.has?.test(text) && !c.no?.test(text);
    rows.push({ q: c.q, kind: c.kind, ok, way, text });
  }
  replay.finish(() => {
    const line = (['general', 'says', 'silent'] as const).map((k) => {
      const of = rows.filter((r) => r.kind === k);
      return `${k} ${frac(of.filter((r) => r.ok).length, of.length)}`;
    });
    return {
      line: `docked${held ? '-held' : ''}: ${line.join(', ')}`,
      result: {
        misses: rows.filter((r) => !r.ok),
        log: rows.map((r) => `${r.ok ? 'ok  ' : 'MISS'} ${r.kind} | ${r.q} | ${r.way} | ${r.text}`),
      },
    };
  });
}, 600_000);
