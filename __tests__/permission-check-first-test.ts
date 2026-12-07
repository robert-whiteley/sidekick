/**
 * Every place that asks for a permission looks first and asks only when it is not given.
 * A source scan (no request call without a check in the same file) plus the shared helpers.
 */
import { readFileSync, readdirSync, statSync } from 'fs';
import { join } from 'path';

import { checkThenRequest, resetPermissionGuard } from '@/engine/permission-guard';

const walk = (d: string): string[] =>
  readdirSync(d).flatMap((f) => {
    const p = join(d, f);
    return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(p) ? [p] : [];
  });

const REQUEST = /\b(request\w*Permissions?(Async)?|PermissionsAndroid\.request(Multiple)?)\(/;
const CHECK =
  /\b(get\w*Permissions?(Async)?|PermissionsAndroid\.check|checkThenRequest|ensureMicrophone|hasLocationPermission|useCameraPermissions)\b/;
// The file's own wrappers of the system calls: they are the check-first helpers themselves.
const OK_FILES = ['src/engine/permission-guard.ts'];

test('every file that requests a permission also checks it first', () => {
  const bad = walk('src')
    .concat(walk('modules/sidekick-native/src'))
    .filter((f) => !OK_FILES.includes(f.replace(/\\/g, '/')))
    .filter((f) => {
      const s = readFileSync(f, 'utf8');
      return REQUEST.test(s) && !CHECK.test(s);
    });
  expect(bad).toEqual([]);
});

test('the microphone is only ever asked through ensureMicrophone', () => {
  const bad = walk('src').filter(
    (f) =>
      !f.endsWith('permission-guard.ts') &&
      /requestMicrophonePermissionsAsync/.test(readFileSync(f, 'utf8')),
  );
  expect(bad).toEqual([]);
});

test('checkThenRequest: given means no request; not given asks once', async () => {
  resetPermissionGuard();
  const request = jest.fn(async () => true);
  expect(await checkThenRequest(async () => true, request)).toBe(true);
  expect(request).not.toHaveBeenCalled();
  expect(await checkThenRequest(() => false, request)).toBe(true);
  expect(request).toHaveBeenCalledTimes(1);
});
