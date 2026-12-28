/* global jest */
/**
 * The tests and benches run on Node, whose Intl has more than Hermes, the engine on the phone: what
 * only Node has was read well in every test and by nobody on a phone (emulator, 23 Dec 2026: a
 * reminder for "morgen" set for today). Here Node is made to answer as the phone's engine does, and
 * the words the phone's own locale data has are given where the native module gives them
 * (src/memory/phone-words.ts, LocaleWords.kt). What the engine has is listed in
 * jest/phone-engine-features.js, which a test holds the app's code to.
 *
 * `global.NO_PHONE_WORDS = true` before a module is loaded, or NO_PHONE_WORDS=1 in the environment:
 * a phone that has no words for the language.
 */
const { INTL } = require('./phone-engine-features');

const real = globalThis.__realIntl ?? {
  DateTimeFormat: Intl.DateTimeFormat,
  NumberFormat: Intl.NumberFormat,
  RelativeTimeFormat: Intl.RelativeTimeFormat,
  supportedValuesOf: Intl.supportedValuesOf,
  DisplayNames: Intl.DisplayNames,
};

if (!globalThis.__realIntl) {
  globalThis.__realIntl = real;
  for (const k of Object.getOwnPropertyNames(Intl)) if (!INTL.includes(k)) delete Intl[k];

  // No words for the parts of the day: the option is not read.
  const dates = (options) => {
    if (!options || !('dayPeriod' in options)) return options;
    const { dayPeriod: _, ...rest } = options;
    return rest;
  };
  Intl.DateTimeFormat = new Proxy(real.DateTimeFormat, {
    construct: (T, [l, o], N) => Reflect.construct(T, [l, dates(o)], N),
    apply: (T, _, [l, o]) => T(l, dates(o)),
  });
  // Android marks a unit's name as plain text, and the iPhone's engine has no parts at all (its
  // code is an unreachable stub, which may end the app): nothing may call this.
  const parts = real.NumberFormat.prototype.formatToParts;
  real.NumberFormat.prototype.formatToParts = () => {
    throw new Error('NumberFormat.formatToParts is not on the iPhone');
  };
  real.unitWord = (locale, unit, n) =>
    parts
      .call(new real.NumberFormat(locale, { style: 'unit', unit, unitDisplay: 'long' }), n)
      .filter((p) => p.type === 'unit')
      .map((p) => p.value)
      .join('');
}

jest.mock('../src/memory/phone-words', () => {
  const real = globalThis.__realIntl;
  const none = () => !!globalThis.NO_PHONE_WORDS || !!process.env.NO_PHONE_WORDS;
  return {
    __esModule: true,
    localeWords: (locale) => {
      if (none())
        return {
          days: [],
          past: { day: [], week: [], month: [], year: [] },
          nextWeek: '',
          periods: [],
          units: { hour: [], minute: [], day: [], week: [] },
        };
      const relative = new real.RelativeTimeFormat(locale, { numeric: 'auto' });
      const said = (unit, ...ns) => ns.map((n) => relative.format(n, unit));
      const period = new real.DateTimeFormat(locale, {
        hour: 'numeric',
        hour12: true,
        dayPeriod: 'long',
        timeZone: 'UTC',
      });
      const unit = (u) => [1, 2, 5].map((n) => real.unitWord(locale, u, n));
      return {
        days: said('day', 0, 1, 2),
        past: {
          day: said('day', -1, -2),
          week: said('week', 0, -1),
          month: said('month', 0, -1),
          year: said('year', 0, -1),
        },
        nextWeek: said('week', 1)[0],
        periods: Array.from(
          { length: 24 },
          (_, h) =>
            period
              .formatToParts(new Date(Date.UTC(2026, 0, 4, h)))
              .find((p) => p.type === 'dayPeriod')?.value ?? '',
        ),
        units: { hour: unit('hour'), minute: unit('minute'), day: unit('day'), week: unit('week') },
      };
    },
    measureWords: (locale) =>
      none()
        ? []
        : real
            .supportedValuesOf('unit')
            .flatMap((u) => [1, 5].map((n) => real.unitWord(locale, u, n))),
    currencyCodes: () => (none() ? [] : real.supportedValuesOf('currency')),
    countryNames: (locale) => {
      if (none()) return {};
      const named = ['long', 'short'].map(
        (style) => new real.DisplayNames([locale], { type: 'region', style, fallback: 'none' }),
      );
      const letters = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
      return Object.fromEntries(
        letters
          .flatMap((a) => letters.map((b) => a + b))
          .map((code) => [code, named.map((n) => n.of(code)).filter(Boolean)])
          .filter(([, names]) => names.length),
      );
    },
  };
});
