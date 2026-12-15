/**
 * Live smoke check of the open reference sources (src/web/reference-logic.ts): each source is
 * called once with a real query, as the app would (the app-only User-Agent, no key), and the
 * reply must parse into a source with a title, link, licence and text. Exits 1 if any fails.
 * Run: npx tsx scripts/open-sources/smoke.ts (the workflow open-sources-smoke.yml runs it, as dev
 * sandboxes cannot reach these hosts).
 */
import { USER_AGENT } from '../../src/web/lookup-logic';
import {
  parseReference,
  referenceAsk,
  type ReferenceAsk,
  type ReferenceLabel,
  referenceUrls,
} from '../../src/web/reference-logic';

/** Each with the label the model gives (the sorter's "product" or the search pass's word). */
const CASES: {
  question: string;
  query: string;
  label: ReferenceLabel;
  kind: ReferenceAsk['kind'];
}[] = [
  { question: 'How many calories are in Nutella?', query: 'Nutella', label: 'food', kind: 'food' },
  {
    question: 'What is barcode 3017624010701?',
    query: 'barcode 3017624010701',
    label: 'product',
    kind: 'barcode',
  },
  {
    question: 'What are the side effects of ibuprofen?',
    query: 'ibuprofen',
    label: 'medicine',
    kind: 'drug',
  },
  {
    question: 'How much Tylenol can I take a day?',
    query: 'Tylenol',
    label: 'medicine',
    kind: 'drug',
  },
  {
    question: 'Has peanut butter been recalled?',
    query: 'peanut butter',
    label: 'recall',
    kind: 'recall',
  },
  // The sorter's "product" with the search pass late: the rules' words, every source checked.
  {
    question: 'How many calories are in Nutella?',
    query: 'calories Nutella',
    label: 'product',
    kind: 'product',
  },
];

async function get(url: string): Promise<unknown> {
  const t0 = Date.now();
  const res = await fetch(url, {
    headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
  });
  console.log(`  GET ${url.slice(0, 120)}… -> ${res.status} in ${Date.now() - t0} ms`);
  if (!res.ok) console.log(`  body: ${(await res.text()).slice(0, 300).replace(/\s+/g, ' ')}`);
  return res.ok ? res.json() : null;
}

/** Other ways to search Open Food Facts by name, printed only (to compare when one is down). */
async function probes() {
  console.log('\nProbes (printed only):');
  for (const u of [
    'https://search.openfoodfacts.org/search?q=nutella&page_size=2&fields=code,product_name,brands',
    'https://world.openfoodfacts.org/api/v2/search?brands_tags=nutella&page_size=2&fields=code,product_name',
  ])
    await get(u)
      .then((j) => console.log(`  ${JSON.stringify(j).slice(0, 300)}`))
      .catch((e: unknown) => console.log(`  ${String(e)}`));
}

async function main() {
  let failed = 0;
  for (const c of CASES) {
    console.log(`\n${c.question}`);
    const ask = referenceAsk(c.label, c.question, c.query);
    if (ask?.kind !== c.kind) {
      console.log(`  FAIL: read as ${ask?.kind ?? 'nothing'}, expected ${c.kind}`);
      failed++;
      continue;
    }
    const replies = [];
    for (const u of referenceUrls(ask)) replies.push(await get(u).catch(() => null));
    const [s] = parseReference(ask, replies);
    if (!s || !s.title || !s.url.startsWith('https://') || !s.licence || s.text.length < 40) {
      console.log('  FAIL: no source parsed', JSON.stringify(replies).slice(0, 400));
      failed++;
      continue;
    }
    console.log(`  OK  ${s.name} | ${s.title} | ${s.url} | ${s.licence}\n      ${s.text}`);
    // Open Food Facts allows 10 searches a minute per user: keep well apart.
    await new Promise((r) => setTimeout(r, 1500));
  }
  await probes();
  console.log(`\n${CASES.length - failed} of ${CASES.length} passed`);
  process.exit(failed ? 1 : 0);
}

void main();
