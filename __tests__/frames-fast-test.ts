import { nearestSeen, nearestSeenFast } from '@/memory/frames';

const mockExecute = jest.fn();
jest.mock('@/memory/db', () => ({
  EMBED_DIMS: 256,
  getDb: async () => ({ execute: (...a: unknown[]) => mockExecute(...a) }),
  vecParam: (v: number[]) => Float32Array.from(v),
  vecTableSql: () => '',
}));
jest.mock('../modules/sidekick-native', () => ({}));

beforeEach(() => mockExecute.mockReset());

describe('the fast frame vectors are searched in the table’s own form', () => {
  it('an int8 table is asked with int8 numbers, and the frames come back with their times', async () => {
    mockExecute.mockImplementation(async (sql: string) => {
      if (sql.includes('FROM meta')) return { rows: [{ value: 'int8:512' }] };
      if (sql.includes('frames_vec2')) return { rows: [{ id: 7, distance: 0.25 }] };
      return {
        rows: [{ id: 7, at: 1000, photo_path: null, text: 'Read: "Bruton St"', place: 'Mayfair' }],
      };
    });
    const hits = await nearestSeenFast([3.6, -127.4, 200, 0], 50, null);
    const q = mockExecute.mock.calls.find((c) => String(c[0]).includes('frames_vec2'))!;
    expect(String(q[0])).toContain('MATCH vec_int8(?)');
    expect(q[1][0]).toBeInstanceOf(Int8Array);
    expect(Array.from(q[1][0] as Int8Array)).toEqual([4, -127, 127, 0]);
    expect(hits).toEqual([
      expect.objectContaining({ id: 7, at: 1000, sim: 0.75, place: 'Mayfair' }),
    ]);
  });

  it('a frame the camera measured as black is never a match (Pixel 5, 27 Dec)', async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { DatabaseSync } = require('node:sqlite') as typeof import('node:sqlite');
    const sql = new DatabaseSync(':memory:');
    sql.exec(`CREATE TABLE moments (id, at, photo_path, text, place, kind);
      CREATE TABLE frame_meta (moment_id, dark);
      INSERT INTO moments VALUES (1, 10, NULL, '', NULL, 'frame'), (2, 20, NULL, '', NULL, 'frame'), (3, 30, NULL, '', NULL, 'frame');
      INSERT INTO frame_meta VALUES (1, 0.97), (2, 0.3), (3, NULL);`);
    mockExecute.mockImplementation(async (q: string, p: number[] = []) => {
      if (q.includes('FROM meta')) return { rows: [{ value: 'int8:512' }] };
      if (q.includes('_vec')) return { rows: [1, 2, 3].map((id) => ({ id, distance: id / 10 })) };
      return { rows: sql.prepare(q).all(...p) };
    });
    expect((await nearestSeenFast([1, 2], 10)).map((h) => h.id)).toEqual([2, 3]);
    expect((await nearestSeen([1, 2], 10)).map((h) => h.id)).toEqual([2, 3]);
  });

  it('with no fast table there is nothing to search, and a failure is not an error', async () => {
    mockExecute.mockResolvedValue({ rows: [] });
    expect(await nearestSeenFast([1, 2], 10)).toEqual([]);
    mockExecute.mockRejectedValue(new Error('no such table'));
    expect(await nearestSeenFast([1, 2], 10)).toEqual([]);
  });
});

describe('the fast text model reads its merge list by URI', () => {
  // expo-file-system's File takes a URI; the app's model folder is a plain path, so a question
  // never got its fast vector (recall searched the big vectors alone: "fastq=none" in the log).
  test('a plain path becomes a file URI, a URI stays as it is', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { fileUri } = require('@/engine/fast-embed');
    expect(fileUri('/sdcard/Android/data/app/files/models/clip-bpe-merges.txt')).toBe(
      'file:///sdcard/Android/data/app/files/models/clip-bpe-merges.txt',
    );
    expect(fileUri('file:///data/x.txt')).toBe('file:///data/x.txt');
  });
});

describe('the fast vector SQL', () => {
  it('wraps the parameter in vec_int8 for an int8 table only', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { vec2Sql } = require('@/memory/timeline');
    expect(vec2Sql('int8:512')).toBe('vec_int8(?)');
    expect(vec2Sql('float:512')).toBe('?');
    expect(vec2Sql(null)).toBe('?');
  });
});
