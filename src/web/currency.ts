/**
 * The day's exchange rates: one small public file from the European Central Bank, asked for at
 * most every few hours and only with Online on, kept on the phone so a conversion also works
 * offline (it then says which day's rates it used). The request says nothing about the user or
 * the sum: not the amount, not the currencies (net.ts).
 */
import type { ConvertCard } from '@/engine/cards';
import SidekickNative from '../../modules/sidekick-native';
import { getSettings } from '@/engine/settings';

import {
  convertCurrency,
  ECB_RATES_URL,
  missingCurrency,
  NO_RATES_OFF,
  NO_RATES_OFFLINE,
  parseEcbRates,
  type Rates,
  RATES_FRESH_MS,
} from './currency-logic';
import { type Fetch, privateFetch } from './net';

const KV = 'currency.rates.v1';
const TIMEOUT_MS = 6000;
const MAX_CHARS = 200_000;

type Saved = Rates & { fetchedAt: number };
let mem: Saved | null = null;

function saved(): Saved | null {
  if (mem) return mem;
  try {
    const raw = SidekickNative.kvGet(KV);
    const s = raw ? (JSON.parse(raw) as Saved) : null;
    return s?.date && s.perEuro ? (mem = s) : null;
  } catch {
    return null;
  }
}

/**
 * The newest rates to hand: the saved ones while fresh, else the ECB's file (Online on only),
 * else the saved ones however old. Null when there are none.
 */
export async function currencyRates(
  now = Date.now(),
  doFetch?: Fetch,
  online = () => !!getSettings().webLookup,
): Promise<Rates | null> {
  const have = saved();
  if (have && now - have.fetchedAt < RATES_FRESH_MS) return have;
  if (!online()) return have;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const res = await privateFetch(
      ECB_RATES_URL,
      { headers: { Accept: 'application/xml' }, signal: ctl.signal },
      doFetch,
    );
    if (!res.ok) return have;
    const rates = parseEcbRates((await res.text()).slice(0, MAX_CHARS));
    if (!rates) return have;
    mem = { ...rates, fetchedAt: now };
    try {
      SidekickNative.kvSet(KV, JSON.stringify(mem));
    } catch {
      // Keeping them is optional.
    }
    console.log('[currency] rates updated');
    return mem;
  } catch {
    return have;
  } finally {
    clearTimeout(timer);
  }
}

/** The converted sum in words, and as a card when the rates gave one. */
export async function currencyResult(
  amount: number,
  from: string,
  to: string,
  now = Date.now(),
  doFetch?: Fetch,
  online = () => !!getSettings().webLookup,
): Promise<{ text: string; card?: ConvertCard }> {
  const rates = await currencyRates(now, doFetch, online);
  if (!rates) return { text: online() ? NO_RATES_OFFLINE : NO_RATES_OFF };
  const r = convertCurrency(amount, from, to, rates);
  return 'text' in r ? r : { text: missingCurrency(r.missing) };
}

/** [currencyResult]'s words alone. */
export async function currencyReply(
  amount: number,
  from: string,
  to: string,
  now = Date.now(),
  doFetch?: Fetch,
  online = () => !!getSettings().webLookup,
): Promise<string> {
  return (await currencyResult(amount, from, to, now, doFetch, online)).text;
}

/** Test hook. */
export function _clearRates() {
  mem = null;
}
