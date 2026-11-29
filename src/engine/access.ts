/**
 * The permissions Sidekick's phone integrations run on, in one place: whether each is allowed,
 * how to ask for it, and the card that asks in the chat the first time a request needs it
 * (pending-request.ts: on Allow the system prompt is shown and the request carries on by itself).
 * Nothing is asked at start-up. Names and descriptions come from the settings registry
 * (calendar_access, contacts_access, notification_access), so the assistant can explain them.
 */
import { Linking, Platform } from 'react-native';

import { integrationsNative } from '@/integrations/native';
import type { PlannedAction } from '@/integrations/types';
import { continueAfter } from './pending-request';
import { updateSettings } from './settings';
import { settingById } from './settings-registry';

export type AccessId = 'calendar' | 'contacts' | 'notifications';

/** allowed; ask: the system prompt can be shown; settings: only the phone's settings can allow it. */
export type AccessState = 'allowed' | 'ask' | 'settings' | 'unavailable';

// Loaded on use (each reaches a native module), with require so logic tests can stand in for them.
/* eslint-disable @typescript-eslint/no-require-imports */
const calendarApi = () => require('expo-calendar') as typeof import('expo-calendar');
const contactsApi = () => require('expo-contacts') as typeof import('expo-contacts');
const sources = () => require('@/memory/sources') as typeof import('@/memory/sources');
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
};

const openAppSettings = async (): Promise<'later'> => {
  await Linking.openSettings().catch(() => {});
  return 'later';
};

const ACCESS: Record<AccessId, Access> = {
  calendar: {
    setting: 'calendar_access',
    state: async () => stateOf(await calendarApi().getCalendarPermissions()),
    request: async () => {
      const Calendar = calendarApi();
      if (stateOf(await Calendar.getCalendarPermissions()) === 'settings') return openAppSettings();
      return (await Calendar.requestCalendarPermissions()).status === 'granted';
    },
  },
  contacts: {
    setting: 'contacts_access',
    state: async () => stateOf(await contactsApi().getPermissionsAsync()),
    request: async () => {
      const Contacts = contactsApi();
      if (stateOf(await Contacts.getPermissionsAsync()) === 'settings') return openAppSettings();
      return (await Contacts.requestPermissionsAsync()).status === 'granted';
    },
  },
  notifications: {
    setting: 'notification_access',
    state: async () => {
      const native = Platform.OS === 'android' ? integrationsNative() : null;
      if (!native) return 'unavailable';
      return native.notificationAccess() ? 'allowed' : 'settings';
    },
    request: async () => {
      integrationsNative()?.openNotificationAccess();
      return 'later';
    },
  },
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
    text:
      `To ${what}, Sidekick needs contacts permission and keeps a read-only copy of your ` +
      'contacts on this phone. They never leave it.',
    label: 'Allow',
    run: async () => {
      const r = await ACCESS.contacts.request();
      if (r !== true) return r;
      const { syncNow } = sources();
      updateSettings({ sourceContacts: true });
      await syncNow('contacts').catch(() => {});
      return true;
    },
    check: async () => {
      if ((await accessState('contacts')) !== 'allowed') return false;
      const { syncNow } = sources();
      updateSettings({ sourceContacts: true });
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
 * A request needs this permission and doesn't have it: posts the Allow card and returns what to
 * say. [what]: what the request was doing, after "To" ("read your calendar").
 */
export function needAccess(id: AccessId, what: string): PlannedAction {
  const d = accessSetting(id);
  const name = d.name.charAt(0).toLowerCase() + d.name.slice(1);
  const will = continueAfter({
    key: `access:${id}`,
    text: `To ${what}, Sidekick needs ${name}. ${String(d.consequence ?? '')}`.trim(),
    label: 'Allow',
    run: () => ACCESS[id].request(),
    check: async () => (await accessState(id)) === 'allowed',
    refused: `${d.name} was not given, so I can't ${what}. You can allow it in Settings → Connections.`,
  });
  return {
    kind: 'reply',
    text: will
      ? `I need ${name} to ${what}. Tap Allow below and I'll carry on.`
      : `I need ${name} to ${what}. Tap Allow below, then ask again.`,
  };
}
