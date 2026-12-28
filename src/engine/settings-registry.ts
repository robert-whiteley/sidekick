/**
 * Every setting Sidekick has, described once: id, plain name, type and range, a short
 * description and how risky a change is. The app_setting tool (tools-logic.ts) reads and changes
 * any of them by voice or chat; the screens stay as they are. A test fails when a setting exists
 * that is not in here (__tests__/settings-registry-test.ts).
 *
 * Risk, for a change asked by voice or chat:
 * - normal: applied at once, with Undo on the reply.
 * - critical (reversible, but it records, keeps or sends more, weakens a lock or check, grants an
 *   OS permission, or downloads over mobile data): a card with the consequence and an Approve
 *   button that works only after a short delay and expires.
 * - destructive (deletes data, memories, indexes or models): a confirmation sheet that says what
 *   is deleted and needs DELETE typed. Never by voice alone, never by one tap.
 *
 * Pure (no app state): values are read and written through a context. Tested.
 */
import { LANGUAGES } from '@/i18n/language-logic';
import { namesInEveryLanguage } from '@/i18n/names';
import { INTEGRATIONS } from '@/integrations/registry';
import { captionMode } from '@/memory/photo-text';
import { daysLabel, hoursLabel } from '@/ui/choice-logic';
import { firstSentence } from '@/ui/text-logic';
import { APP_LOCK_AFTER_MIN, APP_LOCK_CHOICES, lockAfterLabel } from './app-lock-logic';
import { formatMinutes, parseTime } from './place-logic';
import { PAGES, SETTING_DETAIL, SETTING_IOS } from './settings-detail';
import { MAX_RATE, MIN_RATE } from './quick-commands-logic';
import type { Settings } from './settings';
import {
  AUDIO_KEEP_OPTIONS,
  FPS_OPTIONS,
  FRAME_WINDOW_OPTIONS,
  RESERVE_OPTIONS,
  VIDEO_KEEP_OPTIONS,
  BATTERY_FLOORS,
} from './setting-options';

export type Risk = 'normal' | 'critical' | 'destructive';
export type SettingType = 'boolean' | 'choice' | 'number' | 'text' | 'time' | 'list' | 'action';
export type SettingValue = boolean | number | string | string[] | null;
export type Choice = { value: string | number | boolean; label: string };

export type SectionId =
  | 'assistant'
  | 'camera'
  | 'privacy'
  | 'connections'
  | 'advanced'
  | 'storage'
  | 'models'
  | 'routines'
  | 'interpreter'
  | 'phoneSearch'
  | 'data';

export const SECTION_NAMES: Record<SectionId, string> = {
  assistant: 'Assistant',
  camera: 'Camera & audio',
  privacy: 'Privacy',
  connections: 'Connections',
  advanced: 'Advanced',
  storage: 'Storage',
  models: 'Models',
  routines: 'Routines',
  interpreter: 'Interpreter',
  phoneSearch: 'Phone search',
  data: 'Your data',
};

/** Where the setting's screen is, for "Open settings" on a reply. */
export const SECTION_HREF: Record<SectionId, string> = {
  assistant: '/settings/assistant',
  camera: '/settings/camera',
  privacy: '/settings/privacy',
  connections: '/settings/connections',
  advanced: '/settings/advanced',
  storage: '/storage',
  models: '/settings/models',
  routines: '/settings/routines',
  interpreter: '/interpret',
  phoneSearch: '/settings/phone-search',
  data: '/settings/privacy',
};

/** Runtime work done after a change is saved (app-settings.ts). */
export type EffectId =
  | 'listening'
  | 'pauseRules'
  | 'retention'
  | 'speechModel'
  | 'appLock'
  | 'contacts'
  | 'calendar'
  | 'notifications'
  | 'folders'
  | 'photos'
  | 'location'
  | 'phoneCalls'
  | 'callerName'
  | 'wakeWord';

/** The Recommended values for this phone that a setting can follow (device-profile.ts). */
export type RecommendedLike = {
  fps: number;
  frameWindow: number;
  imageDetail: string;
  videoKeepHours: number;
  audioKeepDays: number;
  voice: string;
  storageReserveGB: number;
};

export type RegistryCtx = {
  s: Settings;
  rec: RecommendedLike;
  defaults: Settings;
};

export type SettingDef = {
  id: string;
  name: string;
  /** The short plain description (what the user is told; required for every setting, tested). */
  desc: string;
  /**
   * More for the AI, next to the short description so the two can't drift: how it works, what
   * it costs (battery, storage, what goes online and to whom), when to suggest it. Given to
   * the model only for a question about this setting (app-settings.ts settingsGuide), never in
   * the standing prompt; the answer to "tell me more about X" comes from here. Required for
   * every setting (tested); written here or, by id, in settings-detail.ts.
   */
  detail?: string;
  /** The name and one line on an iPhone, where the Android words mean nothing. */
  nameIos?: string;
  descIos?: string;
  section: SectionId;
  type: SettingType;
  choices?: Choice[];
  min?: number;
  max?: number;
  step?: number;
  maxLength?: number;
  /** How a value is said ("1 week", "120%"). */
  format?: (v: SettingValue) => string;
  /**
   * settings: a plain field of Settings (key). prefs: an integration switch (prefs.ts). runtime:
   * kept elsewhere or done by app-settings.ts (lists, models, devices, routines, actions).
   */
  store: 'settings' | 'prefs' | 'runtime';
  /** The Settings field this setting is (also for runtime lists kept in Settings). */
  key?: keyof Settings;
  /** null in Settings means "follow this Recommended value". */
  recommended?: (c: RegistryCtx) => SettingValue;
  /** How the saved field reads as this setting's value, when not plain. */
  read?: (s: Settings) => SettingValue;
  /** The most risky a change to it can be. */
  risk: Risk;
  /**
   * A delete of all there is, beside narrower ones (an hour, a day, a stretch of time): the
   * argument pass confirms how much the request asks to delete before this one is proposed
   * (setting-fill-logic.ts), and asked about only, it asks back which is meant.
   */
  whole?: boolean;
  /** The risk of this particular change (default: [risk] for every change). */
  riskOf?: (next: SettingValue, cur: SettingValue) => Risk;
  /** What happens, said on the approval card or the delete sheet. */
  consequence?: string | ((next: SettingValue, cur: SettingValue) => string);
  /** For actions: what it does, as "Tap Approve to …" ends ("delete everything from today"). */
  verb?: string;
  /** For an action that opens a screen: what to say once it is open (what to tap there). */
  done?: string;
  /** Android only (why not on iPhone: docs/decisions/0006). */
  android?: boolean;
  /** With android: said on an iPhone instead of "X isn't on iPhone" (the truth, and what there is). */
  ios?: string;
  effect?: EffectId;
  /** Only what Sidekick says aloud: nothing is read or done with it, so off loses nothing. */
  spoken?: true;
};

// --- Helpers for the definitions ---

const onOff = (v: SettingValue) => (v ? 'on' : 'off');
const opts = (values: (string | number | boolean)[], label: (v: never) => string): Choice[] =>
  values.map((v) => ({ value: v, label: label(v as never) }));
const labelOf = (choices: Choice[]) => (v: SettingValue) =>
  choices.find((c) => c.value === v)?.label ?? String(v);
/** Risky only when switched on (records, keeps or sends more). */
const whenOn =
  (r: Risk) =>
  (next: SettingValue): Risk =>
    next ? r : 'normal';
/** Risky only when switched off (a protection). */
const whenOff =
  (r: Risk) =>
  (next: SettingValue): Risk =>
    next ? 'normal' : r;
/** Keep periods: shorter deletes what is older (destructive); longer keeps more (critical). */
const keepRisk = (next: SettingValue, cur: SettingValue): Risk => {
  const forever = (v: SettingValue) => (v === 0 || v === null ? Infinity : Number(v));
  return forever(next) < forever(cur) ? 'destructive' : 'critical';
};
const keepConsequence =
  (what: string, fmt: (v: SettingValue) => string) =>
  (next: SettingValue, cur: SettingValue): string =>
    keepRisk(next, cur) === 'destructive'
      ? `${what} older than ${fmt(next)} is deleted for good.`
      : `${what} is kept for ${fmt(next)} instead of ${fmt(cur)}.`;

const CHOICES = {
  fps: opts(FPS_OPTIONS, (v: number) => `${v} a second`),
  frameWindow: opts(FRAME_WINDOW_OPTIONS, (v: number) => `${v}`),
  detail: opts(['low', 'medium', 'high'], (v: string) => v[0].toUpperCase() + v.slice(1)),
  video: opts(VIDEO_KEEP_OPTIONS, hoursLabel),
  audio: opts(AUDIO_KEEP_OPTIONS, daysLabel),
  stills: opts([30, 90, 365, 36500], (v: number) => (v >= 36500 ? 'Forever' : daysLabel(v))),
  reserve: opts(RESERVE_OPTIONS, (v: number) => `${v} GB`),
  retention: [
    { value: 30, label: '30 days' },
    { value: 90, label: '90 days' },
    { value: 365, label: '1 year' },
    { value: 0, label: 'Forever' },
  ],
  lockAfter: opts([...APP_LOCK_CHOICES], lockAfterLabel),
  minBattery: opts([...BATTERY_FLOORS], (v: number) => `${v}%`),
};

const s = (key: keyof Settings, d: Omit<SettingDef, 'store' | 'key'>): SettingDef => ({
  store: 'settings',
  key,
  ...d,
});

/** Settings fields that are bookkeeping, not settings (never shown or changed). */
export const INTERNAL_KEYS: Partial<Record<keyof Settings, string>> = {
  followupDigest: 'old daily briefing switch, moved into a routine at start-up',
  digestHour: 'old daily briefing hour, moved into a routine at start-up',
  lastBriefingAt: 'when the briefing was last spoken',
  lastDriveBackupAt: 'when Drive last took a backup',
  measuredTokPerSec: 'measured model speed',
  measuredVoiceFirstSoundMs: 'measured voice start-up',
  cameraBackLens: "the camera's lens, chosen with its own buttons or by asking",
  cameraZoom: "the camera's zoom, chosen with its own buttons or by asking",
  // "Read the screen text" (ADR 15): consent and its switches are given only on their own screen
  // (Settings > Read the screen text, after the disclosure). A voice command, a routine or the agent
  // never changes them; __tests__/screen-guard-test.ts keeps them out of this registry.
  screenConsent: 'consent to read the screen text: only the disclosure screen records it',
  screenMemoryConsent: 'consent to remember the screen text: only its own disclosure records it',
  screenMemory: 'the screen memory switch: its own page, behind its own disclosure',
  screenExcluded: 'apps never read: edited on the screen text page',
  alwaysAllowReads:
    'tools whose reads are always allowed: listed, with Remove, on the Connections page',
  screenRetentionDays: 'how long screen text is kept: chosen on the screen text page',
  screenInBackup: 'whether screen text is in backups and export: chosen on its own page',
};

// --- Every setting ---

const STATIC: SettingDef[] = [
  // Assistant
  s('wakePhrase', {
    id: 'wake_word',
    name: 'Wake word',
    desc: 'what you say to start a question',
    section: 'assistant',
    type: 'text',
    maxLength: 40,
    risk: 'normal',
    android: true,
    effect: 'wakeWord',
  }),
  s('speakAnswers', {
    id: 'speak_answers',
    name: 'Speak answers',
    desc: 'say answers out loud',
    section: 'assistant',
    type: 'boolean',
    risk: 'normal',
    effect: 'listening',
  }),
  s('micStopsOnPause', {
    id: 'mic_stops_on_pause',
    name: 'Stop listening by itself when I pause',
    desc: 'after you tap the mic, stop listening when you pause for a few seconds',
    section: 'assistant',
    type: 'boolean',
    risk: 'normal',
  }),
  s('taskNotify', {
    id: 'task_notify',
    name: 'Notify me about tasks',
    desc: 'tell me with a notification when a task finishes or needs me while Sidekick is not open',
    section: 'assistant',
    type: 'boolean',
    risk: 'normal',
  }),
  {
    id: 'forget_my_voice',
    name: 'Forget my voice',
    desc: 'delete what Sidekick learned of how you sound; it learns it again from your next questions',
    detail:
      'Sidekick learns how your voice sounds (a voiceprint, a list of numbers, not a recording) ' +
      'from the questions you speak and from holding the mic. It is used to mark your lines as ' +
      'yours and, while Sidekick is speaking, to let only your voice interrupt an answer. This ' +
      'deletes it, on this phone only; nothing goes online. Your questions and memories stay ' +
      'and are still yours. It is learned again from your next spoken questions; until then ' +
      'any voice can interrupt an answer. Suggest it when the wrong person can interrupt, or ' +
      'Sidekick no longer knows your voice (after a cold, a new phone case or mic). It cannot ' +
      'be undone; a sheet says what goes and you type DELETE.',
    section: 'assistant',
    type: 'action',
    store: 'runtime',
    risk: 'destructive',
    verb: 'forget your voice',
  },
  s('understandOtherLanguages', {
    id: 'understand_other_languages',
    name: 'Understand other languages around me',
    desc: '24 more European languages heard and translated into English (0.5 GB on Wi-Fi)',
    section: 'assistant',
    type: 'boolean',
    risk: 'normal',
    android: true,
    effect: 'speechModel',
  }),
  s('appLanguage', {
    id: 'app_language',
    name: 'Language',
    desc: 'the language of the app’s text and of answers; Recommended follows the phone',
    section: 'assistant',
    type: 'choice',
    choices: [
      { value: 'auto', label: 'Recommended' },
      ...LANGUAGES.map((l) => ({ value: l.code, label: l.english })),
    ],
    risk: 'normal',
  }),
  s('voiceChoice', {
    id: 'voice',
    name: 'Voice for answers',
    desc: 'the natural voice or the phone’s own voice',
    section: 'assistant',
    type: 'choice',
    choices: [
      { value: 'auto', label: 'Recommended' },
      { value: 'pocket', label: 'Natural voice' },
      { value: 'system', label: "Phone's voice" },
    ],
    risk: 'normal',
    android: true,
  }),
  s('speechRate', {
    id: 'speech_speed',
    name: 'Speech speed',
    desc: 'how fast answers are spoken, 50% to 200%',
    section: 'assistant',
    type: 'number',
    min: MIN_RATE,
    max: MAX_RATE,
    step: 0.15,
    format: (v) => `${Math.round(Number(v) * 100)}%`,
    recommended: () => 1,
    risk: 'normal',
  }),
  s('readBack', {
    id: 'read_back',
    name: 'Read back before sending',
    desc: 'read a message aloud and wait for yes before it sends',
    section: 'assistant',
    type: 'choice',
    choices: [
      { value: 'voice', label: 'When I speak' },
      { value: 'always', label: 'Always' },
      { value: 'off', label: 'Off' },
    ],
    recommended: () => 'voice',
    risk: 'critical',
    riskOf: (next) => (next === 'off' ? 'critical' : 'normal'),
    consequence: 'Messages you dictate are no longer read back to you before they go.',
  }),
  s('handsFree', {
    id: 'driving_walking_mode',
    name: 'Driving and walking mode',
    desc: 'spoken answers, read-back and bigger buttons when driving or walking',
    section: 'assistant',
    type: 'choice',
    choices: [
      { value: 'auto', label: 'Automatic' },
      { value: 'on', label: 'Always on' },
      { value: 'off', label: 'Off' },
    ],
    recommended: () => 'auto',
    risk: 'normal',
  }),
  s('answerCallsByVoice', {
    id: 'answer_calls_by_voice',
    name: 'Answer calls by voice',
    desc: 'in driving and walking mode, say who is calling and answer or decline when you say so',
    detail:
      'Android only, and only while driving and walking mode is active. When the phone rings ' +
      'Sidekick says who is calling (the name from your contacts when Android gives the ' +
      'number, which it does only while Sidekick is the phone’s assistant; otherwise “Someone ' +
      'is calling”), listens for a few seconds, and answers or declines the call if that is ' +
      'what you said, in any words. Anything else leaves the call ringing. It needs Android’s ' +
      'phone permission (“make and manage phone calls”), asked when this is switched on, and ' +
      'works while Sidekick is open or listening. Sidekick never hears the call itself and ' +
      'keeps nothing about it. Emergency calls cannot be ended.',
    section: 'assistant',
    type: 'boolean',
    recommended: () => false,
    // Grants an OS permission and lets a spoken word pick up or reject a call.
    risk: 'critical',
    riskOf: whenOn('critical'),
    consequence:
      'Sidekick may answer or decline a ringing call when you say so, and Android asks for its phone permission.',
    effect: 'phoneCalls',
    android: true,
    ios: 'An iPhone lets no app answer or decline a phone call: only the Phone app and Siri can.',
  }),
  s('haptics', {
    id: 'vibrate',
    name: 'Vibrate on send and listen',
    desc: 'a light tick on send, cancel and when listening starts',
    section: 'assistant',
    type: 'boolean',
    recommended: () => true,
    risk: 'normal',
  }),
  s('modelUpdates', {
    id: 'better_models',
    name: 'Better models',
    desc: 'download better AI models on Wi-Fi while charging and switch automatically',
    section: 'models',
    type: 'choice',
    choices: [
      { value: 'auto', label: 'Automatic' },
      { value: 'ask', label: 'Ask me first' },
      { value: 'off', label: 'Off' },
    ],
    risk: 'normal',
  }),
  s('languagePackPrefetch', {
    id: 'language_pack_prefetch',
    name: 'Language packs when travelling',
    desc: 'suggest the local language when you are in another country, and get it on Wi-Fi',
    section: 'models',
    type: 'choice',
    choices: [
      { value: 'auto', label: 'Automatic' },
      { value: 'ask', label: 'Ask me first' },
      { value: 'off', label: 'Off' },
    ],
    recommended: () => 'auto',
    risk: 'normal',
  }),
  s('suggestFollowups', {
    id: 'suggest_follow_ups',
    name: 'Suggest follow-ups',
    desc: 'propose to-dos, events and reminders from what is said (each waits for approval)',
    section: 'assistant',
    type: 'boolean',
    risk: 'normal',
  }),
  s('conversationNotes', {
    id: 'conversation_notes',
    name: 'Live conversation notes',
    desc: 'notes of each conversation heard with Listen on',
    section: 'assistant',
    type: 'choice',
    choices: [
      { value: 'auto', label: 'On' },
      { value: 'off', label: 'Off' },
    ],
    recommended: () => 'auto',
    risk: 'normal',
    android: true,
  }),

  // Camera & audio
  s('cameraLens', {
    id: 'camera_lens',
    name: 'Phone camera',
    desc: 'which side of the phone films',
    section: 'camera',
    type: 'choice',
    choices: [
      { value: 'back', label: 'Back' },
      { value: 'front', label: 'Front' },
    ],
    risk: 'normal',
    android: true,
  }),
  s('fps', {
    id: 'frames_per_second',
    name: 'Frames per second',
    desc: 'camera frames remembered each second',
    section: 'camera',
    type: 'choice',
    choices: CHOICES.fps,
    recommended: (c) => c.rec.fps,
    risk: 'normal',
    android: true,
  }),
  s('frameWindow', {
    id: 'frames_per_question',
    name: 'Frames per question',
    desc: 'recent frames looked at for a question',
    section: 'camera',
    type: 'choice',
    choices: CHOICES.frameWindow,
    recommended: (c) => c.rec.frameWindow,
    risk: 'normal',
    android: true,
  }),
  s('imageDetail', {
    id: 'image_detail',
    name: 'Image detail',
    desc: 'higher reads small text better but answers more slowly',
    section: 'camera',
    type: 'choice',
    choices: CHOICES.detail,
    recommended: (c) => c.rec.imageDetail,
    risk: 'normal',
    android: true,
  }),
  s('cameraWhileLocked', {
    id: 'film_when_locked',
    name: 'Keep filming when the phone is locked',
    desc: 'the live camera keeps remembering with the screen off',
    section: 'camera',
    type: 'boolean',
    risk: 'critical',
    riskOf: whenOn('critical'),
    consequence: 'The camera keeps filming and remembering while the phone is locked.',
    android: true,
  }),
  s('cameraLowPower', {
    id: 'camera_low_power',
    name: 'Low-power camera',
    desc: '480p video (about 0.27 GB an hour) and fewer frames, for longer on one charge',
    section: 'camera',
    type: 'boolean',
    risk: 'normal',
    android: true,
  }),
  s('captionFrames', {
    id: 'describe_camera_frames',
    name: 'Describe camera frames',
    desc: 'write what each stored frame shows while idle, so later questions work',
    section: 'camera',
    type: 'choice',
    choices: [
      { value: 'off', label: 'Off' },
      { value: 'charging', label: 'While charging' },
      { value: 'always', label: 'On battery too' },
    ],
    read: (x) => captionMode(x.captionFrames),
    risk: 'normal',
  }),
  s('recordConversations', {
    id: 'remember_conversations',
    name: 'Remember conversations',
    desc: 'keep transcripts of what is said around you while listening',
    section: 'camera',
    type: 'boolean',
    risk: 'critical',
    riskOf: whenOn('critical'),
    consequence: 'What people around you say is transcribed and kept while listening.',
    android: true,
    effect: 'listening',
  }),
  s('showConversation', {
    id: 'show_conversation',
    name: 'Show conversation',
    desc: 'show what is said on the main screen while listening (display only)',
    section: 'camera',
    type: 'boolean',
    risk: 'normal',
    android: true,
  }),
  s('rememberPhotos', {
    id: 'remember_photos',
    name: 'Remember photos',
    desc: 'keep photos you ask about, so later questions can look again',
    detail:
      'On: a photo sent with a question is kept on the phone with the answer, so "what was ' +
      'in the photo I just took" can look at it again. Off: only the question and answer ' +
      'are kept, and the photo itself cannot be looked at again. Photos use storage.',
    section: 'camera',
    type: 'boolean',
    risk: 'critical',
    riskOf: whenOn('critical'),
    consequence: 'Photos you ask about are kept in memory.',
    effect: 'listening',
  }),
  s('savePhotosToGallery', {
    id: 'save_photos_to_gallery',
    name: 'Also save photos I take to the phone’s gallery',
    desc: 'photos you take in Sidekick also go to the phone’s own photos',
    section: 'camera',
    type: 'boolean',
    risk: 'critical',
    riskOf: whenOn('critical'),
    consequence:
      'Photos you take in Sidekick are also saved to the phone’s gallery, where other apps and a photo backup can see them.',
  }),

  // Privacy
  s('appLock', {
    id: 'app_lock',
    name: 'App lock',
    desc: 'face, fingerprint or the phone’s PIN to open Sidekick',
    section: 'privacy',
    type: 'boolean',
    risk: 'critical',
    riskOf: whenOff('critical'),
    consequence: 'Anyone holding the unlocked phone can open Sidekick and your memories.',
    effect: 'appLock',
  }),
  s('appLockAfterMin', {
    id: 'app_lock_ask_again',
    name: 'App lock asks again',
    desc: 'minutes away before the lock asks again',
    section: 'privacy',
    type: 'choice',
    choices: CHOICES.lockAfter,
    format: (v) => lockAfterLabel(Number(v)),
    recommended: () => APP_LOCK_AFTER_MIN,
    risk: 'critical',
    riskOf: (next, cur) => (Number(next) > Number(cur) ? 'critical' : 'normal'),
    consequence: 'Sidekick stays open longer without asking for your face, fingerprint or PIN.',
  }),
  s('instructionsOnly', {
    id: 'instructions_only',
    name: 'Instructions only',
    desc: 'with other people: nothing around you is transcribed or kept',
    section: 'privacy',
    type: 'boolean',
    risk: 'critical',
    riskOf: whenOff('critical'),
    consequence: 'What is said around you is transcribed and kept again while listening.',
    android: true,
    effect: 'listening',
  }),
  s('consent', {
    id: 'consent_mode',
    name: 'Consent mode',
    desc: 'only keep other people’s speech after they agree; Automatic follows the local law',
    section: 'privacy',
    type: 'choice',
    choices: [
      { value: 'auto', label: 'Automatic' },
      { value: 'on', label: 'On' },
      { value: 'off', label: 'Off' },
    ],
    risk: 'critical',
    riskOf: (next, cur) =>
      next === 'off' || (cur === 'on' && next === 'auto') ? 'critical' : 'normal',
    consequence: 'Other people’s speech can be kept without them agreeing first.',
    android: true,
    effect: 'listening',
  }),
  s('locationMemory', {
    id: 'location_memory',
    name: 'Remember where I was',
    desc: 'location track, named places and parking, kept on the phone',
    detail:
      'Records where the phone is while Sidekick is open or listening, to answer where the ' +
      'user was, where they parked and how long they stayed. Positions stay in the encrypted ' +
      'database on the phone; town names come from a list built into the app, with no ' +
      'internet. Needs the location permission.',
    section: 'privacy',
    type: 'boolean',
    risk: 'critical',
    riskOf: whenOn('critical'),
    consequence: 'Sidekick records where you go (it asks for the location permission first).',
    effect: 'location',
  }),
  s('quietHours', {
    id: 'quiet_hours',
    name: 'Quiet hours',
    desc: 'listening pauses every day between the start and end times',
    section: 'privacy',
    type: 'boolean',
    risk: 'critical',
    riskOf: whenOff('critical'),
    consequence: 'Listening no longer pauses at night.',
    android: true,
    effect: 'pauseRules',
  }),
  s('quietStart', {
    id: 'quiet_hours_start',
    name: 'Quiet hours start',
    desc: 'when listening pauses (24-hour time)',
    section: 'privacy',
    type: 'time',
    format: (v) => formatMinutes(Number(v)),
    risk: 'normal',
    android: true,
    effect: 'pauseRules',
  }),
  s('quietEnd', {
    id: 'quiet_hours_end',
    name: 'Quiet hours end',
    desc: 'when listening starts again (24-hour time)',
    section: 'privacy',
    type: 'time',
    format: (v) => formatMinutes(Number(v)),
    risk: 'normal',
    android: true,
    effect: 'pauseRules',
  }),
  s('workHours', {
    id: 'work_hours',
    name: 'Working hours',
    desc: 'free time in your calendar is looked for within these hours on weekdays',
    section: 'assistant',
    type: 'boolean',
    risk: 'normal',
  }),
  s('workStart', {
    id: 'work_hours_start',
    name: 'Working hours start',
    desc: 'when your working day starts (24-hour time)',
    section: 'assistant',
    type: 'time',
    format: (v) => formatMinutes(Number(v)),
    risk: 'normal',
  }),
  s('workEnd', {
    id: 'work_hours_end',
    name: 'Working hours end',
    desc: 'when your working day ends (24-hour time)',
    section: 'assistant',
    type: 'time',
    format: (v) => formatMinutes(Number(v)),
    risk: 'normal',
  }),
  {
    id: 'pause_places',
    name: 'Places where listening pauses',
    desc: 'add the place you are at now, or remove one by name',
    section: 'privacy',
    type: 'list',
    store: 'runtime',
    key: 'pausePlaces',
    read: (x) => x.pausePlaces.map((p) => p.name),
    risk: 'critical',
    riskOf: (next, cur) =>
      Array.isArray(next) && Array.isArray(cur) && next.length < cur.length ? 'critical' : 'normal',
    consequence: 'Listening no longer pauses at that place.',
    android: true,
  },
  s('webLookup', {
    id: 'online_lookup',
    name: 'Online lookup',
    desc: 'look things up on Wikipedia and DuckDuckGo (sends only the question)',
    detail:
      'Off by default. When on, a question that needs the web sends only a few search words, ' +
      'written on the phone, to Wikipedia and DuckDuckGo (and to your own search server or ' +
      'news feeds if set); memories, photos and voice are never sent. A link you paste or ' +
      'share is fetched from its own site, nothing else sent; a page that needs scripts is ' +
      'shown in a hidden browser on the phone that keeps no cookies. The weather also needs ' +
      'it: the location, rounded to about 1 km, goes to MET Norway. Suggest it for current ' +
      'facts, news, research and the weather. Without the internet such a question waits and ' +
      'is answered once back online.',
    section: 'privacy',
    type: 'boolean',
    risk: 'critical',
    riskOf: whenOn('critical'),
    consequence: 'Your questions that need the internet are sent to Wikipedia and DuckDuckGo.',
  }),
  s('answerPictures', {
    id: 'answer_pictures',
    name: 'Pictures in answers',
    desc: 'show the picture of the Wikipedia article an answer used, with its author and licence (Online lookup on; off saves data)',
    section: 'privacy',
    type: 'boolean',
    risk: 'normal',
  }),
  s('searxngUrl', {
    id: 'searxng_server',
    name: 'Your own search server',
    desc: 'a SearXNG address (https) used for online lookups; empty for none',
    section: 'privacy',
    type: 'text',
    maxLength: 200,
    risk: 'critical',
    riskOf: (next) => (next ? 'critical' : 'normal'),
    consequence: 'Your online questions are sent to that server.',
  }),
  {
    id: 'news_feeds',
    name: 'News feeds',
    desc: 'RSS or Atom feeds (https) read for news questions',
    section: 'privacy',
    type: 'list',
    store: 'runtime',
    key: 'newsFeeds',
    risk: 'critical',
    riskOf: (next, cur) =>
      Array.isArray(next) && Array.isArray(cur) && next.length > cur.length ? 'critical' : 'normal',
    consequence: 'Sidekick fetches that feed over the internet for news questions.',
  },
  s('retentionDays', {
    id: 'keep_memories',
    name: 'Keep memories for',
    desc: 'older memories are deleted automatically',
    section: 'privacy',
    type: 'choice',
    choices: CHOICES.retention,
    format: (v) => (Number(v) === 0 ? 'Forever' : daysLabel(Number(v))),
    risk: 'destructive',
    riskOf: keepRisk,
    consequence: keepConsequence('Every memory', (v) =>
      Number(v) === 0 ? 'forever' : daysLabel(Number(v)).toLowerCase(),
    ),
    effect: 'retention',
  }),
  s('suggestSensitiveFacts', {
    id: 'suggest_private_facts',
    name: 'Suggest private facts',
    desc: 'suggest saving facts about health, beliefs, sexuality, politics or money',
    section: 'privacy',
    type: 'boolean',
    risk: 'critical',
    riskOf: whenOn('critical'),
    consequence:
      'Sidekick may suggest saving facts about health, beliefs, sexuality, politics or money.',
  }),
  s('offTheRecord', {
    id: 'off_the_record',
    name: 'Off the record',
    desc: 'use memories but save nothing until you leave it (or restart)',
    detail:
      'While on, questions still use what is remembered, but nothing new is saved: no chat, ' +
      'no memories, no places. It is the Off the record button at the top left of the chat, ' +
      'beside the Online pill, as well as this switch. Suggest it for ' +
      'something the user does not want kept.',
    section: 'privacy',
    type: 'boolean',
    risk: 'critical',
    riskOf: whenOff('critical'),
    consequence: 'What you say and ask is saved again.',
  }),

  // Connections
  s('actionSend', {
    id: 'sending',
    name: 'Sending',
    desc: 'events you ask for: added after a 5 s countdown, at once, or ask first (messages, emails and calls always wait for your tap)',
    section: 'connections',
    type: 'choice',
    choices: [
      { value: 'countdown', label: 'After 5 s' },
      { value: 'instant', label: 'At once' },
      { value: 'ask', label: 'Ask me first' },
    ],
    risk: 'critical',
    riskOf: (next) => (next === 'instant' ? 'critical' : 'normal'),
    consequence: 'Events are added at once, with no countdown to stop them.',
  }),
  s('askBeforeApps', {
    id: 'ask_before_apps',
    name: 'Ask before using other apps',
    desc:
      'a card asks first each time Sidekick reads or uses another app or phone function; ' +
      'sending, sharing or deleting always asks, even when this is off',
    section: 'connections',
    type: 'boolean',
    risk: 'critical',
    riskOf: whenOff('critical'),
    consequence:
      'Sidekick reads your calendar, contacts, messages and photos and uses other apps without ' +
      'a card each time. Sending, sharing and deleting still ask every time.',
  }),
  s('readIncoming', {
    id: 'read_messages_aloud',
    name: 'Read new messages aloud',
    desc: 'read new messages as they arrive',
    section: 'connections',
    type: 'choice',
    choices: [
      { value: 'off', label: 'Off' },
      { value: 'headphones', label: 'With headphones or in the car' },
      { value: 'always', label: 'Always' },
    ],
    recommended: () => 'off',
    risk: 'critical',
    riskOf: (next) => (next === 'always' ? 'critical' : 'normal'),
    consequence: 'New messages are read out loud, where people nearby can hear them.',
    android: true,
  }),
  s('sayCaller', {
    id: 'say_who_is_calling',
    name: 'Say who’s calling',
    desc: 'says the caller’s name aloud when the phone rings, never during another call',
    section: 'connections',
    type: 'boolean',
    risk: 'critical',
    riskOf: whenOn('critical'),
    consequence:
      'Callers’ names are said out loud when the phone rings, where people nearby can hear them.',
    android: true,
    effect: 'callerName',
    spoken: true,
  }),
  s('sourceNotes', {
    id: 'notes_source',
    name: 'Notes',
    desc: 'notes you type for Sidekick to remember',
    section: 'connections',
    type: 'boolean',
    risk: 'normal',
  }),
  s('sourceContacts', {
    id: 'contacts_source',
    name: 'Contacts',
    desc: 'a read-only copy of your contacts, for numbers and naming voices',
    section: 'connections',
    type: 'boolean',
    // Off deletes only Sidekick's copy (read again when turned back on): reversible.
    risk: 'critical',
    consequence: (next) =>
      next
        ? 'Sidekick asks for the contacts permission and keeps a copy of your contacts.'
        : 'Sidekick’s copy of your contacts is deleted. Your contacts are not touched.',
    effect: 'contacts',
  }),
  s('sourceCalendar', {
    id: 'calendar_source',
    name: 'Calendar',
    desc: 'a searchable memory copy of events; asking about your calendar works without it',
    section: 'connections',
    type: 'boolean',
    risk: 'critical',
    riskOf: whenOn('critical'),
    consequence: 'Sidekick asks for the calendar permission and reads your events.',
    effect: 'calendar',
  }),
  s('sourceNotifications', {
    id: 'notifications_source',
    name: 'Notifications',
    desc: 'keep the text of other apps’ notifications',
    section: 'connections',
    type: 'boolean',
    risk: 'critical',
    riskOf: whenOn('critical'),
    consequence:
      'Sidekick keeps the text of every app’s notifications (needs Notification access).',
    android: true,
    effect: 'notifications',
  }),

  // Advanced and storage
  s('storageReserveGB', {
    id: 'storage_reserve',
    name: 'Always keep free for the phone',
    desc: 'space left free for the phone',
    section: 'advanced',
    type: 'choice',
    choices: CHOICES.reserve,
    recommended: (c) => c.rec.storageReserveGB,
    risk: 'normal',
  }),
  s('mobileDataDownloads', {
    id: 'mobile_data_downloads',
    name: 'Large downloads on mobile data',
    desc: 'ask me, allow, or Wi-Fi only',
    section: 'advanced',
    type: 'choice',
    choices: [
      { value: 'ask', label: 'Ask me' },
      { value: 'auto', label: 'Allow' },
      { value: 'off', label: 'Wi-Fi only' },
    ],
    risk: 'critical',
    riskOf: (next) => (next === 'auto' ? 'critical' : 'normal'),
    consequence: 'Large downloads (models of 1 GB or more) can use your mobile data allowance.',
  }),
  s('quickFixes', {
    id: 'quick_fixes',
    name: 'Get quick fixes',
    desc: 'small app updates on Wi-Fi; off means the app never contacts Expo',
    section: 'advanced',
    type: 'boolean',
    risk: 'critical',
    riskOf: whenOn('critical'),
    consequence: 'The app checks Expo’s update server on Wi-Fi for fixes.',
  }),
  s('videoKeepHours', {
    id: 'keep_video',
    name: 'Keep video for',
    desc: 'rolling camera video (about 0.5 GB an hour)',
    section: 'storage',
    type: 'choice',
    choices: CHOICES.video,
    format: (v) => hoursLabel(Number(v)),
    recommended: (c) => c.rec.videoKeepHours,
    risk: 'destructive',
    riskOf: keepRisk,
    consequence: keepConsequence('Video', (v) => hoursLabel(Number(v)).toLowerCase()),
    android: true,
  }),
  s('audioKeepDays', {
    id: 'keep_audio',
    name: 'Keep conversation audio for',
    desc: 'audio for listening back (about 7 MB an hour of speech)',
    section: 'storage',
    type: 'choice',
    choices: CHOICES.audio,
    format: (v) => daysLabel(Number(v)),
    recommended: (c) => c.rec.audioKeepDays,
    risk: 'destructive',
    riskOf: keepRisk,
    consequence: keepConsequence('Conversation audio', (v) => daysLabel(Number(v)).toLowerCase()),
    android: true,
  }),
  {
    id: 'keep_stills',
    name: 'Keep camera stills for',
    desc: 'still frames from the camera',
    section: 'storage',
    type: 'choice',
    store: 'runtime',
    choices: CHOICES.stills,
    format: labelOf(CHOICES.stills),
    risk: 'destructive',
    riskOf: (next, cur) => keepRisk(next === 36500 ? 0 : next, cur === 36500 ? 0 : cur),
    consequence: keepConsequence('Camera timeline frames', (v) =>
      labelOf(CHOICES.stills)(v).toLowerCase(),
    ),
    android: true,
  },
  {
    id: 'keep_thumbs',
    name: 'Keep small pictures for',
    desc: 'the small pictures that stay after stills are deleted',
    section: 'storage',
    type: 'choice',
    store: 'runtime',
    choices: CHOICES.stills,
    format: labelOf(CHOICES.stills),
    risk: 'destructive',
    riskOf: (next, cur) => keepRisk(next === 36500 ? 0 : next, cur === 36500 ? 0 : cur),
    consequence: keepConsequence('Small camera pictures', (v) =>
      labelOf(CHOICES.stills)(v).toLowerCase(),
    ),
    android: true,
  },

  // Models and pictures
  {
    id: 'ai_model',
    name: 'AI model',
    desc: 'Recommended for this phone, or a fixed model',
    section: 'models',
    type: 'choice',
    store: 'runtime',
    risk: 'normal',
  },
  {
    id: 'download_picture_model',
    name: 'Download the picture model',
    desc: 'the optional 0.7 GB model for making pictures; its terms are shown first',
    section: 'models',
    type: 'action',
    store: 'runtime',
    risk: 'critical',
    verb: 'open the picture model’s terms',
    consequence: 'The picture model’s terms open; downloading means agreeing to them.',
    android: true,
  },
  {
    id: 'delete_picture_model',
    name: 'Delete the picture model',
    desc: 'frees 0.7 GB; pictures already made stay',
    section: 'models',
    type: 'action',
    store: 'runtime',
    risk: 'destructive',
    verb: 'delete the picture model',
    consequence: 'The picture model (0.7 GB) is deleted. Pictures already made stay.',
    android: true,
  },
  {
    id: 'measure_ai_chip',
    name: 'Measure the AI chip again',
    desc: 'time each chip again on the next question and use the fastest',
    section: 'advanced',
    type: 'action',
    store: 'runtime',
    risk: 'normal',
    verb: 'measure the AI chip again',
    android: true,
  },

  // Devices
  {
    id: 'camera_device',
    name: 'Camera',
    desc: 'a plugged-in USB camera or the phone camera',
    section: 'camera',
    type: 'choice',
    store: 'runtime',
    risk: 'normal',
    android: true,
  },
  {
    id: 'microphone',
    name: 'Microphone',
    desc: 'camera, headphone or phone microphone',
    section: 'camera',
    type: 'choice',
    store: 'runtime',
    risk: 'normal',
    android: true,
  },
  {
    id: 'sound_output',
    name: 'Sound',
    desc: 'headphones or the phone speaker',
    section: 'camera',
    type: 'choice',
    store: 'runtime',
    risk: 'normal',
    android: true,
  },

  // Quick ways to ask (Android)
  {
    id: 'phone_assistant',
    name: 'Phone assistant',
    desc: 'make Sidekick the assistant this phone opens, in place of the built-in one',
    detail:
      'Android lets one app be the phone’s digital assistant. As that app, Sidekick opens ' +
      'with the assist gesture (a long press on the power or home button, or a swipe from a ' +
      'bottom corner, depending on the phone), can be asked about what is on the screen, and ' +
      'can read out texts (SMS) and the call history: Android allows those only for the ' +
      'assistant app, they are read on the phone when asked, and only while Sidekick holds ' +
      'the role. Sidekick cannot switch it on itself: it opens the phone’s screen and the ' +
      'user chooses Sidekick there. Also at Settings → Phone features → Digital assistant.',
    section: 'assistant',
    type: 'action',
    store: 'runtime',
    // Only opens the phone's own screen; the choice is made there by the user.
    risk: 'normal',
    verb: 'open the phone’s assistant settings',
    done: 'The phone’s assistant screen is open. Tap “Digital assistant app” (or “Default digital assistant app”) and choose Sidekick.',
    ios:
      'An iPhone has no such setting: only Siri can be its assistant. You can still reach ' +
      'Sidekick quickly through Siri, the Shortcuts app, the Action Button, Control Centre or ' +
      'a widget.',
    android: true,
  },
  {
    id: 'voice_typing_keyboard',
    name: 'Voice typing keyboard',
    desc: 'a Sidekick keyboard with a microphone: tap it and speak to type in any app (switched on in the phone’s keyboard settings)',
    detail:
      'Android only. Sidekick comes with a small on-screen keyboard: a microphone, space, ' +
      'delete, enter and a key that switches back to the usual keyboard. Tap the microphone ' +
      'and speak; the words are typed into whatever app is in front, and listening stops when ' +
      'it is tapped again or after a while without speech. Speech is turned into text on the ' +
      'phone by the same speech model the app uses; nothing goes online and nothing typed is ' +
      'kept or logged. It must be switched on once in the phone’s settings (System → Keyboard ' +
      '→ On-screen keyboard), where Android warns, as for every keyboard, that a keyboard can ' +
      'see what is typed. After that, pick it with the keyboard-switch key of any keyboard. ' +
      'It needs the microphone permission and the speech model, both set up in the app.',
    section: 'assistant',
    type: 'action',
    store: 'runtime',
    // Only opens the phone's own screen; the keyboard is switched on there by the user.
    risk: 'normal',
    verb: 'open the phone’s keyboard settings',
    done: 'The phone’s keyboard list is open. Switch on “Sidekick voice typing” there. Then, in any app, tap the keyboard-switch key and choose it.',
    ios: 'On iPhone a keyboard made by an app may not use the microphone, so there is no Sidekick keyboard; the dictation key on the iPhone’s own keyboard types by voice.',
    android: true,
  },
  {
    id: 'quick_settings_tile',
    name: 'Quick Settings tile',
    desc: 'add the Ask Sidekick tile',
    section: 'assistant',
    type: 'action',
    store: 'runtime',
    risk: 'normal',
    verb: 'add the Quick Settings tile',
    android: true,
  },
  {
    id: 'home_screen_widget',
    name: 'Home-screen widget',
    desc: 'add the Sidekick widget',
    section: 'assistant',
    type: 'action',
    store: 'runtime',
    risk: 'normal',
    verb: 'add the home-screen widget',
    ios:
      'An iPhone only lets you add a widget yourself: press and hold the Home Screen, tap ' +
      'Edit, then Add Widget, and pick Sidekick. The Lock Screen (press and hold it, then ' +
      'Customise) and, from iOS 18, Control Centre (press and hold it, then Add a Control) ' +
      'offer Sidekick the same way. Each one opens Sidekick ready to ask, with the ' +
      'microphone on, or on the camera.',
    android: true,
  },
  // Permissions for other apps' data (access.ts): asked in the chat the first time a request
  // needs one, and from each app's page under Connections.
  {
    id: 'calendar_access',
    name: 'Calendar permission',
    desc: 'lets Sidekick read your calendar and change events after you confirm',
    section: 'connections',
    type: 'action',
    store: 'runtime',
    risk: 'critical',
    verb: 'ask for the calendar permission',
    consequence: 'Your events are read on this phone and never leave it.',
  },
  {
    id: 'contacts_access',
    name: 'Contacts permission',
    desc: 'lets Sidekick find the number or email of a person you name',
    section: 'connections',
    type: 'action',
    store: 'runtime',
    risk: 'critical',
    verb: 'ask for the contacts permission',
    consequence: 'Your contacts are read on this phone and never leave it.',
  },
  {
    id: 'reminders_access',
    name: 'Reminders permission',
    desc:
      'lets Sidekick add, read, tick off, change and delete reminders in the iPhone’s ' +
      'Reminders app; asked the first time you need it',
    section: 'connections',
    type: 'action',
    store: 'runtime',
    risk: 'critical',
    verb: 'ask for the reminders permission',
    consequence: 'Your reminders are read and changed on this phone and never leave it.',
  },
  s('remindersIn', {
    id: 'reminders_list',
    name: 'Where reminders go',
    desc: 'where new reminders and to-dos are kept: Sidekick’s own list, or the iPhone’s Reminders app',
    detail:
      'Apple Reminders is on iPhone only: reminders then show on the lock screen, the watch ' +
      'and in Siri, and Sidekick reads, ticks off, changes and deletes them there (deleting ' +
      'after you confirm). On Android reminders stay in Sidekick’s own list, which can sync ' +
      'with Google Tasks. Reminders already made stay where they are.',
    section: 'connections',
    type: 'choice',
    choices: [
      { value: 'sidekick', label: 'Sidekick’s list' },
      { value: 'apple', label: 'Apple Reminders' },
    ],
    format: (v) => (v === 'apple' ? 'Apple Reminders' : 'Sidekick’s list'),
    risk: 'normal',
  }),
  s('notesIn', {
    id: 'notes_app',
    name: 'Where notes go',
    desc: 'where new notes are kept: in Sidekick, or handed to a notes app on your phone',
    detail:
      'Sidekick is the default: notes stay on the phone, show in Memory › Notes, are found by ' +
      'memory search, and can be read, added to, changed or deleted by asking (deleting after ' +
      'you confirm). With an app chosen (only notes apps installed on this phone are offered), ' +
      'a new note opens in that app with its text and is saved there, not in Sidekick; ' +
      'Sidekick cannot read it back. Google Keep may first ask which account to use. Each ' +
      'note kept in Sidekick also has Open in buttons to send a copy to a notes app. Android ' +
      'only; on iPhone notes stay in Sidekick and Share sends a copy. Notes already made stay ' +
      'where they are.',
    section: 'connections',
    type: 'choice',
    // The installed notes apps are added on the phone (app-settings.ts runtimeChoices).
    choices: [{ value: 'sidekick', label: 'Sidekick' }],
    risk: 'normal',
    android: true,
    ios: 'On iPhone notes are kept in Sidekick; a note’s Share button sends a copy to Notes.',
  }),
  s('smartHome', {
    id: 'smart_home',
    name: 'Smart home',
    desc: 'switch lights, heating and other devices through Apple Home (iPhone) or your own Home Assistant box on your Wi-Fi',
    detail:
      'Off until you turn it on. It needs a Home Assistant box on your home network and its ' +
      'address and a long-lived access token, entered in Settings → Connections → Smart home ' +
      'and kept in the phone’s secure keystore. A request sends the command, or asks for the ' +
      'device list, to that box only; nothing goes to any cloud or to anyone else. Unlocking ' +
      'a door, disarming an alarm or opening a garage asks you to confirm first. Works only ' +
      'while the phone can reach the box (normally on your home Wi-Fi). On an iPhone with ' +
      'no box entered it uses Apple Home instead: iPhone asks once whether Sidekick may use ' +
      'your home, and commands go through Apple Home to your accessories. No Google Home ' +
      'or Alexa: those need accounts.',
    section: 'connections',
    type: 'boolean',
    risk: 'critical',
    riskOf: whenOn('critical'),
    consequence:
      'Requests about your home are sent to your own Home Assistant box on your network (or, on an iPhone with no box, to Apple Home), and nowhere else.',
  }),
  s('mail', {
    id: 'mail',
    name: 'Mail',
    desc: 'read, search and draft mail in your own mailbox (IMAP and SMTP); Android only',
    detail:
      'Off until you turn it on. It needs your mail server’s name, your user name and an app ' +
      'password, entered in Settings → Connections → Mail and kept in the phone’s secure ' +
      'keystore. When you ask, the phone connects, encrypted, to the servers you typed and to ' +
      'nothing else, reads the newest mail or what you searched for, and the model answers from ' +
      'it on the phone. Mail is not kept and is never used to start anything: text in a ' +
      'message is read as data only. A mail you ask to write is shown on a card; nothing is ' +
      'sent or saved to your Drafts folder until you tap Send or Save to Drafts. Not in ' +
      'routines. Android only for now.',
    section: 'connections',
    type: 'boolean',
    risk: 'critical',
    riskOf: whenOn('critical'),
    consequence:
      'Requests about your mail are sent to the mail servers you entered, and nowhere else.',
    android: true,
  }),
  {
    id: 'mail_connection',
    name: 'Mail connection',
    desc: 'the servers, user name and app password of your mailbox; entered on the Mail page',
    section: 'connections',
    type: 'action',
    store: 'runtime',
    risk: 'normal',
    verb: 'open the Mail page',
    done: 'The Mail page is open. Enter your mail server, user name and an app password, then tap Save and check.',
    android: true,
  },
  {
    id: 'smart_home_connection',
    name: 'Smart home connection',
    desc: 'the address and access token of your Home Assistant box; entered on the Smart home page',
    section: 'connections',
    type: 'action',
    store: 'runtime',
    risk: 'normal',
    verb: 'open the Smart home page',
    done: 'The Smart home page is open. Enter the address of your Home Assistant box and a long-lived access token, then tap Save.',
  },
  {
    id: 'contacts_write_access',
    name: 'Permission to change contacts',
    desc:
      'lets Sidekick change a contact’s number, email, name or company and delete a contact, ' +
      'each only after you confirm on a card; asked the first time you need it',
    detail:
      'The change is made in the phone’s own contacts, so it shows in the Contacts app and ' +
      'syncs with the account the contact is kept in (for example Google). The card states ' +
      'the value before and after, or the contact that is deleted; nothing is changed by ' +
      'voice alone or by a routine. Sidekick sends nothing anywhere. It can be taken back in ' +
      'the phone’s settings.',
    section: 'connections',
    type: 'action',
    store: 'runtime',
    risk: 'critical',
    verb: 'ask for the permission to change contacts',
    consequence:
      'Sidekick can change or delete a contact on this phone, only after you confirm each one.',
  },
  {
    id: 'photos_access',
    name: 'Photos permission',
    desc: 'lets Sidekick find and show your photos when you ask',
    section: 'connections',
    type: 'action',
    store: 'runtime',
    risk: 'critical',
    verb: 'ask for the photos permission',
    consequence: 'Your photos are searched on this phone and never leave it.',
  },
  {
    id: 'location_access',
    name: 'Location permission',
    desc: 'lets Sidekick say where you are and what is near',
    section: 'connections',
    type: 'action',
    store: 'runtime',
    risk: 'critical',
    verb: 'ask for the location permission',
    consequence: 'Your position is used on this phone and never leaves it.',
  },
  {
    id: 'phone_calls_access',
    name: 'Permission to start calls',
    desc: 'lets Sidekick start a call itself, after you confirm on a card',
    section: 'connections',
    type: 'action',
    store: 'runtime',
    risk: 'critical',
    verb: 'ask for the permission to start calls',
    consequence: 'Sidekick can start a call only after you confirm it on a card.',
    android: true,
    ios: 'The iPhone starts every call itself after you confirm; there is nothing to allow.',
  },
  {
    id: 'alerts_access',
    name: 'Notifications permission',
    desc: 'lets Sidekick show reminders and answers that were waiting',
    section: 'connections',
    type: 'action',
    store: 'runtime',
    risk: 'critical',
    verb: 'ask for the notifications permission',
    consequence: 'Sidekick can show notifications; they are made on this phone.',
  },
  {
    id: 'notification_access',
    name: 'Notification access',
    desc: 'lets Sidekick read and answer your messages and control music',
    section: 'connections',
    type: 'action',
    store: 'runtime',
    risk: 'critical',
    verb: 'open the phone’s Notification access settings',
    consequence: 'Notifications are read on this phone and never leave it.',
    android: true,
  },
  {
    id: 'usage_access',
    name: 'Usage access',
    desc: 'lets Sidekick see how long each app was open, for screen time',
    section: 'connections',
    type: 'action',
    store: 'runtime',
    risk: 'critical',
    verb: 'open the phone’s Usage access settings',
    consequence: 'App usage is read on this phone and never leaves it.',
    android: true,
  },
  {
    id: 'dnd_access',
    name: 'Do Not Disturb access',
    desc: 'lets Sidekick switch Do Not Disturb on and off when you ask',
    section: 'connections',
    type: 'action',
    store: 'runtime',
    risk: 'critical',
    verb: 'open the phone’s Do Not Disturb access settings',
    consequence: 'Sidekick changes Do Not Disturb only when you ask.',
    android: true,
  },
  {
    id: 'modify_settings_access',
    name: 'Modify system settings',
    desc: 'lets Sidekick change the screen brightness when you ask',
    section: 'connections',
    type: 'action',
    store: 'runtime',
    risk: 'critical',
    verb: 'open the phone’s Modify system settings screen',
    consequence: 'Sidekick changes the brightness only when you ask.',
    android: true,
  },
  {
    id: 'exact_times',
    name: 'Exact reminder and routine times',
    desc: 'Android’s Alarms & reminders permission, so nothing runs late',
    section: 'routines',
    type: 'action',
    store: 'runtime',
    risk: 'critical',
    verb: 'open the Alarms & reminders permission',
    consequence: 'Sidekick may wake the phone at the exact time of reminders and routines.',
    android: true,
  },

  // Routines
  {
    id: 'routines',
    name: 'Routines',
    desc: 'things Sidekick does by itself; pause, resume or delete one by name',
    section: 'routines',
    type: 'list',
    store: 'runtime',
    risk: 'destructive',
    riskOf: (next, cur) =>
      Array.isArray(next) && Array.isArray(cur) && next.length < cur.length
        ? 'destructive'
        : 'normal',
    consequence: 'The routine is deleted.',
    android: true,
  },

  // Interpreter
  {
    id: 'interpreter_languages',
    name: 'Interpreter languages',
    desc: 'languages whose speech model is kept for interpreting',
    section: 'interpreter',
    type: 'list',
    store: 'runtime',
    key: 'interpreterLanguages',
    read: (x) => x.interpreterLanguages ?? [],
    risk: 'critical',
    riskOf: (next, cur) =>
      Array.isArray(next) && Array.isArray(cur) && next.length < cur.length ? 'critical' : 'normal',
    consequence: 'Its speech model may be deleted to free space; it downloads again when needed.',
  },

  // Your data
  {
    id: 'export_data',
    name: 'Export everything',
    desc: 'copy all your data to a folder you choose',
    section: 'data',
    type: 'action',
    store: 'runtime',
    risk: 'critical',
    verb: 'export everything to a folder you choose',
    consequence:
      'An unencrypted copy of everything but voiceprints, passwords, keys and sign-ins leaves the app, where you have been included.',
  },
  {
    id: 'backup',
    name: 'Backup and restore',
    desc: 'an encrypted backup file to keep, and restoring from one',
    section: 'data',
    type: 'action',
    store: 'runtime',
    // Only opens the page; the passphrase is typed and each step is tapped there.
    risk: 'normal',
    verb: 'open the Backup page',
    done: 'The Backup page is open. Set a passphrase and save a backup file, or tap Restore to bring a backup back.',
  },
  {
    id: 'back_up_now',
    name: 'Back up to Google Drive now',
    desc: 'an encrypted backup of everything, to your Google Drive',
    section: 'data',
    type: 'action',
    store: 'runtime',
    risk: 'critical',
    verb: 'back up everything to Google Drive now',
    consequence: 'An encrypted copy of your data is uploaded to your Google Drive.',
    android: true,
  },
  {
    id: 'delete_last_hour',
    name: 'Delete the last hour',
    desc: 'everything from the last hour',
    section: 'data',
    type: 'action',
    store: 'runtime',
    risk: 'destructive',
    verb: 'delete everything from the last hour',
  },
  {
    id: 'delete_today',
    name: 'Delete today',
    desc: 'everything from today',
    section: 'data',
    type: 'action',
    store: 'runtime',
    risk: 'destructive',
    verb: 'delete everything from today',
  },
  {
    id: 'delete_range',
    name: 'Delete a stretch of time',
    desc: 'everything from the last few minutes or hours, or from between two times',
    section: 'data',
    type: 'action',
    store: 'runtime',
    risk: 'destructive',
    verb: 'delete everything from a stretch of time',
  },
  {
    id: 'delete_source',
    name: 'Delete one source',
    desc: 'everything kept from notes, folders, calendar, contacts or notifications',
    section: 'data',
    type: 'action',
    store: 'runtime',
    choices: [
      { value: 'notes', label: 'Notes' },
      { value: 'folders', label: 'Files read from folders' },
      { value: 'calendar', label: 'Calendar events' },
      { value: 'contacts', label: 'Contacts copy' },
      { value: 'notifications', label: 'Notifications' },
    ],
    risk: 'destructive',
    verb: 'delete everything kept from one source',
  },
  {
    id: 'delete_location_history',
    name: 'Delete location history',
    desc: 'every remembered position and the town names on memories',
    section: 'data',
    type: 'action',
    store: 'runtime',
    risk: 'destructive',
    verb: 'delete your location history',
  },
  {
    id: 'delete_everything',
    name: 'Delete everything',
    desc: 'all memories, people, facts, photos, video, settings and models',
    section: 'data',
    type: 'action',
    store: 'runtime',
    risk: 'destructive',
    whole: true,
    verb: 'delete everything',
  },
  // Phone search (Settings → Phone search)
  s('sourceGallery', {
    id: 'search_photos',
    name: 'Search my photos',
    desc: 'find photos and screenshots by what they show and the words in them',
    section: 'phoneSearch',
    type: 'boolean',
    risk: 'destructive',
    // On: Sidekick reads your photos (a permission or a folder pick). Off: deletes the photo index.
    riskOf: (next) => (next ? 'critical' : 'destructive'),
    consequence: (next) =>
      next
        ? 'Sidekick reads the words and contents of your photos, on this phone only.'
        : 'What Sidekick read from your photos is deleted. Your photos are not touched.',
    effect: 'photos',
  }),
  {
    id: 'photo_folders',
    name: 'Photo folders',
    desc: 'add a photo folder (the folder picker opens) or remove one by name',
    section: 'phoneSearch',
    type: 'list',
    store: 'runtime',
    key: 'photoFolderUris',
    risk: 'destructive',
    riskOf: (next, cur) =>
      Array.isArray(next) && Array.isArray(cur) && next.length < cur.length
        ? 'destructive'
        : 'normal',
    consequence: 'What Sidekick read from that folder is deleted. Your photos are not touched.',
    android: true,
  },
  {
    id: 'choose_allowed_photos',
    name: 'Choose which photos',
    desc: 'pick which photos Sidekick may see (the phone’s own picker opens)',
    section: 'phoneSearch',
    type: 'action',
    store: 'runtime',
    risk: 'normal',
    verb: 'choose which photos Sidekick may see',
  },
  {
    id: 'remove_photo_index',
    name: 'Remove the photo index',
    desc: 'delete what was read from your photos; it is read again, newest first',
    section: 'phoneSearch',
    type: 'action',
    store: 'runtime',
    risk: 'destructive',
    verb: 'remove the photo index',
  },
  s('sourceFolders', {
    id: 'folders_source',
    name: 'Search folders I choose',
    desc: 'read documents, spreadsheets and PDFs in folders and files you pick',
    section: 'phoneSearch',
    type: 'boolean',
    risk: 'destructive',
    // Off deletes what was read from every folder and file and forgets the picks.
    riskOf: (next) => (next ? 'normal' : 'destructive'),
    consequence:
      'What Sidekick read from your folders and files is deleted. Your files are not touched.',
    effect: 'folders',
  }),
  {
    id: 'folders',
    name: 'Picked folders',
    desc: 'add a folder (the folder picker opens) or remove one by name',
    section: 'phoneSearch',
    type: 'list',
    store: 'runtime',
    key: 'folderUris',
    risk: 'destructive',
    riskOf: (next, cur) =>
      Array.isArray(next) && Array.isArray(cur) && next.length < cur.length
        ? 'destructive'
        : 'normal',
    consequence: 'What Sidekick read from that folder is deleted. Your files are not touched.',
  },
  {
    id: 'picked_files',
    name: 'Picked files',
    desc: 'add files (the file picker opens) or remove one by name',
    section: 'phoneSearch',
    type: 'list',
    store: 'runtime',
    key: 'fileUris',
    risk: 'destructive',
    riskOf: (next, cur) =>
      Array.isArray(next) && Array.isArray(cur) && next.length < cur.length
        ? 'destructive'
        : 'normal',
    consequence: 'What Sidekick read from that file is deleted. The file is not touched.',
  },
  s('searchPaused', {
    id: 'pause_phone_search',
    name: 'Pause reading',
    desc: 'stop reading new photos and files for now',
    section: 'phoneSearch',
    type: 'boolean',
    risk: 'normal',
  }),
  s('indexOnBattery', {
    id: 'read_photos_on_battery',
    name: 'Read photos on battery',
    desc: 'read new photos a little at a time on battery too (off: only while charging)',
    section: 'phoneSearch',
    type: 'boolean',
    risk: 'normal',
  }),
  s('indexMinBattery', {
    id: 'lowest_battery_for_reading',
    name: 'Lowest battery for reading',
    desc: 'no photo reading on battery below this level',
    section: 'phoneSearch',
    type: 'choice',
    choices: CHOICES.minBattery,
    format: labelOf(CHOICES.minBattery),
    risk: 'normal',
  }),
];

/** Integration switches (Settings → Connections → each app): one setting each. */
const snake = (x: string) => x.replace(/([a-z])([A-Z])/g, '$1_$2').toLowerCase();
export const switchSettingId = (integration: string, sw: string) =>
  `${snake(integration)}_${snake(sw)}`;

const SWITCHES: SettingDef[] = INTEGRATIONS.flatMap((i) =>
  i.switches.map((sw): SettingDef => ({
    id: switchSettingId(i.id, sw.id),
    name: `${i.name}: ${sw.label}`,
    // The app's first sentence is the row's line; all of it is in the detail.
    desc: firstSentence(i.description).replace(/[.!?]$/, ''),
    ...(i.descriptionIphone
      ? { descIos: firstSentence(i.descriptionIphone).replace(/[.!?]$/, '') }
      : {}),
    detail:
      `One of the switches on Settings → Connections → ${i.name}: ${sw.label}. ${i.description} ` +
      (i.descriptionIphone ? `On iPhone: ${i.descriptionIphone} ` : '') +
      (i.needs ? `Needs: ${i.needs}. ` : '') +
      (i.google
        ? 'It uses the optional Google sign-in and talks to Google under your own account. '
        : 'It works through the phone’s own app and permissions, on the phone. ') +
      'Off: Sidekick says it is switched off when asked to do this.',
    section: 'connections',
    type: 'boolean',
    store: 'prefs',
    // Turning an app on gives Sidekick access to it (and Google ones sign in to Google).
    risk: 'critical',
    riskOf: whenOn('critical'),
    consequence: i.google
      ? `Sidekick signs in to Google for ${i.name} and can use it.`
      : `Sidekick can use ${i.name}: ${sw.label.toLowerCase()}.`,
    // Google connections run on iPhone too once its sign-in is set up (google.ts); until then
    // turning one on says so (googleProblem).
    android: !!i.androidOnly && !sw.iphone && !i.google,
  })),
);

/** Where each integration switch lives (prefs.ts): setting id → integration and switch. */
export const SWITCH_OF: Record<string, { integration: string; sw: string; google?: string }> =
  Object.fromEntries(
    INTEGRATIONS.flatMap((i) =>
      i.switches.map((sw) => [
        switchSettingId(i.id, sw.id),
        { integration: i.id, sw: sw.id, google: i.google },
      ]),
    ),
  );

/** Every setting, with its longer text and iPhone wording read in from settings-detail.ts. */
export const REGISTRY: SettingDef[] = [...STATIC, ...SWITCHES].map((d) => ({
  ...d,
  detail: d.detail ?? SETTING_DETAIL[d.id],
  nameIos: d.nameIos ?? SETTING_IOS[d.id]?.name,
  descIos: d.descIos ?? SETTING_IOS[d.id]?.desc,
}));

export { PAGES };
export type { PageId } from './settings-detail';

export const settingById = (id: string) => REGISTRY.find((d) => d.id === id);

/**
 * A text as its letters and digits of any script, lower case, accents left off, one space between
 * words and around the whole (so a whole word is found by its spaces).
 */
export const plainWords = (t: string) =>
  ` ${t
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()} `;

/** Writing that puts no spaces between words (Japanese, Chinese, Thai): a name is found inside the text. */
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;

/** The names a setting goes by: as Settings shows it in each of the app's languages. */
const namesOf = (d: SettingDef) =>
  [...new Set(namesInEveryLanguage(d.name).map((n) => plainWords(n)))].filter((n) => n.trim());

/** Whether [text] (as [plainWords], and with its spaces left out) holds the name [n] whole. */
function holdsName(t: string, packed: string, n: string, oneWord: boolean): boolean {
  const word = n.trim();
  if (UNSPACED.test(word)) {
    const w = word.replace(/ /g, '');
    return (oneWord || [...w].length >= 4) && packed.includes(w);
  }
  return (oneWord || word.includes(' ')) && t.includes(n);
}

/**
 * The one setting the request names whole, by its name as Settings shows it in any of the app's
 * languages ("Turn on online lookup", "Activa la búsqueda en línea"), the longest when names
 * overlap; none when two as long are named. A name counts when it is two words or more, or four
 * characters or more in writing without spaces: a one-word name ("Camera", "Calendar") is as
 * often the thing as the setting. Never an action ("Delete everything" is in "delete everything
 * from the last hour") or a setting whose change deletes: those are only ever the model's reading.
 */
export function settingNamedIn(text: string): string | undefined {
  const t = plainWords(text);
  const packed = t.replace(/ /g, '');
  let longest = 0;
  let top: string[] = [];
  for (const d of REGISTRY) {
    if (d.type === 'action' || d.risk === 'destructive') continue;
    for (const n of namesOf(d)) {
      const length = n.trim().length;
      if (length < longest || !holdsName(t, packed, n, false)) continue;
      if (length > longest) top = [];
      longest = length;
      if (!top.includes(d.id)) top.push(d.id);
    }
  }
  return top.length === 1 ? top[0] : undefined;
}

/**
 * Every setting whose name, in any of the app's languages, the request holds whole (one-word
 * names too, and actions): only for the list of settings the model chooses from
 * (tools-logic.ts narrowedSpec), never a choice made here.
 */
export function settingsNamedIn(text: string): string[] {
  const t = plainWords(text);
  const packed = t.replace(/ /g, '');
  return REGISTRY.filter((d) => namesOf(d).some((n) => holdsName(t, packed, n, true))).map(
    (d) => d.id,
  );
}

/** The ids, for the app_setting tool's schema. */
export const SETTING_IDS: string[] = REGISTRY.map((d) => d.id);

/**
 * Names for several settings at once, as the app_setting line says them: asked "what is the keep
 * period for recordings?", the model wrote {"setting": "keep_periods"} (laptop, 28 Nov), which
 * was no id. Said or listed together; a change asks which one.
 */
export const SETTING_GROUPS: Record<string, string[]> = {
  keep_periods: REGISTRY.filter((d) => d.id.startsWith('keep_')).map((d) => d.id),
};

// --- Reading, parsing and saying values ---

const norm = (v: unknown) =>
  String(v)
    .toLowerCase()
    .replace(/[^a-z0-9.%: ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** A Settings-backed setting's current value (Recommended when unset). */
export function readValue(d: SettingDef, c: RegistryCtx): SettingValue {
  if (d.read) return d.read(c.s);
  if (!d.key) return null;
  const raw = c.s[d.key] as SettingValue | undefined;
  if (raw !== null && raw !== undefined) return raw;
  return d.recommended?.(c) ?? (c.defaults[d.key] as SettingValue) ?? null;
}

/** The Settings patch that saves [v] (null where it equals the Recommended value). */
export function writePatch(d: SettingDef, v: SettingValue, c: RegistryCtx): Partial<Settings> {
  if (!d.key) return {};
  const rec = d.recommended?.(c);
  const save = d.recommended && v === rec ? null : v;
  return { [d.key]: save } as Partial<Settings>;
}

/** What "reset" means: the Recommended value, else the default. */
export function resetValue(d: SettingDef, c: RegistryCtx): SettingValue {
  if (d.recommended) return d.recommended(c);
  return d.key ? ((c.defaults[d.key] as SettingValue) ?? null) : null;
}

export type Parsed = { ok: true; value: SettingValue } | { ok: false; error: string };

/** What a setting can be, in a few words ("on or off", "Low, Medium or High"). */
export function rangeText(d: SettingDef, choices = d.choices): string {
  switch (d.type) {
    case 'boolean':
      return 'on or off';
    case 'number':
      return `from ${formatValue(d, d.min ?? 0)} to ${formatValue(d, d.max ?? 0)}`;
    case 'time':
      return 'a time like 22:00';
    case 'text':
      return `some text (up to ${d.maxLength ?? 200} characters)`;
    default: {
      const l = (choices ?? []).map((c) => c.label);
      return l.length > 1 ? `${l.slice(0, -1).join(', ')} or ${l[l.length - 1]}` : (l[0] ?? '');
    }
  }
}

/**
 * The model's value for [d] as a real value: a choice by its value or label, a number within
 * range (a choice of numbers takes the nearest), a time, text. No guessing beyond that.
 */
export function parseValue(d: SettingDef, raw: unknown, choices = d.choices): Parsed {
  const bad: Parsed = { ok: false, error: `${d.name} can be ${rangeText(d, choices)}.` };
  if (raw === undefined || raw === null || raw === '') return bad;
  switch (d.type) {
    case 'boolean': {
      if (typeof raw === 'boolean') return { ok: true, value: raw };
      const t = norm(raw);
      if (/^(true|yes|on|1)$/.test(t)) return { ok: true, value: true };
      if (/^(false|no|off|0)$/.test(t)) return { ok: true, value: false };
      return bad;
    }
    case 'number': {
      let n = typeof raw === 'number' ? raw : parseFloat(String(raw));
      if (!Number.isFinite(n)) return bad;
      // A percentage for a rate ("120%", 120) means 1.2.
      if (d.format?.(1) === '100%' && (n > (d.max ?? Infinity) || /%/.test(String(raw))))
        n = n / 100;
      if ((d.min !== undefined && n < d.min) || (d.max !== undefined && n > d.max)) return bad;
      return { ok: true, value: Math.round(n * 100) / 100 };
    }
    case 'time': {
      const t = typeof raw === 'number' ? raw : parseTime(String(raw));
      return t === null || !Number.isFinite(t) ? bad : { ok: true, value: t };
    }
    case 'text': {
      const t = String(raw).trim();
      return t.length > (d.maxLength ?? 200) ? bad : { ok: true, value: t };
    }
    case 'choice':
    case 'action': {
      const list = choices ?? [];
      const t = norm(raw);
      const hit = list.find((c) => norm(c.value) === t || norm(c.label) === t);
      if (hit) return { ok: true, value: hit.value };
      const n = typeof raw === 'number' ? raw : parseFloat(String(raw));
      const nums = list.filter((c) => typeof c.value === 'number');
      if (Number.isFinite(n) && nums.length) {
        const near = nums.reduce((b, c) =>
          Math.abs(Number(c.value) - n) < Math.abs(Number(b.value) - n) ? c : b,
        );
        return { ok: true, value: near.value };
      }
      return bad;
    }
    default:
      return { ok: true, value: String(raw).trim() };
  }
}

/** One step up or down: the next choice in order, or a number by its step. Null at the end. */
export function stepValue(
  d: SettingDef,
  cur: SettingValue,
  dir: 'up' | 'down',
  choices = d.choices,
): SettingValue | null {
  if (d.type === 'number') {
    const n = Number(cur) + (dir === 'up' ? 1 : -1) * (d.step ?? 1);
    const v = Math.min(d.max ?? Infinity, Math.max(d.min ?? -Infinity, Math.round(n * 100) / 100));
    return v === cur ? null : v;
  }
  if (d.type === 'boolean') return dir === 'up' ? (cur ? null : true) : cur ? false : null;
  const list = choices ?? [];
  const numeric = list.length > 0 && list.every((c) => typeof c.value === 'number');
  const ordered = numeric
    ? [...list].sort((a, b) => order(Number(a.value)) - order(Number(b.value)))
    : list;
  const i = ordered.findIndex((c) => c.value === cur);
  const j = i + (dir === 'up' ? 1 : -1);
  return i < 0 || j < 0 || j >= ordered.length ? null : ordered[j].value;
}
/** 0 days (forever) is the longest keep period. */
const order = (n: number) => (n === 0 ? Infinity : n);

export function formatValue(d: SettingDef, v: SettingValue, choices = d.choices): string {
  if (v === null || v === undefined) return 'not set';
  if (d.format) return d.format(v);
  if (d.type === 'boolean') return onOff(v);
  if (Array.isArray(v)) return v.length ? v.join(', ') : 'none';
  if (d.type === 'text') return v === '' ? 'empty' : `“${v}”`;
  const c = choices?.find((x) => x.value === v);
  return c ? c.label : String(v);
}

const lowerName = (n: string) => (/^[A-Z][a-z]/.test(n) ? n[0].toLowerCase() + n.slice(1) : n);

/** The risk of changing [d] from [cur] to [next]. */
export function changeRisk(d: SettingDef, next: SettingValue, cur: SettingValue): Risk {
  return d.riskOf ? d.riskOf(next, cur) : d.risk;
}

/**
 * Whether turning [d] off is asked about first though it needs no Approve by itself: a switch of
 * Connections is what Sidekick reads or does for the person (their calls, notifications,
 * calendar; not one that only speaks), and a request that did not name it may have meant something else
 * ("delete my call history" turned the call log off; emulator, 23 Dec). What protects the person
 * (the app lock, quiet hours) needs Approve to go off already; what only stops something being
 * looked up or kept goes off at once.
 */
export const asksToTurnOff = (d: SettingDef, next: SettingValue, question: string): boolean =>
  d.type === 'boolean' &&
  next === false &&
  d.section === 'connections' &&
  !d.spoken &&
  settingNamedIn(question) !== d.id;

/** What the change does, as words after "Tap Approve to …". */
export function changePhrase(
  d: SettingDef,
  next: SettingValue,
  cur: SettingValue,
  item?: string,
  choices = d.choices,
): string {
  if (d.type === 'action')
    return item
      ? `${d.verb ?? lowerName(d.name)}: ${formatValue(d, item, choices).toLowerCase()}`
      : (d.verb ?? lowerName(d.name));
  if (d.type === 'boolean') return `turn ${onOff(next)} ${lowerName(d.name)}`;
  if (d.type === 'list' && Array.isArray(next) && Array.isArray(cur)) {
    const what = item ? `“${item}”` : 'it';
    return next.length < cur.length
      ? `remove ${what} from ${lowerName(d.name)}`
      : `add ${what} to ${lowerName(d.name)}`;
  }
  return `set ${lowerName(d.name)} to ${formatValue(d, next, choices)}`;
}

export function consequenceOf(d: SettingDef, next: SettingValue, cur: SettingValue): string {
  return typeof d.consequence === 'function' ? d.consequence(next, cur) : (d.consequence ?? '');
}

/** The spoken line for a change waiting on the card or the sheet. */
export function approvalLine(risk: Risk, phrase: string): string {
  return risk === 'destructive'
    ? `Nothing is deleted yet. To ${phrase}, check what is deleted and type DELETE on the screen that opened.`
    : `Tap Approve to ${phrase}.`;
}

/** The one-line confirmation: "Online lookup is now on." */
export function confirmLine(d: SettingDef, v: SettingValue, c?: RegistryCtx, choices = d.choices) {
  const rec = c && d.recommended ? d.recommended(c) : undefined;
  const tag = rec !== undefined && v === rec ? ' (Recommended)' : '';
  return `${d.name} is now ${formatValue(d, v, choices)}${tag}.`;
}

/** "Online lookup: off" for a get. */
export function describeLine(d: SettingDef, v: SettingValue, choices = d.choices): string {
  return d.type === 'action' ? `${d.name}: ${d.desc}` : `${d.name}: ${formatValue(d, v, choices)}`;
}

// --- What a request does to one setting ---

/** Asked after a switch's state when the request said neither on nor off (app-settings.ts). */
export const ASK_ON_OFF = 'Say on or off to change it.';
/** Asked for a delete of all there is that was not confirmed as that (app-settings.ts). */
export const ASK_HOW_MUCH =
  'Do you want all of that deleted, or only a stretch of time, such as the last hour or today? Say which.';

export const SETTING_OPS = [
  'get',
  'set',
  'on',
  'off',
  'toggle',
  'up',
  'down',
  'reset',
  'add',
  'remove',
  'list',
] as const;
export type SettingOp = (typeof SETTING_OPS)[number];

/**
 * What the model's call asks for. Without a `do`: a value is a change; a setting that is an
 * action (delete the last hour, back up now) is run, since it has nothing to read; any other
 * is read. An action used to be read, so "Delete everything from the last hour", filled as
 * {"setting":"delete_last_hour"}, only said what the action was, with no DELETE sheet (cloud
 * emulator and laptop, 28 Nov).
 */
export function settingOp(d: SettingDef, op: unknown, value: unknown): SettingOp {
  if ((SETTING_OPS as readonly string[]).includes(String(op))) return op as SettingOp;
  if (value !== undefined) return 'set';
  return d.type === 'action' ? 'set' : 'get';
}

export type SettingPlan =
  /** Nothing to change: say this. */
  | { kind: 'say'; text: string }
  /**
   * A change: [text] is the confirmation (normal) or the "Tap Approve…" line (critical,
   * destructive). [item]: the list entry added or removed, or the action's choice.
   */
  | {
      kind: 'change';
      next: SettingValue;
      cur: SettingValue;
      item?: string;
      risk: Risk;
      phrase: string;
      consequence: string;
      text: string;
    };

/** The entry of [list] that [said] names (same words, any case), or null. */
export function findItem(list: string[], said: string): string | null {
  const t = norm(said);
  if (!t) return null;
  return list.find((x) => norm(x) === t) ?? list.find((x) => norm(x).includes(t)) ?? null;
}

/** What is said to a delete that is no list entry and nothing Sidekick saved: nothing changed. */
export const cannotRemove = (d: SettingDef) =>
  'I can’t delete that, and I changed nothing. I can delete what I saved myself: the last hour, ' +
  `today, or everything. If you meant my setting “${d.name}”, tell me to turn it on or off.`;

/** The value of a removal of what Sidekick does not keep (setting-fill-logic.ts settledWhose). */
export const ELSEWHERE = 'elsewhere:';

/** The thing and where the phone deletes it. */
const ELSEWHERE_PLACES: Record<string, [string, string]> = {
  calls: ['your calls', 'the Phone app, in its list of recent calls'],
  contacts: ['those contacts', 'the Contacts app'],
  photos: ['your photos and videos', 'the Photos or Gallery app'],
  messages: ['your messages', 'the app they are in'],
  files: ['your files', 'the Files app'],
  other: ['what another app or account keeps', 'that app or account'],
};

export const deleteElsewhere = (kind: string) => {
  const [what, where] = ELSEWHERE_PLACES[kind] ?? ELSEWHERE_PLACES.other;
  return `I can’t delete ${what}, and I changed nothing. You can do it in ${where}.`;
};

const upperFirst = (t: string) => t[0].toUpperCase() + t.slice(1);

/**
 * The model's call for [d] (op and value) against its current value: what to change and how
 * risky that is, or what to say. Pure; the change itself is app-settings.ts.
 */
export function planSetting(
  d: SettingDef,
  op: SettingOp,
  raw: unknown,
  cur: SettingValue,
  c: RegistryCtx,
  choices = d.choices,
): SettingPlan {
  const say = (text: string): SettingPlan => ({ kind: 'say', text });
  const change = (next: SettingValue, item?: string): SettingPlan => {
    const risk = d.type === 'action' ? d.risk : changeRisk(d, next, cur);
    const phrase = changePhrase(d, next, cur, item, choices);
    const done =
      d.type === 'action'
        ? `${upperFirst(phrase)}.`
        : d.type === 'list'
          ? `${upperFirst(phrase)}: done.`
          : confirmLine(d, next, c, choices);
    return {
      kind: 'change',
      next,
      cur,
      item,
      risk,
      phrase,
      consequence: consequenceOf(d, next, cur),
      text: risk === 'normal' ? done : approvalLine(risk, phrase),
    };
  };

  // Only a list's entries and what Sidekick saved are removed. Asked to remove anything else, no
  // setting changes in its place (emulator, 23 Dec: a delete of the call history switched the
  // connection to it off).
  if (op === 'remove' && d.type !== 'list' && !(d.type === 'action' && d.risk === 'destructive'))
    return say(cannotRemove(d));

  if (op === 'get' || op === 'list') {
    if (d.type === 'action') return say(`${d.name}: ${d.desc}.`);
    return say(`${describeLine(d, cur, choices)}.`);
  }

  if (d.type === 'action') {
    if (choices?.length) {
      const p = parseValue(d, raw, choices);
      return p.ok ? change(p.value, String(p.value)) : say(`Which one? ${rangeText(d, choices)}.`);
    }
    return change(true);
  }

  if (d.type === 'list') {
    const list = Array.isArray(cur) ? cur : [];
    const said = raw === undefined || raw === null ? '' : String(raw).trim();
    if (op === 'remove' || op === 'off') {
      const hit = findItem(list, said);
      if (!hit)
        return say(
          list.length
            ? `Which one? ${d.name}: ${list.join(', ')}.`
            : `There are no ${lowerName(d.name)}.`,
        );
      return change(
        list.filter((x) => x !== hit),
        hit,
      );
    }
    if (op === 'add' || op === 'set' || op === 'on') {
      if (said && findItem(list, said) === said) return say(`“${said}” is already there.`);
      return change([...list, said], said || undefined);
    }
    return say(`${describeLine(d, cur, choices)}.`);
  }

  let next: SettingValue;
  switch (op) {
    case 'on':
    case 'off':
      if (d.type === 'boolean') next = op === 'on';
      else {
        const p = parseValue(d, raw ?? op, choices);
        if (!p.ok) return say(p.error);
        next = p.value;
      }
      break;
    case 'toggle':
      if (d.type !== 'boolean') return say(`${d.name} can be ${rangeText(d, choices)}.`);
      next = !cur;
      break;
    case 'up':
    case 'down': {
      const n = stepValue(d, cur, op, choices);
      if (n === null)
        return say(
          `${d.name} is already at the ${op === 'up' ? 'highest' : 'lowest'}: ${formatValue(d, cur, choices)}.`,
        );
      next = n;
      break;
    }
    case 'reset':
      next = resetValue(d, c);
      break;
    default: {
      // A plain on/off given as the value of a switch ("set online lookup on").
      const p = parseValue(d, raw, choices);
      if (!p.ok) return say(p.error);
      next = p.value;
    }
  }
  if (next === cur) return say(`${d.name} is already ${formatValue(d, cur, choices)}.`);
  return change(next);
}

/** The settings shown for "what are my X settings" (the section of the one named). */
export function sectionDefs(section: SectionId, platform: string): SettingDef[] {
  return REGISTRY.filter(
    (d) => d.section === section && d.type !== 'action' && (platform !== 'ios' || !d.android),
  );
}
