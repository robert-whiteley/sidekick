/**
 * The permissions Sidekick's phone integrations run on, in one place: whether each is allowed,
 * how to ask for it, and the card that asks in the chat the first time a request needs it
 * (continue-request.ts: on Allow the system prompt is shown and the request carries on by itself).
 * Nothing is asked at start-up. Names and descriptions come from the settings registry
 * (calendar_access, contacts_access, notification_access), so the assistant can explain them.
 */
import { Linking, PermissionsAndroid, Platform } from 'react-native';

import { integrationsNative } from '@/integrations/native';
import type { AccessId } from '@/integrations/registry';
import type { PlannedAction } from '@/integrations/types';
import { continueAfter } from './continue-request';
import { whileAsking } from './permission-guard';
import { settingById } from './settings-registry';

export type { AccessId };

/** allowed; ask: the system prompt can be shown; settings: only the phone's settings can allow it. */
export type AccessState = 'allowed' | 'ask' | 'settings' | 'unavailable';

// Loaded on use (each reaches a native module), with require so logic tests can stand in for them.
/* eslint-disable @typescript-eslint/no-require-imports */
const calendarApi = () => require('expo-calendar') as typeof import('expo-calendar');
const contactsApi = () => require('expo-contacts') as typeof import('expo-contacts');
const sources = () => require('@/memory/sources') as typeof import('@/memory/sources');
const settings = () => require('./settings') as typeof import('./settings');
const activity = () => require('./activity') as typeof import('./activity');
const sidekickNative = () =>
  require('../../modules/sidekick-native').default as { openAssistantSettings(): boolean };
/* eslint-enable @typescript-eslint/no-require-imports */

type Permission = { status: string; canAskAgain?: boolean };
const stateOf = (p: Permission): AccessState =>
  p.status === 'granted' ? 'allowed' : p.canAskAgain === false ? 'settings' : 'ask';

type Access = {
  /** Its entry in the settings registry (name, description, what it means). */
  setting: string;
  state: () => Promise<AccessState>;
  /** Shows the system prompt (or opens the phone's settings: 'later'). */
  request: () => Promise<boolean | 'later'>;
  /** Said on the card instead of the registry's line. */
  why?: string;
};

/** An Android special access the user switches on in the phone's settings. */
function special(
  setting: string,
  allowed: (n: NonNullable<ReturnType<typeof integrationsNative>>) => boolean | undefined,
  open: (n: NonNullable<ReturnType<typeof integrationsNative>>) => unknown,
  why?: string,
): Access {
  const native = () => (Platform.OS === 'android' ? integrationsNative() : null);
  return {
    setting,
    why,
    state: async () => {
      const n = native();
      const ok = n ? allowed(n) : undefined;
      return ok === undefined ? 'unavailable' : ok ? 'allowed' : 'settings';
    },
    request: async () => {
      const n = native();
      if (n) open(n);
      return 'later';
    },
  };
}

const openAppSettings = async (): Promise<'later'> => {
  await Linking.openSettings().catch(() => {});
  return 'later';
};

const LOCATION_PERMISSIONS = [
  'android.permission.ACCESS_COARSE_LOCATION',
  'android.permission.ACCESS_FINE_LOCATION',
] as const;

const CONTACT_PERMISSIONS = [
  'android.permission.READ_CONTACTS',
  'android.permission.WRITE_CONTACTS',
] as const;
/** Android said "don't ask again": only the phone's settings can allow it now. */
let contactsRefused = false;

/** Android said "don't ask again" for these this session (the phone's settings are the way now). */
const neverAsk = new Set<string>();

/** An Android runtime permission asked on its own: "never ask again" sends to the phone's settings. */
function androidPermission(setting: string, perms: readonly string[], why?: string): Access {
  const list =
    perms as readonly (typeof PermissionsAndroid.PERMISSIONS)[keyof typeof PermissionsAndroid.PERMISSIONS][];
  return {
    setting,
    why,
    state: async () => {
      if (Platform.OS !== 'android') return 'unavailable';
      const ok = await Promise.all(list.map((p) => PermissionsAndroid.check(p)));
      // Any one of the group is enough for location; the rest need all.
      const allowed = setting === 'location_access' ? ok.some(Boolean) : ok.every(Boolean);
      return allowed ? 'allowed' : neverAsk.has(setting) ? 'settings' : 'ask';
    },
    request: async () => {
      const given = async () => {
        const ok = await Promise.all(list.map((p) => PermissionsAndroid.check(p)));
        return setting === 'location_access' ? ok.some(Boolean) : ok.every(Boolean);
      };
      if (await given()) return true;
      if (neverAsk.has(setting)) return openAppSettings();
      const r = await whileAsking(() => PermissionsAndroid.requestMultiple([...list]));
      if (list.some((p) => r[p] === 'never_ask_again')) neverAsk.add(setting);
      return setting === 'location_access'
        ? list.some((p) => r[p] === 'granted')
        : list.every((p) => r[p] === 'granted');
    },
  };
}

const PHONE_CALLS = androidPermission('phone_calls_access', ['android.permission.CALL_PHONE']);

const ACCESS: Record<AccessId, Access> = {
  // Photos: the iPhone's Photos library (all, or the ones the user picks); Android reads the
  // photo folders the user chooses in Phone search, so there the picker opens that page.
  photos: {
    setting: 'photos_access',
    state: async () => {
      if (Platform.OS === 'android') return 'ask';
      const { photoAccess } = await import('@/memory/gallery');
      return (await photoAccess()) === 'none'
        ? neverAsk.has('photos_access')
          ? 'settings'
          : 'ask'
        : 'allowed';
    },
    request: async () => {
      if (Platform.OS === 'android') {
        const { router } = await import('expo-router');
        router.push('/settings/phone-search');
        return 'later';
      }
      if (neverAsk.has('photos_access')) return openAppSettings();
      const { askPhotoAccess } = await import('@/memory/gallery');
      const ok = (await askPhotoAccess()) !== 'none';
      // The iPhone asks once; after a "Don't Allow" only its settings can change it.
      if (!ok) neverAsk.add('photos_access');
      return ok;
    },
  },
  location: {
    setting: 'location_access',
    state: async () => {
      if (Platform.OS === 'android')
        return androidPermission('location_access', LOCATION_PERMISSIONS).state();
      const { hasLocationPermission } = await import('./location-track');
      return hasLocationPermission()
        ? 'allowed'
        : neverAsk.has('location_access')
          ? 'settings'
          : 'ask';
    },
    request: async () => {
      if (Platform.OS === 'android')
        return androidPermission('location_access', LOCATION_PERMISSIONS).request();
      if (neverAsk.has('location_access')) return openAppSettings();
      const { askLocationPermission } = await import('./places');
      const ok = await askLocationPermission();
      if (!ok) neverAsk.add('location_access');
      return ok;
    },
  },
  // Phone calls started by Sidekick itself (Android; the iPhone's dialler asks for nothing).
  phoneCalls: {
    setting: 'phone_calls_access',
    state: async () => (Platform.OS === 'android' ? PHONE_CALLS.state() : 'unavailable'),
    request: async () => (Platform.OS === 'android' ? PHONE_CALLS.request() : false),
  },
  // Notifications Sidekick shows (reminders, answers that were waiting).
  alerts: {
    setting: 'alerts_access',
    state: async () => {
      const N = await import('expo-notifications');
      return stateOf(await N.getPermissionsAsync());
    },
    request: async () => {
      const N = await import('expo-notifications');
      const now = await N.getPermissionsAsync();
      if (now.granted) return true;
      if (stateOf(now) === 'settings') return openAppSettings();
      return whileAsking(async () => (await N.requestPermissionsAsync()).granted);
    },
  },
  calendar: {
    setting: 'calendar_access',
    state: async () => stateOf(await calendarApi().getCalendarPermissions()),
    request: async () => {
      const Calendar = calendarApi();
      const now = await Calendar.getCalendarPermissions();
      if (now.status === 'granted') return true;
      if (stateOf(now) === 'settings') return openAppSettings();
      return whileAsking(
        async () => (await Calendar.requestCalendarPermissions()).status === 'granted',
      );
    },
  },
  contacts: {
    setting: 'contacts_access',
    state: async () => stateOf(await contactsApi().getPermissionsAsync()),
    request: async () => {
      const Contacts = contactsApi();
      const now = await Contacts.getPermissionsAsync();
      if (now.status === 'granted') return true;
      if (stateOf(now) === 'settings') return openAppSettings();
      return whileAsking(
        async () => (await Contacts.requestPermissionsAsync()).status === 'granted',
      );
    },
  },
  // iPhone only: the Reminders app (apple-reminders.ts), when the user chose it for reminders.
  reminders: {
    setting: 'reminders_access',
    state: async () =>
      Platform.OS === 'ios'
        ? stateOf(await calendarApi().getRemindersPermissions())
        : 'unavailable',
    request: async () => {
      const Calendar = calendarApi();
      const now = await Calendar.getRemindersPermissions();
      if (now.status === 'granted') return true;
      if (stateOf(now) === 'settings') return openAppSettings();
      return whileAsking(
        async () => (await Calendar.requestRemindersPermissions()).status === 'granted',
      );
    },
  },
  // Changing and deleting contacts (contact-edit.ts). Android: its own permission, in the same
  // group as reading, so the phone shows one prompt. iPhone: contacts access covers both.
  contactsWrite: {
    setting: 'contacts_write_access',
    state: async () => {
      if (Platform.OS !== 'android') return stateOf(await contactsApi().getPermissionsAsync());
      const ok = await Promise.all(CONTACT_PERMISSIONS.map((p) => PermissionsAndroid.check(p)));
      return ok.every(Boolean) ? 'allowed' : contactsRefused ? 'settings' : 'ask';
    },
    request: async () => {
      if (Platform.OS !== 'android') return ACCESS.contacts.request();
      const have = await Promise.all(CONTACT_PERMISSIONS.map((p) => PermissionsAndroid.check(p)));
      if (have.every(Boolean)) return true;
      if (contactsRefused) return openAppSettings();
      const r = await whileAsking(() =>
        PermissionsAndroid.requestMultiple([...CONTACT_PERMISSIONS]),
      );
      contactsRefused = CONTACT_PERMISSIONS.some((p) => r[p] === 'never_ask_again');
      return CONTACT_PERMISSIONS.every((p) => r[p] === 'granted');
    },
  },
  notifications: special(
    'notification_access',
    (n) => n.notificationAccess(),
    (n) => n.openNotificationAccess(),
    // The disclosure before Android's own screen (Play's User Data policy): what is read, why,
    // where it goes, and how to limit it.
    'It lets Sidekick read the text of your notifications, including messages, to read them out, ' +
      'summarise them, reply or clear them only when you ask. They are read on this phone and ' +
      'never leave it, and are kept only if you turn on the notifications memory source. You ' +
      'choose which apps it may read in Settings → Connections → Notifications. On the next ' +
      'screen, choose Sidekick and allow it.',
  ),
  usage: special(
    'usage_access',
    (n) => n.usageAccess?.(),
    (n) => n.openUsageAccess?.(),
  ),
  dnd: special(
    'dnd_access',
    (n) => n.dndAccess?.(),
    (n) => n.openDndAccess?.(),
  ),
  writeSettings: special(
    'modify_settings_access',
    (n) => n.canWriteSettings?.(),
    (n) => n.openWriteSettings?.(),
  ),
  // Texts and call history: Google Play allows them only to the phone's assistant app, so the
  // role comes first (integrations/sms.ts asks for the permissions themselves afterwards).
  assistant: special(
    'phone_assistant',
    (n) => {
      const raw = n.telephonyStatus?.();
      if (!raw) return undefined;
      const s = JSON.parse(raw) as { assistant?: boolean; declared?: boolean };
      return s.declared === false ? undefined : !!s.assistant;
    },
    () => sidekickNative().openAssistantSettings(),
    'Android lets only the phone’s assistant app read texts and call history. Choose Sidekick ' +
      'as the digital assistant on the next screen. They are read on this phone and never leave it.',
  ),
};

export const accessSetting = (id: AccessId) => settingById(ACCESS[id].setting)!;

export async function accessState(id: AccessId): Promise<AccessState> {
  try {
    return await ACCESS[id].state();
  } catch {
    return 'unavailable';
  }
}

/**
 * "What's Mia's number?" before contacts are connected: the Allow card asks for the permission,
 * turns the Contacts source on (a read-only copy on this phone, as Settings → Connections does)
 * and the request carries on.
 */
export function needContacts(what: string): PlannedAction {
  const will = continueAfter({
    key: 'access:contacts-source',
    group: 'access:contacts',
    text:
      `To ${what}, Sidekick needs your contacts and keeps a read-only copy that never ` +
      'leaves this phone.',
    label: 'Allow',
    permission: settingById(ACCESS.contacts.setting)?.name,
    run: async () => {
      const r = await ACCESS.contacts.request();
      if (r !== true) return r;
      const { syncNow } = sources();
      activity().asSidekick(() => settings().updateSettings({ sourceContacts: true }));
      await syncNow('contacts').catch(() => {});
      return true;
    },
    check: async () => {
      if ((await accessState('contacts')) !== 'allowed') return false;
      const { syncNow } = sources();
      activity().asSidekick(() => settings().updateSettings({ sourceContacts: true }));
      await syncNow('contacts').catch(() => {});
      return true;
    },
    refused: `Contacts permission was not given, so I can't ${what}.`,
  });
  return {
    kind: 'reply',
    text: `I need your contacts to ${what}. Tap Allow below${will ? " and I'll carry on" : ', then ask again'}.`,
  };
}

/** Asks for it now (the Settings row, the app_setting tool). */
export const requestAccess = (id: AccessId) => ACCESS[id].request();

/**
 * What Sidekick needs, after "Sidekick needs": the setting's name ("calendar permission"), unless
 * that name is not a thing one can need: the assistant role is something Sidekick becomes, and
 * "Modify system settings" is Android's name for a permission ("Sidekick needs modify system
 * settings" was said on the phone, vc13).
 */
export function neededName(id: AccessId): string {
  if (id === 'assistant') return 'to be your phone’s digital assistant';
  if (id === 'writeSettings') return 'permission to modify system settings';
  const n = accessSetting(id).name;
  return n.charAt(0).toLowerCase() + n.slice(1);
}

/**
 * A request needs this permission and doesn't have it: posts the Allow card and returns what to
 * say. [what]: what the request was doing, after "To" ("read your calendar").
 */
export function needAccess(id: AccessId, what: string): PlannedAction {
  const d = accessSetting(id);
  const name = neededName(id);
  const refused =
    id === 'assistant' ? 'Sidekick is not the phone’s assistant' : `${d.name} was not given`;
  const will = continueAfter({
    key: `access:${id}`,
    text: `To ${what}, Sidekick needs ${name}. ${ACCESS[id].why ?? String(d.consequence ?? '')}`.trim(),
    label: 'Allow',
    permission: d.name,
    run: () => ACCESS[id].request(),
    check: async () => (await accessState(id)) === 'allowed',
    refused: `${refused}, so I can't ${what}. You can allow it in Settings → Connections.`,
  });
  return {
    kind: 'reply',
    text: will
      ? `Sidekick needs ${name} to ${what}. Tap Allow below and I'll carry on.`
      : `Sidekick needs ${name} to ${what}. Tap Allow below, then ask again.`,
  };
}
