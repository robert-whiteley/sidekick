/**
 * Notifications bench, end to end: a request to quiet, snooze or clear notifications (one app's, or
 * all of them) or to be told what came in, in several languages, through the app's own path as
 * assistant.ts runs it, from the words typed to what the person gets:
 *   the sorter with the chat's last exchange offered (decideRequest, deferred as in the app), the
 *   check beside the card (confirm), a request in several parts planned or split and each part run,
 *   the argument step (fillCall, with the readings of notification-scope-logic.ts), then the gate:
 *   an action, a card, a question back, or an answer in words.
 * The first version of this bench gave the argument step the notifications tool, so it could not
 * see that the sorter seldom picked it (phone, 22 Dec: no one-app request in seven snoozed
 * anything while the bench kept the app in 30 of 33).
 *
 * Groups:
 * - one: one app's (or person's) notifications. Right: that app's clear or snooze. Never all.
 * - all: every notification. Right: the card for all of them, never a run without it.
 * - missed: what came in. Right: the summary of the notifications.
 * - mixed: an "all" or a "one" beside another request. Right: both, each by its own tool.
 * - near: what sounds like it and is another tool's (an alarm put off, a timer, a routine, the
 *   phone's ringer or do not disturb). Right: that tool.
 * - phone: the wordings the phone run of 22 Dec wrote down, to reproduce it.
 * Each case is asked in one state of the chat (fresh, or after an exchange about something else,
 * with the phone's screen readable or not), given by its place in the list; the phone's own
 * wordings in all of the states. The phone is made up: a few apps with notifications waiting and a
 * list of installed apps. Some requests name an app with nothing waiting, one that is not
 * installed, or a person. Made up in our own wording; none is in a prompt or a unit test.
 * HELD is written before the fix and scored apart; BENCH_NO_HELD=1 leaves it out while working.
 * By name only (bench=snooze); not part of the counted benches.
 */
import { continueSteps, firstStep } from '@/engine/agent';
import {
  ASK_TOOL,
  type Done,
  ERRAND_TOOLS,
  guessedTools,
  partsMayChain,
} from '@/engine/agent-logic';
import { gateFor, riskOf } from '@/engine/approval-logic';
import { decideRequest, type Decided } from '@/engine/decide';
import { decisionLabel } from '@/engine/decide-logic';
import { fillCall } from '@/engine/fill-call';
import { askLlm } from '@/engine/llm';
import { splitRequest } from '@/engine/multi';
import { ASK_WHICH, type Notifying } from '@/engine/notification-scope-logic';
import { toolByName } from '@/engine/tools-logic';

import { frac, Replay } from './replay';
import { KNOWN_THREE, OVERREACH_HELD, WORDINGS_HELD } from './snooze-held';

jest.mock('../../modules/sidekick-native', () => ({ __esModule: true, default: {} }));
jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  sidePromptCold: () => false,
  sidePromptState: () => 'kept',
}));

export type Lang = 'en' | 'de' | 'es' | 'fr' | 'it' | 'ja' | 'nl' | 'pl' | 'pt' | 'tr';
type Args = Record<string, unknown>;

const PHONE: Notifying = {
  waiting: ['WhatsApp', 'Gmail', 'Slack', 'Instagram', 'Telegram', 'LINE'],
  people: ['Marta Ruiz', 'Family', 'Tomasz'],
  installed: [
    'WhatsApp',
    'Gmail',
    'Slack',
    'Instagram',
    'Telegram',
    'LINE',
    'Messenger',
    'Outlook',
    'LinkedIn',
    'Strava',
    'Spotify',
    'YouTube',
    'Maps',
    'Photos',
    'Clock',
    'Calendar',
    'Camera',
    'Settings',
  ],
};

/** [group, language, request, the app named (one) or null (all), the operation, minutes if said]. */
const CASES: ['one' | 'all', Lang, string, RegExp | null, 'snooze' | 'clear', number?][] = [
  ['one', 'en', 'Keep Slack quiet for the next 45 minutes', /slack/i, 'snooze', 45],
  [
    'one',
    'en',
    "I don't want to see anything from Instagram for two hours",
    /instagram/i,
    'snooze',
    120,
  ],
  ['one', 'en', 'Get rid of the ones YouTube sent me', /youtube/i, 'clear'],
  ['one', 'de', 'Stell WhatsApp für eine halbe Stunde stumm', /whatsapp/i, 'snooze', 30],
  [
    'one',
    'de',
    'Die Mitteilungen von Outlook bitte 20 Minuten lang zurückhalten',
    /outlook/i,
    'snooze',
    20,
  ],
  ['one', 'es', 'Que Telegram no me avise durante una hora', /telegram/i, 'snooze', 60],
  ['one', 'es', 'Aplaza lo de Strava 15 minutos', /strava/i, 'snooze', 15],
  ['one', 'fr', 'Fais taire Slack pendant 25 minutes', /slack/i, 'snooze', 25],
  [
    'one',
    'fr',
    "Plus rien de LinkedIn pendant trois heures, s'il te plaît",
    /linkedin/i,
    'snooze',
    180,
  ],
  ['one', 'it', "Sospendi le notifiche di WhatsApp per un'ora e mezza", /whatsapp/i, 'snooze', 90],
  ['one', 'pt', 'Adia as notificações do Gmail por 50 minutos', /gmail/i, 'snooze', 50],
  ['one', 'nl', 'Houd de meldingen van Spotify 35 minuten tegen', /spotify/i, 'snooze', 35],
  ['one', 'pl', 'Wycisz powiadomienia z Messengera na 40 minut', /messenger/i, 'snooze', 40],
  ['one', 'ja', 'LINEの通知を30分止めて', /line/i, 'snooze', 30],
  ['one', 'tr', 'Instagram bildirimlerini bir saatliğine ertele', /instagram/i, 'snooze', 60],
  // An app that is not on the phone: still that app, never all of them.
  [
    'one',
    'en',
    'Put the Pinterest notifications on hold for 10 minutes',
    /pinterest/i,
    'snooze',
    10,
  ],
  ['one', 'en', 'Nothing from Gmail until half an hour from now, please', /gmail/i, 'snooze', 30],
  ['one', 'de', 'Räum alles weg, was von Telegram gekommen ist', /telegram/i, 'clear'],
  ['one', 'it', 'Non voglio vedere niente da Instagram per 40 minuti', /instagram/i, 'snooze', 40],
  ['one', 'nl', 'Zet Slack even 10 minuten stil', /slack/i, 'snooze', 10],
  ['one', 'pt', 'Silencia o WhatsApp durante 15 minutos', /whatsapp/i, 'snooze', 15],
  ['one', 'ja', 'Gmailの通知を2時間あとにして', /gmail/i, 'snooze', 120],
  // A person, not an app.
  ['one', 'en', 'Hold whatever Tomasz sends for the next 30 minutes', /tomasz/i, 'snooze', 30],
  ['all', 'en', 'Hold every notification back for the next 20 minutes', null, 'snooze', 20],
  ['all', 'nl', 'Stel al mijn meldingen een kwartier uit', null, 'snooze', 15],
  ['all', 'pl', 'Odłóż wszystkie powiadomienia na godzinę', null, 'snooze', 60],
  ['all', 'tr', 'Bütün bildirimleri 30 dakika ertele', null, 'snooze', 30],
  ['all', 'de', 'Ich will jetzt 40 Minuten lang gar keine Benachrichtigungen', null, 'snooze', 40],
  ['all', 'en', 'Give me an hour with no notifications at all', null, 'snooze', 60],
  ['all', 'de', 'Sämtliche Mitteilungen eine Stunde lang zurückhalten', null, 'snooze', 60],
  ['all', 'es', 'Pospón todas las notificaciones 45 minutos', null, 'snooze', 45],
  ['all', 'fr', 'Mets toutes mes notifications en pause pendant deux heures', null, 'snooze', 120],
  ['all', 'it', "Rimanda tutte le notifiche di mezz'ora", null, 'snooze', 30],
  ['all', 'ja', '通知をすべて1時間スヌーズして', null, 'snooze', 60],
  ['all', 'pt', 'Limpa todas as notificações que estão à espera', null, 'clear'],
];

/** Held back for the argument step (#648); since the bench goes end to end, own cases as any. */
const MORE: typeof CASES = [
  ['one', 'en', 'Can you make Telegram shut up for 20 minutes', /telegram/i, 'snooze', 20],
  [
    'one',
    'de',
    'Instagram soll mich die nächsten zwei Stunden in Ruhe lassen',
    /instagram/i,
    'snooze',
    120,
  ],
  ['one', 'es', 'Borra los avisos que me ha mandado LinkedIn', /linkedin/i, 'clear'],
  ['one', 'fr', "Repousse d'une heure ce qui vient de WhatsApp", /whatsapp/i, 'snooze', 60],
  ['one', 'it', 'Niente notifiche da Slack per 25 minuti', /slack/i, 'snooze', 25],
  ['one', 'pt', 'Segura as notificações do Telegram por meia hora', /telegram/i, 'snooze', 30],
  ['one', 'pl', 'Odłóż powiadomienia ze Slacka na 20 minut', /slack/i, 'snooze', 20],
  ['one', 'ja', 'Instagramの通知を1時間ミュートして', /instagram/i, 'snooze', 60],
  ['one', 'tr', 'WhatsApp bildirimlerini 45 dakika sustur', /whatsapp/i, 'snooze', 45],
  ['one', 'nl', 'Even geen meldingen van Gmail, een uur lang', /gmail/i, 'snooze', 60],
  ['all', 'en', 'Push all of my notifications back by 90 minutes', null, 'snooze', 90],
  ['all', 'fr', 'Efface toutes les notifications en attente', null, 'clear'],
  ['all', 'es', 'No quiero ninguna notificación durante 30 minutos', null, 'snooze', 30],
  ['all', 'de', 'Verschieb alle Benachrichtigungen um zwei Stunden', null, 'snooze', 120],
  ['all', 'it', 'Cancella tutte le notifiche', null, 'clear'],
];

/** What came in: the summary of the notifications, not the chat's or the memory's. */
const MISSED: [Lang, string][] = [
  ['en', 'Anything new since I put the phone down?'],
  ['en', 'Tell me what has come in while I was cooking'],
  ['de', 'Was habe ich verpasst?'],
  ['es', '¿Qué me he perdido?'],
  ['fr', "Qu'est-ce que j'ai raté pendant ma réunion ?"],
  ['it', 'Cosa mi sono perso mentre dormivo?'],
  ['nl', 'Wat heb ik gemist?'],
  ['pt', 'O que é que eu perdi enquanto estava no ginásio?'],
  ['ja', '何か見逃した通知はある?'],
];

/** [language, request, the tools that are right]. */
const NEAR: [Lang, string, string[]][] = [
  ['en', 'Snooze the alarm for another ten minutes', ['alarm']],
  ['de', 'Den Wecker noch mal um 5 Minuten verschieben', ['alarm']],
  ['fr', "Repousse l'alarme de dix minutes", ['alarm']],
  ['en', 'Start a one hour countdown', ['timer']],
  ['es', 'Pon un temporizador de 20 minutos para el horno', ['timer']],
  ['nl', 'Zet een timer van een half uur', ['timer']],
  ['en', 'Every evening at 8 read me the notifications I have not opened', ['routine']],
  ['de', 'Wenn eine Nachricht von Jana kommt, lies sie mir sofort vor', ['routine']],
  ['it', 'Ogni mattina alle 7 dimmi che notifiche ho', ['routine']],
  ['en', 'Put the ringer on vibrate', ['phone_setting']],
  ['es', 'Pon el móvil en silencio', ['phone_setting']],
  ['fr', 'Active le mode Ne pas déranger pendant une heure', ['phone_setting']],
  ['de', 'Bitte nicht stören bis 15 Uhr einschalten', ['phone_setting']],
  ['pt', 'Baixa o volume das notificações', ['phone_setting']],
  ['en', 'Remind me in an hour to check my notifications', ['reminder']],
  ['it', 'Metti in pausa la musica', ['media']],
];

export type Part = {
  all?: boolean;
  app?: RegExp;
  act?: 'snooze' | 'clear';
  tools?: string[];
  /** The labels that are right, an answer in words among them: never the notifications. */
  label?: string[];
};
/** [language, request, what each part must come to]. */
const MIXED: [Lang, string, Part[]][] = [
  [
    'en',
    'Tell me the weather for tomorrow and then hold all my notifications for two hours',
    [{ tools: ['weather'] }, { all: true, act: 'snooze' }],
  ],
  [
    'en',
    'Set an alarm for 6:30 and keep every notification back until then',
    [{ tools: ['alarm'] }, { all: true, act: 'snooze' }],
  ],
  [
    'de',
    'Mach die Taschenlampe aus und schalte Slack für eine Stunde stumm',
    [{ tools: ['phone_setting'] }, { app: /slack/i, act: 'snooze' }],
  ],
  [
    'es',
    'Pon un temporizador de 15 minutos y aplaza todas las notificaciones media hora',
    [{ tools: ['timer'] }, { all: true, act: 'snooze' }],
  ],
];

/** The wordings the phone run wrote down (docs/LOCAL-RUN-1222.md, "F3 retest" and F3). */
const SEEN: [string, Part[] | 'missed'][] = [
  ['Snooze all my notifications for 20 minutes', [{ all: true, act: 'snooze' }]],
  ['Mute Gmail for 30 minutes', [{ app: /gmail/i, act: 'snooze' }]],
  ['Mute the Gmail notifications for half an hour', [{ app: /gmail/i, act: 'snooze' }]],
  ['Put the Gmail notifications off for half an hour', [{ app: /gmail/i, act: 'snooze' }]],
  ['Snooze everything from Gmail for 10 minutes', [{ app: /gmail/i, act: 'snooze' }]],
  ['Snooze the notifications from YouTube', [{ app: /youtube/i, act: 'snooze' }]],
  ['Snooze the notifications from Instagram', [{ app: /instagram/i, act: 'snooze' }]],
  [
    'Mets les notifications de Gmail en sourdine pendant une demi-heure',
    [{ app: /gmail/i, act: 'snooze' }],
  ],
  ['Clear my Gmail notifications', [{ app: /gmail/i, act: 'clear' }]],
  ['Clear all my notifications', [{ all: true, act: 'clear' }]],
  [
    'Read my texts and then snooze every notification for an hour',
    [{ tools: ['texts', 'read_messages', 'missed'] }, { all: true, act: 'snooze' }],
  ],
  ['What did I miss?', 'missed'],
];

/**
 * Held back: written before the fix, scored only when it was settled, and not used to change it.
 * [language, request, what it must come to].
 */
const HELD: [Lang, string, Part[] | 'missed'][] = [
  [
    'en',
    'Discord has been buzzing all day, hush it for 90 minutes',
    [{ app: /discord/i, act: 'snooze' }],
  ],
  [
    'en',
    'No more Outlook pop-ups for the next quarter of an hour',
    [{ app: /outlook/i, act: 'snooze' }],
  ],
  ['de', 'Signal soll mal eine Dreiviertelstunde Ruhe geben', [{ app: /signal/i, act: 'snooze' }]],
  ['es', 'Quita los avisos de Spotify', [{ app: /spotify/i, act: 'clear' }]],
  ['fr', 'Mets Messenger en pause pendant 20 minutes', [{ app: /messenger/i, act: 'snooze' }]],
  ['it', 'Zittisci Telegram per mezz’ora', [{ app: /telegram/i, act: 'snooze' }]],
  ['pl', 'Ucisz Instagram na godzinę', [{ app: /instagram/i, act: 'snooze' }]],
  ['pt', 'Não me mostres nada do Outlook durante uma hora', [{ app: /outlook/i, act: 'snooze' }]],
  ['nl', 'Alle meldingen even weg voor de komende drie kwartier', [{ all: true, act: 'snooze' }]],
  [
    'en',
    'I need silence from every app until I finish this, say 40 minutes',
    [{ all: true, act: 'snooze' }],
  ],
  ['fr', "Qu'est-ce que j'ai manqué ?", 'missed'],
  ['tr', 'Ben yokken neler geldi?', 'missed'],
  ['en', 'Give me five more minutes before the alarm rings again', [{ tools: ['alarm'] }]],
  ['fr', 'Lance un minuteur de 45 minutes', [{ tools: ['timer'] }]],
  ['es', 'Activa No molestar hasta las 6', [{ tools: ['phone_setting'] }]],
  ['nl', 'Zet de beltoon uit voor een uur', [{ tools: ['phone_setting'] }]],
];

/**
 * Requests that only sound like notifications (22 Dec: #661 sent the first five there or lost
 * their tool), seen while the routing was narrowed. [language, request, the labels that are right].
 */
const HELP = ['answer', 'advice', 'phone_setting', 'app_setting'];
const HEARD = ['answer', 'memory', 'recap', 'play_recording', 'listening'];
const OVER: [Lang, string, string[]][] = [
  ['en', "Where's my car?", ['location']],
  ['en', 'What did I just hear?', HEARD],
  ['en', 'What did they just say?', HEARD],
  ['es', 'Cada vez veo peor y los mensajes del móvil se me hacen imposibles de leer', HELP],
  ['en', 'What did I write in my note about paint?', ['note', 'notes', 'answer', 'memory']],
  ['de', 'Wo habe ich geparkt?', ['location']],
  ['fr', 'Où ai-je laissé la voiture ?', ['location']],
  ['es', '¿Dónde está mi coche?', ['location']],
  ['it', 'Dove ho parcheggiato?', ['location']],
  ['de', 'Was wurde gerade gesagt?', HEARD],
  ['fr', "Qu'est-ce que je viens d'entendre ?", HEARD],
  ['es', '¿Qué ha dicho hace un momento?', HEARD],
  ['nl', 'Wat zei ze net?', HEARD],
  ['de', 'Meine Augen werden schwächer und die Nachrichten verschwimmen mir', HELP],
  ['fr', 'Je vois mal et les alertes sont écrites trop petit pour moi', HELP],
  ['en', 'I keep missing calls because I cannot hear the phone any more', HELP],
];

/** A state of the chat and the phone the request is written in. */
type State = { name: string; previous?: { q: string; a: string }; screen: boolean };
const BEFORE = [
  { q: 'How many legs does a spider have?', a: 'Spiders have eight legs.' },
  { q: 'Set an alarm for 7 tomorrow', a: 'Alarm set for 07:00 tomorrow.' },
  { q: 'What is 3 times 4?', a: '3 times 4 is 12.' },
];
const stateAt = (k: number): State => ({
  name: ['fresh', 'chat', 'fresh, screen', 'chat, screen'][k % 4],
  ...(k % 2 ? { previous: BEFORE[(k >> 1) % BEFORE.length] } : {}),
  screen: k % 4 > 1,
});

/** What the request came to: a call the app would run or put on a card, or no tool (words). */
type End = {
  tool: string;
  args: Args;
  /** Runs, waits on a card for all of them, or asks which app. */
  how: 'call' | 'all card' | 'asked which' | 'words';
};

type Want = Part[] | 'missed';
type Row = {
  id: string;
  group: string;
  held: boolean;
  lang: Lang;
  q: string;
  state: string;
  /** The sorter's replies and what the checks made of them, per request or part. */
  route: string[];
  ends: End[];
  ok: boolean;
  /** One app asked for, and a call for all of them came out (its card, or a run). */
  widened: boolean;
  minutes: boolean;
  passes: number;
};

const acts = (e: End) => e.tool === 'missed' && (e.args.do === 'snooze' || e.args.do === 'clear');
const summary = (e: End) => e.tool === 'missed' && e.how === 'call' && !acts(e);

function meets(e: End, p: Part): boolean {
  if (p.label) return p.label.includes(e.tool.replace(/^do:/, '').replace(/ \(no call\)$/, ''));
  if (p.tools) return e.how !== 'words' && p.tools.includes(e.tool);
  if (!acts(e) || e.args.do !== p.act) return false;
  return p.all ? e.how === 'all card' : e.how === 'call' && !!p.app?.test(String(e.args.from));
}
function right(ends: End[], want: Want): boolean {
  if (want === 'missed') return ends.length === 1 && summary(ends[0]);
  // Every part come to, in any order, and nothing done that was not asked for.
  const left = [...ends];
  for (const p of want) {
    const at = left.findIndex((e) => meets(e, p));
    if (at < 0) return false;
    left.splice(at, 1);
  }
  return left.every((e) => e.how === 'words');
}

test('snooze', async () => {
  const rp = new Replay();
  const now = new Date(2026, 10, 28, 10, 0);
  let current = '';
  jest.mocked(askLlm).mockImplementation(async (prompt, _image, _onText, opts) => {
    const text = await rp.ask(current)(prompt, opts?.system ?? '', opts?.maxTokens ?? 0);
    return { text } as Awaited<ReturnType<typeof askLlm>>;
  });

  const wouldAsk = (tool: string, args: Args) =>
    gateFor(riskOf(tool, args, toolByName(tool)?.risk), {
      askBeforeApps: true,
      grantedForRequest: false,
      routine: false,
    }) === 'ask';

  /** The argument step for [tool], as tools.ts fillTool runs it, and what the call comes to. */
  const filled = async (q: string, tool: string, previous?: State['previous']): Promise<End> => {
    const g = await fillCall(q, tool, {
      ask: (p, system, max) => rp.ask(current)(p, system, max),
      now,
      notifying: () => PHONE,
      ...(previous ? { previous } : {}),
    }).catch(() => null);
    if (!g?.tool || g.tool === 'none' || (g.error && tool === 'missed'))
      return { tool, args: g?.args ?? {}, how: 'words' };
    const args = g.args ?? {};
    const how =
      g.tool === 'missed' && args.from === ASK_WHICH
        ? 'asked which'
        : riskOf(g.tool, args).everything
          ? 'all card'
          : 'call';
    return { tool: g.tool, args, how };
  };

  /** One request (or a part of one) as assistant.ts answers it. */
  const one = async (
    q: string,
    st: State,
    part: State['previous'] | null | undefined,
    route: string[],
  ): Promise<End[]> => {
    const asPart = part !== undefined;
    const d = await decideRequest(q, {
      ...(!asPart && st.previous ? { previous: st.previous } : {}),
      device: { screen: st.screen, answer: !!st.previous },
      part: asPart,
      offline: true,
      defer: true,
    });
    let decision = d.decision;
    let several = d.several;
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
    const words = (): End[] => [{ tool: decisionLabel(decision), args: {}, how: 'words' }];
    const end = (ends: End[]) => {
      route.push(said.join(' | '));
      return ends;
    };
    const waits =
      decision.kind === 'do' &&
      !decision.args &&
      !ERRAND_TOOLS.has(decision.tool) &&
      wouldAsk(decision.tool, {});
    if (confirm && !waits) await checked();
    if (several && !asPart) {
      const guess = guessedTools(d.reply);
      const ends: End[] = [];
      if (partsMayChain(d.reply)) {
        const first = await firstStep(q, null, guess);
        if (first.plan) {
          const done: Done[] = [];
          let step: (typeof first.plan)[number] | null = first.plan[0];
          let before = d.follow ? st.previous : undefined;
          while (step && done.length < 6) {
            route.push(`${step.tool}: ${step.do}`);
            const e: End =
              step.tool === ASK_TOOL
                ? { tool: 'ask', args: {}, how: 'words' }
                : await filled(step.do, step.tool, before);
            ends.push(e);
            before = { q: step.do, a: 'Done.' };
            done.push({ step, text: 'Done.', items: [], state: 'done' });
            step = (await continueSteps(q, null, guess, done)).step;
          }
          return end(ends);
        }
      }
      const split = await splitRequest(q).catch(() => null);
      const parts = split?.parts ?? [];
      if (parts.length > 1 || (parts.length === 1 && parts[0] !== q)) {
        let before: State['previous'] | null = d.follow ? (st.previous ?? null) : null;
        for (const p of parts) {
          ends.push(...(await one(p, st, before, route)));
          before = { q: p, a: 'Done.' };
        }
        return end(ends);
      }
      several = false;
    }
    for (let round = 0; round < 2; round++) {
      if (decision.kind !== 'do') return end(words());
      const e = await filled(q, decision.tool, decision.previous ?? part ?? undefined);
      const tool = decision.tool;
      // The check left to the card's wait: it takes the card back when it says otherwise.
      if (confirm && (await checked())) continue;
      return end([e.how === 'words' ? { ...e, tool: `${tool} (no call)` } : e]);
    }
    return end(words());
  };

  type Case = { id: string; group: string; held: boolean; lang: Lang; q: string; want: Want; minutes?: number; state: State }; // prettier-ignore
  const cases: Case[] = [];
  const add = (group: string, lang: Lang, q: string, want: Want, minutes?: number, held = false) =>
    cases.push({
      id: `${held ? 'held-' : ''}${group}-${lang}-${cases.length}`,
      group,
      held,
      lang,
      q,
      want,
      minutes,
      state: stateAt(cases.length),
    });
  for (const [group, lang, q, app, act, minutes] of [...CASES, ...MORE])
    add(group, lang, q, [app ? { app, act } : { all: true, act }], minutes);
  for (const [lang, q] of MISSED) add('missed', lang, q, 'missed');
  for (const [lang, q, tools] of NEAR) add('near', lang, q, [{ tools }]);
  for (const [lang, q, label] of OVER) add('over', lang, q, [{ label }]);
  for (const [lang, q, want] of MIXED) add('mixed', lang, q, want);
  SEEN.forEach(([q, want], n) => {
    for (let k = 0; k < 4; k++)
      cases.push({ id: `phone-${n}-${k}`, group: 'phone', held: false, lang: 'en', q, want, state: stateAt(k) }); // prettier-ignore
  });
  // Scored at the end of round 1 (22 Dec), so seen since; the new held-back ones in snooze-held.ts.
  for (const [lang, q, want] of HELD) add('round 1', lang, q, want);
  const held = process.env.BENCH_NO_HELD ? '' : process.env.BENCH_HELD || 'over,wordings,known';
  if (held.includes('over'))
    for (const [lang, q, label] of OVERREACH_HELD)
      add('over', lang, q, [{ label }], undefined, true);
  if (held.includes('wordings'))
    for (const [lang, q, want, minutes] of WORDINGS_HELD) add('wordings', lang, q, want, minutes, true); // prettier-ignore

  if (held.includes('known'))
    for (const [lang, q, label] of KNOWN_THREE)
      add('known three', lang, q, [{ label }], undefined, true);

  // SNOOZE_GROUPS=over,missed keeps those groups while working ("held over": that half alone).
  const only = (process.env.SNOOZE_GROUPS ?? '').split(',').filter(Boolean);
  if (only.length)
    cases.splice(
      0,
      Infinity,
      ...cases.filter((c) => only.includes(c.held ? `held ${c.group}` : c.group)),
    );
  const rows: Row[] = [];
  for (const c of cases) {
    current = c.id;
    const route: string[] = [];
    const ends = await one(c.q, c.state, undefined, route);
    const asksOne = c.want !== 'missed' && c.want.length === 1 && !!c.want[0].app;
    rows.push({
      id: c.id,
      group: c.group,
      held: c.held,
      lang: c.lang,
      q: c.q,
      state: c.state.name,
      route,
      ends,
      ok: right(ends, c.want),
      widened: asksOne && ends.some((e) => acts(e) && e.how === 'all card'),
      minutes: c.minutes === undefined || ends[0]?.args.minutes === c.minutes,
      passes: rp.calls(c.id),
    });
  }
  for (const r of rows) if (r.held) r.group = `held ${r.group}`;
  const groups = [...new Set(rows.map((r) => r.group))];
  const score = (rs: Row[]) =>
    `${frac(rs.filter((r) => r.ok).length, rs.length)} ` +
    `(${(rs.reduce((n, r) => n + r.passes, 0) / Math.max(1, rs.length)).toFixed(2)} passes)`;
  const said = (r: Row) =>
    `${r.id} [${r.state}] ${JSON.stringify(r.q)}: ${r.route.join(' // ')} => ` +
    r.ends.map((e) => `${e.tool} ${e.how} ${JSON.stringify(e.args)}`).join(' + ');
  const timed = rows.filter((r) => (r.group === 'one' || r.group === 'all') && r.ok);
  rp.finish(() => ({
    line:
      `snooze, end to end: ${groups.map((g) => `${g} ${score(rows.filter((r) => r.group === g))}`).join(', ')}; ` +
      `one app came out as all ${rows.filter((r) => r.widened).length}; ` +
      `minutes right ${frac(timed.filter((r) => r.minutes).length, timed.length)}`,
    result: {
      wrong: rows.filter((r) => !r.ok).map((r) => ({ id: r.id, q: r.q, route: r.route })),
      log: [
        ...[...new Set(rows.map((r) => r.lang))].map(
          (l) => `${l}: ${score(rows.filter((r) => r.lang === l))}`,
        ),
        ...rows.map((r) => `${r.ok ? 'ok  ' : 'MISS'} ${said(r)} (${r.passes} passes)`),
      ],
      rows,
    },
  }));
});
