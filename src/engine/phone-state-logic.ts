/**
 * A phone setting asked for with an end ("until", "for", "from now to"), in any language.
 *
 * The argument step has no place for the end, so it wrote it where it does not belong: "until 20"
 * as a level of 20, "for 30 minutes" as 1800 seconds of a screen timeout, both shown on the card;
 * and the sorter took "on until 5" for a routine that turns it ON at 5, the opposite of what was
 * asked (emulator and probe, 23 Dec). So:
 * - code keeps only the arguments the setting named has (ownArgs), no model call;
 * - a request that names a time is read once more by one letter: on now, off now, only later;
 *   the end itself is read where the change is made (setting-end.ts), which also says when
 *   Android does not let an app change it back.
 *
 * Pure but for the model call it is given; tested in __tests__/phone-state-test.ts.
 */
import { PANEL_STATE } from '@/integrations/phone-controls-logic';
import { mayNameTime } from '@/memory/moment-words';

type Args = Record<string, unknown>;
export type StateAsk = (prompt: string, system: string, tokens: number) => Promise<string>;

/** What each setting takes; a page of the phone's settings takes at most on or off. */
const OWN: Record<string, readonly string[]> = {
  torch: ['on'],
  volume: ['level', 'change', 'stream', 'on'],
  ringer: ['change', 'on'],
  dnd: ['on'],
  brightness: ['level', 'change'],
  auto_rotate: ['on'],
  screen_timeout: ['seconds'],
};

/** Pages that also stand for a switch the app has itself: the switch, when a change is asked. */
const SWITCH_FOR: Record<string, string> = { do_not_disturb: 'dnd', sound: 'ringer' };

/** Pages that are one switch, though the phone's state of it is not read. */
const MORE_SWITCHES = new Set(['hotspot', 'vpn', 'data_usage']);

const settingOf = (args: Args) => (typeof args.setting === 'string' ? args.setting : '');

/** [args] with nothing in it that is another setting's: no level of airplane mode. */
export function ownArgs(args: Args): Args {
  const setting = settingOf(args);
  if (!setting) return args;
  const own = OWN[setting] ?? (setting in SWITCH_FOR ? ['on', 'change'] : ['on']);
  return Object.fromEntries(
    Object.entries(args).filter(([k]) => k === 'setting' || own.includes(k)),
  );
}

export type StateDo = 'on' | 'off' | 'later' | 'other';

const stateCase = (request: string) => `Request: ${JSON.stringify(request)}\nLetter:`;

/** Made up; none is a bench line. */
const CASES: [string, string][] = [
  ['Torch on till ten past', 'A'],
  ['GPS bis Mitternacht aus', 'B'],
  ['At 6 switch the hotspot on', 'C'],
  ['Laat de zaklamp een kwartier branden', 'A'],
  ['Sin sonido hasta la una', 'B'],
  ['Demain à 9 h, active la vibration', 'C'],
  ['Pas de rotation pendant dix minutes', 'B'],
  ['Every morning at 7 turn dark mode off', 'C'],
  ['Risparmio batteria da adesso alle 11', 'A'],
  ['What happened until noon?', 'D'],
  ['Telefon bis halb vier stumm', 'B'],
  ['Ciemny motyw przez godzinę', 'A'],
  ['8時に天気を教えて', 'C'],
  ['10分だけ位置情報を切って', 'B'],
  ['Remind me at 4 to charge it', 'C'],
];

export const STATE_SYSTEM =
  'You read when a request wants a phone’s setting changed, in any language. One letter.\n' +
  'A: a setting or mode ON from now, until a time, for a while or up to a time\n' +
  'B: a setting OFF, or the phone silent, from now, until a time, for a while or up to a time\n' +
  'C: something to happen only later, at a time it says, or again and again\n' +
  'D: anything else\n\n' +
  CASES.map(([q, letter]) => `${stateCase(q)} ${letter}`).join('\n\n');

export const STATE_TOKENS = 2;

export const statePrompt = (question: string) => stateCase(question.slice(0, 300));

const LETTERS: Record<string, StateDo> = { A: 'on', B: 'off', C: 'later', D: 'other' };

export function parseState(reply: string): StateDo | null {
  const m = /^[\s"'`*([]*([ABCD])(?![a-z])/i.exec(reply.normalize('NFKC'));
  return m ? LETTERS[m[1].toUpperCase()] : null;
}

/** The letter for [question]; null when it names no time (nothing asked) or none was read. */
export async function readState(question: string, ask: StateAsk): Promise<StateDo | null> {
  if (!mayNameTime(question)) return null;
  return parseState(await ask(statePrompt(question), STATE_SYSTEM, STATE_TOKENS).catch(() => ''));
}

/**
 * A phone_setting call with its strays dropped and, for a request read as [state] on or off from
 * now, that change in it: a page that stands for a switch is the switch.
 */
export function stated(args: Args, state: StateDo | null): Args {
  const own = ownArgs(args);
  const page = settingOf(own);
  if (state !== 'on' && state !== 'off') return own;
  const setting = SWITCH_FOR[page] ?? page;
  const on = state === 'on';
  if (setting === 'ringer') {
    // Silent or vibrating is the phone's sound off; the mode the argument step wrote stands.
    const change = own.change;
    if (change === 'silent' || change === 'vibrate') return { setting, change };
    // "Silent mode on" is on by its words and off by its sound: a call with no mode is silent.
    return { setting, change: page === 'ringer' && change === 'ring' && on ? 'ring' : 'silent' };
  }
  if (setting === 'volume' || setting === 'brightness' || setting === 'screen_timeout') return own;
  if (setting in OWN || setting in PANEL_STATE || MORE_SWITCHES.has(setting))
    return { setting, on };
  return own;
}
