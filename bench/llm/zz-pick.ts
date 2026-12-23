import { readFileSync, writeFileSync } from 'fs';
import { readPages, searchWeb } from '@/web/lookup';
import { parseModelQuery } from '@/web/lookup-logic';
import { PASSAGE_CASES } from './passages-cases';
import { WebCache } from './web-cache';
jest.mock('@/engine/llm', () => ({}));
jest.mock('@/memory/store', () => ({ listSpeakers: async () => [] }));
jest.mock('../../modules/sidekick-native', () => ({}));
jest.mock('@/engine/settings', () => ({ getSettings: () => ({}) }));
test('pick', async () => {
  const web = new WebCache();
  const replies = JSON.parse(readFileSync(process.env.PICK_REPLIES!, 'utf8'));
  const out: unknown[] = [];
  for (const [k, v] of Object.entries(replies)) {
    const m = /^(.*):(alone|after):query#0$/.exec(k);
    const c = m && PASSAGE_CASES.find((x) => x.id === m[1]);
    const q = c && parseModelQuery(v as string, []);
    if (!m || !c || !q || !q.query) continue;
    const found = (
      await searchWeb(
        q.query,
        { news: q.news, searx: '', feeds: [], question: c.q } as never,
        web.getters(),
      )
    ).slice(0, 3);
    const read = await readPages(found, c.q, q.query, async (u) => web.getters().json(u));
    out.push({
      id: c.id,
      mode: m[2],
      q: c.q,
      query: q.query,
      gold: c.gold,
      not: c.not,
      found: found.map((f) => f.title),
      read: read.map((r) => [r.title, r.text]),
    });
  }
  writeFileSync(process.env.PICK_OUT!, JSON.stringify(out, null, 1));
}, 3600000);
