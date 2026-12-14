/**
 * "Read the screen text": the disclosure flow, consent, status, excluded apps, and what a memory
 * may keep. Pure rules (screen-service-logic.ts); the prominent disclosure's Play requirements are
 * asserted here so a change that breaks one fails the build.
 */
import {
  addExclusion,
  ALWAYS_EXCLUDED,
  cleanExclusion,
  DEFAULT_EXCLUDED,
  type DisclosureEvent,
  DISCLOSURE_VERSION,
  disclosureStep,
  hasConsent,
  isExcluded,
  isSecretLine,
  luhn,
  matchesPackage,
  mayRead,
  pausedUntil,
  removeExclusion,
  screenForMemory,
  serviceStatus,
} from '@/engine/screen-service-logic';

describe('the prominent disclosure flow', () => {
  const NOT_CONSENT: DisclosureEvent[] = ['not_now', 'back', 'home', 'dismiss', 'timeout'];

  it('opens straight onto the disclosure, alone on its screen', () => {
    expect(disclosureStep('closed', 'open', false)).toEqual({
      step: 'disclosure',
      consented: false,
    });
  });

  it('consent is only the Agree tap', () => {
    expect(disclosureStep('disclosure', 'agree')).toEqual({ step: 'guide', consented: true });
  });

  it.each(NOT_CONSENT)('%s on the disclosure is not consent and closes it', (ev) => {
    expect(disclosureStep('disclosure', ev)).toEqual({ step: 'closed', consented: false });
  });

  it('back, home, tapping away or a timeout can never produce consent from any step', () => {
    for (const step of ['closed', 'intro', 'disclosure', 'guide'] as const)
      for (const ev of NOT_CONSENT) expect(disclosureStep(step, ev).consented).toBe(false);
  });

  it('continue on the disclosure is not consent either (only Agree is)', () => {
    expect(disclosureStep('disclosure', 'continue').consented).toBe(false);
  });

  it('declining leaves it to be shown again the next time', () => {
    const a = disclosureStep('closed', 'open', false);
    const b = disclosureStep(a.step, 'not_now');
    expect(b).toEqual({ step: 'closed', consented: false });
    expect(disclosureStep(b.step, 'open', false).step).toBe('disclosure');
  });

  it('the guide after the yes only closes', () => {
    expect(disclosureStep('guide', 'continue')).toEqual({ step: 'closed', consented: false });
  });
});

describe('consent and status', () => {
  it('counts only for the current disclosure text', () => {
    expect(hasConsent({ at: 5, version: DISCLOSURE_VERSION })).toBe(true);
    expect(hasConsent({ at: 5, version: DISCLOSURE_VERSION - 1 })).toBe(false);
    expect(hasConsent(null)).toBe(false);
    expect(hasConsent(undefined)).toBe(false);
  });

  const base = { built: true, consented: true, enabledInAndroid: true, pausedUntil: 0, now: 1000 };
  it('walks from not built to reading', () => {
    expect(serviceStatus({ ...base, built: false })).toBe('unavailable');
    expect(serviceStatus({ ...base, consented: false })).toBe('off');
    expect(serviceStatus({ ...base, enabledInAndroid: false })).toBe('waiting');
    expect(serviceStatus({ ...base, enabledInAndroid: false, blocked: true })).toBe('blocked');
    expect(serviceStatus({ ...base, pausedUntil: 2000 })).toBe('paused');
    expect(serviceStatus(base)).toBe('on');
  });

  it('reads only while on, never when off, waiting, paused or blocked', () => {
    expect(mayRead('on')).toBe(true);
    for (const s of ['unavailable', 'off', 'waiting', 'paused', 'blocked'] as const)
      expect(mayRead(s)).toBe(false);
  });

  it('a pause ends by itself, and 0 minutes resumes', () => {
    expect(pausedUntil(1000, 15)).toBe(1000 + 15 * 60_000);
    expect(pausedUntil(1000, 0)).toBe(0);
    expect(
      serviceStatus({ ...base, pausedUntil: pausedUntil(1000, 15), now: 1000 + 16 * 60_000 }),
    ).toBe('on');
  });
});

describe('excluded apps', () => {
  it('starts non-empty with password managers, banks and health', () => {
    expect(DEFAULT_EXCLUDED.length).toBeGreaterThan(15);
    expect(isExcluded('com.x8bit.bitwarden', DEFAULT_EXCLUDED)).toBe(true);
    expect(isExcluded('com.google.android.apps.authenticator2', DEFAULT_EXCLUDED)).toBe(true);
    expect(isExcluded('com.monzo.android', DEFAULT_EXCLUDED)).toBe(true);
    expect(isExcluded('uk.nhs.nhsapp', DEFAULT_EXCLUDED)).toBe(true);
    expect(isExcluded('com.example.news', DEFAULT_EXCLUDED)).toBe(false);
  });

  it('Sidekick itself, the lock screen and system security are never read, whatever the list says', () => {
    for (const p of ALWAYS_EXCLUDED) expect(isExcluded(p, [])).toBe(true);
    expect(isExcluded('', [])).toBe(true);
  });

  it('the list is editable: add, remove, clean names, once each', () => {
    let list: string[] = [];
    list = addExclusion(list, ' com.Example.App ');
    list = addExclusion(list, 'com.example.app');
    list = addExclusion(list, 'not a package');
    list = addExclusion(list, 'org.shop*');
    expect(list).toEqual(['com.example.app', 'org.shop*']);
    expect(isExcluded('org.shop.mobile', list)).toBe(true);
    list = removeExclusion(list, 'org.shop*');
    expect(isExcluded('org.shop.mobile', list)).toBe(false);
    expect(cleanExclusion('Com.Foo')).toBe('com.foo');
    expect(cleanExclusion('com foo')).toBeNull();
    expect(cleanExclusion('')).toBeNull();
  });

  it('matches exactly, or by star prefix', () => {
    expect(matchesPackage('com.dashlane', 'com.dashlane')).toBe(true);
    expect(matchesPackage('com.dashlane.x', 'com.dashlane')).toBe(false);
    expect(matchesPackage('com.dashlane.x', 'com.dashlane*')).toBe(true);
  });

  it('the user can remove a default', () => {
    const without = removeExclusion([...DEFAULT_EXCLUDED], 'com.monzo*');
    expect(isExcluded('com.monzo.android', without)).toBe(false);
  });
});

describe('what a memory may keep', () => {
  it('drops codes, card numbers and bank accounts, keeps the rest', () => {
    expect(isSecretLine('Your verification code is 482913')).toBe(true);
    expect(isSecretLine('4111 1111 1111 1111')).toBe(true);
    expect(isSecretLine('4111 1111 1111 1112')).toBe(false);
    expect(isSecretLine('GB82 WEST 1234 5698 7654 32')).toBe(true);
    expect(isSecretLine('Meet me at 5 at the station')).toBe(false);
    expect(isSecretLine('Order number 20481 shipped')).toBe(false);
    expect(luhn('4539 1488 0343 6467')).toBe(true);
  });

  it('screenForMemory tidies, de-duplicates, and caps', () => {
    const t = screenForMemory('Hello\n\nHello\n  World  \nYour code: 123456\nBye');
    expect(t).toBe('Hello\nWorld\nBye');
    expect(screenForMemory('x'.repeat(50) + '\n' + 'y'.repeat(50), 60)).toBe('x'.repeat(50));
  });
});
