/**
 * Money conversions from the European Central Bank's daily reference rates (one small public
 * file: how many of each currency one euro buys, set once each working day). Reading the file,
 * knowing a currency by its code, sign or name, and the sum itself are code; the model only
 * hands over the amount and the two currencies. Pure; tested in __tests__/currency-test.ts.
 */
import type { ConvertCard } from '@/engine/cards';

export const ECB_RATES_URL = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml';

/** Rates of one day: units of each currency per euro (EUR itself is 1). */
export type Rates = { date: string; perEuro: Record<string, number> };

/** The rates in the ECB's file, or null when it is not that file. */
export function parseEcbRates(xml: string): Rates | null {
  const date = /<Cube\s+time=['"](\d{4}-\d{2}-\d{2})['"]/.exec(xml)?.[1];
  if (!date) return null;
  const perEuro: Record<string, number> = { EUR: 1 };
  const row = /<Cube\s+currency=['"]([A-Z]{3})['"]\s+rate=['"]([0-9.]+)['"]/g;
  for (let m = row.exec(xml); m; m = row.exec(xml)) {
    const rate = Number(m[2]);
    if (Number.isFinite(rate) && rate > 0) perEuro[m[1]] = rate;
  }
  return Object.keys(perEuro).length > 1 ? { date, perEuro } : null;
}

/** code → [one, many, other names and signs it is known by]. */
const CURRENCIES: Record<string, [string, string, ...string[]]> = {
  EUR: ['euro', 'euros', '€'],
  USD: ['US dollar', 'US dollars', '$', 'us$', 'dollar', 'american dollar', 'usa dollar', 'buck'],
  GBP: ['British pound', 'British pounds', '£', 'pound', 'pound sterling', 'sterling', 'quid'],
  JPY: ['Japanese yen', 'Japanese yen', '¥', 'yen'],
  CHF: ['Swiss franc', 'Swiss francs', 'franc'],
  AUD: ['Australian dollar', 'Australian dollars', 'a$', 'aussie dollar'],
  CAD: ['Canadian dollar', 'Canadian dollars', 'c$'],
  NZD: ['New Zealand dollar', 'New Zealand dollars', 'nz$', 'kiwi dollar'],
  HKD: ['Hong Kong dollar', 'Hong Kong dollars', 'hk$'],
  SGD: ['Singapore dollar', 'Singapore dollars', 's$', 'singaporean dollar'],
  CNY: ['Chinese yuan', 'Chinese yuan', 'yuan', 'renminbi', 'rmb'],
  INR: ['Indian rupee', 'Indian rupees', '₹', 'rupee'],
  KRW: ['South Korean won', 'South Korean won', '₩', 'won', 'korean won'],
  SEK: ['Swedish krona', 'Swedish kronor', 'krona', 'kronor'],
  NOK: ['Norwegian krone', 'Norwegian kroner'],
  DKK: ['Danish krone', 'Danish kroner'],
  ISK: ['Icelandic króna', 'Icelandic krónur', 'icelandic krona', 'icelandic kronur'],
  PLN: ['Polish zloty', 'Polish zloty', 'zł', 'zloty', 'złoty', 'zlotys'],
  CZK: ['Czech koruna', 'Czech koruny', 'kč', 'koruna', 'czech crown'],
  HUF: ['Hungarian forint', 'Hungarian forints', 'forint'],
  RON: ['Romanian leu', 'Romanian lei', 'leu', 'lei'],
  BGN: ['Bulgarian lev', 'Bulgarian leva', 'lev', 'leva'],
  TRY: ['Turkish lira', 'Turkish lira', '₺', 'lira'],
  ILS: ['Israeli shekel', 'Israeli shekels', '₪', 'shekel'],
  BRL: ['Brazilian real', 'Brazilian reais', 'r$', 'real', 'reais'],
  MXN: ['Mexican peso', 'Mexican pesos', 'peso'],
  ZAR: ['South African rand', 'South African rand', 'rand'],
  THB: ['Thai baht', 'Thai baht', '฿', 'baht'],
  MYR: ['Malaysian ringgit', 'Malaysian ringgit', 'ringgit'],
  IDR: ['Indonesian rupiah', 'Indonesian rupiah', 'rupiah'],
  PHP: ['Philippine peso', 'Philippine pesos', '₱', 'filipino peso'],
};

const BY_NAME = new Map<string, string>();
for (const [code, names] of Object.entries(CURRENCIES)) {
  BY_NAME.set(code.toLowerCase(), code);
  for (const n of names) if (!BY_NAME.has(n.toLowerCase())) BY_NAME.set(n.toLowerCase(), code);
}

/** The currency [unit] names ("usd", "$", "dollars", "Swiss francs"), or null when it is none. */
export function currencyCode(unit: string): string | null {
  const u = unit.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!u) return null;
  const known = BY_NAME.get(u) ?? BY_NAME.get(u.replace(/s$/, ''));
  if (known) return known;
  // A code the table has no name for is still a currency when it is written as a code.
  return /^[a-z]{3}$/.test(u) && unit.trim() === unit.trim().toUpperCase() ? u.toUpperCase() : null;
}

const MENTION = new Map<string, RegExp>();
for (const [code, names] of Object.entries(CURRENCIES)) {
  const parts = [code, ...names].map((n) => n.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  // A name made of letters needs word edges; a sign ("$", "€") stands where it is.
  const edged = parts.map((x) => (/^\p{L}/u.test(x) ? `(?<!\\p{L})${x}s?(?!\\p{L})` : x));
  MENTION.set(code, new RegExp(edged.join('|'), 'iu'));
}

/**
 * A request that names an amount and two different currencies ("how many dollars is 90 euros",
 * "80 pounds in yen"): the conversion tool's job, whatever "right now" suggests to the sorter
 * (the day's rates are on the phone, emulator h2h W02 went to a web search that had none).
 */
export function isMoneyConversion(text: string): boolean {
  if (!/\d/.test(text)) return false;
  let n = 0;
  for (const re of MENTION.values()) if (re.test(text) && ++n >= 2) return true;
  return false;
}

/** Currencies that are not counted in hundredths in everyday use. */
const WHOLE = new Set(['JPY', 'KRW', 'HUF', 'IDR', 'ISK']);

function moneyParts(n: number, code: string): { value: string; unit: string } {
  const fixed = n.toFixed(WHOLE.has(code) || Number.isInteger(n) ? 0 : 2);
  const [whole, part] = fixed.split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const names = CURRENCIES[code];
  const name = names ? (Math.abs(Number(fixed)) === 1 ? names[0] : names[1]) : code;
  return { value: part ? `${grouped}.${part}` : grouped, unit: name };
}

function money(n: number, code: string): string {
  const p = moneyParts(n, code);
  return `${p.value} ${p.unit}`;
}

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** "2026-12-04" → "4 December 2026". */
export function rateDay(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return `${d} ${MONTHS[m - 1] ?? ''} ${y}`;
}

export type CurrencyAnswer = { text: string; card: ConvertCard } | { missing: string };

/**
 * [amount] of one currency in another at [rates], with the day the rates are from; or the code
 * the ECB's list does not hold.
 */
export function convertCurrency(
  amount: number,
  from: string,
  to: string,
  rates: Rates,
): CurrencyAnswer {
  const f = rates.perEuro[from];
  const t = rates.perEuro[to];
  if (!f) return { missing: from };
  if (!t) return { missing: to };
  const value = (amount / f) * t;
  return {
    text: `${money(amount, from)} is about ${money(value, to)}, at the European Central Bank's reference rate of ${rateDay(rates.date)}.`,
    card: {
      type: 'convert',
      from: moneyParts(amount, from),
      to: moneyParts(value, to),
      note: `European Central Bank rate of ${rateDay(rates.date)}`,
    },
  };
}

/** How long saved rates are used before asking again (the ECB sets them once a working day). */
export const RATES_FRESH_MS = 6 * 60 * 60 * 1000;

export const NO_RATES_OFF =
  "I have no exchange rates saved yet. Tap Offline above the chat to go Online and I'll get today's.";
export const NO_RATES_OFFLINE =
  "I have no exchange rates saved yet and can't reach the internet to get them.";
export const missingCurrency = (code: string) =>
  `The European Central Bank's daily rates don't include ${code}, so I can't convert it.`;
