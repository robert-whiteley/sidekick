/**
 * What is said right after an answer about a picture (showpicture-cases.ts), and what is asked while
 * one photo stays attached (photodocked-cases.ts), through the app's sorter and its readings.
 * The first held-back set of the first part was read and is seen now. HELD_BACK=1 adds the held-back sets (once, on the final code). By run.sh only (showpicture).
 */
import { aboutDocked, decideRequest } from '@/engine/decide';
import { decisionLabel } from '@/engine/decide-logic';
import { askLlm } from '@/engine/llm';
import { fileGist } from '@/engine/shared-doc-logic';

import { PHOTO_BEFORE, PHOTO_HELD, PHOTO_SEEN } from './photodocked-cases';
import { frac, Replay } from './replay';
import { SHOW_BEFORE, SHOW_HELD, SHOW_HELD2, SHOW_SEEN } from './showpicture-cases';

jest.mock('../../modules/sidekick-native', () => ({ __esModule: true, default: {} }));
jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

it('showpicture', async () => {
  const rp = new Replay();
  let current = '';
  jest.mocked(askLlm).mockImplementation(async (p, _i, _t, o) => {
    const text = await rp.ask(current)(p, o?.system ?? '', o?.maxTokens ?? 0);
    return { text } as Awaited<ReturnType<typeof askLlm>>;
  });
  const sets = process.env.HELD_BACK ? ['seen', 'held'] : ['seen'];
  const rows: { set: string; kind: string; q: string; ok: boolean; got: string }[] = [];
  for (const set of sets) {
    for (const [i, [q, want]] of (set === 'held'
      ? SHOW_HELD2
      : [...SHOW_SEEN, ...SHOW_HELD]
    ).entries()) {
      current = `show-${set}-${i}`;
      const d = await decideRequest(q, {
        previous: SHOW_BEFORE,
        device: { cameraOn: true, viewChat: true, pictureChat: true },
      });
      rows.push({ set, kind: want, q, ok: !!d.showPicture === (want === 'show'), got: `${decisionLabel(d.decision)} ${d.reply}` }); // prettier-ignore
    }
    const photo = { kind: 'image' as const, name: 'photo', at: 0, path: '/p.jpg' };
    for (const [i, [q, about]] of (set === 'held' ? PHOTO_HELD : PHOTO_SEEN).entries()) {
      current = `photo-${set}-${i}`;
      const gist = fileGist(photo, q);
      const said = gist ? await aboutDocked(q, gist, PHOTO_BEFORE) : null;
      rows.push({ set, kind: about ? 'about the photo' : 'general', q, ok: (said !== false) === about, got: String(said) }); // prettier-ignore
    }
  }
  rp.finish(() => ({
    line: sets
      .map((set) =>
        ['show', 'else', 'general', 'about the photo']
          .map((k) => rows.filter((r) => r.set === set && r.kind === k))
          .map((g) => `${set} ${g[0].kind} ${frac(g.filter((r) => r.ok).length, g.length)}`)
          .join(', '),
      )
      .join('; '),
    result: { rows, misses: rows.filter((r) => !r.ok) },
  }));
}, 600_000);
