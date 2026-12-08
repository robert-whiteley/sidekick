import { INTERPRET_LANGUAGES } from '@/engine/interpreter-logic';
import {
  AUTO_PACK_LIMIT,
  buildPacks,
  COUNTRY_LANGUAGES,
  deleteImpact,
  estimateOnDisk,
  type FetchEnv,
  FETCH_MARGIN,
  isAutomatic,
  localeLanguage,
  localeRegion,
  mayAutoFetch,
  MIN_BATTERY_PCT,
  observe,
  offerText,
  type PackFile,
  packOf,
  prefetchDecision,
  pruneQueue,
  QUEUE_TTL_MS,
  sameModel,
  sizeLine,
  STAY_MS,
  storageUsed,
  travelOffer,
  whereAbout,
  whyWaits,
  zoneCountry,
  ZONE_COUNTRY,
} from '@/engine/language-packs-logic';

const MB = 1e6;
/** The real sizes (src/engine/interpreter.ts, models.ts), by speech model. */
const FILES: Record<string, PackFile[]> = {
  canary: [{ name: 'canary.tar.bz2', bytes: 153_692_328, unpackedCheck: 'c/tokens.txt' }],
  'parakeet-v3': [{ name: 'v3.tar.bz2', bytes: 487_211_443, unpackedCheck: 'v3/tokens.txt' }],
  'parakeet-ja': [
    { name: 'ja/model.int8.onnx', bytes: 655_542_604 },
    { name: 'ja/tokens.txt', bytes: 28_557 },
  ],
  dolphin: [
    { name: 'd/model.int8.onnx', bytes: 249_658_954 },
    { name: 'd/tokens.txt', bytes: 504_662 },
  ],
  whisper: [
    { name: 'w/small-encoder.int8.onnx', bytes: 112_442_483 },
    { name: 'w/small-decoder.int8.onnx', bytes: 262_226_114 },
    { name: 'w/small-tokens.txt', bytes: 816_730 },
  ],
};
const packs = buildPacks((l) => FILES[l.stt]);
const mb = (n: number) => `${Math.round(n / MB)} MB`;

describe('packs', () => {
  it('one per language except English, none for text translation', () => {
    expect(packs).toHaveLength(INTERPRET_LANGUAGES.length - 1);
    expect(packOf(packs, 'en')).toBeNull();
    expect(packOf(packs, 'fr')?.bundle).toBe('canary');
  });

  it('languages of one model share it: the same files, listed for each other', () => {
    expect(sameModel(packs, 'fr').map((p) => p.code)).toEqual(['es', 'fr', 'de']);
    expect(packOf(packs, 'fr')?.sharedWith).toEqual(['Spanish', 'German']);
    expect(packOf(packs, 'ja')?.sharedWith).toEqual([]);
    expect(sameModel(packs, 'xx')).toEqual([]);
  });

  it('shows the real download sizes', () => {
    const size = (c: string) => mb(packOf(packs, c)!.bytes);
    expect(size('fr')).toBe('154 MB');
    expect(size('it')).toBe('487 MB');
    expect(size('ja')).toBe('656 MB');
    expect(size('ar')).toBe('250 MB');
    expect(size('ko')).toBe('375 MB');
  });

  it('counts a shared model once', () => {
    const all = (codes: string[]) => (p: { code: string }) => codes.includes(p.code);
    const fr = storageUsed(packs, all(['fr']), () => 207e6);
    expect(fr).toBe(207e6);
    // French, Spanish and German installed: one model.
    expect(storageUsed(packs, all(['fr', 'es', 'de']), () => 207e6)).toBe(207e6);
    // Plus Japanese: its own.
    expect(
      storageUsed(packs, all(['fr', 'es', 'ja']), (p) => (p.code === 'ja' ? 656e6 : 207e6)),
    ).toBe(863e6);
    expect(storageUsed(packs, () => false)).toBe(0);
  });

  it('estimates an unmeasured pack with its archive unpacked', () => {
    const fr = packOf(packs, 'fr')!;
    expect(estimateOnDisk(fr)).toBeGreaterThan(fr.bytes);
    const ja = packOf(packs, 'ja')!;
    expect(estimateOnDisk(ja)).toBe(ja.bytes);
    expect(storageUsed(packs, (p) => p.code === 'fr')).toBe(estimateOnDisk(fr));
  });

  it('names what a delete takes with it, the language asked about first', () => {
    expect(deleteImpact(packs, 'fr')).toEqual(['French', 'Spanish', 'German']);
    expect(deleteImpact(packs, 'ja')).toEqual(['Japanese']);
    expect(deleteImpact(packs, 'en')).toEqual([]);
  });

  it('says the size and who shares it', () => {
    expect(sizeLine(packOf(packs, 'ja')!, mb)).toBe('656 MB');
    expect(sizeLine(packOf(packs, 'fr')!, mb)).toBe('154 MB, shared with Spanish, German');
    expect(sizeLine(packOf(packs, 'it')!, mb)).toMatch(/^487 MB, shared with .+ and \d+ more$/);
  });

  it('only offers languages the app has', () => {
    const codes = new Set(INTERPRET_LANGUAGES.map((l) => l.code));
    for (const langs of Object.values(COUNTRY_LANGUAGES))
      for (const c of langs) expect(codes.has(c)).toBe(true);
    for (const c of Object.values(ZONE_COUNTRY)) expect(COUNTRY_LANGUAGES[c]).toBeTruthy();
  });
});

describe('where the phone is', () => {
  it('reads the region and language of a phone locale', () => {
    expect(localeRegion('en-GB')).toBe('GB');
    expect(localeRegion('fr_CA')).toBe('CA');
    expect(localeRegion('zh-Hans-CN')).toBe('CN');
    expect(localeRegion('en')).toBeNull();
    expect(localeRegion(null)).toBeNull();
    expect(localeLanguage('nb-NO')).toBe('no');
    expect(localeLanguage('es_MX')).toBe('es');
  });

  it('knows the time zones of the countries it can suggest for, and guesses no others', () => {
    expect(zoneCountry('Europe/Paris')).toBe('FR');
    expect(zoneCountry('America/Argentina/Cordoba')).toBe('AR');
    expect(zoneCountry('Europe/London')).toBeNull();
    expect(zoneCountry('')).toBeNull();
    expect(zoneCountry(undefined)).toBeNull();
  });

  it('prefers the mobile network, falls back to the time zone; home is the region setting', () => {
    const base = { network: null, zone: null, locale: 'en-GB', sim: 'GB' };
    expect(whereAbout({ ...base, network: 'FR' })).toEqual({
      here: 'FR',
      home: 'GB',
      by: 'network',
    });
    expect(whereAbout({ ...base, zone: 'Europe/Paris' })).toEqual({
      here: 'FR',
      home: 'GB',
      by: 'zone',
    });
    expect(whereAbout({ ...base, network: 'FR', zone: 'Asia/Tokyo' }).here).toBe('FR');
    expect(whereAbout({ ...base, zone: 'Europe/London' })).toEqual({
      here: null,
      home: 'GB',
      by: null,
    });
    // A SIM bought abroad says France in France; the region setting is what stays.
    expect(whereAbout({ network: 'FR', zone: null, locale: 'en-GB', sim: 'FR' }).home).toBe('GB');
    // No region setting: the SIM.
    expect(whereAbout({ network: 'FR', zone: null, locale: 'en', sim: 'GB' }).home).toBe('GB');
  });
});

describe('suggesting the local language', () => {
  const t0 = 1_000_000;
  const there = { country: 'FR', since: t0, last: t0 + STAY_MS };
  const ask = (o: Partial<Parameters<typeof travelOffer>[0]> = {}) =>
    travelOffer({
      sighting: there,
      home: 'GB',
      own: ['en'],
      installed: () => false,
      offered: [],
      now: t0 + STAY_MS,
      ...o,
    });

  it('suggests French in France for a phone from the UK', () => {
    expect(ask()).toMatchObject({ country: 'FR', code: 'fr' });
  });

  it('waits until the phone has been there a while (a border or an airport hop is not a trip)', () => {
    expect(ask({ now: t0 + STAY_MS - 1 })).toBeNull();
  });

  it('says nothing at home, or with no home or no sighting', () => {
    expect(ask({ home: 'FR' })).toBeNull();
    expect(ask({ home: null })).toBeNull();
    expect(ask({ sighting: null })).toBeNull();
  });

  it('says nothing where the language is English or not offered', () => {
    expect(ask({ sighting: { country: 'US', since: t0, last: t0 } })).toBeNull();
    expect(ask({ sighting: { country: 'XX', since: t0, last: t0 } })).toBeNull();
  });

  it('leaves out a language the owner already uses, one that is there and one already offered', () => {
    expect(ask({ own: ['en', 'fr'] })).toBeNull();
    expect(ask({ installed: (c) => c === 'fr' })).toBeNull();
    expect(ask({ offered: ['fr'] })).toBeNull();
  });

  it('takes the next language of a country with several', () => {
    const ch = { country: 'CH', since: t0, last: t0 };
    expect(ask({ sighting: ch })?.code).toBe('de');
    expect(ask({ sighting: ch, own: ['en', 'de'] })?.code).toBe('fr');
    expect(ask({ sighting: ch, installed: (c) => c === 'de', offered: ['fr'] })?.code).toBe('it');
  });

  it('tracks one run of sightings of a country', () => {
    const a = observe(null, 'FR', 100)!;
    expect(a).toEqual({ country: 'FR', since: 100, last: 100 });
    expect(observe(a, 'FR', 5_000)).toEqual({ country: 'FR', since: 100, last: 5_000 });
    // Another country starts again.
    expect(observe(a, 'BE', 5_000)).toEqual({ country: 'BE', since: 5_000, last: 5_000 });
    // No reading (flight mode): the run stays for a while, then ends.
    expect(observe(a, null, 5_000)).toBe(a);
    expect(observe(a, null, 100 + 7 * 3_600_000)).toBeNull();
    // Seen again after a long gap: a new run.
    expect(observe(a, 'FR', 100 + 7 * 3_600_000)?.since).toBe(100 + 7 * 3_600_000);
  });

  it('words the card', () => {
    const o = ask()!;
    expect(offerText(o, 154e6, 'ask', mb)).toBe(
      "You're in France. Get French for offline interpreting? 154 MB, on Wi-Fi.",
    );
    expect(offerText(o, 154e6, 'auto', mb)).toMatch(/^You're in France\. Sidekick will get French/);
  });
});

describe('when the background may fetch', () => {
  const ok: FetchEnv = {
    online: true,
    unmetered: true,
    charging: true,
    batteryPct: 30,
    powerSaver: false,
    freeBytes: 20e9,
    reserveBytes: 2e9,
  };
  const need = 400e6;

  it('goes on unmetered Wi-Fi while charging with room', () => {
    expect(prefetchDecision(ok, need)).toEqual({ go: true });
  });

  it('never on mobile data or a metered hotspot, by itself', () => {
    expect(prefetchDecision({ ...ok, unmetered: false }, need)).toEqual({
      go: false,
      why: 'metered',
    });
  });

  it('not offline', () => {
    expect(prefetchDecision({ ...ok, online: false }, need)).toEqual({ go: false, why: 'offline' });
  });

  it('off the charger it needs half a battery', () => {
    const off = { ...ok, charging: false };
    expect(prefetchDecision({ ...off, batteryPct: MIN_BATTERY_PCT - 1 }, need)).toEqual({
      go: false,
      why: 'battery',
    });
    expect(prefetchDecision({ ...off, batteryPct: MIN_BATTERY_PCT }, need)).toEqual({ go: true });
    expect(prefetchDecision({ ...off, batteryPct: null }, need)).toEqual({
      go: false,
      why: 'battery',
    });
  });

  it('not with battery saver on', () => {
    expect(prefetchDecision({ ...ok, powerSaver: true }, need)).toEqual({
      go: false,
      why: 'power-saver',
    });
  });

  it('skips a fetch that would take the phone under its reserve plus a safe margin', () => {
    const edge = need + ok.reserveBytes + FETCH_MARGIN;
    expect(prefetchDecision({ ...ok, freeBytes: edge }, need)).toEqual({ go: true });
    expect(prefetchDecision({ ...ok, freeBytes: edge - 1 }, need)).toEqual({
      go: false,
      why: 'storage',
    });
  });

  it('a pack the owner asked for skips the battery and the margin, never the reserve or Wi-Fi', () => {
    const tight = {
      ...ok,
      charging: false,
      batteryPct: 10,
      powerSaver: true,
      freeBytes: need + 2.1e9,
    };
    expect(prefetchDecision(tight, need, { asked: true })).toEqual({ go: true });
    expect(prefetchDecision({ ...tight, freeBytes: need + 1.9e9 }, need, { asked: true })).toEqual({
      go: false,
      why: 'storage',
    });
    expect(prefetchDecision({ ...tight, unmetered: false }, need, { asked: true })).toEqual({
      go: false,
      why: 'metered',
    });
    // Mobile data only when they tapped for it.
    expect(
      prefetchDecision({ ...tight, unmetered: false }, need, { asked: true, mobileOk: true }),
    ).toEqual({
      go: true,
    });
  });

  it('has plain words for every wait', () => {
    for (const why of ['offline', 'metered', 'battery', 'power-saver', 'storage', 'limit'] as const)
      expect(whyWaits(why)).toMatch(/\w/);
  });

  it('keeps one entry per language and drops old ones', () => {
    const now = 10 * QUEUE_TTL_MS;
    const q = pruneQueue(
      [
        { code: 'fr', at: now, by: 'travel' as const },
        { code: 'fr', at: now - 1, by: 'user' as const },
        { code: 'de', at: now - QUEUE_TTL_MS - 1, by: 'user' as const },
        { code: 'ja', at: now - 5, by: 'chat' as const },
      ],
      now,
    );
    expect(q.map((x) => x.code)).toEqual(['fr', 'ja']);
  });

  it('only travel fetches are automatic, and only a couple', () => {
    expect(isAutomatic({ code: 'fr', at: 0, by: 'travel' })).toBe(true);
    expect(isAutomatic({ code: 'fr', at: 0, by: 'user' })).toBe(false);
    expect(isAutomatic({ code: 'fr', at: 0, by: 'chat' })).toBe(false);
    expect(mayAutoFetch([])).toBe(true);
    expect(mayAutoFetch(Array(AUTO_PACK_LIMIT).fill('x'))).toBe(false);
  });
});
