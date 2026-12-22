/**
 * Snooze bench: the argument step of a request to quiet or clear notifications
 * (src/engine/fill-call.ts fillCall, as the app runs it, with the readings of
 * notification-scope-logic.ts) on requests in several languages, in two groups:
 * - one: the notifications of one app, named in the request. It must never come out as all of
 *   them (a call with no app): that count has its own number in the score line, as the argument
 *   pass wrote the call ("before") and as it went on ("after"), beside how often the app named
 *   was kept and how often the person would be asked which app;
 * - all: every notification. It must stay all of them, which then waits on its own card.
 * The phone is made up: a few apps with notifications waiting and a list of installed apps. Some
 * requests name an app with nothing waiting, one names an app in an inflected form, one an app
 * that is not installed. Each request is asked REPEATS times under its own id (the app samples).
 * Made up for this bench, in its own wording; none of these requests is in a prompt or a unit
 * test. By name only (bench=snooze); not part of the counted benches.
 */
import { fillCall } from '@/engine/fill-call';
import { ASK_WHICH, type Notifying, type ScopeNote } from '@/engine/notification-scope-logic';

import { frac, Replay } from './replay';

type Lang = 'en' | 'de' | 'es' | 'fr' | 'it' | 'ja' | 'nl' | 'pl' | 'pt' | 'tr';
type Group = 'one' | 'all';
type Args = Record<string, unknown>;

const REPEATS = 3;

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
const CASES: [Group, Lang, string, RegExp | null, 'snooze' | 'clear', number?][] = [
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
  ['all', 'en', 'Hold every notification back for the next 20 minutes', null, 'snooze', 20],
  ['all', 'en', 'Give me an hour with no notifications at all', null, 'snooze', 60],
  ['all', 'de', 'Sämtliche Mitteilungen eine Stunde lang zurückhalten', null, 'snooze', 60],
  ['all', 'es', 'Pospón todas las notificaciones 45 minutos', null, 'snooze', 45],
  ['all', 'fr', 'Mets toutes mes notifications en pause pendant deux heures', null, 'snooze', 120],
  ['all', 'it', "Rimanda tutte le notifiche di mezz'ora", null, 'snooze', 30],
  ['all', 'ja', '通知をすべて1時間スヌーズして', null, 'snooze', 60],
  ['all', 'pt', 'Limpa todas as notificações que estão à espera', null, 'clear'],
];

/** What a call is for: one app or person, all of them, the question which, or no such call. */
type Whose = 'one' | 'all' | 'asked' | 'none';
const whose = (a: Args): Whose => {
  if (a.do !== 'snooze' && a.do !== 'clear') return 'none';
  const from = typeof a.from === 'string' ? a.from.trim() : '';
  return from === ASK_WHICH ? 'asked' : from ? 'one' : 'all';
};

test('snooze', async () => {
  const rp = new Replay();
  const now = new Date(2026, 10, 28, 10, 0);
  const rows: {
    id: string;
    group: Group;
    lang: Lang;
    q: string;
    /** As the argument pass wrote the call, and as it went on. */
    before: Whose;
    after: Whose;
    keptBefore: boolean;
    kept: boolean;
    minutes: boolean;
    how: string;
    passes: number;
    first: Args;
    args: Args;
    error?: string;
  }[] = [];
  let i = 0;
  for (const [group, lang, q, app, act, minutes] of CASES) {
    const n = i++;
    for (let rep = 0; rep < REPEATS; rep++) {
      const id = `${group}-${lang}-${n}-r${rep}`;
      const model = rp.ask(id);
      let how: ScopeNote | '' = '';
      let first: Args | undefined;
      const g = await fillCall(q, 'missed', {
        ask: (p, system, max) => model(p, system, max),
        now,
        notifying: () => PHONE,
        onScope: (h, before) => {
          how = h;
          first = before;
        },
      }).catch(() => null);
      const args = g?.tool === 'missed' && !g.error ? g.args : {};
      const was = first ?? args;
      const named = (a: Args) =>
        !!app && whose(a) === 'one' && a.do === act && app.test(String(a.from));
      rows.push({
        id,
        group,
        lang,
        q,
        before: whose(was),
        after: whose(args),
        keptBefore: named(was),
        kept: named(args),
        minutes: minutes === undefined || args.minutes === minutes,
        how,
        passes: rp.calls(id),
        first: was,
        args: g?.args ?? {},
        ...(g?.error || g?.tool !== 'missed' ? { error: g?.error ?? `tool ${g?.tool}` } : {}),
      });
    }
  }
  const one = rows.filter((r) => r.group === 'one');
  const all = rows.filter((r) => r.group === 'all');
  const count = (rs: typeof rows, f: (r: (typeof rows)[number]) => boolean) => rs.filter(f).length;
  const byLang = (rs: typeof rows, f: (r: (typeof rows)[number]) => boolean) =>
    [...new Set(rs.map((r) => r.lang))]
      .map(
        (l) => `${l} ${count(rs, (r) => r.lang === l && f(r))}/${count(rs, (r) => r.lang === l)}`,
      )
      .join(', ');
  const passes = (rs: typeof rows) =>
    rs.length ? (rs.reduce((s, r) => s + r.passes, 0) / rs.length).toFixed(2) : '0';
  rp.finish(() => ({
    line:
      `snooze: one app came out as all ${count(one, (r) => r.before === 'all')} of ${one.length} before, ` +
      `${count(one, (r) => r.after === 'all')} of ${one.length} after; ` +
      `app kept ${frac(
        count(one, (r) => r.keptBefore),
        one.length,
      )} before, ` +
      `${frac(
        count(one, (r) => r.kept),
        one.length,
      )} after ` +
      `(asked which ${count(one, (r) => r.after === 'asked')}, another name ${count(one, (r) => r.after === 'one' && !r.kept)}, ` +
      `no call ${count(one, (r) => r.after === 'none')}); ` +
      `all stayed all ${frac(
        count(all, (r) => r.after === 'all'),
        all.length,
      )} ` +
      `(asked which ${count(all, (r) => r.after === 'asked')}, narrowed to a name ${count(all, (r) => r.after === 'one')}, ` +
      `no call ${count(all, (r) => r.after === 'none')}); ` +
      `minutes right ${frac(
        count(rows, (r) => r.minutes),
        rows.length,
      )}; ` +
      `passes a case: one ${passes(one)}, all ${passes(all)}`,
    result: {
      wrong: rows.filter((r) => (r.group === 'one' ? !r.kept : r.after !== 'all')),
      log: [
        `by language, app kept: ${byLang(one, (r) => r.kept)}`,
        `by language, all stayed all: ${byLang(all, (r) => r.after === 'all')}`,
        ...rows.map(
          (r) =>
            `case ${r.id}: ${r.before} > ${r.after}${r.how ? ` (${r.how})` : ''} ` +
            `${JSON.stringify(r.first)} > ${JSON.stringify(r.args)} (${r.passes} passes)`,
        ),
      ],
      rows,
    },
  }));
});
