// No frames while nothing changes (requirement app-idle-cpu): the emulator check that measures idle
// CPU (scripts/idle-cpu.py, flow idle_cpu) and the R8 keep rules for the React Native fields that
// IdleFrames.kt reads by name. The pausing itself runs on an emulator, in CI.
declare const __dirname: string;
const cp = jest.requireActual<{
  spawnSync: (
    c: string,
    a: string[],
    o: object,
  ) => { status: number; stdout: string; stderr: string };
}>('child_process');
const fs = jest.requireActual<{
  readFileSync: (p: string, e: string) => string;
  readdirSync: (p: string) => string[];
}>('fs');

const root = `${__dirname}/..`;
const read = (p: string) => fs.readFileSync(`${root}/${p}`, 'utf8');

describe('idle CPU', () => {
  test('the measurement passes its own self test', () => {
    const r = cp.spawnSync('python3', ['-I', `${root}/scripts/idle-cpu.py`, 'selftest'], {
      encoding: 'utf8',
    });
    expect(r.stderr).toBe('');
    expect(r.stdout.trim()).toBe('selftest ok');
    expect(r.status).toBe(0);
  });

  test('the flow is listed, defined and run in a workflow group', () => {
    const sh = read('scripts/android-emu.sh');
    expect(/^FLOWS=\(([^)]*)\)/m.exec(sh)?.[1].split(/\s+/)).toContain('idle_cpu');
    expect(sh).toMatch(/^flow_idle_cpu\(\) \{/m);
    expect(read('.github/workflows/android-emu.yml')).toMatch(/\('screens', '[^']*\bidle_cpu\b/);
  });

  // Expo's autolinking (expo-modules-autolinking, android.js) registers an Expo Package only from a
  // file named after it (…Package.kt) that imports expo.modules.core.interfaces.Package; one
  // declared in another file is silently left out, as IdleFramesPackage first was.
  test('every Expo Package of the native module is in a file autolinking finds', () => {
    const dir = 'modules/sidekick-native/android/src/main/java/dev/sidekick/engine';
    const found: string[] = [];
    for (const f of fs.readdirSync(`${root}/${dir}`).filter((n) => n.endsWith('.kt'))) {
      const kt = read(`${dir}/${f}`);
      for (const m of kt.matchAll(/^class (\w+)\s*(?:\([^)]*\))?\s*:\s*Package\b/gm)) {
        found.push(m[1]);
        expect(`${m[1]}.kt`).toBe(f);
        expect(m[1]).toMatch(/Package$/);
        expect(kt).toMatch(/^import expo\.modules\.core\.interfaces\.Package$/m);
      }
    }
    expect(found).toEqual(expect.arrayContaining(['EarlyLoadPackage', 'IdleFramesPackage']));
  });

  test('every React Native field IdleFrames reads by name is kept through R8', () => {
    const kt = read(
      'modules/sidekick-native/android/src/main/java/dev/sidekick/engine/IdleFrames.kt',
    );
    const names = new Set<string>();
    for (const m of kt.matchAll(/\b(?:field|hook)\([^,]+, "(\w+)"\)/g)) names.add(m[1]);
    for (const m of kt.matchAll(/listOf\(((?:"\w+",?\s*)+)\)/g)) {
      for (const n of m[1].matchAll(/"(\w+)"/g)) names.add(n[1]);
    }
    expect(names.size).toBeGreaterThanOrEqual(8);
    const rules = read('modules/sidekick-native/android/consumer-rules.pro');
    for (const n of names) expect(rules).toMatch(new RegExp(`\\b${n};`));
  });
});
