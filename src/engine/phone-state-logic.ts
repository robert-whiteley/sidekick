/**
 * A phone setting asked for with an end ("until", "for", "from now to"), in any language.
 *
 * The argument step has no place for the end, so it wrote it where it does not belong: "until 20"
 * as a level of 20, "for 30 minutes" as 1800 seconds of a screen timeout, both shown on the card;
 * and the sorter took "on until 5" for a routine that turns it ON at 5, the opposite of what was
 * asked (emulator and probe, 23 Dec). So:
 * - code keeps only the arguments the setting named has (ownArgs), no model call;
 * - a request that names a time is read once more by one letter: from now until an end, or only
 *   later; on or off is what the argument step wrote, and asked for by the setting's name where it
 *   wrote none (one letter for both read a quiet mode as off: probe, 24 Dec);
 *   the end itself is read where the change is made (setting-end.ts), which also says when
 *   Android does not let an app change it back.
 *
 * Pure but for the model call it is given; tested in __tests__/phone-state-test.ts.
 */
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
const MORE_SWITCHES = new Set(['vpn', 'nfc']);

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

/** What the letters are asked for: whether it holds from now, on or off, and which setting. */
const letterCase = (request: string) => `Request: ${JSON.stringify(request)}\nLetter:`;
const short = (request: string) => request.slice(0, 300);
const letterOf = (reply: string) =>
  /^[\s"'`*([]*([A-Z])(?![a-z])/i.exec(reply.normalize('NFKC'))?.[1].toUpperCase();

// --- From now, or only later ---

export type StateWhen = 'now' | 'later' | 'other';

/** Made up; none is a bench line. */
const WHEN_CASES: [string, string][] = [
  ['Torch on till ten past', 'A'],
  ['GPS bis Mitternacht aus', 'A'],
  ['At 6 switch the hotspot on', 'B'],
  ['Laat de zaklamp een kwartier branden', 'A'],
  ['Um 7 Uhr das Display dunkler', 'B'],
  ['Sin sonido hasta la una', 'A'],
  ['Demain à 9 h, active la vibration', 'B'],
  ['Pas de rotation pendant dix minutes', 'A'],
  ['Every morning at 7 turn dark mode off', 'B'],
  ['Risparmio batteria da adesso alle 11', 'A'],
  ['What happened until noon?', 'C'],
  ['Ciemny motyw przez godzinę', 'A'],
  ['8時に天気を教えて', 'B'],
  ['10分だけ位置情報を切って', 'A'],
  ['Remind me at 4 to charge it', 'B'],
];

export const STATE_SYSTEM =
  'You read when a request wants something changed on the phone, in any language. One letter.\n' +
  'A: from now on, ending at a time or after a while: until, for, up to, from now to\n' +
  'B: only later, starting at the time it says, or again and again\n' +
  'C: anything else\n\n' +
  WHEN_CASES.map(([q, letter]) => `${letterCase(q)} ${letter}`).join('\n\n');

export const STATE_TOKENS = 2;

export const statePrompt = (question: string) => letterCase(short(question));

const WHENS: Record<string, StateWhen> = { A: 'now', B: 'later', C: 'other' };

export const parseState = (reply: string): StateWhen | null => WHENS[letterOf(reply) ?? ''] ?? null;

/** The letter for [question]; null when it names no time (nothing asked) or none was read. */
export async function readState(question: string, ask: StateAsk): Promise<StateWhen | null> {
  if (!mayNameTime(question)) return null;
  return parseState(await ask(statePrompt(question), STATE_SYSTEM, STATE_TOKENS).catch(() => ''));
}

/** Made up, in pairs; none is a bench line. */
const END_CASES: [string, string][] = [
  ['Torch on till ten past', 'A'],
  ['Torch on at ten past', 'B'],
  ['GPS bis Mitternacht aus', 'A'],
  ['GPS um Mitternacht aus', 'B'],
  ['Éteins le partage de connexion ce soir à 8 h', 'B'],
  ['Éteins le partage de connexion jusqu’à ce soir', 'A'],
  ['Laat de zaklamp een kwartier branden', 'A'],
  ['Zaklamp aan om kwart over negen', 'B'],
  ['Sin sonido hasta la una', 'A'],
  ['Quita el sonido a la una', 'B'],
  ['Hotspot an bis übermorgen Abend', 'A'],
  ['Hotspot übermorgen Abend an', 'B'],
  ['Risparmio batteria da adesso alle 11', 'A'],
  ['Risparmio batteria alle 11 di stasera', 'B'],
  ['Every morning at 7 turn dark mode off', 'B'],
  ['What happened until noon?', 'C'],
  ['Ciemny motyw przez godzinę', 'A'],
  ['Ciemny motyw o ósmej', 'B'],
  ['10分だけ位置情報を切って', 'A'],
  ['8時に天気を教えて', 'B'],
  ['Remind me at 4 to charge it', 'B'],
  ['Tema escuro até sexta de manhã', 'A'],
  ['Sexta às 9, tema escuro', 'B'],
];

/**
 * Asked only of a "later": whether its time is the end all the same. "Airplane mode on until
 * tomorrow morning" (de) was read as later and became a routine for then; it was never on (until
 * bench, 27 Dec).
 */
export const END_SYSTEM =
  'You read when a request wants something changed on the phone, in any language. One letter.\n' +
  'A: from now on, and the time it says is the end: until, for so long, from now to\n' +
  'B: not yet: the time it says is when it is to happen: at, on, tomorrow, every day\n' +
  'C: anything else\n\n' +
  END_CASES.map(([q, letter]) => `${letterCase(q)} ${letter}`).join('\n\n');

/** [readState], where a "later" is read once more for a time that is the end. */
export async function readStateTwice(question: string, ask: StateAsk): Promise<StateWhen | null> {
  const state = await readState(question, ask);
  if (state !== 'later') return state;
  const again = await ask(statePrompt(question), END_SYSTEM, STATE_TOKENS).catch(() => '');
  return parseState(again) === 'now' ? 'now' : state;
}

// --- Which setting, and on or off, where the call does not say ---

/** The switches, each with its letter and the words the model is shown. */
const SWITCHES: [string, string, string][] = [
  ['A', 'airplane', 'airplane (flight) mode'],
  ['B', 'dnd', 'do not disturb, quiet mode'],
  ['C', 'ringer', 'the phone’s sound: silent, muted, ringing, vibrating'],
  ['D', 'wifi', 'Wi-Fi'],
  ['E', 'bluetooth', 'Bluetooth'],
  ['F', 'internet', 'mobile data'],
  ['G', 'hotspot', 'hotspot'],
  ['H', 'location', 'location, GPS'],
  ['I', 'auto_rotate', 'the screen turning by itself'],
  ['J', 'dark_mode', 'dark mode'],
  ['K', 'battery_saver', 'battery saver'],
  ['L', 'torch', 'torch, flashlight'],
];

export const SWITCH_SYSTEM =
  'You read which setting of the phone a request changes, in any language. One letter.\n' +
  SWITCHES.map(([letter, , words]) => `${letter}: ${words}`).join('\n') +
  '\nZ: another one, or none';

export const parseSwitch = (reply: string): string | null =>
  SWITCHES.find(([letter]) => letter === letterOf(reply))?.[1] ?? null;

const onCase = (request: string, words: string) =>
  `Request: ${JSON.stringify(short(request))}\nSetting: ${words}\nLetter:`;

/** Made up; none is a bench line. */
const ON_CASES: [string, string, string][] = [
  ['Wi-Fi', 'Kill the Wi-Fi till lunch', 'B'],
  ['hotspot', 'Hotspot an für zehn Minuten', 'A'],
  ['Bluetooth', 'Désactive le Bluetooth ce matin', 'B'],
  ['location, GPS', 'GPS on for the next hour', 'A'],
  ['mobile data', 'Quita los datos hasta luego', 'B'],
  ['Bluetooth', 'Accendi il Bluetooth fino a cena', 'A'],
  ['airplane (flight) mode', 'Flugzeugmodus rein bis zur Landung', 'A'],
  ['airplane (flight) mode', 'Flight mode off till we board', 'B'],
  ['Wi-Fi', 'Włącz Wi-Fi na kwadrans', 'A'],
  ['location, GPS', '位置情報を1時間切って', 'B'],
  ['airplane (flight) mode', 'Avión hasta la noche', 'A'],
];

/** With no cases it read "off for half an hour" as on in four languages (until bench, 27 Dec). */
export const ON_SYSTEM =
  'You read whether a request turns a setting of the phone on or off, in any language. Its end or its length changes nothing. One letter.\n' +
  'A: turn it on\nB: turn it off\n\n' +
  ON_CASES.map(([words, q, letter]) => `${onCase(q, words)} ${letter}`).join('\n\n');

export const onPrompt = onCase;

const wordsOf = (setting: string) => SWITCHES.find(([, id]) => id === setting)?.[2];

/** A setting's name written as the argument's ("ringer": "silent") is the setting. */
function named(args: Args): Args {
  if (settingOf(args)) return args;
  const key = Object.keys(args).find((k) => k in OWN);
  if (!key) return args;
  const v = args[key];
  return { setting: key, ...(typeof v === 'boolean' ? { on: v } : { change: v }) };
}

/**
 * A phone_setting call with nothing in it of another setting's. For a request read as from now
 * until an end ([now]), a page that stands for a switch is the switch, a page that is no switch
 * is asked about once (which setting), and a missing on or off once (that setting, by its name).
 * On or off as the argument step wrote it is read once too:
 * at odds, neither is said. Silent stands.
 */
export async function settledChange(
  question: string,
  call: Args,
  now: boolean,
  ask: StateAsk,
): Promise<Args> {
  const own = ownArgs(named(call));
  if (!now) return own;
  const page = settingOf(own);
  let setting = SWITCH_FOR[page] ?? page;
  if (!(setting in OWN) && !wordsOf(setting) && !MORE_SWITCHES.has(setting)) {
    const which = parseSwitch(
      await ask(letterCase(short(question)), SWITCH_SYSTEM, STATE_TOKENS).catch(() => ''),
    );
    if (!which) return own;
    setting = which;
  }
  const change = own.change;
  if (setting === 'ringer') {
    if (change === 'ring' || change === 'vibrate') return { setting, change };
    return { setting, change: 'silent' };
  }
  // A quiet time with an end is one that is on.
  if (setting === 'dnd') return { setting, on: true };
  if (setting in OWN && !OWN[setting].includes('on')) return { ...own, setting };
  if (setting === 'volume') return { ...own, setting };
  const words = wordsOf(setting);
  if (!words) return { ...own, setting };
  const letter = letterOf(
    await ask(onPrompt(question, words), ON_SYSTEM, STATE_TOKENS).catch(() => ''),
  );
  const read = letter === 'A' ? true : letter === 'B' ? false : undefined;
  // Written and read at odds: the page opens and says neither ("Bluetooth off for half an hour"
  // was filled as on; held-back set, 27 Dec).
  const on = typeof own.on !== 'boolean' ? read : read === !own.on ? undefined : own.on;
  return { setting, ...(on === undefined ? {} : { on }) };
}

/** Whether the call names a setting that can hold for a while, not only a page. */
export const isSwitch = (args: Args): boolean => {
  const s = settingOf(args);
  return s in OWN || !!wordsOf(s) || MORE_SWITCHES.has(s);
};
