/**
 * What the JavaScript engine the app ships has, read from its own library (the names in
 * hermes-android's libhermesvm.so, arm64, 23 Dec 2026). A newer engine: read them again
 * (`strings libhermesvm.so | grep Intl`), then change [VERSION]; __tests__/phone-engine-test.ts
 * fails until then.
 */
module.exports = {
  VERSION: '260318099.0.5',
  INTL: ['Collator', 'DateTimeFormat', 'NumberFormat', 'getCanonicalLocales'],
};
