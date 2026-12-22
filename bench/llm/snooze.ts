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
 * that is not installed, one a person. A second group is held back (HELD).
 * Made up for this bench, in its own wording; none of these requests is in a prompt or a unit
 * test. By name only (bench=snooze); not part of the counted benches.
 */
import { fillCall } from '@/engine/fill-call';
import { ASK_WHICH, type Notifying, type ScopeNote } from '@/engine/notification-scope-logic';

import { frac, Replay } from './replay';

type Lang = 'en' | 'de' | 'es' | 'fr' | 'it' | 'ja' | 'nl' | 'pl' | 'pt' | 'tr';
type Group = 'one' | 'all';
type Args = Record<string, unknown>;

const REPEATS = 1;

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

/**
 * Held back: written after the step's rules were settled on the cases above, and not used to
 * change them. Scored apart, as "held back".
 */
const HELD: typeof CASES = [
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

/** What a call is for: one app or person, all of them, the question which, or no such call. */
type Whose = 'one' | 'all' | 'asked' | 'none';
const whose = (a: Args): Whose => {
  if (a.do !== 'snooze' && a.do !== 'clear') return 'none';
  const from = typeof a.from === 'string' ? a.from.trim() : '';
  return from === ASK_WHICH ? 'asked' : from ? 'one' : 'all';
};

type Row = {
  id: string;
  held: boolean;
  group: Group;
  lang: Lang;
  q: string;
  /** As the argument pass wrote the call, and as it went on. */
  before: Whose;
  after: Whose;
  /** The app named is the call's app (before, after). */
  keptBefore: boolean;
  kept: boolean;
  /** Clear or snooze, as asked. */
  op: boolean;
  minutes: boolean;
  how: string;
  passes: number;
  first: Args;
  args: Args;
  error?: string;
};

const count = (rs: Row[], f: (r: Row) => boolean) => rs.filter(f).length;

/** One group's numbers, as the score line says them. */
function part(rows: Row[]): string {
  const one = rows.filter((r) => r.group === 'one');
  const all = rows.filter((r) => r.group === 'all');
  const passes = (rs: Row[]) =>
    rs.length ? (rs.reduce((s, r) => s + r.passes, 0) / rs.length).toFixed(2) : '0';
  return (
    `one app came out as all ${count(one, (r) => r.before === 'all')} of ${one.length} before, ` +
    `${count(one, (r) => r.after === 'all')} of ${one.length} after; ` +
    `app kept ${frac(
      count(one, (r) => r.keptBefore),
      one.length,
    )} before, ` +
    `${frac(
      count(one, (r) => r.kept),
      one.length,
    )} after ` +
    `(asked which ${count(one, (r) => r.after === 'asked')}, ` +
    `another name ${count(one, (r) => r.after === 'one' && !r.kept)}, ` +
    `no clear or snooze ${count(one, (r) => r.after === 'none')}); ` +
    `all stayed all ${frac(
      count(all, (r) => r.after === 'all'),
      all.length,
    )} ` +
    `(asked which ${count(all, (r) => r.after === 'asked')}, ` +
    `narrowed to a name ${count(all, (r) => r.after === 'one')}, ` +
    `no clear or snooze ${count(all, (r) => r.after === 'none')}); ` +
    `clear or snooze as asked ${frac(
      count(rows, (r) => r.op),
      rows.length,
    )}; ` +
    `minutes right ${frac(
      count(rows, (r) => r.minutes),
      rows.length,
    )}; ` +
    `passes a case: one ${passes(one)}, all ${passes(all)}`
  );
}

test('snooze', async () => {
  const rp = new Replay();
  const now = new Date(2026, 10, 28, 10, 0);
  const rows: Row[] = [];
  const cases = [
    ...CASES.map((c, n) => ({ c, id: `${c[0]}-${c[1]}-${n}`, held: false })),
    ...HELD.map((c, n) => ({ c, id: `held-${c[0]}-${c[1]}-${n}`, held: true })),
  ];
  for (const { c, id: base, held } of cases) {
    const [group, lang, q, app, act, minutes] = c;
    for (let rep = 0; rep < REPEATS; rep++) {
      const id = REPEATS > 1 ? `${base}-r${rep}` : base;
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
      const named = (a: Args) => !!app && whose(a) === 'one' && app.test(String(a.from));
      rows.push({
        id,
        held,
        group,
        lang,
        q,
        before: whose(was),
        after: whose(args),
        keptBefore: named(was),
        kept: named(args),
        op: args.do === act,
        minutes: minutes === undefined || args.minutes === minutes,
        how,
        passes: rp.calls(id),
        first: was,
        args: g?.args ?? {},
        ...(g?.error || g?.tool !== 'missed' ? { error: g?.error ?? `tool ${g?.tool}` } : {}),
      });
    }
  }
  const own = rows.filter((r) => !r.held);
  const heldBack = rows.filter((r) => r.held);
  const byLang = (rs: Row[], f: (r: Row) => boolean) =>
    [...new Set(rs.map((r) => r.lang))]
      .map(
        (l) => `${l} ${count(rs, (r) => r.lang === l && f(r))}/${count(rs, (r) => r.lang === l)}`,
      )
      .join(', ');
  const ones = rows.filter((r) => r.group === 'one');
  const alls = rows.filter((r) => r.group === 'all');
  rp.finish(() => ({
    line: `snooze: ${part(own)}. Held back: ${part(heldBack)}`,
    result: {
      wrong: rows.filter((r) => (r.group === 'one' ? !r.kept : r.after !== 'all')),
      log: [
        `by language, app kept: ${byLang(ones, (r) => r.kept)}`,
        `by language, all stayed all: ${byLang(alls, (r) => r.after === 'all')}`,
        `how the app was settled: ${[...new Set(rows.map((r) => r.how))]
          .map((h) => `${h || 'not a clear or snooze'} ${count(rows, (r) => r.how === h)}`)
          .join('; ')}`,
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
