/**
 * Before a backup is made, this phone's build opens a small reference backup file made by an
 * independent implementation of the format (scripts/backup-file-reference.ts; the same
 * bytes are checked by the Kotlin unit test). A build whose encryption or file layout differs in
 * any way fails here, instead of making backups another phone can't open.
 */
import { File } from 'expo-file-system';

import SidekickNative from '../../modules/sidekick-native';
import { errorLabel } from '@/engine/log';

export const REFERENCE_BACKUP =
  'U0lERUtJQ0stQkFDS1VQCgEBAAAD6AABAgMEBQYHCAkKCwwNDg+goaKjpKWmAAAAQDECC7FZmdtPG+6BByJeotptraEBLgqmIXwAtg4RbMIwUpADOBwJedwJ34AVayAvnAUv4BLMQo5h4OotEYdsC+eM1tXvCsUhHBx12U/HRfbNFBCZW0o9eJ8JlnP+YZyYwGMy5+6BSMxZfueMfwxQlU5HUkj0SW1hgsA149LDd/wXtNwE2GN3X3UkVwq/9A0tmvIWYn8Fh4yOYi8kn+tL1z0yupfXhjhHEEgHd+AM9jF/GUcm6oWbpjg2EUSUHuoHbXr5bbqVFRy2fN6X0X2ZxaZC8MJaVLdp20fE2aoxjVQl3wQH6xfxeJoqg5oCE/KyxuZ9V46qVIxa6A3INdEuAaJn/McIirtP1YX4RHr15qxP';
/** Not a secret: the passphrase of the reference file above (with a dash and an umlaut). */
export const REFERENCE_PASSPHRASE = 'correct horse – ö';
export const REFERENCE_MANIFEST = '{"check":"sidekick"}';

let checked: boolean | null = null;

/** True when this build reads the reference file right, and refuses it with a wrong passphrase. */
export async function formatWorks(): Promise<boolean> {
  if (checked !== null) return checked;
  const dir = `${SidekickNative.getDeviceInfo().filesDir.replace(/\/+$/, '')}/backup-work/check`;
  try {
    const src = new File(`file://${encodeURI(`${dir}/reference.sidekick`)}`);
    if (src.exists) src.delete();
    src.create({ intermediates: true });
    src.write(Uint8Array.from(atob(REFERENCE_BACKUP), (c) => c.charCodeAt(0)));
    const path = `${dir}/reference.sidekick`;
    const wrong = await SidekickNative.backupRead!(path, 'not the passphrase', `${dir}/wrong`);
    const right = await SidekickNative.backupRead!(path, REFERENCE_PASSPHRASE, `${dir}/out`);
    checked =
      !wrong.ok &&
      wrong.code === 'wrong-passphrase' &&
      right.ok &&
      right.files === 2 &&
      SidekickNative.readText(`${dir}/out/manifest.json`) === REFERENCE_MANIFEST;
  } catch (e) {
    console.log(`[backup] format check: ${errorLabel(e)}`);
    checked = false;
  } finally {
    SidekickNative.deleteFile(dir);
  }
  console.log(`[backup] format check ${checked ? 'passed' : 'FAILED'}`);
  return checked;
}
