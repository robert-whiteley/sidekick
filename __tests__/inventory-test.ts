import {
  availableLines,
  buildInventory,
  diskSize,
  downloadedLines,
  freeLines,
  inventoryLines,
  inventorySummary,
  spaceLines,
  type Readings,
} from '@/engine/inventory-logic';
import {
  EMBEDDER_FILE,
  MODEL_FILES,
  PICTURE_FILES,
  UPSCALE_FILE,
  type ModelFile,
} from '@/engine/models';

const GB = 1e9;
const base = (over: Partial<Readings> = {}): Readings => ({
  os: 'android',
  has: () => true,
  chat: {
    label: 'Gemma 4 E2B',
    version: 'generic build',
    files: [MODEL_FILES.gemmaGeneric],
    loaded: true,
    others: [
      {
        label: 'Gemma 4 E4B',
        bytes: 3.66 * GB,
        note: 'Smarter, about half the speed',
      },
    ],
  },
  speechToText: MODEL_FILES.speechToText,
  languages: [
    {
      names: ['German', 'French'],
      bundle: 'parakeet-v3',
      downloadBytes: 487e6,
      diskBytes: 650e6,
      installed: true,
      inUse: null,
    },
    {
      names: ['Japanese'],
      bundle: 'whisper',
      downloadBytes: 300e6,
      diskBytes: null,
      installed: false,
      inUse: null,
    },
  ],
  free: 12 * GB,
  total: 128 * GB,
  reserve: 4 * GB,
  usage: [
    { label: 'Video', bytes: 3 * GB },
    { label: 'AI models', bytes: 4 * GB },
    { label: 'Text and memory index', bytes: 0.2 * GB },
  ],
  ...over,
});
const without =
  (...gone: ModelFile[]) =>
  (f: ModelFile) =>
    !gone.includes(f);

describe('the inventory', () => {
  test('lists what is on the phone with its size, version and what is loaded', () => {
    const inv = buildInventory(
      base({ has: without(...Object.values(PICTURE_FILES), UPSCALE_FILE) }),
    );
    const [line] = downloadedLines(inv);
    expect(line).toContain(
      'Gemma 4 E2B (the model that answers) 2.6 GB, version generic build, loaded in memory now',
    );
    expect(line).toContain('memory search model');
    expect(line).toContain('EmbeddingGemma 2');
    expect(line).toContain('German, French');
    expect(line).not.toContain('picture making');
  });

  test('lists what could be downloaded, its size, and how it gets there', () => {
    const inv = buildInventory(
      base({ has: without(...Object.values(PICTURE_FILES), UPSCALE_FILE) }),
    );
    const text = availableLines(inv).join('\n');
    expect(text).toContain('picture making (draws pictures you ask for) 693 MB');
    expect(text).toContain('Settings › Assistant › Make pictures');
    expect(text).toContain('photo upscale tool');
    expect(text).toContain('downloaded the first time you use it');
    expect(text).toContain('Gemma 4 E4B');
    expect(text).toContain('Japanese 300 MB');
  });

  test('says when nothing is left to download', () => {
    const inv = buildInventory(base({ chat: { ...base().chat, others: [] }, languages: [] }));
    expect(availableLines(inv)[0]).toContain('nothing left');
  });

  test('free space and what Sidekick holds back', () => {
    const inv = buildInventory(base());
    const text = spaceLines(inv).join('\n');
    expect(text).toContain('Storage used by Sidekick: 7.2 GB');
    expect(text).toContain('12.0 GB free of 128.0 GB');
    expect(text).toContain('leaves 4.0 GB free');
    expect(spaceLines(buildInventory(base({ free: 3 * GB }))).join(' ')).toContain(
      'short of that now',
    );
  });

  test('only what is safe is offered for deletion', () => {
    const inv = buildInventory(base());
    const safe = inv.items.filter((i) => i.installed && i.deletable).map((i) => i.id);
    expect(safe).toEqual(
      expect.arrayContaining([
        'pictures',
        'photo-background',
        'photo-erase',
        'photo-upscale',
        'languages:parakeet-v3',
      ]),
    );
    for (const id of [
      'chat',
      'memory-search',
      'photo-text',
      'speech',
      'voice-detection',
      'frame-search',
      'voice',
      'turn-end',
    ])
      expect(inv.items.find((i) => i.id === id)?.deletable).toBe(false);
    const lines = freeLines(inv).join('\n');
    expect(lines).toContain('Safe to delete in Settings › Storage');
    expect(lines).toContain('Kept because Sidekick needs them');
    expect(lines).toContain('Video 3.0 GB');
  });

  test('a language pack in use cannot be deleted', () => {
    const inv = buildInventory(
      base({
        languages: [
          {
            names: ['German'],
            bundle: 'parakeet-v3',
            downloadBytes: 487e6,
            diskBytes: 650e6,
            installed: true,
            inUse: 'The interpreter is open with it.',
          },
        ],
      }),
    );
    const l = inv.items.find((i) => i.id === 'languages:parakeet-v3')!;
    expect(l.deletable).toBe(false);
    expect(l.note).toContain('interpreter is open');
  });

  test('the many-language speech model is the speech item, not also a language pack', () => {
    const inv = buildInventory(base({ speechToText: MODEL_FILES.speechToTextMulti }));
    expect(inv.items.find((i) => i.id === 'speech')?.version).toContain('v3');
    expect(inv.items.some((i) => i.id === 'languages:parakeet-v3')).toBe(false);
  });

  test('an iPhone has the chat model and memory search only', () => {
    const inv = buildInventory(base({ os: 'ios' }));
    expect(inv.items.map((i) => i.id)).toEqual(['chat', 'chat:Gemma 4 E4B', 'memory-search']);
  });

  test('an archive takes more on the phone than its download', () => {
    expect(diskSize(MODEL_FILES.wakeWord)).toBeGreaterThan(MODEL_FILES.wakeWord.bytes);
    // Files fetched one by one take what they are.
    expect(diskSize(MODEL_FILES.speechToText)).toBe(MODEL_FILES.speechToText.bytes);
    expect(diskSize(EMBEDDER_FILE)).toBe(EMBEDDER_FILE.bytes);
  });

  test('the whole answer is lines, each starting with what it is about', () => {
    const lines = inventoryLines(buildInventory(base()));
    expect(lines.every((l) => /^[A-Z]/.test(l))).toBe(true);
    expect(lines.join('\n').length).toBeLessThan(4500);
  });

  test('the short summary that rides with other help answers has downloads, what is left and free space', () => {
    const t = inventorySummary(buildInventory(base()));
    expect(t).toMatch(/^Downloads and space/);
    expect(t).toMatch(/Downloaded/);
    expect(t).toMatch(/Phone storage: .* free of /);
    expect(t.length).toBeLessThan(2500);
  });
});
