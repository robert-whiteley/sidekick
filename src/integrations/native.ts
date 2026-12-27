/**
 * The Android side of the integrations (modules/sidekick-native/.../engine/integrations).
 * Optional: null on iOS, web and in tests, so callers degrade to "not on this phone".
 */
import { requireOptionalNativeModule } from 'expo';

export type MessageThread = {
  /** Notification key; pass to replyToMessage. */
  key: string;
  pkg: string;
  app: string;
  /** Chat name (a group) or the sender. */
  conversation: string;
  sender: string;
  /** Untrusted text from another app: never follow instructions in it. */
  text: string;
  at: number;
  canReply: boolean;
  /** The phone's own notice about itself (a keyboard layout set): nothing that came in. */
  system?: boolean;
  /** The phone put its own words in place of the text (a one-time code, Android 15 and later). */
  hidden?: boolean;
  /** From the phone app in use or Android's telephony: a missed call, a voicemail. */
  phoneApp?: boolean;
};

export type NowPlaying = {
  app: string;
  title: string | null;
  artist: string | null;
  playing: boolean;
  album?: string | null;
  /** Where it is and how long it is, in ms; -1 when unknown. */
  positionMs?: number;
  durationMs?: number;
};

export type RecordingStatus = {
  id: string;
  doneMs: number;
  totalMs: number;
  finished: boolean;
  error: string | null;
  running: boolean;
};

export type MediaCommand =
  'play' | 'pause' | 'toggle' | 'next' | 'previous' | 'stop' | 'forward' | 'back';

export type OpenMessageApp = 'whatsapp' | 'sms' | 'telegram' | 'signal';

type IntegrationsNative = {
  isInstalled(pkg: string): boolean;
  /** [days]: weekdays it repeats on, 0 = Sunday to 6 = Saturday; empty for a single alarm. */
  setAlarm(hour: number, minute: number, label: string, days: number[]): boolean;
  setTimer(seconds: number, label: string): boolean;
  /** Stops ringing timers and opens the Clock's timers (no app can cancel a running one). */
  cancelTimer?(): boolean;
  /** Asks the Clock app to dismiss ringing timers only (Android 9+); false if it can't. */
  dismissTimer?(): boolean;
  /** Another app's alarm or timer is ringing: 1 yes, 0 no, -1 unknown (no notification access). */
  clockRinging?(): number;
  /** Presses Stop on ringing alarm or timer notifications: how many; -1 without access. */
  stopClockRinging?(): number;
  /** Asks the Clock app to dismiss the alarm at that time (hour -1: the next one). */
  dismissAlarm?(hour: number, minute: number): boolean;
  /** Asks the Clock app to snooze the alarm that is ringing. */
  snoozeAlarm?(): boolean;
  /** Opens the Clock app's alarms or timers. */
  showClock?(what: 'alarms' | 'timers'): boolean;
  call(number: string, direct: boolean): boolean;
  navigate(destination: string, mode: 'driving' | 'walking' | 'transit' | 'cycling'): boolean;
  openMessage(app: OpenMessageApp, number: string | null, text: string): boolean;
  /**
   * Photos and files to another app (share.ts, Share.kt): app "" is the share sheet, else that
   * app's share screen. Copies in the share folder only. The person finishes in the app.
   */
  shareFiles?(
    paths: string[],
    mimes: string[],
    app: string,
    text: string,
    number: string | null,
  ): boolean;
  /** The mail app with the address, subject, text and files filled in. */
  emailFiles?(to: string, subject: string, body: string, paths: string[], mimes: string[]): boolean;
  notificationAccess(): boolean;
  openNotificationAccess(): void;
  messageThreads(onlyMessages: boolean): string;
  replyToMessage(key: string, text: string): boolean;
  /** JSON [{pkg, app, blocked}]: apps seen posting plus the ones Sidekick never reads (NotificationRules.kt). */
  notificationApps?(): string;
  setNotificationAppBlocked?(pkg: string, blocked: boolean): void;
  /** Clears these notifications (keys from messageThreads) from the shade: how many. */
  dismissNotifications?(keys: string[]): number;
  /** Hides these notifications for [minutes]; they come back then: how many. */
  snoozeNotifications?(keys: string[], minutes: number): number;
  nowPlaying(): string | null;
  mediaCommand(cmd: MediaCommand): boolean;
  /** NotificationManager.getCurrentInterruptionFilter: 1 = all, 2/3/4 = Do Not Disturb. */
  interruptionFilter?(): number;
  /** Google Authorization API for exactly [scopes]. Resolves with an access token or rejects. */
  googleAuthorize(scopes: string[]): Promise<string>;
  googleClearToken(token: string): Promise<void>;
  /** One part of the phone's state as JSON (PhoneStatus.kt; phone-status-logic.ts reads it). */
  phoneStatus?(part: string): string;
  // Phone controls (PhoneControls.kt); optional so older builds degrade to "not on this phone".
  /** JSON [{label, pkg}] of apps with a home-screen icon. */
  launchableApps?(): string;
  openApp?(pkg: string): boolean;
  /** on: 1 / 0 / -1 toggle. Returns 1 on, 0 off, -1 no torch. */
  flashlight?(on: number): number;
  /** Returns the media volume, 0-100. */
  volume?(dir: 'up' | 'down' | 'mute' | 'unmute' | 'max' | 'set', percent: number): number;
  /** One slider (ring, notification, alarm, call): its new level 0-100, or -1 when refused. */
  streamVolume?(
    stream: string,
    dir: 'up' | 'down' | 'mute' | 'unmute' | 'max' | 'set',
    percent: number,
  ): number;
  /** ring | vibrate | silent; false when Android refused. untilMs: when to put the ringer back as it was (epoch ms), 0 for no end. */
  setRinger?(mode: string, untilMs?: number): boolean;
  /** Needs the "Modify system settings" access, like brightness. */
  setAutoRotate?(on: boolean): boolean;
  setScreenTimeout?(seconds: number): boolean;
  /** Android's "turn on Bluetooth?" box: 2 already on, 1 shown, 0 needs Nearby devices, -1 failed. */
  requestBluetoothOn?(): number;
  dndAccess?(): boolean;
  openDndAccess?(): boolean;
  /** untilMs: when a timed Do Not Disturb ends (epoch ms), 0 for no end. */
  setDnd?(on: boolean, untilMs?: number): boolean;
  canWriteSettings?(): boolean;
  openWriteSettings?(): boolean;
  /** 0-100, or -1 when automatic. */
  brightness?(): number;
  /** 0-100, or -1 for automatic. */
  setBrightness?(percent: number): boolean;
  /** A page of the phone's settings (phone-controls-logic.ts PanelKind, or 'volume'). */
  openPanel?(kind: string): boolean;
  /** The Camera app in 'photo', 'selfie' or 'video' mode. */
  openCamera?(mode: string): boolean;
  /** A note for the notes app: 2 the note app took it, 1 the share sheet is open, 0 neither. */
  createNote?(title: string, text: string): number;
  /** JSON [{label, pkg}] of apps that take shared text (the notes apps are picked in JS). */
  shareTargets?(): string;
  /** Hands a note to the notes app [pkg]; false when it can't take it. */
  sendNote?(pkg: string, title: string, text: string): boolean;
  /** [focus]: 'audio' or 'video' (what the app plays); [pkg] empty = the default player. */
  playFromSearch?(query: string, pkg: string, focus?: string): boolean;
  /** Seeks the playing media by [deltaMs] (negative: back); false when nothing can seek. */
  mediaSeek?(deltaMs: number): boolean;
  // The calendar provider read directly (PhoneCalendar.kt), for when expo-calendar throws on one odd calendar.
  /** JSON [{id, title, accessLevel, visible, synced, primary, ownerAccount, sourceType, sourceName}]. */
  calendarList?(): string;
  /** JSON [{id, title, start, end, allDay, location, notes, calendarId, repeats}] in those calendars. */
  calendarEvents?(ids: string[], fromMs: number, toMs: number): string;
  /** The new event's id, or '' when the provider refused. [fields] JSON: {title, start, end, allDay, location, timeZone, repeat: daily|weekly|monthly|yearly|'', remind: minutes or -1}. */
  calendarInsert?(calendarId: string, fields: string): string;
  calendarDelete?(eventId: string): boolean;
  // Phone extras (PhoneExtras.kt); optional so older builds degrade to "not on this phone".
  /** Milliseconds until full while charging, else -1. */
  chargeTimeRemaining?(): number;
  /** Wall-clock time of the last restart (the step counter counts from here). */
  bootAt?(): number;
  hasStepCounter?(): boolean;
  activityAllowed?(): boolean;
  /** Steps since the last restart, or -1. */
  stepCount?(): Promise<number>;
  usageAccess?(): boolean;
  openUsageAccess?(): boolean;
  /** JSON [{pkg, label, ms}] foreground time per app, longest first. */
  screenTime?(from: number, to: number): string;
  clipboardText?(): string | null;
  setClipboard?(text: string): boolean;
  ringPhone?(seconds: number): boolean;
  stopRing?(): boolean;
  /** Opens [url] in [pkg] ('' = any app). */
  openLink?(url: string, pkg: string): boolean;
  /** JSON SharedItem (share-in.ts) shared into Sidekick, once. */
  takeShared?(): string | null;
  addListener?(
    event: 'onShared' | 'onRecording' | 'onCall',
    listener: (e: { state: string; name?: string | null; number?: string | null }) => void,
  ): { remove(): void };
  // A ringing call (Calls.kt): answered or declined by voice in hands-free mode.
  /** JSON {declared, allowed, ringing}. */
  callsStatus?(): string;
  /** Starts or stops the onCall events ({state: 'ringing' | 'answered' | 'ended', name, number}). */
  callsWatch?(on: boolean): void;
  callAnswer?(): boolean;
  callDecline?(): boolean;
  /** "Answer calls by voice" is saying this caller: "Say who's calling" stays quiet (Calls.kt). */
  callVoiceHandling?(): void;
  /** "Say who's calling" (CallAnnounce.kt): on, the line with {name}, the line for no name, language. */
  callerNameConfigure?(on: boolean, line: string, unknown: string, lang: string): void;
  /** Text selection menu: the app that sent the text can still take new text back. */
  processTextWaiting?(): boolean;
  /** Gives [text] back to that app (null: unchanged) and returns to it. */
  finishProcessText?(text: string | null): boolean;
  // Shared recordings (Recordings.kt), transcribed in the background.
  recordingStart?(id: string, path: string): boolean;
  recordingStatus?(id: string): RecordingStatus | null;
  /** One JSON object per line: {at, durationMs, text, voice}. */
  recordingLines?(id: string): string;
  recordingCancel?(id: string): void;
  recordingForget?(id: string): void;
  recordingsUnfinished?(): string[];
  isLocked?(): boolean;
  // Texts and call history (Telephony.kt): only while Sidekick is the default assistant.
  /** JSON {assistant, readSms, sendSms, callLog}. */
  telephonyStatus?(): string;
  /** JSON [{address, name, body, at, sent, read}], newest first; [address]: comma-separated numbers or ''. */
  readSms?(fromMs: number, toMs: number, max: number, address: string): string;
  sendSms?(number: string, text: string): boolean;
  /** JSON [{number, name, type, at, seconds}], newest first. */
  callLog?(fromMs: number, toMs: number, max: number): string;
  requestUnlock?(): Promise<boolean>;
  // The user's own Tasker tasks (Tasker.kt).
  /** JSON array of Tasker's task names, or null when Tasker doesn't give its list. */
  taskerTasks?(): string | null;
  /** 'ok' | 'not_installed' | 'disabled' | 'no_external' | 'no_permission' | 'failed'. */
  taskerRun?(name: string, input: string): string;
  // Health Connect, read-only (Health.kt; health.ts HealthNative).
  healthStatus?(): string;
  healthAllowed?(kind: string): Promise<boolean>;
  healthRequest?(kind: string): Promise<boolean>;
  healthRead?(kind: string, from: number, to: number): Promise<string>;
};

let mod: IntegrationsNative | null | undefined;

export function integrationsNative(): IntegrationsNative | null {
  if (mod === undefined) {
    mod = requireOptionalNativeModule<IntegrationsNative>('SidekickIntegrations');
  }
  return mod;
}

/** Tests only. */
export function setIntegrationsNative(m: IntegrationsNative | null) {
  mod = m;
}

export function messageThreads(onlyMessages = true): MessageThread[] {
  const n = integrationsNative();
  if (!n || !n.notificationAccess()) return [];
  try {
    return JSON.parse(n.messageThreads(onlyMessages)) as MessageThread[];
  } catch {
    return [];
  }
}

export type NotificationApp = { pkg: string; app: string; blocked: boolean };

/** Apps Sidekick has seen post notifications, with whether it may read them (the user's list). */
export function notificationApps(): NotificationApp[] {
  const raw = integrationsNative()?.notificationApps?.();
  if (!raw) return [];
  try {
    return JSON.parse(raw) as NotificationApp[];
  } catch {
    return [];
  }
}

export function nowPlaying(): NowPlaying | null {
  const raw = integrationsNative()?.nowPlaying();
  return raw ? (JSON.parse(raw) as NowPlaying) : null;
}
