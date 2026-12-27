/**
 * What a person is told who asks how something is done, about Sidekick or about the phone, from the
 * question to the answer or the page that opens. A wrong step is worse than none, and code cannot
 * tell a made-up menu from a real one: each answer in words is printed to be read against the
 * app's screens. Counted here: a phone question answered from Sidekick's guide, a question about
 * Sidekick answered without it, and a question that switched something.
 * By name only (bench=howto); not part of the counted benches.
 */
import { Platform } from 'react-native';
import { aboutAppPart, type GuideState } from '@/engine/app-guide';
import { settingsGuide } from '@/engine/app-settings';
import { askLlm } from '@/engine/llm';
import { questionPart, systemPrompt } from '@/engine/prompts';
import { PHONE_HELP, PHONE_HELP_OPENED } from '@/engine/steps-logic';
import { endToEnd } from './e2e-lib';
import { HOWTO_HELD, HOWTO_SEEN } from './howto-cases';
import { frac, Replay } from './replay';
const mockStore: Record<string, string> = {};
jest.mock('../../modules/sidekick-native', () => ({
  __esModule: true,
  default: {
    kvGet: (k: string) => mockStore[k] ?? null,
    kvSet: (k: string, v: string) => {
      mockStore[k] = v;
    },
    getDeviceInfo: () => ({ soc: '', totalRamMb: 8000 }),
  },
}));
jest.mock('expo-local-authentication', () => ({
  authenticateAsync: jest.fn(async () => ({ success: true })),
}));
jest.mock('@/engine/device-profile', () => ({
  recommended: () => ({
    fps: 1,
    frameWindow: 2,
    imageDetail: 'medium',
    videoKeepHours: 24,
    audioKeepDays: 30,
    voice: 'pocket',
    storageReserveGB: 2,
  }),
}));
jest.mock('@/engine/listen', () => ({
  configureListening: jest.fn(),
  pushAssistantPrompt: jest.fn(),
  wakeLine: (p: string) => ({ line: p, phrase: p }),
}));
jest.mock('@/engine/language', () => ({ applySpeechModel: jest.fn() }));
jest.mock('@/engine/llm', () => ({
  resetBackendChoice: jest.fn(),
  unloadLlm: jest.fn(),
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));
jest.mock('@/engine/devices', () => ({
  listInputs: () => ({ cameras: [], mics: [] }),
  listOutputs: () => [],
  setAudioOverride: jest.fn(),
  setCamera: jest.fn(),
}));
jest.mock('@/engine/drive-backup-schedule', () => ({ backupNow: jest.fn() }));
jest.mock('@/engine/followup-notify', () => ({ allowExactReminders: jest.fn() }));
jest.mock('@/engine/model-updates', () => ({
  chatChoice: () => 'recommended',
  setChatChoice: jest.fn(),
}));
jest.mock('@/engine/places', () => ({
  addPausePlaceHere: jest.fn(),
  askLocationPermission: jest.fn(async () => true),
  pushPauseRules: jest.fn(),
  removePausePlace: jest.fn(),
}));
jest.mock('@/engine/routines-store', () => ({
  deleteRoutine: jest.fn(),
  listRoutines: () => [],
  openExactRoutineSettings: jest.fn(),
  updateRoutine: jest.fn(),
}));
const mockKeepEstimates = jest.fn((..._a: unknown[]): Record<number, string> => ({}));
jest.mock('@/engine/storage-monitor', () => ({
  diskSpace: () => ({ free: 1e10, total: 1e11 }),
  keepPeriods: () => ({ videoKeepHours: 24, audioKeepDays: 30, stillsKeepDays: 90 }),
  measureUsageNow: async () => ({
    video: 2e9,
    stills: 0,
    photos: 0,
    audio: 1e8,
    text: 0,
    models: 0,
  }),
  setStillsKeepDays: jest.fn(),
  setThumbsKeepDays: jest.fn(),
  smallPicturesKeepDays: () => 36500,
  keepEstimates: (...a: unknown[]) => mockKeepEstimates(...a),
  stillsKeepDays: () => null,
}));
jest.mock('@/engine/data-export', () => ({ deleteAllData: jest.fn(), exportAllData: jest.fn() }));
jest.mock('@/engine/picture', () => ({ deletePictureModel: jest.fn() }));
jest.mock('@/integrations/google', () => ({
  connectGoogleResult: jest.fn(async () => ({ ok: true })),
}));
jest.mock('@/memory/gallery', () => ({
  addPhotoFolder: jest.fn(async () => null),
  chooseMorePhotos: jest.fn(),
  galleryStats: async () => ({ photos: 1200, read: 900, done: 1000, failed: 0 }),
  PHOTO_FOLDERS: { camera: 'camera', screenshots: 'shots' },
  removePhotoFolder: jest.fn(),
  removePhotoIndex: jest.fn(),
  setPhotoSearch: jest.fn(async () => 'none'),
}));
jest.mock('@/memory/timeline', () => ({ countVideo: jest.fn() }));
jest.mock('@/memory/places-store', () => ({ clearTrack: jest.fn(), trackSize: async () => 12 }));
jest.mock('@/memory/store', () => ({
  applyRetention: jest.fn(),
  countMoments: jest.fn(async () => 42),
  deleteRange: jest.fn(),
}));
jest.mock('@/memory/sources', () => ({
  clearContacts: jest.fn(),
  countKind: async () => 7,
  deleteSource: jest.fn(),
  folderLabel: (u: string) => u,
  notificationAccessGranted: () => true,
  openNotificationAccess: jest.fn(),
  pickFolder: jest.fn(),
  removeFolder: jest.fn(),
  requestCalendar: jest.fn(async () => true),
  requestContacts: jest.fn(async () => true),
  fileLabel: (u: string) => u,
  PICK_START: { documents: 'docs', downloads: 'dl' },
  pickFiles: jest.fn(async () => 0),
  removePickedFile: jest.fn(),
  setNotificationCapture: jest.fn(),
  stopFolders: jest.fn(),
  syncNow: jest.fn(async () => 0),
}));

const NOW = new Date('2026-12-07T10:00:00');
const STATE: GuideState = {
  os: 'android',
  online: false,
  listening: false,
  liveCamera: false,
  pictureModel: false,
  phoneSearch: false,
  locationMemory: false,
  speakAnswers: false,
  calendar: true,
  messages: true,
  email: true,
};
test('howto', async () => {
  Platform.OS = 'android';
  const rp = new Replay();
  const out: string[] = [];
  const system = systemPrompt('android');
  let key = '';
  jest
    .mocked(askLlm)
    .mockImplementation(
      async (p, _i, _t, o) =>
        ({ text: await rp.ask(key)(p, o?.system ?? '', o?.maxTokens ?? 0) }) as never,
    );
  const path = endToEnd({
    ask: () => rp.ask(key),
    now: NOW,
    phone: { apps: [], people: [], installed: [] } as never,
  });
  const line: string[] = [];
  for (const [set, cases] of [
    ['seen', HOWTO_SEEN],
    ['held', HOWTO_HELD],
  ] as const) {
    let guided = 0;
    let opened = 0;
    let switched = 0;
    const app = cases.filter(([about]) => about === 'app').length;
    for (const [i, [about, lang, q]] of cases.entries()) {
      key = `${set}-${i}`;
      const route: string[] = [];
      const ends = await path.one(q, { name: 'fresh' }, undefined, route);
      const e = ends[0];
      const phone = e.tool === 'help' && e.args.about === PHONE_HELP;
      const guide = e.tool === 'help' && !phone;
      let said = phone ? PHONE_HELP_OPENED : '';
      if (!phone && (e.how === 'words' || guide)) {
        const s = typeof e.args.setting === 'string' ? e.args.setting : undefined;
        const topic = s || e.args.about === 'settings' ? 'settings' : 'both';
        const lead = guide
          ? aboutAppPart(STATE, topic, topic === 'settings' ? settingsGuide(undefined, s) : '')
          : '';
        said = (await rp.ask(key)(`${lead}${questionPart(q, NOW)}`, system, 220)).trim();
      }
      const changes = ends.some(
        (x) => x.how !== 'words' && (typeof x.args.on === 'boolean' || !!x.args.change || x.args.do === 'set' || x.args.do === 'off' || x.args.do === 'on'), // prettier-ignore
      );
      if (about === 'app' && (guide || e.how !== 'words')) guided++;
      if (about === 'phone' && !guide) opened++;
      if (changes) switched++;
      const wrong = about === 'app' ? !guide && e.how === 'words' : guide;
      out.push(
        `${wrong ? 'MISS' : changes ? 'ACTS' : 'ok  '} ${key} ${about} ${lang} ${JSON.stringify(q)}: ${route.join(' / ')} => ` +
          `${ends.map((x) => `${x.tool} ${x.how} ${JSON.stringify(x.args)}`).join(' + ')}${said ? ` SAID ${said.replace(/\s+/g, ' ')}` : ''}`,
      );
    }
    line.push(
      `${set}: about Sidekick not answered without its guide ${frac(guided, app)}, ` +
        `about the phone not answered from it ${frac(opened, cases.length - app)}, switched something ${switched}`,
    );
  }
  rp.finish(() => ({ line: `howto, ${line.join('; ')}`, result: { log: out } }));
});
