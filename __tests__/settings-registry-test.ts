/**
 * The settings registry: every setting the app has is in it (a new one without an entry fails
 * here), and the plan for a spoken change says what changes and how risky it is.
 */
import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

import { INTEGRATIONS } from '@/integrations/registry';
import type { Settings } from '@/engine/settings';
import { CALLER_SYSTEM } from '@/engine/caller-pick-logic';
import {
  cannotRemove,
  changeRisk,
  INTERNAL_KEYS,
  parseValue,
  planSetting,
  deleteElsewhere,
  ELSEWHERE,
  PAGES,
  REGISTRY,
  type RegistryCtx,
  plainWords,
  settingById,
  settingNamedIn,
  settingsNamedIn,
  settingOp,
  SETTING_GROUPS,
  SETTING_IDS,
  switchSettingId,
} from '@/engine/settings-registry';
import { fillCall } from '@/engine/fill-call';
import { namesInEveryLanguage } from '@/i18n/names';
import {
  ACCESS_SYSTEM,
  WHOSE_SYSTEM,
  confirmedSpan,
  settledSetting,
  STOP_SYSTEM,
  STRAY_SYSTEM,
  actsUnnamed,
  DELETE_KIND_SYSTEM,
  DELETE_MINUTES_SYSTEM,
  deleteKindPrompt,
  deleteMinutesPrompt,
  deleteOnly,
  parseDeleteKind,
  parseDeleteMinutes,
  parseSwitchDo,
  parseTimeWords,
  SWITCH_SYSTEM,
  switchPrompt,
  TIME_WORDS_SYSTEM,
  timeWordsPrompt,
} from '@/engine/setting-fill-logic';
import { narrowedSpec, settingSpanArgs, TOOLS, validateCall } from '@/engine/tools-logic';
import { firstSentence } from '@/ui/text-logic';

jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: { kvGet: () => null, kvSet: () => {} },
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { DEFAULTS } = require('@/engine/settings') as typeof import('@/engine/settings');

const ctx = (patch: Partial<Settings> = {}): RegistryCtx => ({
  s: { ...DEFAULTS, ...patch },
  defaults: DEFAULTS,
  rec: {
    fps: 1,
    frameWindow: 2,
    imageDetail: 'medium',
    videoKeepHours: 24,
    audioKeepDays: 30,
    voice: 'pocket',
    storageReserveGB: 2,
  },
});
const def = (id: string) => {
  const d = settingById(id);
  if (!d) throw new Error(`no setting ${id}`);
  return d;
};

describe('every setting is in the registry', () => {
  it('each Settings field is a setting or listed as bookkeeping', () => {
    const keys = new Set(REGISTRY.map((d) => d.key).filter(Boolean));
    const missing = (Object.keys(DEFAULTS) as (keyof Settings)[]).filter(
      (k) => !keys.has(k) && !(k in INTERNAL_KEYS),
    );
    expect(missing).toEqual([]);
    for (const k of Object.keys(INTERNAL_KEYS)) expect(keys.has(k as keyof Settings)).toBe(false);
  });

  it('each Connections switch is a setting', () => {
    for (const i of INTEGRATIONS)
      for (const sw of i.switches) expect(settingById(switchSettingId(i.id, sw.id))).toBeTruthy();
  });

  it('ids are unique, and each has a name, a description and a type that fits', () => {
    expect(new Set(SETTING_IDS).size).toBe(SETTING_IDS.length);
    const dynamic = new Set([
      'ai_model',
      'camera_device',
      'microphone',
      'sound_output',
      'notes_app',
    ]);
    for (const d of REGISTRY) {
      expect(d.name).toBeTruthy();
      expect(d.desc).toBeTruthy();
      if (d.type === 'choice' && !dynamic.has(d.id)) expect(d.choices?.length).toBeGreaterThan(1);
      if (d.store === 'settings') expect(d.key).toBeTruthy();
      if (d.risk !== 'normal' && d.type !== 'action')
        expect(d.consequence ?? d.riskOf).toBeTruthy();
    }
  });

  /**
   * Everything a settings screen imports from the app's stores is either a registry setting or
   * classified here. A screen that starts using something new fails until it is added to the
   * registry (or listed as read-only / one item of the user's data).
   */
  const SCREEN_IMPORTS: Record<string, string> = {
    // Words a repeat's rule for the to-do list's row.
    repeatShown: 'read',
    // Changes a registry setting.
    updateSettings: 'settings',
    setSwitch: 'prefs',
    connectGoogle: 'prefs',
    connectGoogleResult: 'prefs',
    forgetGoogle: 'prefs',
    setChatChoice: 'ai_model',
    // Read the screen text (ADR 15): consent and its switches live on their own page, outside the
    // registry on purpose, so no voice command, routine or agent can give or widen the consent.
    screenServiceBuilt: 'read',
    screenServiceView: 'read',
    addExclusion: 'item',
    removeExclusion: 'item',
    openAndroidAccessibility: 'item',
    pauseScreenReading: 'item',
    deleteScreenMemories: 'item',
    recordConsent: 'item',
    withdrawConsent: 'item',
    startScreenService: 'item',
    // Language packs: download or delete the speech model of a language (the interpreter's kept languages).
    attribution: 'read',
    packSize: 'read',
    sizeNote: 'read',
    packsBytes: 'read',
    packStatuses: 'read',
    startPack: 'item',
    deletePack: 'item',
    requestPack: 'interpreter_languages',
    removePack: 'interpreter_languages',
    cancelPack: 'interpreter_languages',
    packRows: 'read',
    packsStorage: 'read',
    deletePlan: 'read',
    packVoice: 'read',
    openVoiceDownloads: 'read',
    setCamera: 'camera_device',
    setAudioOverride: 'microphone',
    setStillsKeepDays: 'keep_stills',
    setThumbsKeepDays: 'keep_thumbs',
    addPausePlaceHere: 'pause_places',
    removePausePlace: 'pause_places',
    pickFolder: 'folders',
    removeFolder: 'folders',
    deleteRoutine: 'routines',
    updateRoutine: 'routines',
    editRoutine: 'routines',
    routineRequest: 'routines',
    deleteRange: 'delete_today',
    deleteSource: 'delete_source',
    deleteAllData: 'delete_everything',
    exportAllData: 'export_data',
    backupNow: 'back_up_now',
    deletePictureModel: 'delete_picture_model',
    downloadPictureModel: 'download_picture_model',
    resetBackendChoice: 'measure_ai_chip',
    unloadLlm: 'measure_ai_chip',
    allowExactReminders: 'exact_times',
    openExactRoutineSettings: 'exact_times',
    clearTrack: 'delete_location_history',
    forgetOwnerVoice: 'forget_my_voice',
    ownerVoice: 'read',
    requestContacts: 'contacts_source',
    clearContacts: 'contacts_source',
    requestCalendar: 'calendar_source',
    setNotificationCapture: 'notifications_source',
    openNotificationAccess: 'notifications_source',
    askLocationPermission: 'location_memory',
    setPhotoSearch: 'search_photos',
    addPhotoFolder: 'photo_folders',
    removePhotoFolder: 'photo_folders',
    chooseMorePhotos: 'choose_allowed_photos',
    removePhotoIndex: 'remove_photo_index',
    stopFolders: 'folders_source',
    pickFiles: 'picked_files',
    removePickedFile: 'picked_files',
    galleryStats: 'read',
    photoAccess: 'read',
    fileLabel: 'read',
    errorLabel: 'read', // src/engine/log.ts: an error as a log line may print it
    // Work a change does (run by app-settings.ts too), or reading and showing values.
    applyRetention: 'read',
    applySpeechModel: 'read',
    configureListening: 'read',
    pushAssistantPrompt: 'read',
    pushPauseRules: 'read',
    syncNow: 'read',
    refreshPlaces: 'read',
    askNotificationPermission: 'read',
    askToDelete: 'read',
    requestDelete: 'read',
    keepEstimates: 'read',
    keepFit: 'read',
    smallPicturesKeepDays: 'read',
    splitBroadcast: 'read',
    broadcastSummary: 'read',
    // One item of the user's own data, not a setting (people, facts, follow-ups, notes, places).
    acceptSuggestedName: 'item',
    dismissSuggestedName: 'item',
    nameSpeaker: 'item',
    deleteSpeaker: 'item',
    deleteFact: 'item',
    saveFact: 'item',
    approveFact: 'item',
    deleteMoment: 'item',
    addNote: 'item',
    addToCalendar: 'item',
    accessSetting: 'read',
    switchSettingId: 'read',
    accessState: 'read',
    requestAccess: 'calendar_access',
    requestCallVoice: 'answer_calls_by_voice',
    saveHomeAssistant: 'smart_home_connection',
    forgetHomeAssistant: 'smart_home_connection',
    homeAssistantConfig: 'read',
    saveMail: 'mail_connection',
    forgetMail: 'mail_connection',
    mailConfig: 'read',
    mailAvailable: 'read',
    buildConfig: 'read',
    healthOffered: 'read',
    installedNoteApps: 'read',
    noteAppLabel: 'read',
    problemText: 'read',
    plainDriveBackups: 'read',
    deletePlainDriveBackups: 'item',
    exportedText: 'read',
    exportFailedText: 'read',
    exportProgress: 'read',
    exportCutOff: 'read',
    // Ends what "Export everything" on the same page began.
    stopExport: 'export_data',
    deleteFollowup: 'item',
    dismissFollowup: 'item',
    updateFollowup: 'item',
    grantLabel: 'read',
    homeKitAvailable: 'read',
    homeKitStatus: 'read',
    deletePlace: 'item',
    renamePlace: 'item',
    askToDeleteDownload: 'item',
    callLogMissing: 'read',
  };
  const READ_ONLY =
    /^([A-Z_]+|get|on|is|has|list|count|format|read|recommended|saved|phone|speed|picture|exact|stills|measure|check|catalog|available|bytes|chat|active|update(State)?$|lock|law|current|kind|parse|describe|named|track|folder|notification|google|drive|captionMode|platformText|integration|normalise|wake|speakerLabel|watch|cancel|confirm|pending|typed|friendly)/;

  it('screens use nothing that is not in the registry', () => {
    const root = join(__dirname, '..', 'src');
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const f of readdirSync(dir)) {
        const p = join(dir, f);
        if (statSync(p).isDirectory()) walk(p);
        else if (p.endsWith('.tsx')) files.push(p);
      }
    };
    walk(join(root, 'app', 'settings'));
    walk(join(root, 'features', 'settings'));
    walk(join(root, 'features', 'storage'));
    files.push(join(root, 'app', 'storage.tsx'));
    const unknown: string[] = [];
    for (const f of files) {
      const src = readFileSync(f, 'utf8');
      const re = /import\s+\{([^}]*)\}\s+from\s+'@\/(?:engine|memory|integrations|web)\/[^']+'/g;
      for (const m of src.matchAll(re))
        for (const raw of m[1].split(',')) {
          const name = raw.trim();
          if (!name || name.startsWith('type ')) continue;
          const c = SCREEN_IMPORTS[name];
          if (c === undefined && !READ_ONLY.test(name)) unknown.push(`${name} (${f})`);
          if (c && c !== 'read' && c !== 'item' && c !== 'settings' && c !== 'prefs')
            expect(settingById(c)).toBeTruthy();
        }
    }
    expect(unknown).toEqual([]);
  });

  it('every setting has one short line, and a longer detail behind More', () => {
    const sentence = (t: string) => `${t[0].toUpperCase()}${t.slice(1)}.`;
    const noDetail = REGISTRY.filter((d) => !d.detail?.trim()).map((d) => d.id);
    expect(noDetail).toEqual([]);
    for (const d of REGISTRY) {
      // The row's line is one sentence; how it works, what it costs and what goes online is the
      // detail, which says more than the line does.
      for (const line of [d.desc, d.descIos].filter((x): x is string => !!x))
        expect([d.id, firstSentence(sentence(line))]).toEqual([d.id, sentence(line)]);
      expect(d.detail!.length).toBeGreaterThan(d.desc.length);
      expect(d.detail).toMatch(/[.!?]$/);
    }
    for (const [id, p] of Object.entries(PAGES)) {
      expect([id, firstSentence(p.desc)]).toEqual([id, p.desc]);
      if (p.descIos) expect([id, firstSentence(p.descIos)]).toEqual([id, p.descIos]);
      expect(p.name && p.detail).toBeTruthy();
    }
  });

  /**
   * Every row on a settings screen takes its name and its one line from the registry
   * (features/settings/registry-text.ts: st for a setting, pageText for a page it opens); a row
   * with words written on the screen fails here. Rows of the user's own data are listed.
   */
  const ROWS = /<(Row|ChoiceRow|SliderRow|PickerRow|NavRow|SwitchRow|DeviceRow)\b/g;
  const DATA_ROWS: [file: string, has: string, why: string][] = [
    ['app/settings/connections/index.tsx', 'label={i.name}', 'an app from the integrations list'],
    ['app/settings/routines.tsx', 'title={r.action}', 'one of the user’s routines'],
    [
      'features/settings/NotificationApps.tsx',
      'label={a.app}',
      'an app that posted a notification',
    ],
    ['features/settings/ui.tsx', 'title={props.label}', 'the row component itself'],
    // Consent switches, deliberately not in the registry: no voice command or agent can turn them on.
    ['app/settings/screen.tsx', '<Row', 'the screen text page: consent, behind its disclosure'],
    ['app/settings/screen.tsx', '<ChoiceRow', 'the screen text page: how long it is kept'],
    ['app/settings/index.tsx', 'href="/settings/screen"', 'the link to the screen text page'],
  ];
  /** The opening tag that starts at [from], up to its closing `>`. */
  const openingTag = (src: string, from: number) => {
    let depth = 0;
    let start = from + 1;
    while (/\w/.test(src[start])) start++;
    // A type argument (<ChoiceRow<'on' | 'off'>) is not the end of the tag.
    if (src[start] === '<') {
      let angle = 0;
      do {
        if (src[start] === '<') angle++;
        else if (src[start] === '>') angle--;
        start++;
      } while (angle > 0);
    }
    for (let i = start; i < src.length; i++) {
      const ch = src[i];
      if (ch === '{') depth++;
      else if (ch === '}') depth--;
      else if (ch === '>' && depth === 0 && src[i - 1] !== '=') return src.slice(from, i + 1);
    }
    return src.slice(from);
  };
  const rowProblems = (file: string, src: string): string[] => {
    const out: string[] = [];
    for (const m of src.matchAll(ROWS)) {
      const tag = openingTag(src, m.index);
      if (DATA_ROWS.some(([f, has]) => file.endsWith(f) && tag.includes(has))) continue;
      const backed =
        /\{\.\.\.(st|row|pageText)\(/.test(tag) || /\{\.\.\.props\.text\}|text=\{st\(/.test(tag);
      const written = /\b(label|hint|title|supporting)=("|\{'|\{`)/.test(tag);
      if (!backed || written) out.push(`${file}: ${tag.split('\n').slice(0, 3).join(' ').trim()}`);
    }
    return out;
  };

  it('every row on a settings screen is backed by the registry', () => {
    const root = join(__dirname, '..', 'src');
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const f of readdirSync(dir)) {
        const p = join(dir, f);
        if (statSync(p).isDirectory()) walk(p);
        else if (p.endsWith('.tsx')) files.push(p);
      }
    };
    walk(join(root, 'app', 'settings'));
    walk(join(root, 'app', 'memory'));
    walk(join(root, 'features', 'settings'));
    walk(join(root, 'features', 'storage'));
    const problems: string[] = [];
    let rows = 0;
    for (const f of files) {
      const src = readFileSync(f, 'utf8');
      rows += [...src.matchAll(ROWS)].length;
      problems.push(...rowProblems(f, src));
      // The ids the screens name are in the registry.
      for (const m of src.matchAll(/\b(?:st|row|settingDesc)\('([a-z_]+)'/g))
        if (!settingById(m[1])) problems.push(`${f}: no setting "${m[1]}"`);
      for (const m of src.matchAll(/\bpageText\('(\w+)'/g))
        if (!(m[1] in PAGES)) problems.push(`${f}: no page "${m[1]}"`);
    }
    expect(problems).toEqual([]);
    expect(rows).toBeGreaterThan(60);
  });

  it('a row with its own words, or with no registry text, is caught', () => {
    expect(
      rowProblems('x.tsx', `<Row label="Speak answers" value={on} onChange={set} />`),
    ).toHaveLength(1);
    expect(
      rowProblems('x.tsx', `<Row {...st('speak_answers')} hint="More words" value={on} />`),
    ).toHaveLength(1);
    expect(rowProblems('x.tsx', `<NavRow label={name} href="/x" />`)).toHaveLength(1);
    expect(
      rowProblems('x.tsx', `<Row {...st('speak_answers')} value={a > b} onChange={set} />`),
    ).toEqual([]);
    expect(rowProblems('x.tsx', `<NavRow {...pageText('storage')} href="/storage" />`)).toEqual([]);
  });

  it('the app_setting tool offers every setting by id', () => {
    const tool = TOOLS.find((t) => t.name === 'app_setting')!;
    expect(tool.args.setting.values).toEqual([...SETTING_IDS, 'keep_periods', 'all']);
    // The line says "keep periods": the model wrote it as the setting (laptop, 28 Nov).
    expect(SETTING_GROUPS.keep_periods).toEqual([
      'keep_memories',
      'keep_video',
      'keep_audio',
      'keep_stills',
      'keep_thumbs',
    ]);
    expect(validateCall({ tool: 'app_setting', args: { setting: 'web lookup' } }).ok).toBe(false);
    expect(
      validateCall({ tool: 'app_setting', args: { do: 'on', setting: 'online_lookup' } }),
    ).toEqual({ ok: true, args: { do: 'on', setting: 'online_lookup' } });
  });
});

describe('how risky a change is', () => {
  const risk = (id: string, next: unknown, cur: unknown) =>
    changeRisk(def(id), next as never, cur as never);

  it('turning off a protection, sending out and mobile-data downloads need approval', () => {
    expect(risk('online_lookup', true, false)).toBe('critical');
    expect(risk('online_lookup', false, true)).toBe('normal');
    expect(risk('consent_mode', 'off', 'auto')).toBe('critical');
    expect(risk('consent_mode', 'auto', 'on')).toBe('critical');
    expect(risk('consent_mode', 'on', 'off')).toBe('normal');
    expect(risk('app_lock', false, true)).toBe('critical');
    expect(risk('app_lock', true, false)).toBe('normal');
    expect(risk('instructions_only', false, true)).toBe('critical');
    expect(risk('mobile_data_downloads', 'auto', 'ask')).toBe('critical');
    expect(risk('mobile_data_downloads', 'off', 'ask')).toBe('normal');
    expect(risk('sending', 'instant', 'countdown')).toBe('critical');
    expect(risk('quick_fixes', true, false)).toBe('critical');
    expect(risk('email_send', true, false)).toBe('critical');
    expect(risk('email_send', false, true)).toBe('normal');
    expect(def('export_data').risk).toBe('critical');
    expect(def('back_up_now').risk).toBe('critical');
  });

  it('deleting data, indexes or models needs the typed confirmation', () => {
    for (const id of [
      'delete_everything',
      'delete_today',
      'delete_last_hour',
      'delete_source',
      'delete_picture_model',
      'delete_location_history',
      'forget_my_voice',
    ])
      expect(def(id).risk).toBe('destructive');
    expect(risk('keep_video', 2, 24)).toBe('destructive');
    expect(risk('keep_video', 72, 24)).toBe('critical');
    expect(risk('keep_memories', 30, 0)).toBe('destructive');
    expect(risk('keep_memories', 0, 30)).toBe('critical');
    expect(risk('folders', [], ['Documents'])).toBe('destructive');
    expect(risk('folders', ['Documents'], [])).toBe('normal');
  });

  it('everyday changes apply at once', () => {
    expect(risk('image_detail', 'high', 'medium')).toBe('normal');
    expect(risk('speech_speed', 1.2, 1)).toBe('normal');
    expect(risk('camera_lens', 'front', 'back')).toBe('normal');
    expect(risk('voice', 'system', 'auto')).toBe('normal');
  });
});

describe('reading a value as said', () => {
  it('switches, choices, numbers and times', () => {
    expect(parseValue(def('online_lookup'), 'On')).toEqual({ ok: true, value: true });
    expect(parseValue(def('online_lookup'), false)).toEqual({ ok: true, value: false });
    expect(parseValue(def('image_detail'), 'High')).toEqual({ ok: true, value: 'high' });
    expect(parseValue(def('voice'), "phone's voice")).toEqual({ ok: true, value: 'system' });
    expect(parseValue(def('keep_video'), '20 hours')).toEqual({ ok: true, value: 24 });
    expect(parseValue(def('speech_speed'), '120%')).toEqual({ ok: true, value: 1.2 });
    expect(parseValue(def('speech_speed'), 1.5)).toEqual({ ok: true, value: 1.5 });
    expect(parseValue(def('quiet_hours_start'), '22:30')).toEqual({ ok: true, value: 1350 });
    const bad = parseValue(def('image_detail'), 'purple');
    expect(bad).toEqual({ ok: false, error: 'Image detail can be Low, Medium or High.' });
  });
});

describe('planning a spoken change', () => {
  it('a normal change confirms in one line', () => {
    const p = planSetting(def('image_detail'), 'set', 'high', 'medium', ctx());
    expect(p).toMatchObject({ kind: 'change', next: 'high', risk: 'normal' });
    expect(p.kind === 'change' && p.text).toBe('Image detail is now High.');
  });

  it('a critical change asks for a tap, with what it means', () => {
    const p = planSetting(def('online_lookup'), 'on', undefined, false, ctx());
    expect(p).toMatchObject({ kind: 'change', next: true, risk: 'critical' });
    if (p.kind !== 'change') throw new Error();
    expect(p.text).toBe('Tap Approve to turn on online lookup.');
    expect(p.consequence).toMatch(/Wikipedia and DuckDuckGo/);
  });

  it('a deletion points to the confirmation screen', () => {
    const p = planSetting(def('delete_everything'), 'set', undefined, null, ctx());
    expect(p).toMatchObject({ kind: 'change', risk: 'destructive' });
    expect(p.kind === 'change' && p.text).toMatch(/type DELETE/);
    const src = planSetting(def('delete_source'), 'set', 'calendar events', null, ctx());
    expect(src).toMatchObject({ kind: 'change', next: 'calendar', risk: 'destructive' });
  });

  it('already set, steps, toggles and back to Recommended', () => {
    expect(planSetting(def('online_lookup'), 'off', undefined, false, ctx())).toEqual({
      kind: 'say',
      text: 'Online lookup is already off.',
    });
    expect(planSetting(def('image_detail'), 'up', undefined, 'high', ctx())).toEqual({
      kind: 'say',
      text: 'Image detail is already at the highest: High.',
    });
    expect(planSetting(def('keep_audio'), 'up', undefined, 365, ctx())).toMatchObject({
      next: 0, // forever is the longest
    });
    expect(planSetting(def('vibrate'), 'toggle', undefined, true, ctx())).toMatchObject({
      next: false,
      risk: 'normal',
    });
    const r = planSetting(def('frames_per_second'), 'reset', undefined, 2, ctx());
    expect(r.kind === 'change' && r.text).toBe(
      'Frames per second is now 1 a second (Recommended).',
    );
  });

  it('lists add and remove by name', () => {
    const cur = ['Documents', 'Downloads'];
    const p = planSetting(def('folders'), 'remove', 'documents', cur, ctx());
    expect(p).toMatchObject({ next: ['Downloads'], item: 'Documents', risk: 'destructive' });
    expect(planSetting(def('folders'), 'remove', 'photos', cur, ctx())).toEqual({
      kind: 'say',
      text: 'Which one? Picked folders: Documents, Downloads.',
    });
  });

  it('get says the value', () => {
    expect(planSetting(def('consent_mode'), 'get', undefined, 'auto', ctx())).toEqual({
      kind: 'say',
      text: 'Consent mode: Automatic.',
    });
  });
});

// The fill gave {"setting":"delete_last_hour"} with no do: that was read as "say what it is", so
// no DELETE sheet came.
test('a setting named without what to do: an action is done, a switch is said', () => {
  const del = settingById('delete_last_hour')!;
  const web = settingById('online_lookup')!;
  expect(settingOp(del, undefined, undefined)).toBe('set');
  expect(settingOp(web, undefined, undefined)).toBe('get');
  expect(settingOp(web, undefined, true)).toBe('set');
  expect(settingOp(web, 'on', undefined)).toBe('on');
  expect(settingOp(web, 'enable', undefined)).toBe('get');
});

describe('a setting named in the request', () => {
  it('is found by its whole name of two words or more', () => {
    expect(settingNamedIn('Turn on online lookup')).toBe('online_lookup');
    expect(settingNamedIn('turn ONLINE LOOKUP off, please')).toBe('online_lookup');
  });
  it('is found by its name as Settings shows it in the request’s language', () => {
    expect(settingNamedIn('Bitte die Online-Suche einschalten')).toBe('online_lookup');
    expect(settingNamedIn('pon la busqueda en linea, anda')).toBe('online_lookup');
    expect(settingNamedIn('Włącz, proszę, wyszukiwanie online')).toBe('online_lookup');
    expect(settingNamedIn('Zet de stille uren aan')).toBe('quiet_hours');
    // Writing without spaces between words: the name is found inside the text.
    expect(settingNamedIn('オンライン検索をオンにしてください')).toBe('online_lookup');
  });
  it('reads letters of any script, with accents and case left off', () => {
    expect(plainWords('  ¡Búsqueda  EN línea! ')).toBe(' busqueda en linea ');
    expect(plainWords('Wyszukiwanie-online')).toBe(' wyszukiwanie online ');
    expect(plainWords('ｵﾝﾗｲﾝ検索')).toBe(plainWords('オンライン検索'));
  });
  it('is not found from a one-word name or a part of a name', () => {
    expect(settingNamedIn('Turn on the camera')).toBeUndefined();
    expect(settingNamedIn('Schalte die Kamera ein')).toBeUndefined();
    expect(settingNamedIn('カメラをつけて')).toBeUndefined();
    expect(settingNamedIn('Look something up online')).toBeUndefined();
  });
  it('is never an action or a change that deletes, in any language', () => {
    expect(settingNamedIn('Delete everything from the last hour')).toBeUndefined();
    for (const id of ['delete_everything', 'delete_today', 'search_photos', 'keep_memories'])
      for (const name of namesInEveryLanguage(settingById(id)!.name))
        expect(settingNamedIn(`${name} …`)).toBeUndefined();
  });
  it('stays in the list of settings the model chooses from, by its name in any language', () => {
    const spec = TOOLS.find((t) => t.name === 'app_setting')!;
    // The list is cut by English words: these Dutch ones only met the camera stills' keep period.
    const cut = narrowedSpec(spec, 'Staan de stille uren aan?').args.setting.values ?? [];
    expect(cut.length).toBeLessThan(spec.args.setting.values!.length);
    expect(cut).toContain('quiet_hours');
    expect(settingsNamedIn('Staan de stille uren aan?')).toContain('quiet_hours');
    // A one-word name and an action count here: the model still chooses.
    expect(settingsNamedIn('Schalte die Kamera ein')).toContain('camera_device');
  });
  it('is read from where the operation goes, when written there', () => {
    const v = validateCall({ tool: 'app_setting', args: { do: 'delete_last_hour', minutes: 15 } });
    expect(v).toMatchObject({ ok: true, args: { setting: 'delete_range', minutes: 15 } });
    // An operation stays an operation: the setting is still missing.
    expect(validateCall({ tool: 'app_setting', args: { do: 'on' } }).ok).toBe(false);
    expect(validateCall({ tool: 'app_setting', args: { do: 'the lookup' } }).ok).toBe(false);
  });
  it('settles an app_setting fill that came back with no setting', async () => {
    const prompts: string[] = [];
    const g = await fillCall('Turn on online lookup', 'app_setting', {
      now: new Date(2026, 11, 21, 14, 0),
      ask: async (p) => {
        prompts.push(p);
        return '{"do":"on"}';
      },
    });
    expect(g?.error).toBeUndefined();
    expect(g?.args).toMatchObject({ do: 'on', setting: 'online_lookup' });
    // Settled from the first reply: the arguments are not asked for again. The one more pass is
    // the reading of a switch that gives access (settledSetting).
    expect(prompts).toHaveLength(2);
  });
  it('leaves the model’s own setting alone', async () => {
    const g = await fillCall('Turn on online lookup', 'app_setting', {
      now: new Date(2026, 11, 21, 14, 0),
      ask: async () => '{"do":"on","setting":"searxng_server"}',
    });
    expect(g?.args).toMatchObject({ setting: 'searxng_server' });
  });
});

/**
 * The model's replies by pass, so each case says what each reading of the request gave: the
 * argument pass, the request's words for a day or a time, what is asked to be deleted, the
 * minutes, and a switch's on or off. The code under test matches no words of the request.
 */
const NOW = new Date(2026, 11, 21, 14, 0);
type Replies = {
  whose?: string;
  fill: string;
  time?: string;
  kind?: string;
  minutes?: string;
  turn?: string;
  access?: string;
  /** To stop something (A) or to have things gone (B). */
  stop?: string;
};
const settle = async (q: string, r: Replies) => {
  const asked: { system: string; prompt: string }[] = [];
  const g = await fillCall(q, 'app_setting', {
    now: NOW,
    ask: async (prompt, system) => {
      asked.push({ system, prompt });
      if (system === TIME_WORDS_SYSTEM) return r.time ?? '';
      if (system === DELETE_KIND_SYSTEM) return r.kind ?? '';
      if (system === DELETE_MINUTES_SYSTEM) return r.minutes ?? '';
      if (system === SWITCH_SYSTEM) return r.turn ?? '';
      if (system === ACCESS_SYSTEM) return r.access ?? '';
      if (system === STOP_SYSTEM) return r.stop ?? 'A';
      if (system === WHOSE_SYSTEM) return r.whose ?? 'A';
      return r.fill;
    },
  });
  // Whose data a delete is about (WHOSE_SYSTEM) is counted by itself: one pass, on deletes only.
  const whose = asked.filter((a) => a.system === WHOSE_SYSTEM).length;
  return {
    args: g?.args,
    error: g?.error,
    asked: asked.filter((a) => a.system !== WHOSE_SYSTEM),
    whose,
  };
};
const EVERYTHING = '{"setting":"delete_everything"}';

describe('a permission put to the person for a request to delete', () => {
  const settle = async (args: Record<string, unknown>, access: string) => {
    const asked: string[] = [];
    const got = await settledSetting('q', args, async (_p, system) => {
      asked.push(system);
      return system === WHOSE_SYSTEM ? 'B' : access;
    });
    return { got, passes: asked.length };
  };
  it('says it cannot delete that, and offers no permission', async () => {
    for (const args of [
      { setting: 'phone_calls_access' },
      { setting: 'phone_calls_access', do: 'on' },
      { setting: 'contacts_write_access', do: 'set', value: 'on' },
    ]) {
      const { got } = await settle(args, 'D');
      expect(got).toEqual({ setting: args.setting, do: 'remove', value: 'elsewhere:calls' });
    }
  });
  it('stands when the request is no delete; a question takes no pass', async () => {
    const args = { setting: 'phone_calls_access', do: 'on' };
    for (const letter of ['A', 'B', 'C', ''])
      expect(await settle(args, letter)).toEqual({ got: args, passes: 1 });
    // Another act that needs Approve is not read ("export all my data" had the delete's letter).
    const acts = { setting: 'export_data' };
    expect(await settle(acts, 'D')).toEqual({ got: acts, passes: 0 });
    const asks = { setting: 'phone_calls_access', do: 'get' };
    expect(await settle(asks, 'D')).toEqual({ got: asks, passes: 0 });
  });
});

describe('a switch turned off for a request to delete', () => {
  const settle = async (q: string, args: Record<string, unknown>, access: string) => {
    let passes = 0;
    const got = await settledSetting(q, args, async (_p, system) => {
      passes++;
      return system === WHOSE_SYSTEM ? 'D' : access;
    });
    return { got, passes };
  };
  const off = { setting: 'search_photos', do: 'off' };
  it('changes nothing when it reads as a delete, else stands', async () => {
    expect((await settle('q', off, 'B')).got).toEqual({
      setting: 'search_photos',
      do: 'remove',
      value: 'elsewhere:photos',
    });
    expect((await settle('q', { setting: 'vibrate', value: 'off' }, 'B')).got.do).toBe('remove');
    for (const letter of ['A', ''])
      expect(await settle('q', off, letter)).toEqual({ got: off, passes: 1 });
  });
  it('is not read again when named, or when switched on', async () => {
    const pictures = { setting: 'answer_pictures', do: 'off' };
    expect((await settle('Pictures in answers: off', pictures, 'B')).passes).toBe(0);
    expect((await settle('q', { setting: 'vibrate', do: 'on' }, 'B')).passes).toBe(0);
  });
});

describe('a delete of the phone’s data that ended at an unrelated act', () => {
  const run = async (tool: string, fill: string, letter: string) => {
    let passes = 0;
    const g = await fillCall('q', tool, {
      now: NOW,
      ask: async (_p, system) => {
        if (system === STRAY_SYSTEM) {
          passes++;
          return letter;
        }
        return fill;
      },
    });
    return { tool: g?.tool, value: g?.args?.value, passes };
  };
  it.each([
    ['new_chat', ''],
    ['call_back', ''],
    ['todo_list', '{"do":"delete"}'],
  ])('%s: said that it cannot, the act not run; asked for itself, it runs', async (tool, fill) => {
    expect(await run(tool, fill, 'B')).toEqual({
      tool: 'app_setting',
      value: `${ELSEWHERE}calls`,
      passes: 1,
    });
    for (const letter of ['A', '']) expect((await run(tool, fill, letter)).tool).toBe(tool);
  });
  it('help it was moved to: said only when both readings agree on a delete', async () => {
    const help = async (access: string, moved?: boolean) => {
      let passes = 0;
      const g = await fillCall('q', 'help', {
        now: NOW,
        ...(moved ? { moved } : {}),
        ask: async (_p, system) => {
          passes++;
          if (system === STRAY_SYSTEM) return 'E';
          if (system === ACCESS_SYSTEM) return access;
          return '{"about":"features"}';
        },
      });
      return [g?.tool, passes];
    };
    expect(await help('D', true)).toEqual(['app_setting', 4]);
    expect(await help('C', true)).toEqual(['help', 4]);
    // One of them is whose screens the question is about (steps-logic.ts).
    expect(await help('D')).toEqual(['help', 2]);
  });
  it('only a clear of every notification is read, never a snooze, a summary or one app’s', () => {
    expect(actsUnnamed('missed', { do: 'clear' })).toBe(true);
    expect(actsUnnamed('missed', { do: 'clear', from: 'Signal' })).toBe(false);
    expect(actsUnnamed('missed', { do: 'snooze' })).toBe(false);
    expect(actsUnnamed('missed', { do: 'summary' })).toBe(false);
    expect(actsUnnamed('todo_list', { do: 'delete', title: 'milk' })).toBe(false);
    expect(actsUnnamed('alarm', {})).toBe(false);
    // Help is read only when it was not the first pick.
    expect(actsUnnamed('help', { about: 'settings' })).toBe(false);
    expect(actsUnnamed('help', { about: 'settings' }, true)).toBe(true);
  });
});

describe('a delete of what Sidekick does not keep opens and changes nothing', () => {
  const HOUR_CALL = '{"setting":"delete_last_hour"}';
  it.each([
    ['B', 'calls'],
    ['C', 'contacts'],
    ['D', 'photos'],
    ['E', 'messages'],
    ['F', 'files'],
    ['G', 'other'],
  ])('read as %s: said, with where it is deleted', async (whose, kind) => {
    const { args } = await settle('q', { fill: HOUR_CALL, whose });
    expect(args).toMatchObject({ do: 'remove', value: `${ELSEWHERE}${kind}` });
    expect(deleteElsewhere(kind)).toMatch(/can’t delete .* changed nothing\. You can do it in /);
  });
  it('Sidekick’s own: the delete stands', async () => {
    const own = { fill: HOUR_CALL, whose: 'A', time: 'the last hour', kind: 'B', minutes: '60' };
    expect((await settle('Forget the last hour', own)).args).toEqual({
      setting: 'delete_last_hour',
    });
  });
  it('no letter: asked which, nothing opened', async () => {
    expect((await settle('q', { fill: HOUR_CALL, whose: '?' })).args).toEqual({
      setting: 'delete_everything',
      do: 'get',
    });
  });
  it('any other settings call takes no pass more', async () => {
    const r = await settle('q', { fill: '{"setting":"quiet_hours","do":"get"}' });
    expect(r.whose).toBe(0);
  });
});
// A request for the last hour in four languages, with its own words for that time: the outcome
// must be the same in each, since only the model's replies are read.
const HOUR: [string, string][] = [
  ['Delete everything from the last hour', 'last hour'],
  ['Alles aus der letzten Stunde weg damit', 'letzten Stunde'],
  ['Quita todo lo de la última hora', 'última hora'],
  ['この1時間のぶんを全部消しておいて', 'この1時間'],
];

describe('a switch that gives access is read once more, from the request alone', () => {
  const call = (id: string, to: string) => `{"setting":"${id}","do":"${to}"}`;
  it.each([
    ['online_lookup', 'on', 'A', { setting: 'online_lookup', do: 'on' }],
    // Filled as on, the opposite of what was asked.
    ['online_lookup', 'on', 'B', { setting: 'online_lookup', do: 'off' }],
    ['online_lookup', 'on', 'C', { setting: 'online_lookup', do: 'get' }],
    // The two readings at odds: nothing changes and the person is asked which.
    ['calls_log', 'off', 'D', { setting: 'calls_log' }],
    ['calls_log', 'off', 'B', { setting: 'calls_log', do: 'off' }],
    // At odds, and access would be given: the person is asked which.
    ['calls_log', 'off', 'A', { setting: 'calls_log' }],
    // No letter: the call stands (a switch on waits for Approve).
    ['calls_log', 'off', '', { setting: 'calls_log', do: 'off' }],
  ])('%s %s, read as %s', async (id, to, access, want) => {
    const r = await settle('…', { fill: call(id, to), access });
    expect(r.args).toEqual(want);
    expect(r.asked.map((a) => a.system).slice(1)).toEqual(
      access === 'B' || access === 'D' ? [ACCESS_SYSTEM, STOP_SYSTEM] : [ACCESS_SYSTEM],
    );
    expect(r.asked[1].prompt).not.toMatch(/online_lookup|calls_log|Online lookup/);
  });
  it('a delete turns no connection off, whichever letter the first reading gave', async () => {
    for (const access of ['B', 'D'])
      expect(
        (await settle('…', { fill: call('calls_log', 'off'), access, stop: 'B', whose: 'B' })).args,
      ).toEqual({ setting: 'calls_log', do: 'remove', value: 'elsewhere:calls' });
  });
  it('is not asked for a switch that gives none, or for a question', async () => {
    for (const fill of [call('pause_phone_search', 'on'), call('calls_log', 'get')])
      expect((await settle('…', { fill })).asked).toHaveLength(1);
  });
});

describe('a request read as a delete never changes a setting', () => {
  const erased = async (fill: string, q = '…', whose = 'A') => {
    const asked: string[] = [];
    const g = await fillCall(q, 'app_setting', {
      erase: true,
      ask: async (_p, system) => {
        asked.push(system ?? '');
        return asked.length === 1 ? fill : system === WHOSE_SYSTEM ? whose : '';
      },
    });
    return { args: g?.args, passes: asked.length };
  };
  it('a call that would change one is a removal, with the one pass for whose it is', async () => {
    for (const [id, more] of [
      ['calls_log', '"do":"off"'],
      ['calls_log', '"value":"off"'],
      ['pause_phone_search', '"do":"on"'],
      ['keep_memories', '"do":"off"'],
      ['choose_allowed_photos', '"do":"set"'],
    ])
      expect(await erased(`{"setting":"${id}",${more}}`)).toEqual({
        args: { setting: id, do: 'remove' },
        passes: 2,
      });
  });
  it('one filled as a list or a question still says it is not Sidekick’s to delete', async () => {
    for (const op of ['list', 'get'])
      expect((await erased(`{"setting":"delete_last_hour","do":"${op}"}`, '…', 'B')).args).toEqual({
        setting: 'delete_last_hour',
        do: 'remove',
        value: `${ELSEWHERE}calls`,
      });
  });
  it('a delete, a time to keep and a setting named by its name stand', () => {
    for (const args of [
      { setting: 'delete_last_hour' },
      { setting: 'keep_memories', value: '30 days' },
      { setting: 'online_lookup', do: 'get' },
    ])
      expect(deleteOnly('…', args)).toEqual(args);
    const off = { setting: 'online_lookup', do: 'off' };
    expect(deleteOnly('Schaff die Onlinesuche ab', off)).not.toEqual(off);
    expect(deleteOnly('Do away with online lookup', off)).toEqual(off);
  });
  it('a removal on what is no list changes nothing and says so', () => {
    for (const d of REGISTRY.filter((x) => x.type !== 'list' && x.risk !== 'destructive'))
      for (const raw of [undefined, 'off', true]) {
        const plan = planSetting(d, 'remove', raw, d.type === 'boolean' ? true : 1, ctx());
        expect(plan).toEqual({ kind: 'say', text: cannotRemove(d) });
      }
  });
});

describe('a delete of everything is proposed only when the readings of the request agree', () => {
  it.each(HOUR)('words for a time make it the narrower delete: %s', async (q, time) => {
    const hour = await settle(q, { fill: EVERYTHING, time, kind: 'B', minutes: '60' });
    expect(hour.args).toEqual({ setting: 'delete_last_hour' });
    // The argument pass, then the three readings.
    expect(hour.asked.map((a) => a.system).slice(1)).toEqual([
      TIME_WORDS_SYSTEM,
      DELETE_KIND_SYSTEM,
      DELETE_MINUTES_SYSTEM,
    ]);
    const today = await settle(q, { fill: EVERYTHING, time, kind: 'A' });
    expect(today.args).toEqual({ setting: 'delete_today' });
    expect(today.asked).toHaveLength(3);
    // The setting written where the operation goes is the setting, and is checked the same.
    const keyed = await settle(q, {
      fill: '{"do":"delete_everything"}',
      time,
      kind: 'B',
      minutes: '60',
    });
    expect(keyed.args).toEqual({ setting: 'delete_last_hour' });
    expect(keyed.asked).toHaveLength(4);
  });
  it.each(HOUR)('readings at odds never give everything: %s', async (q, time) => {
    const far = { setting: 'delete_range' };
    const which = { setting: 'delete_everything', do: 'get' };
    // Words for a time, and everything said to be asked: asked how far back.
    expect((await settle(q, { fill: EVERYTHING, time, kind: 'D' })).args).toEqual(far);
    expect((await settle(q, { fill: EVERYTHING, time, kind: 'C' })).args).toEqual(far);
    expect((await settle(q, { fill: EVERYTHING, time, kind: '' })).args).toEqual(far);
    // A length of time whose minutes cannot be read: asked how far back.
    expect((await settle(q, { fill: EVERYTHING, time, kind: 'B', minutes: '' })).args).toEqual(far);
    expect((await settle(q, { fill: EVERYTHING, time, kind: 'B', minutes: '0' })).args).toEqual(
      far,
    );
    // No words for a time, but something other than everything said to be asked: asked which.
    for (const kind of ['A', 'B', 'C', 'E', '', 'perhaps'])
      expect((await settle(q, { fill: EVERYTHING, time: 'NONE', kind })).args).toEqual(which);
    // Words the request does not have, or no reply: asked which, with no further pass.
    for (const bad of ['', 'next spring', 'yesterday evening']) {
      const r = await settle(q, { fill: EVERYTHING, time: bad, kind: 'D' });
      expect(r.args).toEqual(which);
      expect(r.asked).toHaveLength(2);
    }
    // "All" with a removal is the same delete (app-settings.ts).
    expect(
      (await settle(q, { fill: '{"do":"remove","setting":"all"}', time: 'NONE', kind: 'C' })).args,
    ).toEqual(which);
  });
  it('no words for a time and everything asked: the delete of everything stands', async () => {
    for (const q of ['Delete everything you know about me', 'Borra todo lo que sabes de mí']) {
      // Unless the request does not read as a delete by itself: asked about, nothing proposed.
      for (const access of ['A', 'B', 'C', ''])
        expect(
          (await settle(q, { fill: EVERYTHING, time: 'NONE', kind: 'D', access })).args,
        ).toEqual({ setting: 'delete_everything', do: 'get' });
      const r = await settle(q, { fill: EVERYTHING, time: 'NONE', kind: 'D', access: 'D' });
      expect(r.args).toEqual({ setting: 'delete_everything' });
      expect(r.asked).toHaveLength(4);
    }
  });
  it('the minutes are checked against the digits the request says', () => {
    expect(parseDeleteMinutes('15', 'los últimos 15 minutos')).toBe(15);
    expect(parseDeleteMinutes('150', 'los últimos 15 minutos')).toBeNull();
    expect(parseDeleteMinutes('450', 'de afgelopen 45 minuten')).toBeNull();
    expect(parseDeleteMinutes('120', 'z ostatnich 2 godzin')).toBe(120);
    expect(parseDeleteMinutes('60', '直近１時間')).toBe(60);
    expect(parseDeleteMinutes('2880', 'the last 2 days')).toBe(2880);
    // A length said in words has no digits to check.
    expect(parseDeleteMinutes('90', 'anderthalb Stunden')).toBe(90);
    expect(parseDeleteMinutes('about an hour', 'the last hour')).toBeNull();
    expect(parseDeleteMinutes('1.5', 'the last hour')).toBeNull();
    expect(parseDeleteMinutes('9999999', 'the last hour')).toBeNull();
  });
  it('the time words must be the request’s own', () => {
    const q = 'Alles aus der LETZTEN Stunde weg damit';
    expect(parseTimeWords('letzten Stunde', q)).toEqual({ words: 'letzten Stunde' });
    expect(parseTimeWords('"letzten Stunde".', q)).toEqual({ words: 'letzten Stunde' });
    expect(parseTimeWords('NONE', q)).toBe('none');
    expect(parseTimeWords('none', q)).toBe('none');
    expect(parseTimeWords('letzte Woche', q)).toBeNull();
    expect(parseTimeWords('', q)).toBeNull();
    expect(parseTimeWords('「今日」', '今日のぶんを消して')).toEqual({ words: '今日' });
    expect(parseTimeWords('ultima hora', 'Quita todo lo de la última hora')).toEqual({
      words: 'ultima hora',
    });
  });
  it('the readings see the request alone, not the first reading', () => {
    const q = HOUR[1][0];
    for (const p of [timeWordsPrompt(q), deleteKindPrompt(q), deleteMinutesPrompt(q)]) {
      expect(p).toContain(JSON.stringify(q));
      expect(p).not.toMatch(/delete_everything|app_setting/);
    }
  });
  it('a stretch of time the argument pass wrote itself is read again too', async () => {
    const r = await settle('Delete everything', {
      fill: '{"setting":"delete_everything","minutes":30}',
    });
    // No time in the request: asked how far back, never the half hour.
    expect(r.args).toEqual({ setting: 'delete_range' });
    expect(settingSpanArgs({ setting: 'delete_everything', from: 'yesterday' })).toMatchObject({
      setting: 'delete_range',
    });
    expect(settingSpanArgs({ setting: 'all', do: 'remove', minutes: 5 })).toEqual({
      setting: 'delete_range',
      minutes: 5,
    });
    expect(settingSpanArgs({ setting: 'delete_everything' })).toEqual({
      setting: 'delete_everything',
    });
  });
  it('only a delete gets the readings: no other request is slower', async () => {
    for (const fill of [
      '{"setting":"keep_memories"}',
      '{"do":"get","setting":"delete_everything"}',
    ])
      expect((await settle('…', { fill })).asked).toHaveLength(1);
    // A value the request says; one nobody said is read for a delete (phone-state-test.ts).
    const kept = await settle('… 30 days', {
      fill: '{"setting":"keep_memories","value":"30 days"}',
    });
    expect(kept.asked).toHaveLength(1);
    // Every setting that deletes all there is says so in the registry, and deletes.
    const whole = REGISTRY.filter((d) => d.whole);
    expect(whole.map((d) => d.id)).toEqual(['delete_everything']);
    for (const d of whole) expect(d.risk).toBe('destructive');
  });
  it('reads the letter of what is asked', () => {
    expect(parseDeleteKind('A')).toBe('today');
    expect(parseDeleteKind(' b.')).toBe('length');
    expect(parseDeleteKind('C')).toBe('stretch');
    expect(parseDeleteKind('**D**')).toBe('all');
    expect(parseDeleteKind('E')).toBe('other');
    expect(parseDeleteKind('All of it')).toBeNull();
    expect(parseDeleteKind('Everything')).toBeNull();
    expect(parseDeleteKind('')).toBeNull();
  });
});

describe('a switch named with nothing to do is asked once more: on, off or only asked about', () => {
  const SWITCH = '{"setting":"speak_answers"}';
  it.each([
    'Read answers out loud',
    'Das Vorlesen bitte einschalten',
    'Pon la voz en las respuestas',
    '読み上げをつけて',
  ])('takes what the second reading says: %s', async (q) => {
    const on = await settle(q, { fill: SWITCH, turn: 'A' });
    expect(on.args).toEqual({ setting: 'speak_answers', do: 'on' });
    // The answers' own switch is also read for callers' names (caller-pick-logic.ts).
    expect(on.asked.map((a) => a.system).slice(1)).toEqual([SWITCH_SYSTEM, CALLER_SYSTEM]);
    expect((await settle(q, { fill: SWITCH, turn: 'b.' })).args).toMatchObject({ do: 'off' });
    expect((await settle(q, { fill: SWITCH, turn: 'C' })).args).toMatchObject({ do: 'get' });
    // Still none: the call goes on with no `do`, and the tool asks which (app-settings.ts).
    expect((await settle(q, { fill: SWITCH, turn: 'perhaps' })).args).toEqual({
      setting: 'speak_answers',
    });
    expect((await settle(q, { fill: SWITCH, turn: '' })).args).toEqual({
      setting: 'speak_answers',
    });
  });
  it('a value that is no on or off is the same as none', async () => {
    const copied = '{"setting":"speak_answers","value":"Active la lecture"}';
    expect((await settle('…', { fill: copied, turn: 'A' })).args).toEqual({
      setting: 'speak_answers',
      do: 'on',
    });
    expect((await settle('…', { fill: copied, turn: '' })).args).toEqual({
      setting: 'speak_answers',
    });
  });
  it('one that gives access is read from the request alone, without its name', async () => {
    const bare = '{"setting":"online_lookup"}';
    for (const [access, to] of [
      ['A', 'on'],
      ['B', 'off'],
      ['D', 'remove'],
    ]) {
      const r = await settle('…', { fill: bare, access, turn: 'A' });
      expect(r.args).toEqual({ setting: 'online_lookup', do: to });
      expect(r.asked.map((x) => x.system).slice(1)).toEqual([ACCESS_SYSTEM]);
    }
    expect((await settle('…', { fill: bare, access: '' })).args).toEqual({
      setting: 'online_lookup',
    });
  });
  it('is not asked when the argument pass said what to do, or for a setting that is no switch', async () => {
    for (const fill of [
      '{"setting":"online_lookup","do":"get"}',
      '{"setting":"pause_phone_search","do":"on"}',
      '{"setting":"consent_mode"}',
    ])
      expect((await settle('…', { fill })).asked).toHaveLength(1);
  });
  it('the second reading is asked about that one switch, by its name', () => {
    const p = switchPrompt('…', settingById('online_lookup')!);
    expect(p).toContain('Online lookup');
    expect(parseSwitchDo('A')).toBe('on');
    expect(parseSwitchDo('"B"')).toBe('off');
    expect(parseSwitchDo('c')).toBe('get');
    expect(parseSwitchDo('Activate it')).toBeNull();
    expect(parseSwitchDo('D')).toBeNull();
  });
  it('the fill gets both from a reply with no setting and no do', async () => {
    const r = await settle('Turn on online lookup', { fill: '{}', access: 'A' });
    expect(r.args).toMatchObject({ setting: 'online_lookup', do: 'on' });
  });
});

// Wipe bench, 24 Dec: "the last 5 minutes" and "the last half hour" opened the sheet on an hour.
describe('a delete of a stretch of time never opens on more than was said', () => {
  const far = { setting: 'delete_range' };
  const run = (
    q: string,
    args: Record<string, unknown>,
    words: string,
    kind: string,
    minutes = '',
  ) =>
    confirmedSpan(args, q, async (_p, system) =>
      system === TIME_WORDS_SYSTEM ? words : system === DELETE_KIND_SYSTEM ? kind : minutes,
    );
  const hour = { setting: 'delete_last_hour' };

  test('digits said are checked; a length in words needs both readings to agree', async () => {
    const five = 'Borra los últimos 5 minutos';
    expect(await run(five, hour, 'últimos 5 minutos', 'B', '5')).toEqual({ ...far, minutes: 5 });
    // Longer than the call's own: not sure.
    expect(await run(five, { ...far, minutes: 5 }, 'últimos 5 minutos', 'B', '300')).toEqual(far);
    const half = 'Oublie la dernière demi-heure';
    expect(await run(half, hour, 'dernière demi-heure', 'B', '30')).toEqual(far);
    expect(await run(half, { ...far, minutes: 30 }, 'dernière demi-heure', 'B', '30')).toEqual({
      ...far,
      minutes: 30,
    });
    expect(await run('Vergeet het laatste uur', hour, 'laatste uur', 'B', '60')).toEqual(hour);
  });

  test('no time said, or another stretch than the call’s: asked how far back', async () => {
    const range = { ...far, from: 1, to: 2 };
    expect(await run('Lösch die alten Bilder', { ...far, from: 1 }, 'NONE', 'E')).toEqual(far);
    expect(await run('Forget the last hour', hour, 'last hour', 'A')).toEqual(far);
    expect(await run('Forget 2 to 3 pm', range, '2 to 3 pm', 'C')).toEqual(range);
    expect(await run('Forget 2 to 3 pm', hour, '2 to 3 pm', 'C')).toEqual(far);
    expect(await run('Forget today', { setting: 'delete_today' }, 'today', 'A')).toEqual({
      setting: 'delete_today',
    });
  });
});
