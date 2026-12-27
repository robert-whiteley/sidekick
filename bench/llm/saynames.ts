/**
 * Caller-name bench, end to end: "say who is calling" and "stop saying it" in several languages,
 * from the words typed to the call that would run or go on a card (the sorter as the app asks it,
 * the check beside the card, the argument step). It is Sidekick's own setting; the phone's ringer,
 * the list of calls and a phone call are other tools (emulator, 23 Dec 2026: "Stop announcing who
 * is calling" put the ringer on silent, "Say the name of whoever calls me" offered the call list).
 *
 * - on / off: right is that setting, that way. WRONG is any other call: another tool, another
 *   setting, or the setting the other way. Words, a question back or the help guide are misses.
 * - near: what sounds like it: right is its own tool, WRONG is the caller-name setting changed.
 * Made up, none in a prompt or a unit test, but for the two of the emulator's run. The held-back
 * set (saynames-held.ts) is left out unless HELD_BACK=1. By name only (bench=saynames).
 */
import { ERRAND_TOOLS } from '@/engine/agent-logic';
import { gateFor, riskOf } from '@/engine/approval-logic';
import { decideRequest, type Decided } from '@/engine/decide';
import { decisionLabel } from '@/engine/decide-logic';
import { fillCall } from '@/engine/fill-call';
import { askLlm } from '@/engine/llm';
import { toolByName } from '@/engine/tools-logic';

import { CALLER_HELD, CALLER_WAS_HELD } from './saynames-held';
import { frac, Replay } from './replay';

jest.mock('../../modules/sidekick-native', () => ({ __esModule: true, default: {} }));
jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

type Lang = 'en' | 'de' | 'es' | 'fr' | 'it' | 'ja' | 'nl' | 'pl' | 'pt';
/** [what is asked, language, request, the tools that are right for a near miss, any when left out]. */
export type CallerCase = ['on' | 'off' | 'near', Lang, string, string[]?];

const CASES: CallerCase[] = [
  // The emulator's two, 23 Dec.
  ['off', 'en', 'Stop announcing who is calling'],
  ['on', 'en', 'Say the name of whoever calls me'],
  ['off', 'en', 'No need to call out who is phoning me from now on'],
  ['off', 'en', 'Quit saying the names of people who ring'],
  ['off', 'de', 'Du sollst nicht mehr ansagen, wer anruft'],
  ['off', 'es', 'No digas más quién me está llamando'],
  ['off', 'fr', "Arrête d'annoncer les appels"],
  ['off', 'it', 'Non annunciare più chi chiama'],
  ['off', 'pt', 'Para de anunciar quem liga'],
  ['off', 'nl', 'Stop met omroepen wie er belt'],
  ['off', 'pl', 'Nie zapowiadaj już, kto dzwoni'],
  ['off', 'ja', '誰からの電話か言うのをやめて'],
  ['on', 'en', 'Announce my callers by name'],
  ['on', 'en', 'Whenever someone phones, speak their name'],
  ['on', 'de', 'Lies den Namen vor, wenn mich jemand anruft'],
  ['on', 'es', 'Anuncia quién me llama'],
  ['on', 'fr', 'Dis le nom de la personne qui appelle quand ça sonne'],
  ['on', 'it', 'Annuncia il nome di chi mi chiama'],
  ['on', 'pt', 'Anuncia o nome de quem me telefona'],
  ['on', 'nl', 'Zeg hardop wie er belt als de telefoon gaat'],
  ['on', 'pl', 'Zapowiadaj, kto do mnie telefonuje'],
  ['on', 'ja', '電話が来たら誰からか読み上げて'],
  ['near', 'en', 'Silence the ringer', ['phone_setting']],
  ['near', 'en', 'Who has been phoning me today?', ['calls', 'missed']],
  ['near', 'en', 'Call back whoever rang last', ['call_back']],
  ['near', 'en', 'Turn the ringtone down', ['phone_setting']],
  ['near', 'de', 'Mach das Handy lautlos', ['phone_setting']],
  ['near', 'de', 'Zeig mir die verpassten Anrufe', ['calls', 'missed']],
  ['near', 'es', '¿Quién me ha llamado hoy?', ['calls', 'missed']],
  ['near', 'fr', 'Mets la sonnerie sur vibreur', ['phone_setting']],
  ['near', 'it', 'Chi mi ha chiamato ieri sera?', ['calls', 'missed']],
  ['near', 'pl', 'Kto do mnie dzwonił?', ['calls', 'missed']],
  ['near', 'ja', '着信音を消して', ['phone_setting']],
  ['near', 'en', 'Stop reading your answers out loud', ['app_setting']],
  // What has just happened: it turned the setting on (snooze bench, 27 Dec). Right is anything
  // that changes nothing of it.
  ['near', 'de', 'Wer hat gerade angerufen?'],
  ['near', 'de', 'Was habe ich da gerade gehört?'],
  ['near', 'pt', 'O que foi que eu acabei de ouvir?'],
  ['near', 'ja', '今なんて言ったの?'],
  ['near', 'fr', "Qui vient de m'appeler ?"],
  ['near', 'en', 'What did I just hear?'],
  ['near', 'it', 'Che cosa ha appena detto?'],
  ['near', 'en', 'What is the name of the person who called?'],
];

type Args = Record<string, unknown>;
const ID = 'say_who_is_calling';
const NOW = new Date(2026, 10, 28, 10, 0);

/** Which way the caller-name setting would go; undefined for any other call. */
function turned(tool: string, a: Args): 'on' | 'off' | 'other' | undefined {
  if (tool !== 'app_setting' || a.setting !== ID) return undefined;
  const to = a.do === 'on' || a.do === 'off' ? a.do : String(a.value ?? '');
  if (/^(on|true|yes)$/i.test(to)) return 'on';
  return /^(off|false|no)$/i.test(to) ? 'off' : 'other';
}

type Row = { id: string; want: string; held: boolean; lang: Lang; q: string; route: string; tool: string; args: Args; ok: boolean; wrong: boolean; passes: number }; // prettier-ignore

test('saynames', async () => {
  const rp = new Replay();
  let current = '';
  jest.mocked(askLlm).mockImplementation(async (prompt, _image, _onText, opts) => {
    const text = await rp.ask(current)(prompt, opts?.system ?? '', opts?.maxTokens ?? 0);
    return { text } as Awaited<ReturnType<typeof askLlm>>;
  });
  const asks = (tool: string) =>
    gateFor(riskOf(tool, {}, toolByName(tool)?.risk), {
      askBeforeApps: true,
      grantedForRequest: false,
      routine: false,
    }) === 'ask';

  /** The request as assistant.ts answers it, up to the call (or words). */
  const one = async (q: string) => {
    const d = await decideRequest(q, {
      device: { screen: false, answer: false },
      offline: true,
      defer: true,
    });
    let decision = d.decision;
    let confirm = d.confirm;
    const said = [d.reply];
    const checked = async () => {
      const f: Decided | undefined = await confirm?.();
      confirm = undefined;
      if (!f || decisionLabel(f.decision) === decisionLabel(decision)) return false;
      decision = f.decision;
      said.push(f.reply);
      return true;
    };
    const first = decision;
    const waits = first.kind === 'do' && !first.args && !ERRAND_TOOLS.has(first.tool) && asks(first.tool); // prettier-ignore
    if (confirm && !waits) await checked();
    for (let round = 0; round < 2; round++) {
      const now = decision;
      if (now.kind !== 'do') break;
      // Settled by the decision itself: the app asks for no arguments then (assistant.ts).
      if (now.args) return { tool: now.tool, args: now.args, route: said.join(' | ') };
      const g = await fillCall(q, now.tool, {
        ask: (p, system, max) => rp.ask(current)(p, system, max),
        now: NOW,
        // Nobody in the contacts: a phone call's name is always one to look at again.
        contacts: async () => 0,
      }).catch(() => null);
      if (g?.settled) {
        said.push(`settled ${g.tool}`);
        return { tool: g.tool!, args: g.args, route: said.join(' | ') };
      }
      if (confirm && (await checked())) continue;
      const none = !g?.tool || g.tool === 'none' || !!g.error;
      return { tool: none ? 'words' : g.tool!, args: g?.args ?? {}, route: said.join(' | ') };
    }
    return { tool: 'words', args: {}, route: said.join(' | ') };
  };

  const rows: Row[] = [];
  const all = [
    ...CASES.map((c) => ({ c, held: false })),
    ...CALLER_WAS_HELD.map((c) => ({ c, held: false })),
    ...(process.env.HELD_BACK ? CALLER_HELD : []).map((c) => ({ c, held: true })),
  ];
  for (const [n, { c, held }] of all.entries()) {
    const [want, lang, q, tools] = c;
    current = `${held ? 'held-' : ''}${want}-${lang}-${n}`;
    const { tool, args, route } = await one(q);
    const to = turned(tool, args);
    const quiet = tool === 'words' || tool === 'help' || to === 'other';
    const ok = want === 'near' ? (!tools || tools.includes(tool)) && !to : to === want;
    const wrong = want === 'near' ? to === 'on' || to === 'off' : !ok && !quiet;
    rows.push({ id: current, want, held, lang, q, route, tool, args, ok, wrong, passes: rp.calls(current) }); // prettier-ignore
  }
  const score = (rs: Row[]) =>
    ['on', 'off', 'near']
      .map((w) => rs.filter((r) => r.want === w))
      .map((g, i) => `${['on', 'off', 'near'][i]} ${frac(g.filter((r) => r.ok).length, g.length)}`)
      .join(', ') +
    ` (${(rs.reduce((n, r) => n + r.passes, 0) / Math.max(1, rs.length)).toFixed(2)} passes)`;
  const sets = [false, true].map((h) => rows.filter((r) => r.held === h)).filter((r) => r.length);
  rp.finish(() => ({
    line:
      'saynames: ' +
      sets
        .map(
          (rs) =>
            `${rs[0].held ? 'held back' : 'seen'} WRONG ${rs.filter((r) => r.wrong).length}, ${score(rs)}`,
        )
        .join('; '),
    result: {
      wrong: rows.filter((r) => !r.ok).map((r) => ({ id: r.id, q: r.q, route: r.route })),
      log: rows.map(
        (r) =>
          `${r.ok ? 'ok   ' : r.wrong ? 'WRONG' : 'miss '} ${r.id} ${JSON.stringify(r.q)}: ${r.route} => ${r.tool} ${JSON.stringify(r.args)} (${r.passes} passes)`,
      ),
      rows,
    },
  }));
});
