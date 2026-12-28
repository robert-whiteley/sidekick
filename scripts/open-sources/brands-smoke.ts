/**
 * Live check of the product rule (src/web/product.ts): for brand names of several countries, which
 * pages and ingredients the app's own matcher takes from Wikipedia and Wikidata today. Fails when a
 * name is matched to an ingredient it does not have, or a made-up name to anything; a name that
 * matches nothing is only listed (the app then says it found no source).
 *   npx tsx@4.19.2 scripts/open-sources/brands-smoke.ts
 */
import { matchProduct } from '../../src/web/product';
import { USER_AGENT } from '../../src/web/lookup-logic';

/** [name, language, what it may be matched to (substring, any spelling); null: made up]. */
const NAMES: [string, string, RegExp | null][] = [
  ['Nurofen', 'en', /ibuprofen/i],
  ['Panadol', 'en', /paracetamol/i],
  ['Nurofen Plus', 'en', /ibuprofen|codeine/i],
  ['Benadryl', 'en', /diphenhydramine|acrivastine|cetirizine/i],
  ['Gaviscon', 'en', /alginat|alginic|bicarbonate|carbonate/i],
  ['Voltarol', 'en', /diclofenac/i],
  ['Imodium', 'en', /loperamide/i],
  ['Calpol', 'en', /paracetamol/i],
  ['Thomapyrin', 'de', /paracetamol|acetylsalicyl|aspirin|coffein|koffein/i],
  ['Novalgin', 'de', /metamizol/i],
  ['Doliprane', 'fr', /parac/i],
  ['Fervex', 'fr', /parac|phénir|pheni|ascorb/i],
  ['Frenadol', 'es', /paracetamol|dextromet|clorfen|cafe/i],
  ['Nolotil', 'es', /metamizol/i],
  ['Tylenol', 'en', /paracetamol/i],
  ['Advil PM', 'en', /ibuprofen|diphenhydramine/i],
  ['Excedrin', 'en', /paracetamol|aspirin|caffeine/i],
  ['Zorvexil', 'en', null],
  ['Trenumol', 'de', null],
];

/** Wikimedia allows 10 requests a minute without contact details from one address. */
const GAP_MS = 2500;
let last = 0;
let answered = 0;
async function read(url: string): Promise<unknown> {
  for (let i = 0; i < 4; i++) {
    const wait = last + GAP_MS - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    last = Date.now();
    const r = await fetch(url, { headers: { 'User-Agent': USER_AGENT } }).catch(() => null);
    if (r?.ok) {
      answered++;
      return r.json();
    }
    if (r?.status !== 429) return null;
    last = Date.now() + 5000 * (i + 1);
  }
  return null;
}

async function main() {
  let bad = 0;
  for (const [name, lang, want] of NAMES) {
    const m = await matchProduct(name, 'medicine', lang, read);
    const wrong = want ? m.holds.some((h) => !want.test(h)) : m.pages.length > 0;
    if (wrong) bad++;
    const pages = m.pages.map(
      (p) => `${p.lang}:${p.title}${p.only ? ' (only what names it)' : ''}`,
    );
    console.log(
      `${wrong ? 'WRONG' : 'ok   '} ${name}: ${m.holds.join(', ') || '-'} | ${pages.join('; ') || 'no page'}`,
    );
  }
  if (!answered) throw new Error('Wikipedia and Wikidata could not be reached');
  if (bad) throw new Error(`${bad} names matched to something they are not`);
}

main().catch((e) => {
  console.error(String(e));
  process.exit(1);
});
