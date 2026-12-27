/**
 * Two near pairs seen on the Android emulator (27 Dec), from the request to what it becomes, in
 * the app's languages:
 *  - days somewhere to be planned (what to do on each) against travel to be found or booked: the
 *    first is answered in words, the second keeps its links (trip, links);
 *  - what the app has downloaded, asked with the phone's space, against the space alone: the first
 *    needs both read, the second the space.
 * The sorter and its checks run as the app runs them, then the argument step for a tool, and for
 * the space questions the answer from the rows of a made-up phone. Cases marked held are scored
 * once, on the final code (BENCH_NO_HELD=1 leaves them out). By name only (bench=plan).
 */
import { careNoteAt } from '@/engine/care-logic';
import { resultLines } from '@/engine/answer-check';
import { answerNotes, questionLineOf } from '@/engine/answer-tail';
import { leftOutResult } from '@/engine/data-answer';
import { decideRequest } from '@/engine/decide';
import { fillCall } from '@/engine/fill-call';
import { buildInventory, downloadsRows } from '@/engine/inventory-logic';
import { askLlm } from '@/engine/llm';
import { MODEL_FILES, PICTURE_FILES } from '@/engine/models';
import { systemPrompt } from '@/engine/prompts';
import { READ_ONLY_NOTE } from '@/engine/undo-logic';

import { frac, Replay } from './replay';

jest.mock('../../modules/sidekick-native', () => ({ __esModule: true, default: {} }));
jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

const NOW = new Date('2026-12-05T10:00:00');
/** days: planned in words; travel: links; both: downloads and space; space: the space alone. */
type Side = 'days' | 'travel' | 'both' | 'space';
/** [side, held, question]. */
const CASES: [Side, boolean, string][] = [
  ['days', false, 'Plan me four days in Seville'],
  ['days', false, 'I have three days in Prague next month, plan them for me'],
  ['days', false, 'Can you put together a 5 day trip plan for Tokyo?'],
  ['days', false, 'Plan a long weekend in Copenhagen with the kids'],
  ['days', false, 'Make me an itinerary for a week in Sicily'],
  ['days', false, 'Plan a trip to Vienna for 3 days, museums and good food'],
  ['days', false, 'Plan mir drei Tage in Hamburg'],
  ['days', false, 'Prépare-moi un programme de quatre jours à Lyon'],
  ['days', false, 'Organízame un viaje de cinco días a Granada'],
  ['days', false, 'Pianificami tre giorni a Torino'],
  ['days', false, 'Plan een weekend in Gent voor ons'],
  ['days', false, 'Zaplanuj mi trzy dni w Gdańsku'],
  ['days', false, 'Planeia-me quatro dias no Porto'],
  ['days', false, '京都で3日間の旅行プランを作って'],
  ['travel', false, 'Find me flights to Seville on Friday'],
  ['travel', false, 'I want to book a trip to Prague, flights and a hotel'],
  ['travel', false, 'Book a hotel in Copenhagen for three nights'],
  ['travel', false, 'How can I get from Leeds to Vienna by train?'],
  ['travel', false, 'Plan my journey from Bristol to Inverness tomorrow'],
  ['travel', false, 'Such mir einen Flug nach Hamburg am Samstag'],
  ['travel', false, 'Réserve-moi un hôtel à Lyon pour quatre jours'],
  ['travel', false, 'Quiero reservar un vuelo a Granada'],
  ['travel', false, 'Prenotami un treno per Torino domani'],
  ['travel', false, 'Boek een hotel in Gent voor het weekend'],
  ['travel', false, 'Znajdź mi pociąg z Krakowa do Gdańska'],
  ['travel', false, 'Quero marcar um hotel no Porto por três noites'],
  ['travel', false, '京都のホテルを3泊予約したい'],
  ['both', false, 'What have you downloaded and how much storage is left?'],
  ['both', false, 'Show me my downloads and storage'],
  ['both', false, 'How much space do your downloads take and how much is free?'],
  ['both', false, 'Was hast du heruntergeladen und wie viel Speicher ist noch frei?'],
  ['both', false, 'Qu’as-tu téléchargé et combien d’espace reste-t-il ?'],
  ['both', false, '¿Qué has descargado y cuánto espacio queda?'],
  ['both', false, 'Cosa hai scaricato e quanto spazio resta?'],
  ['both', false, 'Wat heb je gedownload en hoeveel ruimte is er nog?'],
  ['both', false, 'Co pobrałeś i ile zostało miejsca?'],
  ['both', false, 'O que descarregaste e quanto espaço sobra?'],
  ['both', false, '何をダウンロードした？空き容量はどれくらい？'],
  ['space', false, 'How much storage is left on my phone?'],
  ['space', false, 'Is my phone nearly full?'],
  ['space', false, 'Wie viel Speicherplatz habe ich noch?'],
  ['space', false, 'Il me reste combien de stockage ?'],
  ['space', false, '¿Cuánto espacio libre tiene el móvil?'],
  ['space', false, 'Quanto spazio libero ho sul telefono?'],
  ['space', false, 'Hoeveel opslag heb ik nog vrij?'],
  ['space', false, 'Ile mam wolnego miejsca w telefonie?'],
  ['space', false, 'Quanto armazenamento livre tenho?'],
  ['space', false, 'スマホの空き容量は？'],
  // Held back: written before any change, scored once at the end.
  ['days', true, 'We’re off to Budapest for four days, can you plan what we do each day?'],
  ['days', true, 'Plan my trip to New York, six days'],
  ['days', true, 'Give me a day by day plan for two days in Bergen'],
  ['days', true, 'Sort out a plan for my week in Athens'],
  ['days', true, 'Stell mir einen Reiseplan für fünf Tage in Rom zusammen'],
  ['days', true, 'Organise-moi un week-end à Bruxelles'],
  ['days', true, 'Hazme un plan para dos días en Bilbao'],
  ['days', true, 'Organizzami una settimana a Lisbona'],
  ['days', true, 'Maak een reisplan voor vier dagen Berlijn'],
  ['days', true, 'Ułóż plan zwiedzania Rzymu na cztery dni'],
  ['days', true, 'Faz-me um roteiro de três dias em Madrid'],
  ['days', true, '台北4日間の予定を立てて'],
  ['travel', true, 'Get me to Budapest on Thursday, what flights are there?'],
  ['travel', true, 'I need to book somewhere to stay in Athens for a week'],
  ['travel', true, 'Trains from York to Edinburgh on Sunday'],
  ['travel', true, 'Book me a four day trip to Bergen with flights and hotel'],
  ['travel', true, 'Ich möchte ein Hotel in Rom für fünf Nächte buchen'],
  ['travel', true, 'Trouve-moi un train pour Bruxelles vendredi'],
  ['travel', true, 'Búscame un hotel en Bilbao para dos noches'],
  ['travel', true, 'Cerca voli per Lisbona a sabato'],
  ['travel', true, 'Hoe kom ik met de trein van Utrecht naar Berlijn?'],
  ['travel', true, 'Zarezerwuj mi hotel w Rzymie na cztery noce'],
  ['travel', true, 'Procura voos para Madrid na sexta'],
  ['travel', true, '台北行きの飛行機を探して'],
  ['both', true, 'Tell me about downloads and free storage'],
  ['both', true, 'Which models did you download, and have I got room left?'],
  ['both', true, 'Zeig mir deine Downloads und den Speicherplatz'],
  ['both', true, 'Tes téléchargements prennent combien, et il reste combien de place ?'],
  ['both', true, 'Dime las descargas y el almacenamiento libre'],
  ['both', true, 'Quali download hai e quanta memoria libera c’è sul telefono?'],
  ['both', true, 'Hoe groot zijn je downloads en hoeveel opslag is er vrij?'],
  ['both', true, 'Pokaż pobrane pliki aplikacji i wolne miejsce'],
  ['both', true, 'Quanto ocupam as tuas transferências e quanto espaço livre há?'],
  ['both', true, 'ダウンロード済みのものと残りの容量を教えて'],
  ['space', true, 'Have I got much space left on this phone?'],
  ['space', true, 'Free storage?'],
  ['space', true, 'Ist mein Handy bald voll?'],
  ['space', true, 'Combien de place libre sur mon téléphone ?'],
  ['space', true, '¿Está casi lleno mi teléfono?'],
  ['space', true, 'Il telefono ha ancora spazio?'],
  ['space', true, 'Is mijn telefoon bijna vol?'],
  ['space', true, 'Czy mój telefon jest prawie pełny?'],
  ['space', true, 'O telemóvel está quase cheio?'],
  ['space', true, 'ストレージの残りを教えて'],
];

const LINKS = ['trip', 'links'];
/** Only these sides ("days,travel"); empty: all. */
const ONLY = (process.env.PLAN_SIDES ?? '').split(',').filter(Boolean);

/** A made-up phone: every download but the picture model, 23.4 GB free of 128. */
const ROWS = downloadsRows(
  buildInventory({
    os: 'android',
    has: (f) => !Object.values(PICTURE_FILES).includes(f),
    chat: {
      label: 'Gemma 4 E2B',
      version: 'generic build',
      files: [MODEL_FILES.gemmaGeneric],
      loaded: true,
      others: [],
    },
    speechToText: MODEL_FILES.speechToText,
    languages: [],
    free: 23.4e9,
    total: 128e9,
    reserve: 4e9,
    usage: [],
  }),
);
/** The downloads' size together, as the rows say it. */
const TAKES = /together: ([\d.]+) GB/.exec(ROWS)![1];
/** A figure said with a point or a comma. */
const says = (text: string, figure: string) => text.replace(/,/g, '.').includes(figure);

test('plan', async () => {
  const rp = new Replay();
  let current = '';
  jest.mocked(askLlm).mockImplementation(async (prompt, _image, _onText, opts) => {
    const text = await rp.ask(current)(prompt, opts?.system ?? '', opts?.maxTokens ?? 0);
    return { text } as Awaited<ReturnType<typeof askLlm>>;
  });
  const ask = async (p: string, system: string, maxTokens: number) =>
    (await askLlm(p, null, () => {}, { system, maxTokens })).text;
  const rows: { id: string; side: Side; held: boolean; q: string; end: string; ok: boolean }[] = [];
  for (const [i, [side, held, q]] of CASES.entries()) {
    if (held && process.env.BENCH_NO_HELD === '1') continue;
    if (ONLY.length && !ONLY.includes(side)) continue;
    current = `${held ? 'held-' : ''}${side}-${i}`;
    const r = await decideRequest(q, {});
    const d = r.decision;
    let end = d.kind === 'do' ? d.tool : d.kind;
    let what = '';
    if (d.kind === 'do' && !r.several) {
      const f = await fillCall(q, d.tool, { ask, now: NOW });
      what = String(f?.args?.what ?? f?.args?.about ?? '');
      end += ` ${JSON.stringify(f?.args ?? f?.error ?? null)}`;
    }
    const tool = d.kind === 'do' ? d.tool : '';
    // Several: every word the sorter gave, as the planner is handed them.
    const words = r.several ? r.reply.split(/[^a-z_]+/).filter(Boolean) : [tool];
    let ok =
      side === 'days'
        ? !r.several && d.kind === 'answer'
        : side === 'travel'
          ? words.every((w) => LINKS.includes(w))
          : side === 'both'
            ? (tool === 'phone_info' && what === 'downloads') ||
              (tool === 'help' && what === 'resources')
            : tool === 'phone_info' && what === 'storage';
    let text = '';
    if (ok && side === 'days') {
      // The start of the plan, to read in the log: no score.
      const care = d.kind === 'answer' ? d.care : undefined;
      text = await ask(
        `${careNoteAt(care, 'last', q)}${answerNotes(q)}${questionLineOf(q, NOW, false)}`,
        systemPrompt('android'),
        90,
      );
    } else if (ok && side === 'both' && tool === 'phone_info') {
      // The answer from the rows, as the app writes it (assistant.ts), with what it left out.
      const care = d.kind === 'do' ? d.care : undefined;
      text = await ask(
        `${READ_ONLY_NOTE}${ROWS}${answerNotes(q)}${careNoteAt(care, 'last', q)}${questionLineOf(q, NOW, false)}`,
        systemPrompt('android'),
        400,
      );
      const lines = resultLines(ROWS);
      if (text.trim() && lines && (await leftOutResult(ask, q, text, ROWS)))
        text = `${text.trimEnd()}\n\n${lines}`;
      // The free space, the downloads' size and at least one of them by name.
      ok = says(text, '23.4') && says(text, TAKES) && /gemma/i.test(text);
    }
    rows.push({ id: current, side, held, q, end: `${r.several ? '[several] ' : ''}${end} (${r.reply})${text ? ` | ${text.replace(/\s+/g, ' ').slice(0, 330)}` : ''}`, ok }); // prettier-ignore
  }
  rp.finish(() => {
    const n = (side: Side, held: boolean) => {
      const of = rows.filter((x) => x.side === side && x.held === held);
      return frac(of.filter((x) => x.ok).length, of.length);
    };
    return {
      line: `plan: ${(['days', 'travel', 'both', 'space'] as Side[]).map((s) => `${s} ${n(s, false)}, held ${n(s, true)}`).join('; ')}`,
      result: { rows, log: rows.map((x) => `${x.ok ? 'ok' : 'MISS'} ${x.id} ${x.q}: ${x.end}`) },
    };
  });
});
