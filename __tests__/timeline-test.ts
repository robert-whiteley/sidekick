/**
 * The timeline (frames, link-video text, scenes) on a real SQLite database (Node's own, in
 * memory), made from the app's own schema: the contract tables, the bundle of a time window,
 * and that forgetting leaves nothing behind (rows, fast vectors, thumbnails, scenes, videos).
 */
import {
  afterMomentsDeleted,
  bundleWindow,
  countVideo,
  commonPlace,
  ensureFramesVec2,
  framesVec2Shape,
  insertFrames,
  insertVideoSegments,
  insertVideoSource,
  listVideoSources,
  liveFramesBetween,
  scenesBetween,
  spread,
  updateVideoSource,
  videoPassages,
  videoSourceByUrl,
} from '@/memory/timeline';
import {
  applySmallPictureRetention,
  pruneMissingThumbs,
  thumbsToDelete,
  type ThumbRow,
} from '@/memory/retention';
import { consolidateScenes, groupScenes, type SceneFrame } from '@/memory/scenes';
import { forgetVideo, deleteRange, deleteEverything } from '@/memory/store';
import { MIGRATIONS, SCHEMA } from '@/memory/db';

type Sqlite = {
  DatabaseSync: new (path: string) => {
    exec(sql: string): void;
    prepare(sql: string): {
      all(...p: unknown[]): Record<string, unknown>[];
      run(...p: unknown[]): { changes: number | bigint; lastInsertRowid: number | bigint };
    };
  };
};
const { DatabaseSync } = (
  process as unknown as { getBuiltinModule(id: string): Sqlite }
).getBuiltinModule('node:sqlite');
const mockSqlite = new DatabaseSync(':memory:');
const mockDeleted: string[] = [];
const mockExists = new Set<string>();

jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: {
    deleteFile: (p: string) => {
      mockDeleted.push(p);
      mockExists.delete(p);
      return true;
    },
    fileExists: (p: string) => mockExists.has(p),
    journalDrain: jest.fn(),
  },
}));
jest.mock('@/engine/photo-ocr', () => ({ ocrReady: () => false, readPhotoText: jest.fn() }));
jest.mock('@/engine/downloads', () => ({ isDownloaded: () => false, modelPath: () => '' }));
jest.mock('@/engine/settings', () => ({ getSettings: () => ({}) }));
jest.mock('@/engine/places', () => ({ here: () => null, placeName: () => null }));
jest.mock('@/engine/location-track', () => ({ noteFix: async () => false }));
jest.mock('@/engine/live-transcript', () => ({ liveTranscript: { clear: jest.fn() } }));
jest.mock('@/memory/places-store', () => ({ momentIdsAtNamedPlace: async () => null }));
jest.mock('@/memory/activity', () => ({ deleteActivity: async () => {} }));
jest.mock('@/memory/reclaim', () => ({
  reclaimSpace: async () => ({}),
  scheduleReclaim: jest.fn(),
}));
jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));
jest.mock('@/memory/db', () => {
  const actual = jest.requireActual('@/memory/db');
  const run = (sql: string, params: unknown[] = []) => {
    // vec0 tables are the sqlite-vec extension's: plain tables of the same name stand in.
    const plain = /CREATE VIRTUAL TABLE IF NOT EXISTS (\w+) USING vec0/i.exec(sql);
    const text = plain
      ? `CREATE TABLE IF NOT EXISTS ${plain[1]} (id INTEGER PRIMARY KEY, embedding BLOB)`
      : sql;
    const st = mockSqlite.prepare(text);
    if (/^\s*(SELECT|PRAGMA)/i.test(text)) return { rows: st.all(...params) };
    const r = st.run(...params);
    return { rows: [], rowsAffected: Number(r.changes), insertId: Number(r.lastInsertRowid) };
  };
  const db = {
    execute: async (sql: string, params?: unknown[]) => run(sql, params),
    transaction: async (fn: (tx: unknown) => Promise<void>) => {
      mockSqlite.exec('BEGIN');
      try {
        await fn(db);
        mockSqlite.exec('COMMIT');
      } catch (e) {
        mockSqlite.exec('ROLLBACK');
        throw e;
      }
    },
  };
  return { ...actual, getDb: async () => db };
});

const rows = (sql: string, ...p: unknown[]) => mockSqlite.prepare(sql).all(...p);
const count = (table: string) => Number(rows(`SELECT COUNT(*) AS n FROM ${table}`)[0].n);

const T0 = new Date(2026, 11, 5, 14, 0).getTime();
const MIN = 60_000;

function frame(at: number, over: Record<string, unknown> = {}) {
  return {
    at,
    path: `/k/${at}.jpg`,
    thumb: `/t/${at}.jpg`,
    src: 'phone' as const,
    ...over,
  };
}

beforeAll(() => {
  for (const sql of SCHEMA) {
    const vec = /CREATE VIRTUAL TABLE IF NOT EXISTS (\w+) USING vec0/i.exec(sql);
    mockSqlite.exec(
      vec ? `CREATE TABLE IF NOT EXISTS ${vec[1]} (id INTEGER PRIMARY KEY, embedding BLOB)` : sql,
    );
  }
  const have = (t: string) =>
    mockSqlite
      .prepare(`PRAGMA table_info(${t})`)
      .all()
      .map((r) => r.name);
  for (const m of MIGRATIONS) if (!have(m.table).includes(m.column)) mockSqlite.exec(m.ddl);
});

beforeEach(async () => {
  mockSqlite.exec('DELETE FROM moments');
  mockSqlite.exec('DELETE FROM scenes');
  mockSqlite.exec('DELETE FROM video_sources');
  mockSqlite.exec('DELETE FROM photos_vec');
  mockSqlite.exec('DELETE FROM speakers');
  mockSqlite.exec('DROP TABLE IF EXISTS frames_vec2');
  mockSqlite.exec("DELETE FROM meta WHERE key = 'frames_vec2_shape'");
  mockDeleted.length = 0;
  mockExists.clear();
});

describe('the schema', () => {
  it('has the contract tables and the foreign keys the deletes rely on', () => {
    const names = rows("SELECT name FROM sqlite_master WHERE type = 'table'").map((r) => r.name);
    for (const t of ['frame_meta', 'scenes', 'video_sources', 'video_segments'])
      expect(names).toContain(t);
    const fk = (t: string) =>
      rows(`PRAGMA foreign_key_list(${t})`).map((r) => `${r.table}:${r.on_delete}`);
    expect(fk('frame_meta')).toEqual(
      expect.arrayContaining(['moments:CASCADE', 'scenes:SET NULL']),
    );
    expect(fk('video_segments')).toEqual(
      expect.arrayContaining(['moments:CASCADE', 'video_sources:CASCADE']),
    );
  });
});

describe('frames', () => {
  it('a frame is a moment, its details and its vectors', async () => {
    await ensureFramesVec2(4);
    const [id] = await insertFrames([
      frame(T0, {
        ocrText: 'OAKWOOD AVENUE',
        lens: 'back',
        sharp: 0.8,
        vector: [1, 2, 3],
        vec2: [0.1, 0.2, 0.3, 0.4],
        place: 'Leeds, GB',
      }),
    ]);
    const m = rows('SELECT * FROM moments WHERE id = ?', id)[0];
    expect(m).toMatchObject({
      kind: 'frame',
      at: T0,
      photo_path: `/k/${T0}.jpg`,
      place: 'Leeds, GB',
    });
    // The text read lands in the moment so the word index finds it, and counts as read.
    expect(String(m.text)).toContain('OAKWOOD AVENUE');
    expect(m.photo_ocr).toBe(2);
    expect(rows('SELECT * FROM frame_meta WHERE moment_id = ?', id)[0]).toMatchObject({
      src: 'phone',
      lens: 'back',
      thumb_path: `/t/${T0}.jpg`,
      ocr_text: 'OAKWOOD AVENUE',
    });
    expect(count('photos_vec')).toBe(1);
    expect(count('frames_vec2')).toBe(1);
    expect(rows("SELECT rowid FROM moments_fts WHERE moments_fts MATCH 'OAKWOOD'")).toHaveLength(1);
  });

  it('text not read yet stays pending; read with no text is final', async () => {
    const [a, b] = await insertFrames([frame(T0), frame(T0 + 1000, { ocrText: '' })]);
    expect(rows('SELECT photo_ocr FROM moments WHERE id = ?', a)[0].photo_ocr).toBe(0);
    expect(rows('SELECT photo_ocr FROM moments WHERE id = ?', b)[0].photo_ocr).toBe(1);
    expect(rows('SELECT ocr_text FROM frame_meta WHERE moment_id = ?', a)[0].ocr_text).toBeNull();
  });

  it('a fast vector before its table exists is left out; the frame is still stored', async () => {
    const [id] = await insertFrames([frame(T0, { vec2: [1, 2, 3, 4] })]);
    expect(id).toBeGreaterThan(0);
    expect(await framesVec2Shape()).toBeNull();
  });

  it('a failed batch stores nothing', async () => {
    await expect(
      insertFrames([frame(T0), { ...frame(T0 + 1), src: null as never }]),
    ).rejects.toThrow();
    expect(count('moments')).toBe(0);
    expect(count('frame_meta')).toBe(0);
  });
});

describe('the fast vector table', () => {
  it('is made once for the model in use; another size starts it empty', async () => {
    expect(await ensureFramesVec2(4)).toBe('created');
    expect(await ensureFramesVec2(4)).toBe('ready');
    await insertFrames([frame(T0, { vec2: [1, 2, 3, 4] })]);
    expect(count('frames_vec2')).toBe(1);
    expect(await ensureFramesVec2(8, 'int8')).toBe('reset');
    expect(await framesVec2Shape()).toBe('int8:8');
    expect(count('frames_vec2')).toBe(0);
  });
});

describe('link videos', () => {
  it('text chunks are moments with their place in the video', async () => {
    const src = await insertVideoSource({
      kind: 'youtube',
      url: 'https://youtu.be/abc',
      title: 'Bread',
    });
    await updateVideoSource(src, { captions: 'official', state: 'captions', durationMs: 600_000 });
    const ids = await insertVideoSegments([
      { sourceId: src, tStartMs: 0, tEndMs: 30_000, text: 'Mix the flour and water.' },
      { sourceId: src, tStartMs: 30_000, tEndMs: 60_000, text: 'Bake at 230 degrees.' },
    ]);
    expect(ids).toHaveLength(2);
    expect(rows('SELECT kind FROM moments WHERE id = ?', ids[0])[0].kind).toBe('video_text');
    expect(rows("SELECT rowid FROM moments_fts WHERE moments_fts MATCH 'degrees'")).toHaveLength(1);
    const p = await videoPassages(src, 25_000, 35_000);
    expect(p.map((x) => x.text)).toEqual(['Mix the flour and water.', 'Bake at 230 degrees.']);
    expect((await videoPassages(src, 40_000))[0].tStartMs).toBe(30_000);
    expect((await videoSourceByUrl('https://youtu.be/abc'))?.captions).toBe('official');
    expect((await listVideoSources())[0]).toMatchObject({
      title: 'Bread',
      state: 'captions',
      durationMs: 600_000,
    });
  });

  it('video frames are not "seen" by the live camera', async () => {
    const src = await insertVideoSource({ kind: 'file' });
    await insertFrames([
      frame(T0, { src: 'file', videoSource: src, videoMs: 12_000 }),
      frame(T0 + 1000),
    ]);
    const live = await liveFramesBetween(T0 - 1, T0 + MIN);
    expect(live).toHaveLength(1);
    expect(live[0].source).toBe('live');
  });

  it('counts what is kept of one video', async () => {
    const src = await insertVideoSource({ kind: 'file' });
    await insertVideoSegments([
      { sourceId: src, tStartMs: 0, tEndMs: 1, text: 'a' },
      { sourceId: src, tStartMs: 1, tEndMs: 2, text: 'b' },
    ]);
    await insertFrames([frame(T0, { src: 'file', videoSource: src, videoMs: 1 })]);
    expect(await countVideo(src)).toEqual({ text: 2, frames: 1 });
  });

  it('forgetting a video removes its text, frames, vectors, thumbnails and listing only', async () => {
    await ensureFramesVec2(2);
    const src = await insertVideoSource({ kind: 'youtube', url: 'u1', state: 'done' });
    const other = await insertVideoSource({ kind: 'youtube', url: 'u2', state: 'done' });
    mockExists.add(`/t/${T0}.jpg`);
    await insertVideoSegments([
      { sourceId: src, tStartMs: 0, tEndMs: 1, text: 'one' },
      { sourceId: other, tStartMs: 0, tEndMs: 1, text: 'two' },
    ]);
    await insertFrames([
      frame(T0, { src: 'link', videoSource: src, videoMs: 5000, vec2: [1, 2], vector: [1] }),
      frame(T0 + 1, { src: 'link', videoSource: other, videoMs: 5000, vec2: [1, 2] }),
      frame(T0 + 2, { vec2: [3, 4] }),
    ]);
    await forgetVideo(src);
    expect(rows('SELECT text FROM moments ORDER BY id').map((r) => r.text)).toEqual([
      'two',
      '',
      '',
    ]);
    expect(count('video_segments')).toBe(1);
    expect(count('frame_meta')).toBe(2);
    expect(count('frames_vec2')).toBe(2);
    expect(count('photos_vec')).toBe(0);
    expect((await listVideoSources()).map((v) => v.id)).toEqual([other]);
    expect(mockDeleted).toEqual(expect.arrayContaining([`/t/${T0}.jpg`, `/k/${T0}.jpg`]));
  });
});

describe('scenes', () => {
  it('finds the scenes that overlap a window', async () => {
    mockSqlite.exec(
      `INSERT INTO scenes (start_at, end_at, place, n_frames) VALUES (${T0}, ${T0 + 10 * MIN}, 'Kitchen', 3), (${T0 + 20 * MIN}, ${T0 + 30 * MIN}, 'Street', 2)`,
    );
    expect((await scenesBetween(T0 + 5 * MIN, T0 + 6 * MIN)).map((s) => s.place)).toEqual([
      'Kitchen',
    ]);
    expect((await scenesBetween(T0, T0 + 60 * MIN)).map((s) => s.place)).toEqual([
      'Kitchen',
      'Street',
    ]);
    expect(await scenesBetween(T0 + 11 * MIN, T0 + 19 * MIN)).toEqual([]);
  });

  it('a scene whose frames are all forgotten goes; one that lost some is recounted', async () => {
    const ids = await insertFrames([frame(T0), frame(T0 + MIN), frame(T0 + 30 * MIN)]);
    mockSqlite.exec(
      `INSERT INTO scenes (id, start_at, end_at, n_frames) VALUES (1, ${T0}, ${T0 + MIN}, 2), (2, ${T0 + 30 * MIN}, ${T0 + 30 * MIN}, 1)`,
    );
    mockSqlite.exec(`UPDATE frame_meta SET scene_id = 1 WHERE moment_id IN (${ids[0]}, ${ids[1]})`);
    mockSqlite.exec(`UPDATE frame_meta SET scene_id = 2 WHERE moment_id = ${ids[2]}`);
    await deleteRange(T0 + 20 * MIN, T0 + 40 * MIN);
    expect(rows('SELECT id FROM scenes').map((r) => r.id)).toEqual([1]);
    await deleteRange(T0 + 30_000, T0 + 2 * MIN);
    expect(rows('SELECT n_frames FROM scenes WHERE id = 1')[0].n_frames).toBe(1);
    await deleteRange(T0 - 1, T0 + 30_000);
    expect(count('scenes')).toBe(0);
    await afterMomentsDeleted();
  });
});

describe('the bundle of a window', () => {
  async function seed() {
    mockSqlite.exec(
      "INSERT INTO speakers (id, name, is_owner, centroid, label_no) VALUES (1, NULL, 1, '[]', NULL), (2, 'Sam', 0, '[]', 1), (3, NULL, 0, '[]', 2)",
    );
    const say = (at: number, who: number, text: string) =>
      mockSqlite
        .prepare("INSERT INTO moments (kind, at, text, speaker_id) VALUES ('speech', ?, ?, ?)")
        .run(at, text, who);
    say(T0 + MIN, 1, 'buy oat milk');
    say(T0 + 2 * MIN, 2, 'I will text you');
    say(T0 + 3 * MIN, 3, 'hello');
    say(T0 + 30 * MIN, 1, 'later outside the window');
    await insertFrames(
      [0, 1, 2, 3, 4, 5, 6, 7].map((i) =>
        frame(T0 + i * 20_000, { place: i < 6 ? 'Kitchen' : 'Hall' }),
      ),
    );
    await insertFrames([frame(T0 + 10_000, { src: 'link', videoSource: 99, videoMs: 1 })]);
  }

  it('gives the frames, the speech and the place of the window and nothing outside it', async () => {
    await seed();
    const b = await bundleWindow(T0, T0 + 5 * MIN, { maxFrames: 3 });
    expect(b.frames).toHaveLength(3);
    expect(b.frames.every((f) => f.source === 'live')).toBe(true);
    expect(b.frames[0].at).toBe(T0);
    expect(b.frames[2].at).toBe(T0 + 7 * 20_000);
    expect(b.lines).toEqual([
      { at: T0 + MIN, speaker: 'you', text: 'buy oat milk' },
      { at: T0 + 2 * MIN, speaker: 'Sam', text: 'I will text you' },
      { at: T0 + 3 * MIN, speaker: 'Person 2', text: 'hello' },
    ]);
    expect(b.place).toBe('Kitchen');
    expect(b.hasVideo).toBe(false);
    expect(b.clip).toBeUndefined();
  });

  it('says whether video is kept for the window, and the clip bounds', async () => {
    await seed();
    const b = await bundleWindow(T0, T0 + MIN, { hasVideo: (f, t) => t - f === MIN });
    expect(b.hasVideo).toBe(true);
    expect(b.clip).toEqual({ from: T0, to: T0 + MIN });
    const broken = await bundleWindow(T0, T0 + MIN, {
      hasVideo: () => {
        throw new Error('no camera');
      },
    });
    expect(broken.hasVideo).toBe(false);
  });

  it('an empty window is empty, not an error', async () => {
    const b = await bundleWindow(T0, T0 + MIN);
    expect(b).toMatchObject({ frames: [], lines: [], place: null, hasVideo: false });
  });

  it('a frame whose picture is gone still comes back, with its thumbnail if that is left', async () => {
    mockExists.add(`/t/${T0}.jpg`);
    await insertFrames([frame(T0)]);
    const [f] = (await bundleWindow(T0, T0 + MIN)).frames;
    expect(f.path).toBeNull();
    expect(f.thumb).toBe(`/t/${T0}.jpg`);
  });
});

describe('small helpers', () => {
  it('spread picks evenly, keeping the first and last', () => {
    expect(spread([1, 2, 3, 4, 5, 6, 7, 8, 9], 3)).toEqual([1, 5, 9]);
    expect(spread([1, 2], 3)).toEqual([1, 2]);
    expect(spread([1, 2, 3], 1)).toEqual([2]);
    expect(spread([1, 2, 3], 0)).toEqual([]);
  });
  it('commonPlace is the most named place', () => {
    expect(commonPlace(['A', null, 'B', 'B'])).toBe('B');
    expect(commonPlace([null])).toBeNull();
  });
});

describe('forgetting', () => {
  it('a time span takes frames, vectors and thumbnails, and leaves the rest', async () => {
    await ensureFramesVec2(2);
    mockExists.add(`/t/${T0}.jpg`);
    await insertFrames([
      frame(T0, { vec2: [1, 2], vector: [1] }),
      frame(T0 + 30 * MIN, { vec2: [1, 2], vector: [1] }),
    ]);
    await deleteRange(T0 - 1, T0 + 10 * MIN);
    expect(count('moments')).toBe(1);
    expect(count('frame_meta')).toBe(1);
    expect(count('frames_vec2')).toBe(1);
    expect(count('photos_vec')).toBe(1);
    expect(mockDeleted).toContain(`/t/${T0}.jpg`);
    expect(await liveFramesBetween(T0, T0 + 10 * MIN)).toEqual([]);
  });

  it('delete everything clears scenes, videos and fast vectors too', async () => {
    await ensureFramesVec2(2);
    await insertFrames([frame(T0, { vec2: [1, 2] })]);
    mockSqlite.exec("INSERT INTO video_sources (kind, ingested_at) VALUES ('file', 1)");
    mockSqlite.exec(`INSERT INTO scenes (start_at, end_at) VALUES (${T0}, ${T0})`);
    await deleteEverything();
    for (const t of ['moments', 'frame_meta', 'scenes', 'video_sources', 'frames_vec2'])
      expect(count(t)).toBe(0);
  });
});

describe('small pictures', () => {
  const DAYMS = 86_400_000;
  const now = T0;
  const row = (
    secAgoDays: number,
    extraMs = 0,
    over: Partial<ThumbRow> = {},
    id = 0,
  ): ThumbRow => ({
    id,
    at: now - secAgoDays * DAYMS + extraMs,
    hasText: false,
    isKey: false,
    ...over,
  });

  it('thins to one in 30 s once the keyframe is gone, keeping text and scene keys', () => {
    const rows = Array.from({ length: 10 }, (_, i) => row(40, i * 10_000, {}, i + 1));
    rows[4].hasText = true;
    rows[6].isKey = true;
    // 0 kept; 10 s, 20 s dropped; 30 s kept; 40 s (text) kept; 50 s dropped; 60 s (key) kept;
    // 70 s, 80 s dropped; 90 s kept.
    expect(thumbsToDelete(rows, now, 30, 36500)).toEqual([2, 3, 6, 8, 9]);
  });

  it('leaves the ones whose keyframe is still kept, and everything when stills are forever', () => {
    const rows = [row(5, 0, {}, 1), row(5, 1000, {}, 2)];
    expect(thumbsToDelete(rows, now, 30, 36500)).toEqual([]);
    expect(thumbsToDelete([row(400, 0, {}, 1), row(400, 1000, {}, 2)], now, 36500, 36500)).toEqual(
      [],
    );
  });

  it('deletes them all after the small-picture period, text or not', () => {
    const rows = [row(100, 0, { hasText: true }, 1), row(10, 0, { isKey: true }, 2)];
    expect(thumbsToDelete(rows, now, 30, 90)).toEqual([1]);
  });

  it('running it again on what is left deletes nothing more', () => {
    const rows = Array.from({ length: 40 }, (_, i) => row(60, i * 7_000, {}, i + 1));
    const gone = new Set(thumbsToDelete(rows, now, 30, 36500));
    expect(gone.size).toBeGreaterThan(0);
    expect(
      thumbsToDelete(
        rows.filter((r) => !gone.has(r.id)),
        now,
        30,
        36500,
      ),
    ).toEqual([]);
  });

  it('goes on across pages through the carried time', () => {
    const a = [row(60, 0, {}, 1), row(60, 10_000, {}, 2)];
    const b = [row(60, 20_000, {}, 3), row(60, 30_000, {}, 4)];
    const carry = { lastKept: -Infinity };
    const dropped = [
      ...thumbsToDelete(a, now, 30, 36500, 30_000, carry),
      ...thumbsToDelete(b, now, 30, 36500, 30_000, carry),
    ];
    expect(dropped).toEqual(thumbsToDelete([...a, ...b], now, 30, 36500));
  });

  it('on the database: files go, words and vectors stay', async () => {
    const at = (days: number, ms = 0) => now - days * DAYMS + ms;
    const ids = await insertFrames([
      frame(at(60, 0), { ocrText: 'EXIT' }),
      frame(at(60, 10_000)),
      frame(at(60, 40_000)),
      frame(at(5)),
    ]);
    for (const i of ids)
      mockExists.add(`/t/${rows('SELECT at FROM moments WHERE id = ?', i)[0].at}.jpg`);
    expect(await applySmallPictureRetention(30, 36500, now)).toBe(1);
    const left = rows('SELECT moment_id, thumb_path FROM frame_meta ORDER BY moment_id');
    expect(left.map((r) => r.thumb_path === null)).toEqual([false, true, false, false]);
    expect(mockDeleted).toEqual([`/t/${at(60, 10_000)}.jpg`]);
    expect(count('moments')).toBe(4);
    expect(await applySmallPictureRetention(30, 36500, now)).toBe(0);
    // The small-picture period then takes the rest of the old ones.
    expect(await applySmallPictureRetention(30, 30, now)).toBe(2);
    expect(rows('SELECT thumb_path FROM frame_meta WHERE thumb_path IS NOT NULL')).toHaveLength(1);
  });

  it('nothing to do when both are forever', async () => {
    await insertFrames([frame(now - 400 * DAYMS)]);
    expect(await applySmallPictureRetention(36500, 0, now)).toBe(0);
  });

  it('a thumbnail whose file is gone stops being pointed at', async () => {
    await insertFrames([frame(T0), frame(T0 + 1000)]);
    mockExists.add(`/t/${T0 + 1000}.jpg`);
    expect(await pruneMissingThumbs()).toBe(1);
    expect(
      rows('SELECT thumb_path FROM frame_meta ORDER BY moment_id').map((r) => r.thumb_path),
    ).toEqual([null, `/t/${T0 + 1000}.jpg`]);
    expect(await pruneMissingThumbs()).toBe(0);
  });
});

describe('scenes made from frames', () => {
  const sf = (id: number, at: number, over: Partial<SceneFrame> = {}): SceneFrame => ({
    id,
    at,
    place: null,
    lat: null,
    lon: null,
    sharp: null,
    hasText: false,
    simToPrev: null,
    ...over,
  });

  it('three places and two gaps make the expected spans', () => {
    const frames: SceneFrame[] = [];
    let id = 1;
    // Kitchen 14:00-14:04, Street 14:05-14:09 (place changes, no gap), then a 20 minute gap and
    // Street again 14:30-14:33, then a gap and Office 15:10-15:12.
    const run = (from: number, to: number, place: string) => {
      for (let t = from; t <= to; t += 1) frames.push(sf(id++, T0 + t * MIN, { place }));
    };
    run(0, 4, 'Kitchen');
    run(5, 9, 'Street');
    run(30, 33, 'Street');
    run(70, 72, 'Office');
    const g = groupScenes(frames);
    expect(g.map((x) => [x.place, (x.startAt - T0) / MIN, (x.endAt - T0) / MIN])).toEqual([
      ['Kitchen', 0, 4],
      ['Street', 5, 9],
      ['Street', 30, 33],
      ['Office', 70, 72],
    ]);
  });

  it('a frame with no place name stays in the scene it is in', () => {
    const g = groupScenes([
      sf(1, T0, { place: 'Kitchen' }),
      sf(2, T0 + MIN),
      sf(3, T0 + 2 * MIN, { place: 'Kitchen' }),
    ]);
    expect(g).toHaveLength(1);
    expect(g[0].place).toBe('Kitchen');
  });

  it('a very different picture ends a scene, but not one that is still short', () => {
    const at = (i: number) => T0 + i * 10_000;
    const early = groupScenes([sf(1, at(0)), sf(2, at(1), { simToPrev: 0.1 }), sf(3, at(2))]);
    expect(early).toHaveLength(1);
    const later = groupScenes([
      sf(1, at(0)),
      sf(2, at(1), { simToPrev: 0.9 }),
      sf(3, at(2), { simToPrev: 0.9 }),
      sf(4, at(3), { simToPrev: 0.1 }),
      sf(5, at(4), { simToPrev: 0.9 }),
    ]);
    expect(later.map((x) => x.frames.map((f) => f.id))).toEqual([
      [1, 2, 3],
      [4, 5],
    ]);
  });

  it('the key frame is the sharpest one with text, else the sharpest', () => {
    const g = groupScenes([
      sf(1, T0, { sharp: 0.9 }),
      sf(2, T0 + 1000, { sharp: 0.4, hasText: true }),
      sf(3, T0 + 2000, { sharp: 0.7, hasText: true }),
    ]);
    expect(g[0].keyId).toBe(3);
    expect(groupScenes([sf(1, T0, { sharp: 0.2 }), sf(2, T0 + 1, { sharp: 0.8 })])[0].keyId).toBe(
      2,
    );
  });

  it('on the database: scenes that are over are made once, one that is going on waits', async () => {
    const now = T0 + 2 * 3_600_000;
    const ids = await insertFrames([
      frame(T0, { place: 'Kitchen', vector: [1, 0, 0] }),
      frame(T0 + MIN, { place: 'Kitchen', vector: [1, 0, 0], ocrText: 'MENU' }),
      frame(T0 + 2 * MIN, { place: 'Kitchen', vector: [1, 0, 0] }),
      frame(T0 + 60 * MIN, { place: 'Street' }),
      frame(T0 + 61 * MIN, { place: 'Street' }),
      // Still going on: less than the settle time ago.
      frame(now - MIN),
    ]);
    expect(await consolidateScenes(now)).toBe(2);
    const s = rows('SELECT * FROM scenes ORDER BY start_at');
    expect(s.map((x) => [x.place, x.n_frames])).toEqual([
      ['Kitchen', 3],
      ['Street', 2],
    ]);
    // The frame with text is the Kitchen's key frame.
    expect(s[0].key_moment_id).toBe(ids[1]);
    expect(
      rows('SELECT scene_id FROM frame_meta WHERE moment_id = ?', ids[5])[0].scene_id,
    ).toBeNull();
    expect(await consolidateScenes(now)).toBe(0);
    // The ongoing one is made once it is over.
    expect(await consolidateScenes(now + 10 * MIN)).toBe(1);
    expect(count('scenes')).toBe(3);
  });

  it('a caption of the key frame is written when a captioner is given', async () => {
    const now = T0 + 3_600_000;
    await insertFrames([frame(T0, { place: 'Kitchen' }), frame(T0 + MIN, { place: 'Kitchen' })]);
    const seen: string[] = [];
    await consolidateScenes(now, {
      caption: async (p) => {
        seen.push(p);
        return 'Scene: a kitchen.';
      },
    });
    expect(seen).toHaveLength(1);
    expect(rows('SELECT caption FROM scenes')[0].caption).toBe('Scene: a kitchen.');
    // A failing captioner leaves the scene without one.
    mockSqlite.exec('DELETE FROM scenes');
    mockSqlite.exec('UPDATE frame_meta SET scene_id = NULL');
    await consolidateScenes(now, {
      caption: async () => {
        throw new Error('model busy');
      },
    });
    expect(rows('SELECT caption FROM scenes')[0].caption).toBeNull();
  });

  it('scene change by picture uses the vectors stored with the frames', async () => {
    const now = T0 + 3_600_000;
    await insertFrames([
      frame(T0, { vector: [1, 0] }),
      frame(T0 + 10_000, { vector: [1, 0.05] }),
      frame(T0 + 20_000, { vector: [1, 0] }),
      frame(T0 + 30_000, { vector: [0, 1] }),
      frame(T0 + 40_000, { vector: [0, 1] }),
    ]);
    expect(await consolidateScenes(now)).toBe(2);
    expect(rows('SELECT n_frames FROM scenes ORDER BY start_at').map((r) => r.n_frames)).toEqual([
      3, 2,
    ]);
  });
});
