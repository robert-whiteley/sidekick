/**
 * Advice that depends on the weather, from the words typed to the forecast asked for: the sorter
 * and its checks (decideRequest), the argument step (fillCall), and the place and day the forecast
 * code then reads (runTool, parseWeatherQuestion). Asked twice, as the app asks with Online
 * lookup on and with it off. Right for `sky`: the weather tool, with the town and the day named
 * (none named: none written). Right for `plain`: anything but the weather tool (cases and what
 * they are: advice-cases.ts). BENCH_ADVICE=seen (the default), held or all.
 * By name only (bench=advice); not part of the counted benches.
 */
import { decideRequest } from '@/engine/decide';
import { decisionLabel } from '@/engine/decide-logic';
import { fillCall } from '@/engine/fill-call';
import { askLlm } from '@/engine/llm';
import { setGeoPack } from '@/engine/geo';
import { parseGeoPack } from '@/engine/geo-pack';
import { wordsIn } from '@/engine/location-logic';
import { runTool } from '@/engine/tools';
import { answerNotes, questionLineOf } from '@/engine/answer-tail';
import { forecastRows } from '@/engine/forecast-advice';
import { systemPrompt } from '@/engine/prompts';
import { READ_ONLY_NOTE } from '@/engine/undo-logic';
import {
  describeParts,
  type Forecast,
  parseWeatherQuestion,
  weatherCard,
} from '@/web/weather-logic';
import { readFileSync } from 'fs';

import { type AdviceCase, HELD, SEEN } from './advice-cases';
import { frac, Replay } from './replay';

jest.mock('../../modules/sidekick-native', () => ({ __esModule: true, default: {} }));
jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));
jest.mock('@op-engineering/op-sqlite', () => ({ open: jest.fn() }));
jest.mock('@/engine/places', () => ({
  ...jest.requireActual<object>('@/engine/places'),
  currentRegion: () => ({ country: 'GB', admin1: null }),
}));

// A Tuesday morning, so no named day is today.
const NOW = new Date(2026, 11, 22, 10, 0);

/** A made-up forecast for every case in turn: cold and wet, hot and clear, mild and dry. */
const SKIES = [
  { temp: 5, rain: 1.2, wind: 11, symbol: 'rain' },
  { temp: 29, rain: 0, wind: 3, symbol: 'clearsky_day' },
  { temp: 16, rain: 0, wind: 4, symbol: 'partlycloudy_day' },
];
function forecastFor(k: number): Forecast {
  const w = SKIES[k % SKIES.length];
  return {
    steps: Array.from({ length: 8 * 24 }, (_, h) => ({
      time: new Date(2026, 11, 22, h).toISOString(),
      data: {
        instant: {
          details: { air_temperature: w.temp + (h % 24 > 9 ? 2 : -1), wind_speed: w.wind },
        },
        next_1_hours: {
          summary: { symbol_code: w.symbol },
          details: { precipitation_amount: w.rain },
        },
      },
    })),
  };
}

type Row = {
  id: string;
  q: string;
  want: string;
  got: string;
  ok: boolean;
  note?: string;
  advice?: boolean;
  said?: string;
  sky?: string;
};

declare const __dirname: string;

test('advice', async () => {
  // The app's own offline list of places, for the names the tool looks up.
  setGeoPack(
    parseGeoPack(
      new Uint8Array(
        readFileSync(
          `${__dirname}/../../modules/sidekick-native/android/src/main/assets/geo/places500.bin`,
        ),
      ),
    ),
  );
  const which = process.env.BENCH_ADVICE ?? 'seen';
  const sets: [string, AdviceCase[]][] = [
    ...(which === 'held' ? [] : [['seen', SEEN] as [string, AdviceCase[]]]),
    ...(which === 'seen' ? [] : [['held', HELD] as [string, AdviceCase[]]]),
  ];
  const rp = new Replay();
  let current = '';
  jest.mocked(askLlm).mockImplementation(async (prompt, _image, _onText, opts) => {
    const text = await rp.ask(current)(prompt, opts?.system ?? '', opts?.maxTokens ?? 0);
    return { text } as Awaited<ReturnType<typeof askLlm>>;
  });
  const rows: Row[] = [];
  for (const [set, cases] of sets)
    for (const offline of [false, true])
      for (const [i, c] of cases.entries()) {
        const id = `${set}-${offline ? 'off' : 'on'}-${c.sky ? 'sky' : 'plain'}-${i}`;
        current = id;
        rp.reset(id);
        const r = await decideRequest(c.q, offline ? { offline } : {});
        const d = r.decision;
        const label = `${r.reply} -> ${decisionLabel(d)}`;
        if (d.kind !== 'do' || d.tool !== 'weather') {
          rows.push({ id, q: c.q, want: c.sky ? 'weather' : 'no weather', got: label, ok: !c.sky });
          continue;
        }
        if (!c.sky) {
          rows.push({ id, q: c.q, want: 'no weather', got: label, ok: false });
          continue;
        }
        const f = await fillCall(c.q, 'weather', {
          now: NOW,
          ask: (p, system, max) => rp.ask(id)(p, system, max),
          contacts: async () => 0,
          ...(d.needed ? { sure: true } : {}),
        });
        const out = f?.args
          ? await runTool('weather', f.args, c.q, {
              now: NOW,
              ask: (p, system, max) => rp.ask(id)(p, system, max),
              log: () => {},
            })
          : null;
        const read = out?.kind === 'rules' ? parseWeatherQuestion(out.text) : null;
        const place = read?.town ?? '';
        // A place the person's words do not hold is taken for "here" by the app (location.ts).
        const placed = c.place ? c.place.test(place) : !place || !wordsIn(place, c.q);
        const timed = c.when === undefined || read?.when === c.when;
        // With Online on the advice is written from the forecast, as assistant.ts asks for it.
        let said = '';
        if (read && d.advice && !offline) {
          const f = forecastFor(i);
          const parts = describeParts(f, read, NOW, { place: place || 'Leeds, GB', mph: true });
          const card = weatherCard(f, read, NOW, {
            place: place || 'Leeds, GB',
            note: parts.note,
          })!;
          said = await rp.ask(id)(
            `${READ_ONLY_NOTE}${forecastRows(parts.text, card)}${answerNotes(c.q)}${questionLineOf(c.q, NOW, false)}`,
            systemPrompt('android'),
            400,
          );
        }
        rows.push({
          ...(said ? { said, sky: SKIES[i % SKIES.length].symbol } : {}),
          id,
          q: c.q,
          want: `weather ${c.place ?? 'here'} ${c.when ?? ''}`,
          got: `${label} ${JSON.stringify(f?.args)} place=${place} when=${read?.when}`,
          ok: !!read && placed && timed,
          advice: !!d.advice,
          note: 'looked up',
        });
      }
  rp.finish(() => {
    const part = (re: RegExp) => rows.filter((r) => re.test(r.id));
    const line = sets
      .map(([set]) =>
        [false, true]
          .map((off) => {
            const sky = part(new RegExp(`^${set}-${off ? 'off' : 'on'}-sky`));
            const plain = part(new RegExp(`^${set}-${off ? 'off' : 'on'}-plain`));
            return (
              `Online ${off ? 'off' : 'on'}: weather advice to the forecast ` +
              `${frac(sky.filter((r) => r.note).length, sky.length)} (place and day right ` +
              `${frac(sky.filter((r) => r.ok).length, sky.length)}, answered as advice ` +
              `${frac(sky.filter((r) => r.advice).length, sky.length)}), other advice sent there ` +
              `${frac(plain.filter((r) => !r.ok).length, plain.length)}`
            );
          })
          .join('; '),
      )
      .map((l, i) => `${sets[i][0]}: ${l}`)
      .join(' | ');
    return {
      line: `advice: ${line}`,
      result: {
        wrong: rows.filter((r) => !r.ok),
        rows,
        log: rows.filter((r) => r.said).map((r) => `advice (${r.sky}): ${r.q} => ${r.said}`),
      },
    };
  });
});
