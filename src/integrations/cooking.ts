/**
 * Cups to grams (and back) for common cooking ingredients: a volume and a weight only convert
 * through how dense the ingredient is, so the answer is from a table and says it is approximate.
 * Anything not in the table (or units that are not a volume and a weight) is still refused.
 * Pure; tested in __tests__/cooking-test.ts.
 */
import { formatNumber, unitInfo, unitWord, type Unit } from './quick-answers';

/**
 * Grams per millilitre, from common kitchen conversion charts (a US cup of plain flour is about
 * 125 g, of sugar about 200 g, of butter about 227 g). The first name is the one said back.
 */
const DENSITY: [string[], number][] = [
  [['plain flour', 'all-purpose flour', 'all purpose flour', 'flour'], 0.53],
  [['self-raising flour', 'self raising flour', 'self-rising flour'], 0.53],
  [['bread flour', 'strong flour'], 0.54],
  [['wholemeal flour', 'whole wheat flour', 'wholewheat flour'], 0.51],
  [['almond flour', 'ground almonds'], 0.41],
  [['cornflour', 'cornstarch', 'corn starch'], 0.54],
  [['caster sugar', 'superfine sugar'], 0.9],
  [['icing sugar', 'powdered sugar', "confectioners' sugar", 'confectioners sugar'], 0.51],
  [['brown sugar', 'light brown sugar', 'dark brown sugar'], 0.93],
  [['granulated sugar', 'white sugar', 'sugar'], 0.85],
  [['butter', 'margarine'], 0.96],
  [['vegetable oil', 'olive oil', 'sunflower oil', 'oil'], 0.92],
  [['water'], 1],
  [['milk'], 1.03],
  [['cream', 'double cream', 'heavy cream', 'single cream'], 1.0],
  [['yoghurt', 'yogurt'], 1.03],
  [['honey'], 1.42],
  [['maple syrup', 'golden syrup', 'syrup'], 1.33],
  [['peanut butter'], 1.08],
  [['cocoa powder', 'cocoa'], 0.42],
  [['rolled oats', 'porridge oats', 'oats'], 0.38],
  [['rice', 'white rice', 'uncooked rice'], 0.79],
  [['table salt', 'salt'], 1.2],
  [['baking powder'], 0.9],
  [['bicarbonate of soda', 'baking soda'], 0.9],
  [['chocolate chips'], 0.72],
  [['raisins', 'sultanas'], 0.63],
  [['grated cheese', 'shredded cheese'], 0.42],
  [['desiccated coconut', 'shredded coconut'], 0.36],
];

const NAMES = DENSITY.flatMap(([names, d]) => names.map((n) => ({ n, said: names[0], d }))).sort(
  (a, b) => b.n.length - a.n.length,
);

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The ingredient named in [text], or null. */
export function ingredientIn(text: string): { name: string; density: number } | null {
  const t = ` ${text.toLowerCase().replace(/[’]/g, "'")} `;
  const hit = NAMES.find(({ n }) => new RegExp(`[^a-z]${escape(n)}[^a-z]`).test(t));
  return hit ? { name: hit.said, density: hit.d } : null;
}

/** "cups of flour" → the unit (cup) and the rest ("flour"); a plain unit has no rest. */
function splitUnit(words: string): { unit: Unit; rest: string } | null {
  // "US cups", "metric cups": the cup the table means (a US cup; a metric one is 250 ml, near).
  const w = words
    .trim()
    .replace(/^(?:us|u\.s\.|american|uk|british|imperial|metric|standard)\s+/i, '')
    .split(/\s+/);
  for (let k = Math.min(3, w.length); k >= 1; k--) {
    const unit = unitInfo(w.slice(0, k).join(' '));
    if (unit) return { unit, rest: w.slice(k).join(' ').replace(/^of /, '') };
  }
  return null;
}

/** About as precise as a kitchen scale or measuring cup. */
function kitchenRound(v: number): number {
  const a = Math.abs(v);
  if (a >= 100) return Math.round(v / 5) * 5;
  if (a >= 10) return Math.round(v);
  return Math.round(v * 10) / 10;
}

/**
 * [amount] of an ingredient from a volume to a weight or back ("3", "cups of flour", "grams"),
 * approximate; null when the units are not a volume and a weight or the ingredient isn't known.
 */
export function convertIngredient(
  amount: number,
  from: string,
  to: string,
  question = '',
): string | null {
  const f = splitUnit(from);
  const t = splitUnit(to);
  if (!f || !t) return null;
  const dims = `${f.unit.dim}>${t.unit.dim}`;
  if (dims !== 'vol>mass' && dims !== 'mass>vol') return null;
  const food = ingredientIn(f.rest) ?? ingredientIn(t.rest) ?? ingredientIn(question);
  if (!food) return null;
  // Units' base: litre (volume) and kilogram (weight); density in g/ml is kg/l.
  const kg = dims === 'vol>mass' ? amount * f.unit.factor * food.density : amount * f.unit.factor;
  const v = kitchenRound(
    dims === 'vol>mass' ? kg / t.unit.factor : kg / food.density / t.unit.factor,
  );
  return (
    `${formatNumber(amount)} ${unitWord(f.unit, amount)} of ${food.name} is about ` +
    `${formatNumber(v)} ${unitWord(t.unit, v)}. That's approximate: ingredients vary and pack ` +
    `differently.`
  );
}

/** True when [from] and [to] are a volume and a weight: the ingredient decides the answer. */
export function needsIngredient(from: string, to: string): boolean {
  const f = splitUnit(from.toLowerCase());
  const t = splitUnit(to.toLowerCase());
  return (
    !!f &&
    !!t &&
    ((f.unit.dim === 'vol' && t.unit.dim === 'mass') ||
      (f.unit.dim === 'mass' && t.unit.dim === 'vol'))
  );
}

/** The reply when a volume and a weight were asked for an ingredient not in the table. */
export const NEEDS_INGREDIENT =
  'A volume to a weight depends on the ingredient, and I only know common cooking ones, like flour, sugar, butter, rice or milk.';

const WORD_NUMBERS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, half: 0.5,
}; // prettier-ignore

/**
 * A cooking conversion read from the request itself ("How many grams is 3 cups of flour?"):
 * an amount with a volume or weight unit, the other kind of unit named elsewhere in it, and a
 * known ingredient. For when the model handed it to the sum tool, which has no units (decide
 * bench, 30 Nov: "do:calculate"). Null unless all three are there.
 */
export function ingredientFromQuestion(question: string): string | null {
  const w = question
    .toLowerCase()
    .replace(/[?!.,]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  for (let i = 0; i < w.length - 1; i++) {
    const amount = /^\d+(\.\d+)?$/.test(w[i]) ? Number(w[i]) : WORD_NUMBERS[w[i]];
    if (amount === undefined) continue;
    const from = splitUnit(w.slice(i + 1, i + 4).join(' '));
    if (!from) continue;
    const used =
      w
        .slice(i + 1, i + 4)
        .join(' ')
        .split(' ').length - (from.rest ? from.rest.split(' ').length : 0);
    const other = [...w.slice(0, i), ...w.slice(i + 1 + used)];
    for (let j = 0; j < other.length; j++) {
      const to = splitUnit(other.slice(j, j + 3).join(' '));
      if (!to || to.unit.dim === from.unit.dim) continue;
      const fromWords = w.slice(i + 1, i + 1 + used).join(' ');
      const r = convertIngredient(amount, fromWords, other.slice(j, j + 3).join(' '), question);
      if (r) return r;
    }
  }
  return null;
}
