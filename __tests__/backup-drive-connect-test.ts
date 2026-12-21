/**
 * The two backup failures seen on the Pixel 5 (7 Dec): "format check FAILED" with no word on which
 * check, and the Drive switch snapping back with nothing shown. Each check names itself, and a
 * Google refusal is logged and shown in plain words.
 */
import { REFERENCE_MANIFEST, judge } from '@/backup/self-check';
import { connectGoogleResult, googleProblem } from '@/integrations/google';
import { setSwitch } from '@/integrations/prefs';

import * as fs from 'fs';
import * as path from 'path';
import { Platform } from 'react-native';

const mockNative: Record<string, unknown> = {};
jest.mock('expo-file-system', () => ({}));
jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: {} }));
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { extra: { google: { androidClientId: 'abc' } } } },
}));
jest.mock('@/integrations/native', () => ({ integrationsNative: () => mockNative.native }));
jest.mock('@/integrations/prefs', () => ({ setSwitch: jest.fn() }));

let lines: string[] = [];
beforeEach(() => {
  // Drive here goes through Android's Authorization API (the native module mocked above).
  jest.replaceProperty(Platform, 'OS', 'android');
  lines = [];
  jest.spyOn(console, 'log').mockImplementation((l: string) => void lines.push(l));
  mockNative.native = { googleAuthorize: async () => 'token' };
  (setSwitch as jest.Mock).mockClear();
});
afterEach(() => jest.restoreAllMocks());

describe('the format check names the check that fails', () => {
  const wrongOk = { ok: false, code: 'wrong-passphrase' } as const;
  const rightOk = { ok: true, files: 2 } as const;

  test('all four pass', () => {
    expect(judge(wrongOk, rightOk, REFERENCE_MANIFEST)).toBe(true);
    expect(lines.filter((l) => l.includes('FAILED'))).toEqual([]);
    expect(lines).toHaveLength(4);
  });

  test('a phone whose read throws a non-backup error (code io) fails the first two, with the kind', () => {
    const io = { ok: false, code: 'io', detail: 'NoSuchMethodError: readNBytes' } as const;
    expect(judge(io, io, null)).toBe(false);
    expect(lines[0]).toBe(
      '[backup] check wrong passphrase refused: FAILED code io, NoSuchMethodError: readNBytes',
    );
    expect(lines[1]).toContain('check right passphrase opens: FAILED code io');
  });

  test('each check alone fails the whole', () => {
    expect(judge({ ok: true, files: 2 }, rightOk, REFERENCE_MANIFEST)).toBe(false);
    expect(lines[0]).toContain('wrong passphrase refused: FAILED');
    expect(judge(wrongOk, { ok: false, code: 'damaged' }, REFERENCE_MANIFEST)).toBe(false);
    expect(judge(wrongOk, { ok: true, files: 3 }, REFERENCE_MANIFEST)).toBe(false);
    expect(lines.some((l) => l.includes('file count is 2: FAILED 3'))).toBe(true);
    expect(judge(wrongOk, rightOk, '{"check":"other"}')).toBe(false);
    expect(lines.some((l) => l.includes('manifest text matches: FAILED'))).toBe(true);
  });
});

describe('Google connect', () => {
  const refusal = (msg: string) => {
    mockNative.native = {
      googleAuthorize: async () => {
        throw Object.assign(new Error(msg), { code: 'E_GOOGLE_AUTH' });
      },
    };
  };

  test('success turns the switch on', async () => {
    expect(await connectGoogleResult('drive')).toEqual({ ok: true });
    expect(setSwitch).toHaveBeenCalledWith('driveBackup', 'backup', true);
  });

  test('DEVELOPER_ERROR (10) is logged and explained; the switch stays off', async () => {
    refusal('status 10: 10: ');
    const r = await connectGoogleResult('drive');
    expect(r.ok).toBe(false);
    expect(!r.ok && r.why).toMatch(/does not recognise this build/);
    expect(setSwitch).not.toHaveBeenCalled();
    expect(lines.join('\n')).toContain(
      '[google] drive sign-in failed: Error E_GOOGLE_AUTH: status 10',
    );
  });

  test('other refusals', () => {
    expect(googleProblem(new Error('status 12501: cancelled'))).toMatch(/cancelled/);
    expect(googleProblem(new Error('status 7: network'))).toMatch(/internet/);
    expect(googleProblem(new Error('status 99: odd'))).toMatch(/stays off/);
    expect(googleProblem(new Error('boom'))).toMatch(/failed/);
    mockNative.native = undefined;
    expect(googleProblem(new Error('x'))).toMatch(/not available/);
  });
});

describe('files are written before they are read', () => {
  // expo-file-system File.write returns a Promise; reading a file before it resolved gave the
  // format check "not-a-backup" (Pixel 5 and emulator). Every write in src/ is awaited or sync.
  const walk = (dir: string): string[] =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
      const p = path.join(dir, e.name);
      return e.isDirectory() ? walk(p) : /\.tsx?$/.test(e.name) ? [p] : [];
    });

  test('no `x.write(` in src/ without await or return (use writeSync)', () => {
    const bad: string[] = [];
    for (const f of walk(path.join(__dirname, '..', 'src'))) {
      fs.readFileSync(f, 'utf8')
        .split('\n')
        .forEach((line, i) => {
          if (/\b\w+\.write\(/.test(line) && !/\b(await|return)\b[^;]*\.write\(/.test(line))
            bad.push(`${path.relative(path.join(__dirname, '..'), f)}:${i + 1}  ${line.trim()}`);
        });
    }
    expect(bad).toEqual([]);
  });
});
