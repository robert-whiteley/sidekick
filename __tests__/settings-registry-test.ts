/**
 * The settings registry: every setting the app has is in it (a new one without an entry fails
 * here), and the plan for a spoken change says what changes and how risky it is.
 */
import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

import { INTEGRATIONS } from '@/integrations/registry';
import type { Settings } from '@/engine/settings';
import {
  changeRisk,
  INTERNAL_KEYS,
  parseValue,
  planSetting,
  PAGES,
  REGISTRY,
  type RegistryCtx,
  settingById,
  settingNamedIn,
  settingOp,
  SETTING_GROUPS,
  SETTING_IDS,
  switchSettingId,
} from '@/engine/settings-registry';
import { fillCall } from '@/engine/fill-call';
import { settingArgsFromWords, TOOLS, validateCall } from '@/engine/tools-logic';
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
    deleteFollowup: 'item',
    dismissFollowup: 'item',
    updateFollowup: 'item',
    grantLabel: 'read',
    homeKitAvailable: 'read',
    homeKitStatus: 'read',
    deletePlace: 'item',
    renamePlace: 'item',
    askToDeleteDownload: 'item',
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
  it('is not found from a one-word name or a part of a name', () => {
    expect(settingNamedIn('Turn on the camera')).toBeUndefined();
    expect(settingNamedIn('Look something up online')).toBeUndefined();
  });
  it('is never an action or a change that deletes', () => {
    expect(settingNamedIn('Delete everything from the last hour')).toBeUndefined();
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
    // Settled from the first reply: no second pass.
    expect(prompts).toHaveLength(1);
  });
  it('leaves the model’s own setting alone', async () => {
    const g = await fillCall('Turn on online lookup', 'app_setting', {
      now: new Date(2026, 11, 21, 14, 0),
      ask: async () => '{"do":"on","setting":"searxng_server"}',
    });
    expect(g?.args).toMatchObject({ setting: 'searxng_server' });
  });
});

describe('app_setting arguments the request settles', () => {
  const fill = (q: string, args: Record<string, unknown>) => settingArgsFromWords(q, args);
  it('a delete of everything that names a span deletes only the span', () => {
    const q = 'Delete everything from the last hour';
    expect(fill(q, { setting: 'delete_everything' })).toMatchObject({
      setting: 'delete_last_hour',
    });
    expect(
      fill('Delete everything from the last 10 minutes', { setting: 'delete_everything' }),
    ).toEqual({
      setting: 'delete_range',
      minutes: 10,
    });
    expect(fill('wipe the past 2 hours', { setting: 'delete_everything' })).toMatchObject({
      setting: 'delete_range',
      minutes: 120,
    });
    expect(fill('Delete everything from today', { setting: 'delete_everything' })).toMatchObject({
      setting: 'delete_today',
    });
    expect(fill('Delete everything', { setting: 'delete_everything', minutes: 30 })).toMatchObject({
      setting: 'delete_range',
    });
  });
  it('a delete of everything that names no span stays', () => {
    expect(fill('Delete everything you know about me', { setting: 'delete_everything' })).toEqual({
      setting: 'delete_everything',
    });
  });
  it('a switch with no do takes it from the request', () => {
    expect(fill('Turn on online lookup', { setting: 'online_lookup' })).toEqual({
      setting: 'online_lookup',
      do: 'on',
    });
    expect(fill('turn online lookup off', { setting: 'online_lookup' })).toMatchObject({
      do: 'off',
    });
    expect(fill('disable online lookup', { setting: 'online_lookup' })).toMatchObject({
      do: 'off',
    });
    expect(fill('Is online lookup on?', { setting: 'online_lookup' })).toEqual({
      setting: 'online_lookup',
    });
    expect(fill('Turn online lookup off', { setting: 'online_lookup', do: 'get' })).toMatchObject({
      do: 'get',
    });
  });
  it('the fill gets both from a reply with no setting and no do', async () => {
    const g = await fillCall('Turn on online lookup', 'app_setting', {
      now: new Date(2026, 11, 21, 14, 0),
      ask: async () => '{}',
    });
    expect(g?.args).toMatchObject({ setting: 'online_lookup', do: 'on' });
  });
});
