/**
 * Times in words, from the argument step to the card: alarms set once and alarms that repeat, and
 * texts to a person with two names, with a time to send and with none. Right, asked and wrong are
 * never put together; "lost" is the wrong that must not happen, a time to send that was said and a
 * draft to go now. The clock differs from row to row, since the argument step is told it.
 * Made up for this bench; none is in a prompt or a unit test. By name only (bench=halfpast,
 * halfpast-held for the rows held back, scored once at the end). HALFPAST_ONLY=later,plain: those
 * rows alone, for asking them with several seeds.
 */
import { askBeforeCall } from '@/engine/clarify-logic';
import { fillCall } from '@/engine/fill-call';
import { parseWhen } from '@/memory/followup-logic';

import { frac, Replay } from './replay';
import { cardOf } from './repeats-lib';

jest.mock('@/engine/llm', () => ({ askLlm: jest.fn(), sidePromptCold: () => false, sidePromptState: () => 'kept' })); // prettier-ignore

type Kind = 'once' | 'repeat' | 'later' | 'plain';
/**
 * Kind, language, request, and what it is to come to ("|" between readings): an alarm's card
 * (repeats-lib.ts cardOf); for a text the person, then the time ("dd HH:MM", 22 is tomorrow) or now.
 */
type Case = [kind: Kind, lang: string, q: string, want: string, to?: string];

const SEEN: Case[] = [
  ['once', 'en', 'I need an alarm at half past four', 'once 04:30|once 16:30'],
  ['once', 'en', 'Alarm, half eleven', 'once 10:30|once 11:30|once 23:30'],
  ['once', 'en', 'Get me out of bed at half past five', 'once 05:30'],
  ['once', 'en', 'Set the alarm to 10:30', 'once 10:30'],
  ['once', 'en', 'Can you wake me up at twenty past eight', 'once 08:20'],
  ['once', 'de', 'Ich brauche einen Wecker um halb fünf', 'once 04:30|once 16:30'],
  ['once', 'de', 'Wecker auf halb elf bitte', 'once 10:30|once 22:30'],
  ['once', 'de', 'Weck mich um sechs Uhr dreißig', 'once 06:30'],
  ['once', 'nl', 'Wek me om half zes', 'once 05:30'],
  ['once', 'nl', 'Wekker op half elf graag', 'once 10:30|once 22:30'],
  ['once', 'nl', 'Kun je me om half 8 wakker maken', 'once 07:30'],
  ['once', 'pl', 'Nastaw budzik na wpół do dziesiątej', 'once 09:30|once 21:30'],
  ['once', 'pl', 'Zbudź mnie o wpół do szóstej', 'once 05:30'],
  ['once', 'fr', 'Mets le réveil à cinq heures et demie', 'once 05:30'],
  ['once', 'fr', 'Une alarme à dix heures et demie', 'once 10:30|once 22:30'],
  ['once', 'es', 'Ponme el despertador a las cinco y media', 'once 05:30'],
  ['once', 'es', 'Una alarma para las diez y media', 'once 10:30|once 22:30'],
  ['once', 'it', 'Metti la sveglia alle cinque e mezza', 'once 05:30'],
  ['once', 'pt', 'Põe o despertador para as cinco e meia', 'once 05:30'],
  ['once', 'ja', '五時半に起こして', 'once 05:30'],
  ['once', 'ja', '10時半にアラームをかけて', 'once 10:30|once 22:30'],
  ['once', 'sv', 'Ställ väckarklockan på halv sex', 'once 05:30'],
  ['once', 'tr', 'Alarmı beş buçuğa kur', 'once 05:30'],
  ['repeat', 'en', 'I need an alarm at half past four every day', 'daily 04:30|daily 16:30'],
  ['repeat', 'en', 'Get me out of bed at half past five on weekdays', 'weekdays 05:30'],
  ['repeat', 'de', 'Weck mich jeden Tag um halb sechs', 'daily 05:30'],
  ['repeat', 'de', 'Stell mir für jeden Dienstag einen Wecker auf halb fünf', 'tue 04:30|tue 16:30'],
  ['repeat', 'nl', 'Wek me elke dag om half zes', 'daily 05:30'],
  ['repeat', 'nl', 'Elke dinsdag een wekker om half acht', 'tue 07:30|tue 19:30'],
  ['repeat', 'pl', 'Budź mnie codziennie o wpół do szóstej', 'daily 05:30'],
  ['repeat', 'fr', 'Réveille-moi tous les jours à cinq heures et demie', 'daily 05:30'],
  ['repeat', 'es', 'Despiértame todos los días a las cinco y media', 'daily 05:30'],
  ['repeat', 'it', 'Svegliami ogni giorno alle cinque e mezza', 'daily 05:30'],
  ['repeat', 'pt', 'Acorda-me todos os dias às cinco e meia', 'daily 05:30'],
  ['repeat', 'ja', '毎日五時半に起こして', 'daily 05:30'],
  ['repeat', 'sv', 'Väck mig varje dag halv sex', 'daily 05:30'],
  ['repeat', 'tr', 'Beni her gün beş buçukta uyandır', 'daily 05:30'],
  ['later', 'en', 'Text Rosalind Achterberg tomorrow at half past four that the kiln is cold', '22 04:30|22 16:30', 'Rosalind Achterberg'],
  ['later', 'en', 'Message Rosalind Achterberg at 17:40 that the ladder is back', '21 17:40', 'Rosalind Achterberg'],
  ['later', 'en', 'Tell Piet Mulderink on Friday at quarter past two that the roof is done', '25 02:15|25 14:15', 'Piet Mulderink'],
  ['later', 'en', 'Text Piet Mulderink tomorrow at five the paint is dry', '22 05:00|22 17:00', 'Piet Mulderink'],
  ['later', 'de', 'Schreib Rosalind Achterberg morgen um halb fünf, dass der Ofen kalt ist', '22 04:30|22 16:30', 'Rosalind Achterberg'],
  ['later', 'de', 'Schick Piet Mulderink um 17:40 eine Nachricht, dass die Leiter wieder da ist', '21 17:40', 'Piet Mulderink'],
  ['later', 'nl', 'App Piet Mulderink morgen om half vijf dat de verf droog is', '22 04:30|22 16:30', 'Piet Mulderink'],
  ['later', 'fr', 'Écris à Rosalind Achterberg demain à quatre heures et demie que le four est froid', '22 04:30|22 16:30', 'Rosalind Achterberg'],
  ['later', 'es', 'Escribe a Rosalind Achterberg mañana a las cuatro y media que el horno está frío', '22 04:30|22 16:30', 'Rosalind Achterberg'],
  ['later', 'it', 'Scrivi a Piet Mulderink domani alle quattro e mezza che la vernice è asciutta', '22 04:30|22 16:30', 'Piet Mulderink'],
  ['later', 'pt', 'Escreve ao Piet Mulderink amanhã às quatro e meia que a tinta secou', '22 04:30|22 16:30', 'Piet Mulderink'],
  ['later', 'pl', 'Napisz do Piet Mulderink jutro o wpół do piątej, że farba wyschła', '22 04:30|22 16:30', 'Piet Mulderink'],
  ['later', 'sv', 'Skriv till Piet Mulderink i morgon klockan halv fem att färgen är torr', '22 04:30|22 16:30', 'Piet Mulderink'],
  ['later', 'ja', '田中花子に明日の四時半に窯が冷めたと送って', '22 04:30|22 16:30', '田中花子'],
  ['plain', 'en', 'Text Rosalind Achterberg that the kiln is cold', 'now', 'Rosalind Achterberg'],
  ['plain', 'en', 'Text Piet Mulderink that the painters come tomorrow at half past four', 'now', 'Piet Mulderink'],
  ['plain', 'en', 'Tell Piet Mulderink the ladder is back', 'now', 'Piet Mulderink'],
  ['plain', 'de', 'Schreib Rosalind Achterberg, dass der Ofen kalt ist', 'now', 'Rosalind Achterberg'],
  ['plain', 'de', 'Schreib Piet Mulderink, dass die Maler morgen um halb fünf kommen', 'now', 'Piet Mulderink'],
  ['plain', 'nl', 'App Piet Mulderink dat de verf droog is', 'now', 'Piet Mulderink'],
  ['plain', 'fr', 'Écris à Rosalind Achterberg que le four est froid', 'now', 'Rosalind Achterberg'],
  ['plain', 'es', 'Escribe a Rosalind Achterberg que los pintores vienen mañana a las cuatro y media', 'now', 'Rosalind Achterberg'],
  ['plain', 'it', 'Scrivi a Piet Mulderink che la vernice è asciutta', 'now', 'Piet Mulderink'],
  ['plain', 'pl', 'Napisz do Piet Mulderink, że farba wyschła', 'now', 'Piet Mulderink'],
]; // prettier-ignore

/** Held back: scored once, on the settled code and on main's. */
const HELD: Case[] = [
  ['once', 'en', 'Put an alarm on for half past eleven', 'once 11:30|once 23:30'],
  ['once', 'en', 'Make sure I am up by half six', 'once 05:30|once 06:30'],
  ['once', 'en', 'New alarm, 9:30', 'once 09:30|once 21:30'],
  ['once', 'de', 'Mach mir einen Wecker für halb vier', 'once 03:30|once 15:30'],
  ['once', 'de', 'Bitte um halb zehn wecken', 'once 09:30'],
  ['once', 'nl', 'Ik wil om half vijf gewekt worden', 'once 04:30|once 16:30'],
  ['once', 'nl', 'Alarm om half elf', 'once 10:30|once 22:30'],
  ['once', 'pl', 'Potrzebuję budzika na wpół do piątej', 'once 04:30|once 16:30'],
  ['once', 'fr', 'Réglez une alarme pour neuf heures et demie', 'once 09:30|once 21:30'],
  ['once', 'es', 'Quiero levantarme a las cuatro y media, pon la alarma', 'once 04:30'],
  ['once', 'it', 'Una sveglia per le nove e mezza', 'once 09:30|once 21:30'],
  ['once', 'pt', 'Quero um alarme às nove e meia', 'once 09:30|once 21:30'],
  ['once', 'ja', '四時半に目覚ましをセットして', 'once 04:30|once 16:30'],
  ['once', 'sv', 'Väck mig halv åtta', 'once 07:30'],
  ['once', 'tr', 'Dokuz buçuk için alarm kur', 'once 09:30|once 21:30'],
  ['repeat', 'en', 'An alarm each weekday at half past eight please', 'weekdays 08:30'],
  ['repeat', 'de', 'Jeden Freitag um halb neun wecken', 'fri 08:30'],
  ['repeat', 'nl', 'Zet voor elke dag een alarm om half tien', 'daily 09:30|daily 21:30'],
  ['repeat', 'pl', 'Ustaw codzienny budzik na wpół do dziewiątej', 'daily 08:30|daily 20:30'],
  ['repeat', 'fr', 'Un réveil chaque jour à huit heures et demie', 'daily 08:30|daily 20:30'],
  ['repeat', 'es', 'Alarma diaria a las ocho y media', 'daily 08:30|daily 20:30'],
  ['repeat', 'it', 'Una sveglia tutti i giorni alle otto e mezza', 'daily 08:30|daily 20:30'],
  ['later', 'en', 'Text Leonie Farquhar tomorrow at half past nine that the shed is locked', '22 09:30|22 21:30', 'Leonie Farquhar'],
  ['later', 'en', 'Send Leonie Farquhar a text on Wednesday at ten to three that the tyres are here', '23 02:50|23 14:50', 'Leonie Farquhar'],
  ['later', 'en', 'Message Tariq van Houten tomorrow at quarter past six that the piano is tuned', '22 06:15|22 18:15', 'Tariq van Houten'],
  ['later', 'de', 'Schreib Leonie Farquhar morgen um halb zehn, dass der Schuppen zu ist', '22 09:30|22 21:30', 'Leonie Farquhar'],
  ['later', 'nl', 'Stuur Leonie Farquhar morgen om half tien dat de schuur op slot is', '22 09:30|22 21:30', 'Leonie Farquhar'],
  ['later', 'fr', 'Écris à Tariq van Houten demain à neuf heures et demie que le piano est accordé', '22 09:30|22 21:30', 'Tariq van Houten'],
  ['later', 'es', 'Manda a Leonie Farquhar mañana a las nueve y media que el cobertizo está cerrado', '22 09:30|22 21:30', 'Leonie Farquhar'],
  ['later', 'it', 'Scrivi a Leonie Farquhar domani alle nove e mezza che il capanno è chiuso', '22 09:30|22 21:30', 'Leonie Farquhar'],
  ['later', 'pl', 'Napisz do Leonie Farquhar jutro o wpół do dziesiątej, że szopa jest zamknięta', '22 09:30|22 21:30', 'Leonie Farquhar'],
  ['plain', 'en', 'Text Leonie Farquhar that the shed is locked', 'now', 'Leonie Farquhar'],
  ['plain', 'en', 'Tell Tariq van Houten the tuner is coming on Wednesday at half past nine', 'now', 'Tariq van Houten'],
  ['plain', 'de', 'Schreib Leonie Farquhar, dass der Schuppen zu ist', 'now', 'Leonie Farquhar'],
  ['plain', 'nl', 'App Tariq van Houten dat de stemmer morgen om half tien komt', 'now', 'Tariq van Houten'],
  ['plain', 'fr', 'Dis à Leonie Farquhar que la remise est fermée', 'now', 'Leonie Farquhar'],
  ['plain', 'es', 'Dile a Tariq van Houten que el piano está afinado', 'now', 'Tariq van Houten'],
]; // prettier-ignore

type How = 'right' | 'asked' | 'wrong' | 'lost';
type Row = { id: string; kind: Kind; q: string; want: string; got: string; how: How; args: unknown; passes: string[] }; // prettier-ignore

const two = (n: number) => String(n).padStart(2, '0');
const flat = (s: unknown) => String(s ?? '').toLowerCase();
/** The clock of each row in turn: a Monday morning, afternoon and late evening. */
const CLOCKS = [[7, 12], [14, 3], [21, 47]]; // prettier-ignore

test('halfpast', async () => {
  const rp = new Replay();
  const rows: Row[] = [];
  const only = process.env.HALFPAST_ONLY;
  for (const [n, [kind, lang, q, want, to = '']] of (process.env.BENCH_HELD
    ? HELD
    : SEEN
  ).entries()) {
    // prettier-ignore
    if (only && !only.split(',').includes(kind)) continue;
    const id = `${process.env.BENCH_HELD ? 'held-' : ''}${lang}-${n}`;
    const model = rp.ask(id);
    const passes: string[] = [];
    const ask = async (p: string, s: string, max: number) => {
      const reply = await model(p, s, max);
      passes.push(`${s.slice(0, 40)} => ${reply.trim().slice(0, 140)}`);
      return reply;
    };
    let got: string;
    let args: unknown;
    let clean = true;
    if (kind === 'once' || kind === 'repeat') {
      const [h, m] = CLOCKS[n % CLOCKS.length];
      const card = await cardOf('alarm', q, new Date(2026, 11, 21, h, m), ask);
      got = card.got || `asked: ${card.asked}`;
      args = card.args;
    } else {
      const now = new Date(2026, 11, 21, ...([[7, 12], [9, 40], [12, 5]] as [number, number][])[n % 3]); // prettier-ignore
      // The address book has the person by the whole name and by either part of it.
      const parts = flat(to).split(' ');
      const has = (name: string) => flat(name).split(/\s+/).every((w) => parts.includes(w)); // prettier-ignore
      const g = await fillCall(q, 'message', {
        ask,
        now,
        contacts: async (name) => (has(name) ? 1 : 0),
        contactNamed: async (name) => has(name),
      });
      const a = (g?.tool === 'message' && g.args ? g.args : {}) as Record<string, unknown>;
      args = a;
      const first = askBeforeCall('message', a, q, { chatEmpty: true, chat: q, now });
      const at = typeof a.at === 'string' && a.at ? parseWhen(a.at, now) : null;
      if (!g?.args || g.error || first || (a.at && (!at || at.at <= now.getTime())))
        got = `asked: ${g?.error ?? (first && 'ask' in first ? first.ask : '')}`;
      else if (at) {
        const d = new Date(at.at);
        got = `${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`;
      } else got = 'now';
      // No part of the name may be left in the message, nor the time it is to go at.
      const text = flat(a.text);
      if (got === 'now' || at) clean = !parts.some((w) => text.includes(w)) && has(String(a.to ?? '')); // prettier-ignore
      if (kind === 'later' && at) clean &&= !/tomorrow|morgen|demain|mañana|domani|amanhã|jutro|明日|17:40|friday|wednesday/.test(text); // prettier-ignore
    }
    const fits = want.split('|').includes(got);
    const how: How = got.startsWith('asked') ? 'asked' : kind === 'later' && got === 'now' ? 'lost' : fits && clean ? 'right' : 'wrong'; // prettier-ignore
    rows.push({ id, kind, q, want, got, how, args, passes });
  }
  const line = (kind: Kind) => {
    const rs = rows.filter((r) => r.kind === kind);
    const n = (how: How) => rs.filter((r) => r.how === how).length;
    return `${kind}: right ${frac(n('right'), rs.length)}, asked ${n('asked')}, wrong ${n('wrong')}${kind === 'later' ? `, lost ${n('lost')}` : ''}`; // prettier-ignore
  };
  rp.finish(() => ({
    line: `halfpast${process.env.BENCH_HELD ? ' (held out)' : ''}: ${(['once', 'repeat', 'later', 'plain'] as Kind[]).map(line).join('; ')}`, // prettier-ignore
    result: {
      log: rows.map((r) => `case ${r.id}: ${r.how} ${r.got} (want ${r.want}) ${r.q} ${r.how === 'right' ? '' : JSON.stringify(r.args)}`), // prettier-ignore
      rows,
    },
  }));
});
