/**
 * Before a backup is made, this phone's build opens a small reference backup file made by an
 * independent implementation of the format (scripts/backup-file-reference.ts; the same
 * bytes are checked by the Kotlin unit test). A build whose encryption or file layout differs in
 * any way fails here, instead of making backups another phone can't open.
 */
import { File } from 'expo-file-system';

import SidekickNative from '../../modules/sidekick-native';
import { errorLabel, logLabel } from '@/engine/log';

export const REFERENCE_BACKUP =
  'U0lERUtJQ0stQkFDS1VQCgEBAAAD6AABAgMEBQYHCAkKCwwNDg+goaKjpKWmAAAAQDECC7FZmdtPG+6BByJeotptraEBLgqmIXwAtg4RbMIwUpADOBwJedwJ34AVayAvnAUv4BLMQo5h4OotEYdsC+eM1tXvCsUhHBx12U/HRfbNFBCZW0o9eJ8JlnP+YZyYwGMy5+6BSMxZfueMfwxQlU5HUkj0SW1hgsA149LDd/wXtNwE2GN3X3UkVwq/9A0tmvIWYn8Fh4yOYi8kn+tL1z0yupfXhjhHEEgHd+AM9jF/GUcm6oWbpjg2EUSUHuoHbXr5bbqVFRy2fN6X0X2ZxaZC8MJaVLdp20fE2aoxjVQl3wQH6xfxeJoqg5oCE/KyxuZ9V46qVIxa6A3INdEuAaJn/McIirtP1YX4RHr15qxP';
/** Not a secret: the passphrase of the reference file above (with a dash and an umlaut). */
export const REFERENCE_PASSPHRASE = 'correct horse – ö';
export const REFERENCE_MANIFEST = '{"check":"sidekick"}';

let checked: boolean | null = null;

type Step = { ok: boolean; code?: string; files?: number; detail?: string };

/** One line per check, so a failure says which one and why (never the passphrase or a path). */
function log(name: string, ok: boolean, reason = '') {
  console.log(`[backup] check ${logLabel(name)}: ${ok ? 'ok' : 'FAILED'} ${logLabel(reason)}`);
  return ok;
}

const why = (r: Step) =>
  r.ok ? `ok, ${r.files} files` : `code ${r.code}${r.detail ? `, ${logLabel(r.detail)}` : ''}`;

/**
 * Each check of the reference file, logged by name. Pure over the two read results and the
 * manifest text so a test can try every way it fails.
 */
export function judge(wrong: Step, right: Step, manifest: string | null): boolean {
  const refused = log(
    'wrong passphrase refused',
    !wrong.ok && wrong.code === 'wrong-passphrase',
    why(wrong),
  );
  const opened = log('right passphrase opens', right.ok, why(right));
  const files = log('file count is 2', !!right.ok && right.files === 2, `${right.files ?? 'none'}`);
  const text = log(
    'manifest text matches',
    manifest === REFERENCE_MANIFEST,
    manifest === null ? 'not found' : `${manifest.length} characters`,
  );
  return refused && opened && files && text;
}

/** True when this build reads the reference file right, and refuses it with a wrong passphrase. */
export async function formatWorks(): Promise<boolean> {
  if (checked !== null) return checked;
  const dir = `${SidekickNative.getDeviceInfo().filesDir.replace(/\/+$/, '')}/backup-work/check`;
  try {
    const src = new File(`file://${encodeURI(`${dir}/reference.sidekick`)}`);
    if (src.exists) src.delete();
    src.create({ intermediates: true });
    src.writeSync(Uint8Array.from(atob(REFERENCE_BACKUP), (c) => c.charCodeAt(0)));
    log('reference file written', true);
    const path = `${dir}/reference.sidekick`;
    const wrong = await SidekickNative.backupRead!(path, 'not the passphrase', `${dir}/wrong`);
    const right = await SidekickNative.backupRead!(path, REFERENCE_PASSPHRASE, `${dir}/out`);
    checked = judge(wrong, right, SidekickNative.readText(`${dir}/out/manifest.json`));
  } catch (e) {
    log('run', false, errorLabel(e));
    checked = false;
  } finally {
    SidekickNative.deleteFile(dir);
  }
  console.log(`[backup] format check ${checked ? 'passed' : 'FAILED'}`);
  return checked;
}
