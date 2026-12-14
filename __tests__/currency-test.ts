/** Money conversions: the ECB's file read by code, the sum by code, the rates' day stated. */
import {
  convertCurrency,
  currencyCode,
  ECB_RATES_URL,
  isMoneyConversion,
  missingCurrency,
  NO_RATES_OFF,
  NO_RATES_OFFLINE,
  parseEcbRates,
  RATES_FRESH_MS,
} from '@/web/currency-logic';

const mockKv = new Map<string, string>();
jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: {
    kvGet: (k: string) => mockKv.get(k) ?? null,
    kvSet: (k: string, v: string | null) => (v === null ? mockKv.delete(k) : mockKv.set(k, v)),
  },
}));
jest.mock('@/engine/settings', () => ({ getSettings: () => ({ webLookup: true }) }));

// eslint-disable-next-line import/first
import { _clearRates, currencyRates, currencyReply } from '@/web/currency';

const XML = `<?xml version="1.0" encoding="UTF-8"?>
<gesmes:Envelope xmlns:gesmes="http://www.gesmes.org/xml/2002-08-01" xmlns="http://www.ecb.int/vocabulary/2002-08-01/eurofxref">
<gesmes:subject>Reference rates</gesmes:subject>
<Cube><Cube time='2026-12-04'>
<Cube currency='USD' rate='1.2500'/><Cube currency='JPY' rate='160.00'/>
<Cube currency='GBP' rate='0.8000'/><Cube currency='CHF' rate='0.9500'/>
</Cube></Cube></gesmes:Envelope>`;
const rates = parseEcbRates(XML)!;
const T0 = Date.UTC(2026, 11, 5, 9);

function server(body = XML, ok = true) {
  const calls: { url: string; init: RequestInit }[] = [];
  const doFetch = async (url: string, init?: RequestInit) => {
    calls.push({ url, init: init! });
    return { ok, status: ok ? 200 : 500, text: async () => body } as unknown as Response;
  };
  return { calls, doFetch };
}

beforeEach(() => {
  mockKv.clear();
  _clearRates();
});

describe('the ECB file', () => {
  it('gives the day and each rate, the euro as 1', () => {
    expect(rates.date).toBe('2026-12-04');
    expect(rates.perEuro).toEqual({ EUR: 1, USD: 1.25, JPY: 160, GBP: 0.8, CHF: 0.95 });
  });
  it('is nothing when it is another page', () => {
    expect(parseEcbRates('<html>Service unavailable</html>')).toBeNull();
    expect(parseEcbRates("<Cube time='2026-12-04'></Cube>")).toBeNull();
  });
});

describe('which currency a unit names', () => {
  it('knows codes, signs and names', () => {
    expect(currencyCode('usd')).toBe('USD');
    expect(currencyCode('$')).toBe('USD');
    expect(currencyCode('US dollars')).toBe('USD');
    expect(currencyCode('euros')).toBe('EUR');
    expect(currencyCode('£')).toBe('GBP');
    expect(currencyCode('pounds')).toBe('GBP');
    expect(currencyCode('Swiss francs')).toBe('CHF');
    expect(currencyCode('yen')).toBe('JPY');
    expect(currencyCode('AED')).toBe('AED');
  });
  it('is none for other units', () => {
    for (const u of ['km', 'cups', 'grams', 'miles', 'kg', 'ton', ''])
      expect(currencyCode(u)).toBeNull();
  });
});

describe('a request that is a money conversion', () => {
  it('names an amount and two currencies, in either order', () => {
    expect(isMoneyConversion('How many dollars is 90 euros right now?')).toBe(true);
    expect(isMoneyConversion('80 pounds in yen')).toBe(true);
    expect(isMoneyConversion('what is 1,200 \u20ac in $ today')).toBe(true);
  });
  it('not one currency, no amount, or other words that are names', () => {
    expect(isMoneyConversion('What is the euro rate?')).toBe(false);
    expect(isMoneyConversion('Who won the 2014 final?')).toBe(false);
    expect(isMoneyConversion('How many dollars is that?')).toBe(false);
    expect(isMoneyConversion('Is 5 pounds of flour too much?')).toBe(false);
  });
});

describe('the sum', () => {
  it('goes through the euro and states the day', () => {
    expect(convertCurrency(100, 'USD', 'EUR', rates)).toEqual({
      text: "100 US dollars is about 80 euros, at the European Central Bank's reference rate of 4 December 2026.",
      card: {
        type: 'convert',
        from: { value: '100', unit: 'US dollars' },
        to: { value: '80', unit: 'euros' },
        note: 'European Central Bank rate of 4 December 2026',
      },
    });
    expect(convertCurrency(50, 'GBP', 'USD', rates)).toMatchObject({
      text: expect.stringContaining('50 British pounds is about 78.13 US dollars'),
    });
    expect(convertCurrency(1, 'EUR', 'JPY', rates)).toMatchObject({
      text: expect.stringContaining('1 euro is about 160 Japanese yen'),
    });
    expect(convertCurrency(1234.5, 'EUR', 'USD', rates)).toMatchObject({
      text: expect.stringContaining('1,234.50 euros is about 1,543.13 US dollars'),
    });
  });
  it('names a currency the list does not hold', () => {
    expect(convertCurrency(5, 'AED', 'EUR', rates)).toEqual({ missing: 'AED' });
  });
});

describe('getting and keeping the rates', () => {
  it('asks the ECB only, with nothing about the sum, and keeps the answer', async () => {
    const s = server();
    expect(await currencyReply(100, 'USD', 'EUR', T0, s.doFetch)).toContain('80 euros');
    expect(s.calls).toHaveLength(1);
    expect(s.calls[0].url).toBe(ECB_RATES_URL);
    expect(s.calls[0].init.credentials).toBe('omit');
    expect(s.calls[0].init.body).toBeUndefined();
    // A second sum soon after uses the kept rates: no request.
    expect(await currencyReply(3, 'GBP', 'CHF', T0 + 60_000, s.doFetch)).toContain('Swiss francs');
    expect(s.calls).toHaveLength(1);
  });

  it('asks again once the kept rates are old', async () => {
    const s = server();
    await currencyRates(T0, s.doFetch);
    await currencyRates(T0 + RATES_FRESH_MS + 1, s.doFetch);
    expect(s.calls).toHaveLength(2);
  });

  it('offline with kept rates: uses them and says which day they are from', async () => {
    const s = server();
    await currencyRates(T0, s.doFetch);
    _clearRates(); // the app was restarted: only what was saved remains
    const down = async () => {
      throw new Error('Network request failed');
    };
    const week = 7 * 24 * 60 * 60 * 1000;
    expect(await currencyReply(10, 'EUR', 'USD', T0 + week, down)).toContain(
      "12.50 US dollars, at the European Central Bank's reference rate of 4 December 2026",
    );
    // Online off: the same, without a request.
    expect(await currencyReply(10, 'EUR', 'USD', T0 + week, s.doFetch, () => false)).toContain(
      '4 December 2026',
    );
    expect(s.calls).toHaveLength(1);
  });

  it('no rates and no internet: says so', async () => {
    const down = async () => {
      throw new Error('Network request failed');
    };
    expect(await currencyReply(10, 'EUR', 'USD', T0, down)).toBe(NO_RATES_OFFLINE);
    const s = server('<html>busy</html>');
    expect(await currencyReply(10, 'EUR', 'USD', T0, s.doFetch)).toBe(NO_RATES_OFFLINE);
  });

  it('no rates and Online off: says how to get them, and asks nothing', async () => {
    const s = server();
    expect(await currencyReply(10, 'EUR', 'USD', T0, s.doFetch, () => false)).toBe(NO_RATES_OFF);
    expect(s.calls).toHaveLength(0);
  });

  it('a currency the ECB does not list', async () => {
    const s = server();
    expect(await currencyReply(10, 'AED', 'USD', T0, s.doFetch)).toBe(missingCurrency('AED'));
  });
});
