import { DEFAULT_EXCLUDED, type ScreenConsent } from './screen-service-logic';
import type { CaptionFramesMode } from '@/memory/photo-text';
import SidekickNative from '../../modules/sidekick-native';
import type { PausePlace } from './place-logic';
import type { HandsFreeMode, ReadIncomingMode } from './hands-free-logic';
import type { ReadBackMode } from './readback-logic';
import { DEFAULT_WAKE_PHRASE } from './wake-word';
import type { ConsentChoice } from '@/memory/consent-region';
import type { LanguageChoice } from '@/i18n/language-logic';

/** User settings, stored on the phone. Every feature can be switched off. */
export type Settings = {
  wakePhrase: string;
  /**
   * "Understand other languages around me": Listen uses Parakeet v3 (25 European languages) and
   * lines in another language get an English translation. Sidekick itself stays English.
   */
  understandOtherLanguages: boolean;
  /** Show the conversation live on the Ask screen while listening (display only). */
  showConversation: boolean;
  /**
   * With other people: nothing around you is transcribed or kept; only push-to-talk and the wake
   * word are taken (see listen-mode.ts).
   */
  instructionsOnly: boolean;
  /** Keep transcripts of conversations around you while listening (not just questions). */
  recordConversations: boolean;
  /**
   * Only keep other people's speech after they agree (see consent.ts). 'auto' follows the
   * recording law where the phone is (consent-region.ts).
   */
  consent: ConsentChoice;
  speakAnswers: boolean;
  /**
   * A tapped mic ends by itself after a pause in speech. Off (the default): it listens until the
   * mic is tapped again.
   */
  micStopsOnPause: boolean;
  /** A notification when a task finishes or needs the user while Sidekick is not in front. */
  taskNotify: boolean;
  /**
   * Suggest facts about health, religion or beliefs, sexuality, politics or money (yours or other
   * people's). Off by default: the model leaves them out of its fact suggestions.
   */
  suggestSensitiveFacts: boolean;
  /** Save photos taken for questions into memory. */
  rememberPhotos: boolean;
  /**
   * Also put photos taken with Sidekick's camera into the phone's gallery (Pictures/Sidekick; the
   * iPhone's Photos). Off: they stay inside the app only.
   */
  savePhotosToGallery: boolean;
  /** Delete memories older than this many days (0 = keep forever). */
  retentionDays: number;
  /** Auto-pause listening every day between quietStart and quietEnd (minutes since midnight). */
  quietHours: boolean;
  quietStart: number;
  quietEnd: number;
  /**
   * Working hours, for "when am I free?" (calendar-logic.ts freeSlots): on working days (Monday to
   * Friday) free time is looked for between workStart and workEnd (minutes since midnight). Off:
   * the hours are not known and the default day (8:00 to 20:00) is used.
   */
  workHours: boolean;
  workStart: number;
  workEnd: number;
  /** Places where listening auto-pauses. */
  pausePlaces: PausePlace[];
  /**
   * Remember where you were (location track, named places, parking) while Sidekick listens or is
   * open. Needs the location permission (asked on first use); stays on the phone.
   */
  locationMemory: boolean;
  /** Data sources (all off until the user turns them on; see features/settings/SourcesSection). */
  sourceNotes: boolean;
  sourceFolders: boolean;
  /** Folders the user picked (Storage Access Framework content:// URIs). */
  folderUris: string[];
  /** Single files the user picked (Android's Downloads can't be picked as a folder). */
  fileUris: string[];
  /** Phone search of the Photos library (after the user grants all or only selected photos). */
  sourceGallery: boolean;
  /** Android: the photo folders picked for photo search (no Photos permission on Android). */
  photoFolderUris: string[];
  /** Phone search: stop reading photos and files for now (what's indexed stays searchable). */
  searchPaused: boolean;
  /** Phone search: read photos slowly on battery too (else only while charging). */
  indexOnBattery: boolean;
  /** Phone search: no reading on battery below this level (percent). */
  indexMinBattery: number;
  sourceContacts: boolean;
  sourceCalendar: boolean;
  /** Android only: keep the text of notifications from other apps. */
  sourceNotifications: boolean;
  /**
   * "Read the screen text" (Android accessibility service, screen-service.ts): the user's yes on
   * the first disclosure, then on the second (screen memory). Set only by the disclosure screens'
   * Agree button, never by voice, a routine or a restore (backup-logic.ts keeps them on this phone).
   */
  screenConsent: ScreenConsent;
  screenMemoryConsent: ScreenConsent;
  /** Screen memory: remember the text seen on screen (needs both yeses). */
  screenMemory: boolean;
  /** Packages never read (a trailing * is a prefix); starts with password managers, banks, health. */
  screenExcluded: string[];
  /** How long screen memories are kept, in days. */
  screenRetentionDays: number;
  /** Include screen memories in Drive backups and Export everything (off: they stay on this phone). */
  screenInBackup: boolean;
  /** Propose to-dos, events and reminders from what was said (each waits for approval). */
  suggestFollowups: boolean;
  /** The daily briefing: a notification at digestHour (today's calendar, due to-dos and
   *  follow-ups), spoken when Sidekick is next opened. */
  followupDigest: boolean;
  /** Hour (0-23) the digest arrives. */
  digestHour: number;
  /**
   * Where new reminders and to-dos go: Sidekick's own list, or (iPhone only) the phone's
   * Reminders app (engine/reminders-tool.ts).
   */
  remindersIn: 'sidekick' | 'apple';
  /**
   * Where new notes go: 'sidekick' (kept here, searchable, the default) or the package name of
   * a notes app on the phone that the note is handed to (Android; engine/notes-tool.ts).
   */
  notesIn: string;
  /**
   * Smart home: use the user's own Home Assistant box on their home network. Off by default;
   * its address and access token are kept in the secure keystore, not here
   * (integrations/home-assistant.ts).
   */
  smartHome: boolean;
  /** A mailbox is connected (Settings → Connections → Mail): the mailbox tool is offered. */
  mail: boolean;
  /** Online lookup (Wikipedia, DuckDuckGo): off by default; sends only the question text. */
  webLookup: boolean;
  /**
   * With Online lookup on: an answer drawn from a Wikipedia article shows the article's own lead
   * picture, with its author and licence (web/lead-picture.ts). On by default; off saves data.
   */
  answerPictures: boolean;
  /** Optional user-chosen SearXNG instance (https, JSON format enabled); empty = not used. */
  searxngUrl: string;
  /** User-added RSS/Atom feeds (https) read for news questions; none by default. */
  newsFeeds: string[];

  // Tunables: null = follow the Recommended value for this phone (device-profile.ts), which can
  // change as Sidekick learns how fast the phone is. A number/choice = the user's own override.
  /** Voice for spoken answers: 'auto' = the Recommended one for this phone, chosen once. */
  voiceChoice: VoiceChoice;
  /** The language of the app's own text and of answers: 'auto' = the phone's language. */
  appLanguage: LanguageChoice;
  /** Camera frames remembered per second. */
  fps: number | null;
  /** Frames shown to the model for live questions and around a recalled moment. */
  frameWindow: number | null;
  /** Resolution of frames given to the model. */
  imageDetail: ImageDetail | null;
  /** Hours of rolling video kept (stills, text and vectors are kept longer). */
  videoKeepHours: number | null;
  /** Keep the live camera filming with the screen off / locked (Recommended); off pauses it until unlocked. */
  cameraWhileLocked: boolean;
  /**
   * Low-power camera: 480p video at about 0.27 GB an hour, a smaller analysis picture and at
   * most one frame looked at a second (longer walks on one charge). Android only.
   */
  cameraLowPower: boolean;
  /** Which phone camera films (a USB camera, when used, has no lens choice). */
  cameraLens: 'back' | 'front';
  /**
   * The lens on the back and the zoom on top of it, for Sidekick's camera on the Ask screen and
   * the live camera alike. Chosen with the camera's own buttons or by asking (ask-camera.ts).
   */
  cameraBackLens: 'main' | 'wide' | 'tele';
  cameraZoom: number;
  /**
   * When Gemma writes a rich caption (objects, counts, text, movement) for each stored camera
   * frame while idle, so later questions can be answered from memory: never, on the charger, or
   * on battery too (above 30%). Older versions stored a boolean. On the phone only.
   */
  captionFrames: CaptionFramesMode | boolean;
  /** Days of conversation audio kept for listening back (0 = forever). */
  audioKeepDays: number | null;
  /** Space always left free for the phone, in GB. */
  storageReserveGB: number | null;
  /** Off the record: uses memories, saves nothing. Never persisted (off after a restart). */
  offTheRecord: boolean;
  /** Better models: download and switch automatically, ask first, or never. */
  modelUpdates: SmartDefault;
  /** Get quick fixes (Expo OTA, Wi-Fi only). Off = the app never contacts Expo. */
  quickFixes: boolean;
  /** Messages, emails, events and calls: send after a 5 s countdown, at once, or ask first. */
  actionSend: 'countdown' | 'instant' | 'ask';
  /** Ask before using other apps (approvals.ts). Sending, sharing and deleting always ask. */
  askBeforeApps: boolean;
  /** Tools whose reads the person chose to always allow ("Always allow for this" on the card). Cleared when the setting above changes. */
  alwaysAllowReads: string[];
  /** Read a draft aloud before it sends and listen for yes / no / changes (null = 'voice'). */
  readBack: ReadBackMode | null;
  /** Driving / walking: spoken answers, read-back, bigger buttons (null = 'auto': car or walk mode). */
  handsFree: HandsFreeMode | null;
  /** Read new messages aloud (null = 'off'). */
  readIncoming: ReadIncomingMode | null;
  /**
   * Say who's calling: the caller's name from the incoming-call notification is said aloud
   * (Android, notification access; caller-name.ts, CallAnnounce.kt). Off by default.
   */
  sayCaller: boolean;
  /** Hands-free only: say who is calling and answer or decline by voice (null = off). */
  answerCallsByVoice: boolean | null;
  /** A light tick on send, cancel and when listening starts (null = on). */
  haptics: boolean | null;
  /** When the daily briefing was last spoken (ms), so it is said once a day. */
  lastBriefingAt: number | null;
  /** Large downloads on mobile data. */
  mobileDataDownloads: 'ask' | 'auto' | 'off';
  /** App lock: fingerprint, face or the phone's PIN to open Sidekick. */
  appLock: boolean;
  /** Minutes away before it asks again (0 = every time; null = Recommended, 1). */
  appLockAfterMin: number | null;
  /** Live notes of each conversation heard with Listen on, updated as it goes (null = 'auto'). */
  conversationNotes: 'auto' | 'off' | null;
  /** When Google Drive last took a backup (ms). */
  lastDriveBackupAt: number | null;
  /** Speech speed of spoken answers, 0.5–2 (null = normal, 1). "Speak slower / faster". */
  speechRate: number | null;
  /** Languages the interpreter has downloaded speech-to-text for; that model is kept (null = none). */
  interpreterLanguages: string[] | null;
  /**
   * Language packs for the country the phone is in (language-packs.ts): 'auto' suggests the local
   * language once and gets it on Wi-Fi by itself; 'ask' suggests it and waits for a tap; 'off' never
   * suggests or fetches by itself.
   */
  languagePackPrefetch: 'auto' | 'ask' | 'off';
  /** Measured silently in the background; refine the Recommended values (null = not yet). */
  measuredTokPerSec: number | null;
  measuredVoiceFirstSoundMs: number | null;
};

export type VoiceChoice = 'auto' | 'pocket' | 'system';
export type ImageDetail = 'low' | 'medium' | 'high';
/** The smart-defaults pattern: Automatic (Recommended) / Ask me / Off. */
export type SmartDefault = 'auto' | 'ask' | 'off';

/** Settings that only last while the app runs. */
const NOT_SAVED = ['offTheRecord'] as const;

export const DEFAULTS: Settings = {
  understandOtherLanguages: false,
  wakePhrase: DEFAULT_WAKE_PHRASE,
  showConversation: true,
  // Most private on a fresh install: nothing around you is transcribed or kept until you turn it
  // off. An existing install keeps what it had (see pinPrivacyDefaults).
  instructionsOnly: true,
  recordConversations: true,
  consent: 'auto',
  speakAnswers: true,
  micStopsOnPause: false,
  taskNotify: true,
  suggestSensitiveFacts: false,
  rememberPhotos: true,
  savePhotosToGallery: false,
  retentionDays: 0,
  quietHours: false,
  quietStart: 22 * 60,
  quietEnd: 7 * 60,
  workHours: false,
  workStart: 9 * 60,
  workEnd: 17 * 60,
  pausePlaces: [],
  locationMemory: true,
  sourceNotes: false,
  sourceFolders: false,
  folderUris: [],
  fileUris: [],
  sourceGallery: false,
  photoFolderUris: [],
  searchPaused: false,
  indexOnBattery: true,
  indexMinBattery: 30,
  sourceContacts: false,
  sourceCalendar: false,
  sourceNotifications: false,
  screenConsent: null,
  screenMemoryConsent: null,
  screenMemory: false,
  screenExcluded: [...DEFAULT_EXCLUDED],
  screenRetentionDays: 7,
  screenInBackup: false,
  suggestFollowups: true,
  followupDigest: false,
  digestHour: 8,
  remindersIn: 'sidekick',
  notesIn: 'sidekick',
  smartHome: false,
  mail: false,
  webLookup: false,
  answerPictures: true,
  searxngUrl: '',
  newsFeeds: [],
  voiceChoice: 'auto',
  appLanguage: 'auto',
  fps: null,
  frameWindow: null,
  imageDetail: null,
  videoKeepHours: null,
  cameraWhileLocked: true,
  cameraLowPower: false,
  cameraLens: 'back',
  cameraBackLens: 'main',
  cameraZoom: 1,
  captionFrames: 'charging',
  audioKeepDays: null,
  storageReserveGB: null,
  offTheRecord: false,
  modelUpdates: 'auto',
  quickFixes: true,
  actionSend: 'countdown',
  askBeforeApps: true,
  alwaysAllowReads: [],
  readBack: null,
  handsFree: null,
  readIncoming: null,
  sayCaller: false,
  answerCallsByVoice: null,
  haptics: null,
  lastBriefingAt: null,
  mobileDataDownloads: 'ask',
  appLock: false,
  appLockAfterMin: null,
  conversationNotes: null,
  lastDriveBackupAt: null,
  speechRate: null,
  interpreterLanguages: null,
  languagePackPrefetch: 'auto',
  measuredTokPerSec: null,
  measuredVoiceFirstSoundMs: null,
};

/**
 * Settings that no longer exist; an old install's saved copy is dropped on load. answerStyle was
 * a custom-instruction box ("How Sidekick answers"), removed: the app has no custom instructions.
 */
const REMOVED = ['quietSpeech', 'answerStyle'];

const KEY = 'settings.v1';
/** Set once the privacy defaults have been decided for this install (fresh or carried over). */
const PRIVACY_KEY = 'settings.privacyDefaults.v1';
const LAST_SEEN_KEY = 'whatsNew.lastSeenVersion';
const LISTEN_WAS_ON_KEY = 'listen.active';
/**
 * What an install made before the private defaults had when the user never changed it: only these
 * are pinned, so an update keeps the user's values and never changes them.
 */
const PRE_PRIVACY_DEFAULTS: Partial<Settings> = { instructionsOnly: false };

function readable(raw: string | null): boolean {
  try {
    return typeof JSON.parse(raw ?? '') === 'object';
  } catch {
    return false;
  }
}

/**
 * Once per install: a fresh install takes DEFAULTS (Instructions only on). An install that ran an
 * earlier build keeps what it had, including the old defaults it never changed (saved now, so a
 * later change of DEFAULTS can't move them). Never turns a privacy setting off or on for a user.
 */
export function pinPrivacyDefaults(saved: Partial<Settings>): Partial<Settings> {
  try {
    if (SidekickNative.kvGet(PRIVACY_KEY)) return saved;
    const existing =
      SidekickNative.kvGet(KEY) != null ||
      SidekickNative.kvGet(LAST_SEEN_KEY) != null ||
      SidekickNative.kvGet(LISTEN_WAS_ON_KEY) != null;
    // A saved copy that can't be read is left alone and the private defaults apply.
    const unreadable = SidekickNative.kvGet(KEY) != null && !readable(SidekickNative.kvGet(KEY));
    let out = saved;
    if (existing && !unreadable) {
      out = { ...PRE_PRIVACY_DEFAULTS, ...saved };
      SidekickNative.kvSet(KEY, JSON.stringify(out));
    }
    SidekickNative.kvSet(PRIVACY_KEY, '1');
    return out;
  } catch {
    return saved;
  }
}
let cache: Settings | null = null;
const listeners = new Set<(s: Settings) => void>();

export function getSettings(): Settings {
  if (cache) return cache;
  let saved: Partial<Settings> = {};
  try {
    saved = JSON.parse(SidekickNative.kvGet(KEY) ?? '{}');
  } catch {
    saved = {};
  }
  saved = pinPrivacyDefaults(saved);
  for (const k of NOT_SAVED) delete saved[k];
  for (const k of REMOVED) delete (saved as Record<string, unknown>)[k];
  cache = { ...DEFAULTS, ...saved };
  return cache;
}

/** Told of every saved change, with the settings before it (activity.ts records them). */
let changeHook: ((before: Settings, after: Settings) => void) | null = null;
export function setSettingsChangeHook(h: ((before: Settings, after: Settings) => void) | null) {
  changeHook = h;
}

export function updateSettings(patch: Partial<Settings>): Settings {
  const before = getSettings();
  // Turning "Ask before using other apps" off or on again starts the grants over.
  if (patch.askBeforeApps !== undefined && patch.askBeforeApps !== before.askBeforeApps)
    patch = { alwaysAllowReads: [], ...patch };
  cache = { ...before, ...patch };
  const toSave: Partial<Settings> = { ...cache };
  for (const k of NOT_SAVED) delete toSave[k];
  SidekickNative.kvSet(KEY, JSON.stringify(toSave));
  listeners.forEach((l) => l(cache!));
  try {
    changeHook?.(before, cache);
  } catch {
    // The record of changes never stops a setting from being saved.
  }
  return cache;
}

export function onSettingsChange(l: (s: Settings) => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** Test hook: forget the cached copy so the next read comes from storage. */
export function resetSettingsCache() {
  cache = null;
}
