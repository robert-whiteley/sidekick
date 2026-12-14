/**
 * Receipts to rows: a photo of a receipt is read (the text on it, and the model looking at the
 * picture), the model fills one fixed shape (date, shop, items, total), code checks every field,
 * and the rows are appended to a sheet the user names, only after a card is tapped. Pure: the
 * prompt, the check of the model's reply, the rows and the card. The phone side is receipts.ts.
 * Tested in __tests__/receipts-logic-test.ts.
 */
import { serialOf, type Scalar, XDate } from '@/files/sheet';
import type { WriteCell } from '@/files/xlsx-write';

/** One receipt as read. A field that is not on the receipt is empty, never guessed. */
export type Receipt = {
  /** YYYY-MM-DD, or null when no date could be read. */
  date: string | null;
  merchant: string;
  items: string[];
  total: number | null;
  /** "EUR", "£", "$"… as printed, or empty. */
  currency: string;
};

export const RECEIPT_HEADER = ['Date', 'Merchant', 'Items', 'Total', 'Currency'] as const;
/** The sheet a receipt goes to when none is named. */
export const DEFAULT_SHEET = 'Receipts';
export const MAX_ITEMS = 20;
/** Receipts read from one request at most (each one is a model pass). */
export const MAX_RECEIPTS = 8;

export const RECEIPT_SYSTEM =
  'You read receipts for a phone assistant and answer with JSON only, no other words. ' +
  'Never invent a value: a field that is not on the receipt is empty.';

/**
 * The fixed shape asked for. [ocr] is the text the phone read from the picture (may be empty or
 * wrong; the picture itself comes with it).
 */
export function receiptPrompt(ocr: string | null): string {
  return (
    'Read the receipt in the picture. Reply with one JSON object of exactly this shape:\n' +
    '{"date":"YYYY-MM-DD or empty","merchant":"the shop or business name","items":["each ' +
    'line bought, with its price"],"total":0.00,"currency":"EUR, GBP, USD, a symbol, or empty"}\n' +
    'total is the amount paid, as a number. date is the purchase date, with the year.\n' +
    (ocr?.trim()
      ? `Text read from the picture (may have mistakes):\n${ocr.trim().slice(0, 1800)}\n`
      : '')
  );
}

const clean = (s: string, max: number) => s.replace(/\s+/g, ' ').trim().slice(0, max);

/** "12,50", "$1,234.50", "1.234,50", 12.5 → a number, or null. */
export function amountOf(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? Math.round(v * 100) / 100 : null;
  if (typeof v !== 'string') return null;
  let t = v.replace(/[^\d.,-]/g, '');
  if (!/\d/.test(t)) return null;
  const lastComma = t.lastIndexOf(',');
  const lastDot = t.lastIndexOf('.');
  // The last separator with one or two digits after it is the decimal point.
  if (lastComma > lastDot && /,\d{1,2}$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
  else t = t.replace(/,/g, '');
  const n = parseFloat(t);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
}

/** A date as YYYY-MM-DD when it is a real one (year 2000 to next year), else null. */
export function isoDate(v: unknown, now: Date): string | null {
  if (typeof v !== 'string') return null;
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(v.trim());
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d)
    return null;
  if (y < 2000 || y > now.getFullYear() + 1) return null;
  return `${m[1]}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function itemText(v: unknown): string {
  if (typeof v === 'string') return clean(v, 80);
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    const name = typeof o.name === 'string' ? o.name : typeof o.item === 'string' ? o.item : '';
    const price = o.price ?? o.total ?? o.amount;
    const q = o.quantity ?? o.qty;
    return clean(
      `${q && q !== 1 ? `${q} × ` : ''}${name}${price !== undefined && price !== '' ? ` ${price}` : ''}`,
      80,
    );
  }
  return '';
}

/** One receipt from the model's JSON object, every field checked; null when it holds nothing. */
export function receiptOf(o: unknown, now: Date): Receipt | null {
  if (!o || typeof o !== 'object') return null;
  const r = o as Record<string, unknown>;
  const merchant = typeof r.merchant === 'string' ? clean(r.merchant, 60) : '';
  const total = amountOf(r.total);
  const items = (Array.isArray(r.items) ? r.items : [])
    .map(itemText)
    .filter(Boolean)
    .slice(0, MAX_ITEMS);
  const date = isoDate(r.date, now);
  // Nothing to put in a row: no shop and no amount.
  if (!merchant && total === null) return null;
  const cur = typeof r.currency === 'string' ? clean(r.currency, 4) : '';
  return { date, merchant, items, total, currency: cur };
}

/** The receipts in the model's reply (an object, a list, or JSON inside other words). */
export function parseReceipts(text: string, now: Date): Receipt[] {
  const body = text.replace(/```(?:json)?/gi, '');
  const start = body.search(/[[{]/);
  if (start < 0) return [];
  const end = body.lastIndexOf(body[start] === '[' ? ']' : '}') + 1;
  try {
    const v = JSON.parse(body.slice(start, end)) as unknown;
    return (Array.isArray(v) ? v : [v])
      .slice(0, MAX_RECEIPTS)
      .map((x) => receiptOf(x, now))
      .filter((x): x is Receipt => !!x);
  } catch {
    return [];
  }
}

const serialOfIso = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return serialOf(y, m, d);
};

/** The row a receipt makes (a date cell, the items joined, the total as a number). */
export function receiptRow(r: Receipt): WriteCell[] {
  return [
    r.date ? new XDate(serialOfIso(r.date)) : null,
    r.merchant,
    r.items.join('; '),
    r.total,
    r.currency,
  ];
}

const keyOf = (date: string, merchant: string, total: number | null) =>
  `${date}|${merchant.toLowerCase()}|${total ?? ''}`;

const isoOfCell = (c: Scalar | WriteCell): string => {
  if (c instanceof XDate)
    return new Date(Math.round((c.serial - 25569) * 86_400_000)).toISOString().slice(0, 10);
  return typeof c === 'string' ? c.slice(0, 10) : '';
};

/**
 * What goes into the sheet: the receipts that are not already a row there (same date, shop and
 * total), and the ones skipped as repeats. A receipt with no date is never taken for a repeat.
 */
export function newReceipts(
  existing: (Scalar | WriteCell)[][],
  list: Receipt[],
): { add: Receipt[]; repeats: Receipt[] } {
  const have = new Set(
    existing.map((row) =>
      keyOf(
        isoOfCell(row[0] ?? null),
        String(row[1] ?? ''),
        typeof row[3] === 'number' ? row[3] : null,
      ),
    ),
  );
  const add: Receipt[] = [];
  const repeats: Receipt[] = [];
  for (const r of list) {
    const k = r.date ? keyOf(r.date, r.merchant, r.total) : null;
    if (k && have.has(k)) repeats.push(r);
    else {
      add.push(r);
      if (k) have.add(k);
    }
  }
  return { add, repeats };
}

/** The sheet's rows after the receipts are added (a header first when the sheet is new). */
export function appended(existing: (Scalar | WriteCell)[][], add: Receipt[]): WriteCell[][] {
  const head: WriteCell[][] = existing.length ? [] : [[...RECEIPT_HEADER]];
  return [...(existing as WriteCell[][]), ...head, ...add.map(receiptRow)];
}

/**
 * The sheet the user means: one of the sheets kept, by what they said ("my expenses" →
 * "Expenses sheet"), or a new one named from their words. Nothing said: [DEFAULT_SHEET].
 */
export function sheetFor(said: string, kept: string[]): { name: string; isNew: boolean } {
  const words = (s: string) =>
    s
      .toLowerCase()
      .replace(/\b(?:my|the|a|an|sheet|spreadsheet|file|xlsx|to|into|in)\b/g, ' ')
      .replace(/[^\p{L}\p{N} ]+/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  const want = words(said);
  if (!want) {
    const d = kept.find((k) => k.toLowerCase() === DEFAULT_SHEET.toLowerCase());
    return { name: d ?? DEFAULT_SHEET, isNew: !d };
  }
  const exact = kept.find((k) => words(k) === want);
  const have = (a: string, b: string) => {
    const x = new Set(a.split(' '));
    return b.split(' ').every((w) => x.has(w));
  };
  const near = kept.filter((k) => words(k) && (have(words(k), want) || have(want, words(k))));
  const hit = exact ?? (near.length === 1 ? near[0] : undefined);
  if (hit) return { name: hit, isNew: false };
  const name = want.replace(/\b\p{L}/gu, (c) => c.toUpperCase()).slice(0, 40);
  return { name, isNew: true };
}

const money = (r: Receipt) =>
  r.total === null ? 'no total' : `${r.currency ? `${r.currency} ` : ''}${r.total.toFixed(2)}`;

/** One receipt as the card shows it: "12 Mar 2026 · Tesco · milk, bread · GBP 5.40". */
export function receiptLine(r: Receipt): string {
  const d = r.date
    ? new Date(`${r.date}T12:00:00Z`).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      })
    : 'no date';
  const items = r.items.length
    ? `${r.items
        .slice(0, 3)
        .map((i) => i.replace(/\s+[\d.,]+$/, ''))
        .join(', ')}${r.items.length > 3 ? ` +${r.items.length - 3}` : ''}`
    : 'no items';
  return `${d} · ${r.merchant || 'no shop'} · ${items} · ${money(r)}`;
}

/** The confirmation card: what is read, where it goes, and what is left out. */
export function receiptCard(
  sheet: { name: string; isNew: boolean },
  add: Receipt[],
  repeats: Receipt[],
  unread: number,
): string {
  const n = add.length;
  const head = `Add ${n === 1 ? '1 row' : `${n} rows`} to ${sheet.isNew ? 'a new sheet ' : 'your sheet '}“${sheet.name}”?`;
  const rows = add.map(receiptLine).join('\n');
  const notes = [
    repeats.length
      ? `${repeats.length === 1 ? '1 receipt is' : `${repeats.length} receipts are`} already in the sheet and ${repeats.length === 1 ? 'is' : 'are'} left out.`
      : '',
    unread ? `${unread === 1 ? '1 photo' : `${unread} photos`} had no receipt I could read.` : '',
    add.some((r) => !r.date || r.total === null)
      ? 'Check the rows marked “no date” or “no total”.'
      : '',
  ].filter(Boolean);
  return [head, rows, ...notes].join('\n');
}

/** The file name a sheet is kept under (no path characters). */
export function sheetFileName(name: string): string {
  const base = name
    .replace(/[\u0000-\u001f\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);
  return `${base || DEFAULT_SHEET}.xlsx`;
}
