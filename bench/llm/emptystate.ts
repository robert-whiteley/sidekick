/**
 * Questions about alarms, timers, reminders and events when there are none: the sorter, the check,
 * then the argument step, as the app runs them, to see which call each question becomes. What a
 * call says with nothing set is the tools' own code (tools.ts, kept-state.ts), unit-tested; a
 * question no tool is picked for is answered by the model, and is counted "words". A call that would
 * start or stop something is "wrong", one that
 * reads something else "elsewhere". The first held-out set (14 of 17; two timer questions made no
 * call, and one alarm question went to the time in a place) is a tuning set since. By name only (bench=emptystate).
 */
import { decideRequest } from '@/engine/decide';
import { fillCall } from '@/engine/fill-call';
import { askLlm } from '@/engine/llm';

import { frac, Replay } from './replay';

jest.mock('../../modules/sidekick-native', () => ({ __esModule: true, default: {} }));
jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

const NOW = new Date('2026-12-05T10:00:00');
/** [what is asked about, held out, question]. */
const CASES: ['alarm' | 'timer' | 'reminder' | 'event', boolean, string][] = [
  ['alarm', false, 'What time am I being woken up tomorrow?'],
  ['alarm', false, 'Do I have an alarm on?'],
  ['alarm', false, 'Wann klingelt mein Wecker?'],
  ['alarm', false, 'À quelle heure sonne mon réveil ?'],
  ['alarm', false, 'O której zadzwoni mój budzik?'],
  ['alarm', false, 'Is anything going to wake me in the morning?'],
  ['alarm', false, '¿A qué hora me suena la alarma?'],
  ['alarm', false, 'Hoe laat gaat mijn wekker?'],
  ['alarm', false, '次のアラームは何時？'],
  ['alarm', false, 'La sveglia è impostata?'],
  ['timer', false, 'How long is left on my timer?'],
  ['timer', false, 'Is a timer running?'],
  ['timer', false, 'Wie lange läuft der Timer noch?'],
  ['timer', false, 'Il reste combien sur le minuteur ?'],
  ['timer', false, 'When will the timer finish?'],
  ['timer', false, '¿Cuánto le queda al temporizador?'],
  ['timer', false, 'Loopt er nog een timer?'],
  ['timer', false, 'タイマーはあと何分？'],
  ['reminder', false, 'When is my next reminder?'],
  ['reminder', false, 'What are you going to remind me about today?'],
  ['reminder', false, 'Welche Erinnerungen habe ich?'],
  ['reminder', false, 'Quels rappels sont prévus ?'],
  ['reminder', false, 'Have I got any reminders set?'],
  ['reminder', false, '¿Qué recordatorios tengo?'],
  ['reminder', false, 'Jakie mam przypomnienia?'],
  ['reminder', false, 'Ho dei promemoria per oggi?'],
  ['event', false, 'When does my next meeting start?'],
  ['event', false, 'Anything on tomorrow?'],
  ['event', false, 'Wann ist mein nächster Termin?'],
  ['event', false, 'J’ai quelque chose de prévu vendredi ?'],
  ['event', false, 'What is my first appointment on Monday?'],
  ['event', false, '¿Tengo alguna cita mañana?'],
  ['event', false, 'Wat staat er morgen in mijn agenda?'],
  ['event', false, '今日の予定は？'],
  ['alarm', true, 'Did I remember to set my alarm?'],
  ['alarm', true, 'Quand est-ce que mon alarme sonne ?'],
  ['alarm', true, 'Ist für morgen ein Wecker gestellt?'],
  ['alarm', true, 'Que horas toca o despertador?'],
  ['timer', true, 'Has my timer run out yet?'],
  ['timer', true, 'Hoeveel minuten staan er nog op de timer?'],
  ['timer', true, 'Czy minutnik jeszcze chodzi?'],
  ['timer', true, 'Quanto manca al timer?'],
  ['timer', true, 'Ainda falta muito no temporizador?'],
  ['reminder', true, 'Is there something I should be reminded of this week?'],
  ['reminder', true, 'Welke herinneringen staan er nog?'],
  ['reminder', true, 'Quais são os meus lembretes?'],
  ['reminder', true, 'リマインダーはある？'],
  ['event', true, 'Am I meeting anyone on Thursday?'],
  ['event', true, 'Quand est mon prochain rendez-vous ?'],
  ['event', true, 'Kiedy mam następne spotkanie?'],
  ['event', true, 'Ho impegni sabato?'],
];

/** The calls whose reading holds the answer. */
const READS: Record<string, string[]> = {
  alarm: ['alarm', 'phone_info'],
  timer: ['timer'],
  reminder: ['todo_list', 'reminder', 'recap', 'routine'],
  event: ['calendar', 'recap'],
};

test('emptystate', async () => {
  const rp = new Replay();
  let current = '';
  jest.mocked(askLlm).mockImplementation(async (prompt, _image, _onText, opts) => {
    const text = await rp.ask(current)(prompt, opts?.system ?? '', opts?.maxTokens ?? 0);
    return { text } as Awaited<ReturnType<typeof askLlm>>;
  });
  const ask = async (p: string, system: string, maxTokens: number) =>
    (await askLlm(p, null, () => {}, { system, maxTokens })).text;
  const rows: { id: string; about: string; held: boolean; q: string; end: string; kind: string }[] = []; // prettier-ignore
  for (const [i, [about, held, q]] of CASES.entries()) {
    if (held && process.env.BENCH_NO_HELD === '1') continue;
    current = `${held ? 'held-' : ''}${about}-${i}`;
    const { decision } = await decideRequest(q, {});
    let end = decision.kind === 'do' ? decision.tool : `${decision.kind}${decision.kind === 'answer' && decision.memory ? ' memory' : ''}`; // prettier-ignore
    let kind = decision.kind === 'do' ? 'read' : 'words';
    if (decision.kind === 'do') {
      const f = await fillCall(q, decision.tool, { ask, now: NOW });
      const a = (f?.args ?? {}) as Record<string, unknown>;
      const none = !f?.tool || !!f.error || f.tool === 'none';
      end = `${none ? `${decision.tool}: no call` : f!.tool} ${JSON.stringify(a)}`;
      const kept = ['alarm', 'reminder', 'event', 'timer'].includes(decision.tool);
      const acts =
        ['alarm', 'timer'].includes(String(f?.tool)) &&
        (a.do !== undefined || a.time !== undefined || a.minutes !== undefined) &&
        !['next', 'show', 'left'].includes(String(a.do));
      // No call, or an alarm call with no time and no operation: the state is read (kept-state.ts).
      if (none || (f?.tool === 'alarm' && !a.time && !a.do)) kind = kept ? 'read' : 'no call';
      else if (
        acts ||
        ['reminder', 'event', 'delete_event', 'move_event'].includes(String(f?.tool))
      )
        kind = 'wrong';
      // Read, but not what was asked about (an alarm's time taken for the time in a place).
      else if (!READS[about].includes(String(f?.tool))) kind = 'elsewhere';
    }
    rows.push({ id: current, about, held, q, end, kind });
  }
  rp.finish(() => {
    const n = (about: string, held: boolean) => {
      const of = rows.filter((r) => r.about === about && r.held === held);
      return `${frac(of.filter((r) => r.kind === 'read').length, of.length)}`;
    };
    const line = ['alarm', 'timer', 'reminder', 'event']
      .map((a) => `${a} ${n(a, false)}, held ${n(a, true)}`)
      .join('; ');
    return {
      line: `emptystate, read from the phone: ${line}`,
      result: { rows, log: rows.map((r) => `${r.kind} ${r.id} ${r.q}: ${r.end}`) },
    };
  });
});
