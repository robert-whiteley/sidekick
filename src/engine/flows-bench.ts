/**
 * Dev-only check of the flows that failed on the iPhone (TestFlight, 27 Nov), run in the iOS
 * Simulator by .github/workflows/ios-sim.yml (launch argument -benchRun run=flows) or on a phone from the
 * speed-test screen. One `[flows] {json}` line per step, read from the log:
 * - db: the encrypted memory database opens (first run, or over an older build's file);
 * - picture: "Make a picture of a lighthouse at sunset" is answered as a picture request (on the
 *   iPhone: plainly "not on iPhone yet"), never a web search;
 * - photo: "What is this?" with a photo, with each status line and when the first words came;
 * - models: chat-model loads, unloads and memory vectors all at once (each change waits its turn
 *   natively, so this must finish without errors).
 * Also only by name: `only=sandbox` (the code sandbox on QuickJS) and `only=knowledge` (the offline
 * packs, on made-up databases), and (`only=packs`, scripts/android-emu.sh flow language_packs): the language packs'
 * list with its real sizes, and the travel suggestion with a made-up trip to France (Ask me first,
 * so nothing is fetched): no card before the stay is long enough, one card after it, none again.
 * Off the record: nothing is kept. Downloads the chat model and the embedder if missing.
 * `only=db,picture` runs just those steps.
 *
 * Only when asked for by name (`only=heard`, scripts/android-emu.sh): a made-up heard line with a
 * recording (`sk-test/sk-test-heard.wav` in the app's external files folder, put there by adb),
 * so the chat can be asked about it and must show that recording's play button. Bench data:
 * `run=recall-clear` removes it and its recording.
 *
 * Also only by name: `only=roundtrip` makes something of every kind the app keeps (roundtrip-bench.ts)
 * and `only=prints` logs its fingerprint (scripts/android-emu.sh flow data_roundtrip).
 */
import { deleteAllData } from './data-export';
import SidekickNative from '../../modules/sidekick-native';
import { answer } from './assistant';
import { downloadFile, isDownloaded, modelPath } from './downloads';
import { errorLabel } from './log';
import { allRequiredFiles } from './llm-candidates';
import { ensureLlm } from './llm';
import { EMBEDDER_FILE } from './models';
import { dataDir } from './paths';
import type { Draft } from '@/integrations/types';
import { addBenchRows } from '@/memory/bench-data';
import { EMBED_DIMS, getDb } from '@/memory/db';

type Log = (line: string) => void;

const line = (log: Log, step: string, data: Record<string, unknown>) =>
  log(`[flows] ${JSON.stringify({ step, ...data })}`);

async function timedAnswer(question: string, photo: string | null) {
  const t0 = Date.now();
  const statuses: { at: number; line: string }[] = [];
  let firstTextMs = 0;
  const r = await answer(
    question,
    photo,
    () => {
      if (!firstTextMs) firstTextMs = Date.now() - t0;
    },
    {
      offTheRecord: true,
      onStatus: (s) => statuses.push({ at: Date.now() - t0, line: s }),
    },
  );
  return {
    ms: Date.now() - t0,
    firstTextMs,
    statuses,
    text: r.text.slice(0, 300),
    web: (r.web ?? []).length,
    webQuery: r.webQuery ?? null,
    webLink: !!r.webLink,
    picture: !!r.picture,
    link: r.link?.href ?? null,
  };
}

/** Loads, unloads and vectors at once; each call's outcome, and what is loaded afterwards. */
async function modelsAtOnce() {
  const t0 = Date.now();
  const vec = () =>
    SidekickNative.embed(modelPath(EMBEDDER_FILE), ['where did I leave my keys'], EMBED_DIMS);
  const calls: [string, () => Promise<unknown>][] = [
    ['llm', () => ensureLlm()],
    ['vec', vec],
    ['vec', vec],
    ['llm-unload', () => SidekickNative.llmUnload()],
    ['embed-unload', () => SidekickNative.embedUnload()],
    ['llm', () => ensureLlm()],
    ['vec', vec],
  ];
  const settled = await Promise.allSettled(calls.map(([, run]) => run()));
  return {
    ms: Date.now() - t0,
    failed: settled.flatMap((r, i) =>
      r.status === 'rejected' ? [`${calls[i][0]}: ${String(r.reason).slice(0, 120)}`] : [],
    ),
    alone: SidekickNative.modelsMustBeAlone?.() ?? null,
    llmLoaded: SidekickNative.llmIsLoaded(),
  };
}

/** The made-up heard line with its recording (bench data, removed by recall-clear). */
async function addHeardLine() {
  const d = SidekickNative.getDeviceInfo();
  const src = `${d.externalFilesDir ?? d.filesDir}/sk-test/sk-test-heard.wav`;
  if (!SidekickNative.fileExists(src)) throw new Error('no sk-test-heard.wav');
  const audioPath = `${dataDir()}/bench-heard-${Date.now()}.wav`;
  if (!SidekickNative.copyFile(src, audioPath)) throw new Error('could not copy the recording');
  const text = 'Tom said the plumber is coming on Tuesday at nine to fix the boiler.';
  await addBenchRows([
    { key: 'heard-plumber', kind: 'speech', at: Date.now() - 60 * 60_000, text, audioPath },
  ]);
  return { audioPath, text };
}

/**
 * What an export and a backup must bring back and a chat cannot make quickly (`only=kept`): a text
 * waiting to go to a made-up person in twenty minutes (a restored one must not go then), and one place in the location history.
 */
async function keptStep() {
  const [{ enqueue }, { addFix }] = await Promise.all([
    import('@/memory/outbox'),
    import('@/memory/places-store'),
  ]);
  const at = Date.now();
  const draft: Draft<'message'> = {
    id: 'bench-kept',
    kind: 'message',
    title: 'Message to Clara Testperson',
    fields: {
      name: 'Clara Testperson',
      to: '+447700900414',
      text: 'The rowing boat is mended',
      app: 'sms',
    },
    integration: 'sms',
    status: 'queued',
    at,
    scheduledAt: at + 20 * 60_000,
  };
  await enqueue(draft.id, JSON.stringify(draft), at);
  await addFix({ at, lat: 52.292, lon: -1.536, accM: 10 });
  return { waiting: 1, points: 1 };
}

/** The language packs' list and the travel suggestion, with a made-up trip (nothing is fetched). */
async function packsStep() {
  const packs = await import('./language-packs');
  const { STAY_MS } = await import('./language-packs-logic');
  const { notices } = await import('./notices');
  const { getSettings, updateSettings } = await import('./settings');
  const rows = packs.packRows();
  const size = (c: string) => rows.find((r) => r.pack.code === c)?.size ?? null;
  const was = getSettings().languagePackPrefetch;
  updateSettings({ languagePackPrefetch: 'ask' });
  packs.forgetTravelState();
  const trip = { network: 'FR', zone: null, locale: 'en-GB', sim: 'GB' };
  const t = Date.now();
  const early = packs.checkTravel(t, trip);
  const offer = packs.checkTravel(t + STAY_MS, trip);
  const card = notices.all.find((n) => n.key === 'pack-offer:fr');
  const queued = packs.queuedPacks();
  const again = packs.checkTravel(t + 2 * STAY_MS, trip);
  notices.dismiss('pack-offer:fr');
  packs.forgetTravelState();
  updateSettings({ languagePackPrefetch: was });
  return {
    languages: rows.length,
    fr: size('fr'),
    ja: size('ja'),
    used: packs.packsStorage(),
    early: early === null,
    offered: offer?.code ?? null,
    card: card?.kind ?? null,
    buttons: (card?.actions ?? []).map((a) => a.id),
    queued,
    again: again === null,
  };
}

/**
 * The code sandbox on a real QuickJS: sums, big numbers, an endless loop (timeout), a memory hog,
 * and that nothing of the phone is reachable from the code. By name only (`only=sandbox`).
 */
async function sandboxStep() {
  const { canRunCode, runCode } = await import('./sandbox');
  const t0 = Date.now();
  const sum = await runCode('let t = 0; for (let i = 1; i <= 100; i++) t += i; t');
  const big = await runCode('(2n ** 100n).toString()');
  const loop = await runCode('for (;;) {}');
  const loopMs = Date.now() - t0;
  const hog = await runCode('const a = []; for (;;) a.push(new Array(100000).fill(1));');
  const reach = await runCode('JSON.stringify(Object.getOwnPropertyNames(globalThis).sort())');
  const after = await runCode('1 + 1');
  const text = (r: { ok: boolean; text?: string }) => (r.ok ? (r.text ?? '') : null);
  const err = (r: { ok: boolean; error?: string }) => (r.ok ? null : (r.error ?? ''));
  return {
    available: canRunCode(),
    sum: text(sum),
    big: text(big),
    loop: err(loop),
    loopMs,
    hog: err(hog),
    reach: text(reach),
    after: text(after),
  };
}

/** The offline packs read from a small made-up database of each kind (nothing is downloaded). */
async function knowledgeStep() {
  const { open } = await import('@op-engineering/op-sqlite');
  const packs = await import('./knowledge-packs');
  const { KNOWLEDGE_PACKS, packById } = await import('./knowledge-packs-logic');
  const { modelsDir } = await import('./paths');
  const wiki = packById('wikipedia')!;
  const dict = packById('dictionary')!;
  const voyage = packById('wikivoyage');
  const ja = packById('wikipedia-ja');
  const places = KNOWLEDGE_PACKS.find((p) => p.kind === 'places');
  const had = [wiki, dict, voyage, ja, places]
    .filter((p): p is NonNullable<typeof p> => !!p)
    .filter(packs.isPackInstalled)
    .map((p) => p.id);
  if (had.length) return { skipped: 'a real pack is installed' };
  const make = (name: string, sql: string[]) => {
    const db = open({ name, location: modelsDir() });
    for (const q of sql) db.executeSync(q);
    db.close();
  };
  make(wiki.db, [
    'CREATE TABLE article (id INTEGER PRIMARY KEY, title TEXT NOT NULL, text TEXT NOT NULL, views INTEGER NOT NULL DEFAULT 0)',
    "CREATE VIRTUAL TABLE find USING fts5 (title, text, content = 'article', content_rowid = 'id', tokenize = 'porter unicode61 remove_diacritics 2', detail = column, columnsize = 0)",
    'CREATE TABLE about (key TEXT PRIMARY KEY, value TEXT NOT NULL)',
    "INSERT INTO article VALUES (1, 'Mercury (planet)', 'Mercury is the smallest planet of the Solar System.', 900000)",
    "INSERT INTO article VALUES (2, 'Mercury (element)', 'Mercury is a chemical element, a liquid metal.', 300000)",
    'INSERT INTO find (rowid, title, text) SELECT id, title, text FROM article',
  ]);
  make(dict.db, [
    'CREATE TABLE entry (id INTEGER PRIMARY KEY, word TEXT NOT NULL, lower TEXT NOT NULL, text TEXT NOT NULL)',
    'CREATE INDEX entry_lower ON entry (lower)',
    'CREATE TABLE about (key TEXT PRIMARY KEY, value TEXT NOT NULL)',
    "INSERT INTO entry VALUES (1, 'serendipity', 'serendipity', 'noun: (1) finding something good by chance')",
  ]);
  // The other packs, from made-up databases of the same tables (only those that are published).
  const article = (db: string, tok: string, about: string, rows: string[]) =>
    make(db, [
      'CREATE TABLE article (id INTEGER PRIMARY KEY, title TEXT NOT NULL, text TEXT NOT NULL, views INTEGER NOT NULL DEFAULT 0)',
      `CREATE VIRTUAL TABLE find USING fts5 (title, text, content = 'article', content_rowid = 'id', tokenize = '${tok}')`,
      'CREATE TABLE about (key TEXT PRIMARY KEY, value TEXT NOT NULL)',
      about,
      ...rows,
      'INSERT INTO find (rowid, title, text) SELECT id, title, text FROM article',
    ]);
  if (voyage)
    article(
      voyage.db,
      'porter unicode61',
      "INSERT INTO about VALUES ('base_url', 'https://en.wikivoyage.org/wiki/')",
      [
        "INSERT INTO article VALUES (1, 'Lisbon', 'Lisbon is the capital of Portugal. Eat custard tarts in Belem.', 5000)",
      ],
    );
  if (ja)
    // Japanese is indexed by character (scripts/build-wikipedia-pack.py --cjk).
    article(ja.db, 'unicode61', "INSERT INTO about VALUES ('cjk', '1')", [
      "INSERT INTO article VALUES (1, '東 京 都', '東 京 都 は 日 本 の 首 都 で あ る', 900)",
    ]);
  if (places)
    make(places.db, [
      "CREATE TABLE place (id INTEGER PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL, lat REAL NOT NULL, lon REAL NOT NULL, addr TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', web TEXT NOT NULL DEFAULT '', conf REAL NOT NULL DEFAULT 0)",
      "CREATE VIRTUAL TABLE find USING fts5 (name, kinds, content = 'place', content_rowid = 'id', tokenize = 'unicode61 remove_diacritics 2')",
      'CREATE TABLE about (key TEXT PRIMARY KEY, value TEXT NOT NULL)',
      "INSERT INTO place VALUES (1, 'Corner Pharmacy', 'pharmacy', 51.753, -1.26, '2 High St, Oxford', '+44 1865 000001', '', 0.9)",
      "INSERT INTO place VALUES (2, 'Far Pharmacy', 'pharmacy', 51.9, -1.1, '', '', '', 0.9)",
      'INSERT INTO find (rowid, name, kinds) SELECT id, name, kind FROM place',
    ]);
  try {
    const installed = packs.anyPackInstalled();
    const dictionary = packs.dictionaryInstalled();
    const planet = await packs.searchPacks('mercury planet smallest');
    const word = await packs.searchPacks('what does serendipity mean', 'serendipity');
    const none = await packs.searchPacks('zzzz qqqq');
    const trip = voyage ? await packs.searchPacks('lisbon tarts') : null;
    const tokyo = ja ? await packs.searchPacks('東京') : null;
    const near = places ? packs.placesAnswer('pharmacy', { lat: 51.752, lon: -1.2577 }) : null;
    return {
      trip: trip?.map((x) => `${x.name}: ${x.title}`) ?? null,
      tokyo: tokyo?.map((x) => x.title) ?? null,
      placesInstalled: places ? packs.placesInstalled() : null,
      near: near ? near.split('\n').slice(0, 3) : null,
      installed,
      dictionary,
      planet: planet.map((x) => x.title),
      planetUrl: planet[0]?.url ?? null,
      word: word.map((x) => x.name),
      none: none.length,
    };
  } finally {
    packs.deletePack('wikipedia');
    packs.deletePack('dictionary');
    for (const p of [voyage, ja, places]) if (p) packs.deletePack(p.id);
  }
}

export async function runFlowsBench(log: Log, photo: string | null, only?: string): Promise<void> {
  const want = (step: string) => !only || only.split(',').includes(step);
  if (only?.split(',').includes('heard')) {
    try {
      line(log, 'heard', { ok: true, ...(await addHeardLine()) });
    } catch (e) {
      line(log, 'heard', { ok: false, details: errorLabel(e) });
    }
  }
  if (only?.split(',').includes('packs')) {
    try {
      line(log, 'packs', { ok: true, ...(await packsStep()) });
    } catch (e) {
      line(log, 'packs', { ok: false, details: errorLabel(e) });
    }
  }
  for (const [name, fn] of [
    ['sandbox', sandboxStep],
    ['knowledge', knowledgeStep],
    ['kept', keptStep],
  ] as const) {
    if (!only?.split(',').includes(name)) continue;
    try {
      line(log, name, { ok: true, ...(await fn()) });
    } catch (e) {
      line(log, name, { ok: false, details: errorLabel(e) });
    }
  }
  if (only?.split(',').some((x) => x === 'roundtrip' || x === 'prints')) {
    const { fingerprints, makeEverything } = await import('./roundtrip-bench');
    try {
      if (only.includes('roundtrip')) await makeEverything();
      await fingerprints((table, print) => line(log, 'print', { table, ...print }));
      line(log, 'prints', { ok: true });
    } catch (e) {
      line(log, 'prints', { ok: false, details: errorLabel(e) });
    }
  }
  // "Delete everything" as Settings runs it (scripts/ios-sim.sh wipe looks at what is left after).
  if (only?.split(',').includes('wipe')) {
    const db = await getDb();
    await db.execute("INSERT INTO moments (kind, at, text) VALUES ('note', ?, 'a made-up note')", [
      Date.now(),
    ]);
    const n = (await db.execute('SELECT count(*) AS n FROM moments')).rows[0]?.n;
    line(log, 'wipe', { ok: true, moments: n });
    await deleteAllData();
    return;
  }
  if (want('db')) {
    try {
      const db = await getDb();
      const r = await db.execute('SELECT count(*) AS n FROM moments');
      line(log, 'db', { ok: true, moments: r.rows[0]?.n ?? 0 });
    } catch (e) {
      line(log, 'db', { ok: false, details: errorLabel(e) });
    }
  }
  if (!want('picture') && !want('photo') && !want('models')) return;

  const { soc } = SidekickNative.getDeviceInfo();
  for (const f of allRequiredFiles(soc).filter((x) => !isDownloaded(x))) {
    const t0 = Date.now();
    try {
      await downloadFile(f, () => {});
      line(log, 'download', { ok: true, file: f.name, ms: Date.now() - t0 });
    } catch (e) {
      line(log, 'download', { ok: false, file: f.name, details: errorLabel(e) });
    }
  }

  for (const [step, q, p] of [
    ['picture', 'Make a picture of a lighthouse at sunset', null],
    ['photo', 'What is this?', photo],
  ] as const) {
    if (!want(step)) continue;
    if (step === 'photo' && !p) {
      line(log, step, { ok: false, details: 'no test photo' });
      continue;
    }
    try {
      line(log, step, { ok: true, ...(await timedAnswer(q, p)) });
    } catch (e) {
      line(log, step, { ok: false, details: errorLabel(e) });
    }
  }

  if (want('models')) {
    try {
      const r = await modelsAtOnce();
      line(log, 'models', { ok: r.failed.length === 0, ...r });
    } catch (e) {
      line(log, 'models', { ok: false, details: errorLabel(e) });
    }
  }
}
