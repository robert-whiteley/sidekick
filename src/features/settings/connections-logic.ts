import { tx } from '@/i18n';
import type { DeviceProfile } from '@/engine/device-profile';
import { IPHONE } from '@/engine/platform-text';
import type { Integration } from '@/integrations/registry';

/**
 * The integration as this build can offer it. Without the call log permission ([noCallLog]), Phone
 * calls has no "who called" switch and asks for no assistant role: neither would help.
 */
export function shownIntegration(i: Integration, noCallLog: boolean): Integration {
  if (i.id !== 'calls' || !noCallLog) return i;
  return {
    ...i,
    switches: i.switches.filter((s) => s.id !== 'log'),
    access: i.access?.filter((a) => a !== 'assistant'),
  };
}

/**
 * Whether an integration can run on this phone, and why not. `only` lists the switches that
 * work here when just some do (Phone info on iPhone: battery, storage and steps).
 * [googleReady]: Google sign-in can run on this phone (google.ts googleAvailable), which makes the
 * Google connections available on iPhone too.
 */
export function integrationAvailability(
  i: Pick<Integration, 'androidOnly'> & Partial<Pick<Integration, 'switches' | 'google'>>,
  p: Pick<DeviceProfile, 'platform'>,
  googleReady = false,
): { available: boolean; why?: string; only?: string[] } {
  if (i.google && p.platform === 'ios' && googleReady) return { available: true };
  const some = (i.switches ?? []).filter((s) => s.iphone).map((s) => s.id);
  if (i.androidOnly && p.platform === 'ios' && some.length) {
    return { available: true, only: some };
  }
  if (i.androidOnly && p.platform !== 'android') {
    return {
      available: false,
      why:
        p.platform !== 'ios'
          ? tx('Android only')
          : i.google
            ? IPHONE.googleNotSetUp
            : tx('Not possible on iPhone: Apple doesn’t allow it'),
    };
  }
  return { available: true };
}
