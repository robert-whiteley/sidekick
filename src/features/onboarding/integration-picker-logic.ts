/**
 * The first-run picker: which of the phone's apps and functions Sidekick may use, chosen by the
 * user. Only the core, most useful ones are offered; everything else asks the first time a
 * request needs it (access.ts needAccess, a card that says why). Nothing is asked of the phone
 * until the user ticks it and taps Allow, and each tick is asked on its own.
 *
 * Pure (what is offered, per platform, and what each answer means); the screen is
 * IntegrationPicker.tsx. Tested in __tests__/integration-picker-test.ts.
 */
import type { AccessId } from '@/integrations/registry';

export type PickItem = {
  id: string;
  name: string;
  /** What it lets Sidekick do, in a few plain words. */
  why: string;
  /** The permission it runs on, per platform; null: none is needed there. */
  access: { android: AccessId | null; ios: AccessId | null };
  /** Said where there is no permission to ask. */
  noPermission?: string;
};

/** The core integrations (owner's list: contacts, calendar, photos, messages, email, music, location, calls). */
export const CORE_PICKS: PickItem[] = [
  {
    id: 'contacts',
    name: 'Contacts',
    why: 'find a number or email when you say a name',
    access: { android: 'contacts', ios: 'contacts' },
  },
  {
    id: 'calendar',
    name: 'Calendar',
    why: 'tell you what is coming up and add events after you confirm',
    access: { android: 'calendar', ios: 'calendar' },
  },
  {
    id: 'photos',
    name: 'Photos',
    why: 'find and show photos when you ask',
    access: { android: 'photos', ios: 'photos' },
  },
  {
    id: 'messages',
    name: 'Messages and notifications',
    why: 'read what you missed and answer messages after you confirm; show reminders',
    access: { android: 'notifications', ios: 'alerts' },
  },
  {
    id: 'email',
    name: 'Email',
    why: 'write an email in your email app, ready for you to send',
    access: { android: null, ios: null },
    noPermission: 'Nothing to allow: it opens your email app.',
  },
  {
    id: 'music',
    name: 'Music and video',
    why: 'play songs and videos in your music apps',
    access: { android: null, ios: null },
    noPermission: 'Nothing to allow: it opens your music app.',
  },
  {
    id: 'location',
    name: 'Location',
    why: 'say where you are and what is near',
    access: { android: 'location', ios: 'location' },
  },
  {
    id: 'calls',
    name: 'Phone calls',
    why: 'call someone after you confirm on a card',
    access: { android: 'phoneCalls', ios: null },
    noPermission: 'Nothing to allow: the phone starts the call after you confirm.',
  },
];

export const picksFor = (platform: 'android' | 'ios') =>
  CORE_PICKS.map((p) => ({ ...p, permission: p.access[platform] }));

export type PickOutcome = 'allowed' | 'not-allowed' | 'open-settings' | 'later' | 'none';

/**
 * What a permission request came to, for the line under the item: allowed; "later" (the user is
 * choosing in the phone's own screen); refused now (nothing else was asked); or refused for
 * good ("don't ask again": only the phone's settings can allow it).
 */
export function outcomeOf(
  result: boolean | 'later',
  stateAfter: 'allowed' | 'ask' | 'settings' | 'unavailable',
): PickOutcome {
  if (result === 'later') return stateAfter === 'allowed' ? 'allowed' : 'later';
  if (result || stateAfter === 'allowed') return 'allowed';
  return stateAfter === 'settings' ? 'open-settings' : 'not-allowed';
}

export const OUTCOME_TEXT: Record<PickOutcome, string> = {
  allowed: 'Allowed',
  'not-allowed':
    'Not allowed. You can allow it later in Settings → Connections, or when you ask for it.',
  'open-settings': 'Not allowed. The phone will not ask again: open its settings to allow it.',
  later: 'Choose in the screen that opened, then come back.',
  none: '',
};
