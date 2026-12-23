/**
 * When a phone setting's change ends, read from the request as the app reads it (setting-end.ts
 * settingEndRead): an hour said with no number was dropped without a word (emulator, 23 Dec).
 * TUNE was looked at while building; endheld-cases.ts runs with BENCH_HELD=1 only.
 */
import { settingEndRead } from '@/integrations/setting-end';

import { END_HELD } from './endheld-cases';
import { frac, Replay } from './replay';

const TUNE: { q: string; min: number | null }[] = [
  { q: 'Disable Wi-Fi for the next hour', min: 60 },
  { q: 'Bluetooth off for the next hour', min: 60 },
  { q: 'Mach das WLAN die nächste Stunde aus', min: 60 },
  { q: 'Quita el Bluetooth la próxima hora', min: 60 },
  { q: 'Éteins le Bluetooth pour l’heure qui vient', min: 60 },
  { q: '次の1時間Bluetoothを切って', min: 60 },
  { q: 'Turn off Wi-Fi for 40 minutes', min: 40 },
  { q: 'Mach Bluetooth aus', min: null },
  { q: 'Disable Wi-Fi', min: null },
  { q: 'Turn on Bluetooth now', min: null },
];

test('setting end', async () => {
  const rp = new Replay();
  const now = new Date(2026, 5, 10, 10, 20);
  const rows: { q: string; ok: boolean; got: number | null; want: number | null }[] = [];
  for (const [i, c] of (process.env.BENCH_HELD ? END_HELD : TUNE).entries()) {
    const ask = rp.ask(`end-${i}`);
    const at = await settingEndRead(c.q, now, (p, s, n) => ask(p, s, n));
    const got = at === null ? null : Math.round((at - now.getTime()) / 60_000);
    rows.push({ q: c.q, want: c.min, got, ok: got === c.min });
  }
  const lost = rows.filter((r) => r.want !== null && r.got === null).length;
  rp.finish(() => ({
    line: `setting end (${process.env.BENCH_HELD ? 'held back' : 'seen while building'}): dropped ${lost} (goal 0), made up or wrong ${rows.filter((r) => !r.ok).length - lost}; right ${frac(rows.filter((r) => r.ok).length, rows.length)}`,
    result: { wrong: rows.filter((r) => !r.ok), log: rows.map((r) => JSON.stringify(r)) },
  }));
});
