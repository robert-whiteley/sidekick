/**
 * The encrypted backup file's bytes. The reference file here is the one the Kotlin unit test
 * (BackupFileTest.kt) reads and writes byte for byte, and the one each phone opens before it
 * makes a backup (src/backup/self-check.ts): Android, iPhone and this reference agree or fail.
 */
import * as fs from 'fs';
import * as path from 'path';

import { REFERENCE_BACKUP, REFERENCE_MANIFEST, REFERENCE_PASSPHRASE } from '@/backup/self-check';
import { openBackup, sealBackup } from '../scripts/backup-file-reference';

jest.mock('expo-file-system', () => ({}));
jest.mock('../modules/sidekick-native', () => ({ __esModule: true, default: {} }));

const reference = Buffer.from(REFERENCE_BACKUP, 'base64');
const payload = Buffer.from(Array.from({ length: 150 }, (_, i) => (i * 7) % 256));

describe('the backup file format', () => {
  test('the reference file opens to what was put in', () => {
    const entries = openBackup(REFERENCE_PASSPHRASE, reference);
    expect(entries.map((e) => e.name)).toEqual(['manifest.json', 'f/0']);
    expect(entries[0].data.toString('utf8')).toBe(REFERENCE_MANIFEST);
    expect(entries[1].data.equals(payload)).toBe(true);
  });

  test('sealing the same content with the same salt gives the same bytes', () => {
    const made = sealBackup(
      REFERENCE_PASSPHRASE,
      [
        { name: 'manifest.json', data: Buffer.from(REFERENCE_MANIFEST) },
        { name: 'f/0', data: payload },
      ],
      {
        iterations: 1000,
        chunk: 64,
        salt: Buffer.from('000102030405060708090a0b0c0d0e0f', 'hex'),
        prefix: Buffer.from('a0a1a2a3a4a5a6', 'hex'),
      },
    );
    expect(made.equals(reference)).toBe(true);
  });

  test('the header says what it is, and nothing of the content is readable', () => {
    expect(reference.subarray(0, 16).toString('ascii')).toBe('SIDEKICK-BACKUP\n');
    expect(reference[16]).toBe(1);
    expect(reference.readUInt32BE(18)).toBe(1000);
    expect(reference.includes(Buffer.from('manifest'))).toBe(false);
    expect(reference.includes(Buffer.from('sidekick"'))).toBe(false);
  });

  test('a wrong passphrase, a changed byte, a missing or swapped chunk never open', () => {
    const fails = (b: Buffer, pass = REFERENCE_PASSPHRASE) => {
      try {
        openBackup(pass, b);
        return 'opened';
      } catch (e) {
        return (e as Error).message;
      }
    };
    expect(fails(reference, 'correct horse')).toBe('wrong-passphrase');
    for (const at of [20, 30, 40, 47, 60, 200, reference.length - 1]) {
      const b = Buffer.from(reference);
      b[at] ^= 1;
      expect(fails(b)).not.toBe('opened');
    }
    expect(fails(reference.subarray(0, 49 + 2 * 80))).toBe('damaged');
    const swapped = Buffer.from(reference);
    reference.copy(swapped, 49, 49 + 80, 49 + 160);
    reference.copy(swapped, 49 + 80, 49, 49 + 80);
    expect(fails(swapped)).not.toBe('opened');
  });

  test('the Kotlin test and the phone check use this same reference file', () => {
    const kt = fs.readFileSync(
      path.join(
        __dirname,
        '../modules/sidekick-native/android/src/test/java/dev/sidekick/engine/BackupFileTest.kt',
      ),
      'utf8',
    );
    expect(kt).toContain(`"${REFERENCE_BACKUP}"`);
  });

  test('Android and iPhone use the same format numbers and the platform’s own primitives', () => {
    const read = (p: string) =>
      fs.readFileSync(path.join(__dirname, '../modules/sidekick-native', p), 'utf8');
    const kt = read('android/src/main/java/dev/sidekick/engine/BackupFile.kt');
    const swift = read('ios/Backup.swift');
    expect(kt).toMatch(/const val ITERATIONS = 600_000/);
    expect(swift).toMatch(/static let iterations: UInt32 = 600_000/);
    expect(kt).toMatch(/const val CHUNK = 1 shl 20/);
    expect(swift).toMatch(/static let chunk = 1 << 20/);
    expect(kt).toContain('"SIDEKICK-BACKUP\\n"');
    expect(swift).toContain('"SIDEKICK-BACKUP\\n"');
    expect(kt).toContain('PBKDF2WithHmacSHA256');
    expect(kt).toContain('AES/GCM/NoPadding');
    expect(swift).toContain('CCKeyDerivationPBKDF');
    expect(swift).toContain('AES.GCM.seal');
  });
});
