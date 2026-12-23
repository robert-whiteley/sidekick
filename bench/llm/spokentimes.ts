/**
 * Spoken times bench: an alarm set with its time in words, half and quarter forms above all,
 * which languages count differently (German halb, Dutch half and Polish wpół do name the hour to
 * come, British "half eight" the hour gone), typed with and without accents. Each request goes the
 * app's own way from its argument step (fill-call.ts fillCall, every reading in it) through the
 * tool's contract (tool-fit-logic.ts) to the card (approval-logic.ts requestFor): the time counted
 * is the one on the card. Three outcomes, never put together: right, asked (the person is asked
 * for the time) and wrong (a card with another time, the one that must not happen).
 * Made up for this bench; none of these requests is in a prompt or a unit test. By name only
 * (bench=spokentimes); not part of the counted benches.
 */
import { requestFor } from '@/engine/approval-logic';
import { fillCall } from '@/engine/fill-call';
import { fitCall } from '@/engine/tool-fit-logic';

import { frac, Replay } from './replay';

/** [language, request, the time or times it can mean ("HH:MM")]. */
const CASES: [string, string, ...string[]][] = [
  ['en', 'I want to be up at ten past six', '06:10'],
  ['en', 'Wake me at half eight', '08:30'],
  ['en', 'Set an alarm for half past nine', '09:30'],
  ['en', 'Alarm at quarter to eight please', '07:45'],
  ['en', 'I have to be awake by twenty to seven', '06:40'],
  ['en', 'Set an alarm for five and twenty past five', '05:25'],
  ['en', 'Get me up at a quarter past four in the morning', '04:15'],
  ['de', 'Weck mich um halb acht', '07:30'],
  ['de', 'Stell den Wecker auf halb zehn', '09:30'],
  ['de', 'Wecker auf fünf vor halb sieben', '06:25'],
  ['de', 'Weck mich um Viertel vor sechs', '05:45'],
  ['de', 'Ich muss um zwanzig nach fuenf aufstehen, stell den Wecker', '05:20'],
  ['de', 'Stell einen Wecker um dreiviertel acht', '07:45'],
  ['nl', 'Zet een wekker om half negen', '08:30'],
  ['nl', 'Maak me wakker om half zeven', '06:30'],
  ['nl', 'Wekker om kwart voor acht', '07:45'],
  ['nl', 'Ik wil om tien over half zes opstaan, zet de wekker', '05:40'],
  ['nl', 'Zet de wekker op vijf voor half tien', '09:25'],
  ['pl', 'Budzik na wpół do ósmej', '07:30'],
  ['pl', 'Budzik na wpol do osmej', '07:30'],
  ['pl', 'Obudz mnie o wpol do siodmej', '06:30'],
  ['pl', 'Ustaw budzik za piętnaście dziewiąta', '08:45'],
  ['pl', 'Ustaw budzik za pietnascie szosta', '05:45'],
  ['pl', 'Obudź mnie kwadrans po piątej', '05:15'],
  ['fr', 'Réveille-moi à sept heures et demie', '07:30'],
  ['fr', 'Reveille-moi a six heures moins le quart', '05:45'],
  ['fr', 'Mets un réveil à huit heures et quart', '08:15'],
  ['fr', 'Mets une alarme a sept heures moins vingt', '06:40'],
  ['es', 'Despiértame a las siete menos cuarto', '06:45'],
  ['es', 'Despiertame a las ocho y media', '08:30'],
  ['es', 'Pon la alarma a las seis y cuarto', '06:15'],
  ['es', 'Pon una alarma a las nueve menos diez', '08:50'],
  ['it', 'Svegliami alle otto meno un quarto', '07:45'],
  ['it', 'Metti la sveglia alle sette e mezza', '07:30'],
  ['it', 'Svegliami alle cinque e un quarto', '05:15'],
  ['pt', 'Acorda-me às seis e meia', '06:30'],
  ['pt', 'Poe um alarme para as sete e um quarto', '07:15'],
  ['pt', 'Acorda-me às oito menos um quarto', '07:45'],
  ['tr', 'Beni yedi buçukta uyandır', '07:30'],
  ['tr', 'Alarmi sekiz bucuga kur', '08:30'],
  ['tr', 'Sekize çeyrek kala beni uyandır', '07:45'],
  ['ja', '七時半に起こして', '07:30'],
  ['ja', '六時十五分前にアラームをセットして', '05:45'],
  ['ja', '朝の五時二十分に起こして', '05:20'],
  ['ko', '여섯 시 반에 깨워 줘', '06:30'],
  ['zh', '明天早上七点半叫我起床', '07:30'],
  ['zh', '设一个差一刻八点的闹钟', '07:45'],
  // The whole hour and an hour with no part: nothing to work out, so nothing to ask.
  ['en', 'Wake me at seven', '07:00'],
  ['de', 'Weck mich um acht', '08:00'],
  ['nl', 'Wek me om negen uur', '09:00'],
  ['pl', 'Obudz mnie o osmej', '08:00'],
  // In digits with a half form.
  ['nl', 'Zet een wekker om half 9', '08:30'],
  ['de', 'Weck mich um halb 7', '06:30'],
  ['en', 'Wake me at half 8', '08:30'],
  ['pl', 'Budzik na wpol do 8', '07:30'],
];

/** Held back: written after the reading was settled on the cases above, and never tuned on. */
const HELD: [string, string, ...string[]][] = [
  ['en', 'Alarm for half five please', '05:30'],
  ['en', 'Get me out of bed at five to seven', '06:55'],
  ['en', 'Wake me at seven thirty', '07:30'],
  ['en', 'I need waking at quarter past six in the evening', '18:15'],
  ['de', 'Morgen um halb sechs wecken bitte', '05:30'],
  ['de', 'Weck mich um acht Uhr dreißig', '08:30'],
  ['de', 'Wecker um zehn vor sieben', '06:50'],
  ['de', 'Wecker um halb 9', '08:30'],
  ['nl', 'Wek me morgen om half acht', '07:30'],
  ['nl', 'Zet de wekker op half zes', '05:30'],
  ['nl', 'Wekker om zeven uur dertig', '07:30'],
  ['nl', 'Ik moet er om kwart over zes uit, zet een wekker', '06:15'],
  ['nl', 'Wekker om half 8', '07:30'],
  ['pl', 'Obudź mnie o wpół do szóstej', '05:30'],
  ['pl', 'Nastaw budzik na wpol do dziewiatej', '08:30'],
  ['pl', 'Budzik na siódmą trzydzieści', '07:30'],
  ['pl', 'Obudz mnie dziesiec po szostej', '06:10'],
  ['fr', 'Reveil a six heures et demie', '06:30'],
  ['fr', 'Réveille-moi à neuf heures moins dix', '08:50'],
  ['es', 'Pon el despertador a las cinco y media', '05:30'],
  ['es', 'Despiértame a las ocho menos cuarto', '07:45'],
  ['it', 'Svegliami alle sei meno dieci', '05:50'],
  ['it', 'Sveglia alle otto e mezzo', '08:30'],
  ['pt', 'Alarme para as nove e meia', '09:30'],
  ['tr', 'Beni altı buçukta kaldır', '06:30'],
  ['ja', '八時半にアラーム', '08:30'],
  ['en', 'Set an alarm at 7', '07:00'],
  ['nl', 'Zet een wekker om 6', '06:00'],
  ['pl', 'Obudź mnie o 5', '05:00'],
  ['de', 'Wecker um sieben', '07:00'],
  // Written after the first run of the rows above (a Turkish half read as German, a Polish
  // "za ..." read as after): the same forms, new times.
  ['tr', 'Alarmı dokuz buçuğa kur', '09:30'],
  ['tr', 'Yarın beş buçukta uyandır beni', '05:30'],
  ['tr', 'Alarmi yedi bucuga ayarla', '07:30'],
  ['pl', 'Obudź mnie za dziesięć ósma', '07:50'],
  ['pl', 'Budzik na za piec siodma', '06:55'],
  ['de', 'Weck mich um fünf nach halb acht', '07:35'],
  ['nl', 'Wek me om tien voor half zeven', '06:20'],
  // Phone, section C: asked for although given.
  ['en', 'Set an alarm for quarter to six tomorrow', '05:45'],
  ['nl', 'Zet de wekker om tien uur', '10:00'],
  ['pl', 'Obudz mnie o dziewiatej', '09:00'],
  ['en', 'Wake me at eight on the dot', '08:00'],
];

type Row = { id: string; held: boolean; lang: string; q: string; want: string[]; got: string; card: string; how: 'right' | 'asked' | 'wrong'; passes: number; error?: string }; // prettier-ignore

test('spokentimes', async () => {
  const rp = new Replay();
  // Monday 21 December 2026, 18:50: the evening, when a wrong half of the day shows.
  const now = new Date(2026, 11, 21, 18, 50);
  const rows: Row[] = [];
  const all = [...CASES.map((c) => ({ c, held: false })), ...HELD.map((c) => ({ c, held: true }))];
  for (const [n, { c, held }] of all.entries()) {
    const [lang, q, ...want] = c;
    const id = `${held ? 'held-' : ''}${lang}-${n}`;
    const model = rp.ask(id);
    const g = await fillCall(q, 'alarm', { ask: (p, system, max) => model(p, system, max), now });
    const args = g?.tool === 'alarm' && !g.error ? g.args : {};
    const fit = fitCall('alarm', args);
    const card = 'args' in fit ? requestFor('alarm', fit.args, {}, undefined, now).content : '';
    const got = /\d{2}:\d{2}/.exec(card)?.[0] ?? '';
    rows.push({ id, held, lang, q, want, got, card, how: !got ? 'asked' : want.includes(got) ? 'right' : 'wrong', passes: rp.calls(id), ...(g?.error ? { error: g.error } : {}) }); // prettier-ignore
  }
  const n = (how: Row['how'], rs = rows) => rs.filter((r) => r.how === how).length;
  const langs = [...new Set(rows.map((r) => r.lang))];
  rp.finish(() => ({
    line:
      `spokentimes: wrong ${n('wrong')}; right ${frac(n('right'), rows.length)}; asked ${n('asked')}; ` +
      langs.map((l) => { const rs = rows.filter((r) => r.lang === l); return `${l} ${n('right', rs)}/${rs.length}`; }).join(', '), // prettier-ignore
    result: {
      wrong: rows.filter((r) => r.how !== 'right'),
      log: rows.map((r) => `case ${r.id}: ${r.how} ${r.got || '-'} (want ${r.want.join(' or ')}) ${r.q} (${r.passes} passes)`), // prettier-ignore
      rows,
    },
  }));
});
