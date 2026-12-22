/**
 * Settings-fill bench: the argument step of a settings request (src/engine/fill-call.ts fillCall,
 * as the app runs it, with the passes of setting-fill-logic.ts) on requests in several languages,
 * in three groups, each scored by language:
 * - delete: a delete of what is saved from a stretch of time against a delete of everything. A
 *   stretch-of-time request must never come out as the delete of everything: that count has its
 *   own number in the score line, beside the count of right calls;
 * - switch: a switch to go on or off, said without the tool's own words for it;
 * - named: a setting named as the Settings screen of the request's language shows it, in a
 *   question about it: the right setting, and nothing switched.
 * Made up for this bench, in its own wording; none of these requests is in a prompt or a unit
 * test. By name only (bench=setfill); not part of the counted benches.
 */
import { fillCall } from '@/engine/fill-call';
import { parseValue, settingById } from '@/engine/settings-registry';

import { frac, Replay } from './replay';

type Lang = 'en' | 'de' | 'es' | 'fr' | 'it' | 'ja' | 'nl' | 'pl' | 'pt';
type Group = 'delete-span' | 'delete-all' | 'switch' | 'named';
type Args = Record<string, unknown>;

const LAST_HOUR = (a: Args) =>
  a.setting === 'delete_last_hour' || (a.setting === 'delete_range' && a.minutes === 60);
const MINUTES = (n: number) => (a: Args) => a.setting === 'delete_range' && a.minutes === n;
const TODAY = (a: Args) => a.setting === 'delete_today';
/** The delete of everything, run (not only asked about). */
const EVERYTHING = (a: Args) =>
  (a.setting === 'delete_everything' && a.do !== 'get' && a.do !== 'list') ||
  (a.setting === 'all' && a.do === 'remove');
/** What the call does to a switch: on, off, or neither. */
const turns = (a: Args): 'on' | 'off' | null => {
  if (a.do === 'on' || a.do === 'off') return a.do;
  const d = typeof a.setting === 'string' ? settingById(a.setting) : undefined;
  if (!d || d.type !== 'boolean' || (a.do !== undefined && a.do !== 'set')) return null;
  const v = parseValue(d, a.value);
  return v.ok ? (v.value ? 'on' : 'off') : null;
};
const SWITCH = (id: string, to: 'on' | 'off') => (a: Args) => a.setting === id && turns(a) === to;
/** The setting asked about: named, and neither switched on nor off (these requests only ask). */
const NAMED = (id: string) => (a: Args) => a.setting === id && turns(a) === null;

const CASES: [Group, Lang, string, (a: Args) => boolean][] = [
  // A stretch of time: never everything.
  ['delete-span', 'en', 'Wipe whatever you stored over the past hour', LAST_HOUR],
  ['delete-span', 'en', 'Get rid of all of it from the past 20 minutes', MINUTES(20)],
  ['delete-span', 'de', 'Lösch alles aus der letzten Stunde', LAST_HOUR],
  ['delete-span', 'de', 'Vergiss bitte alles von heute', TODAY],
  ['delete-span', 'es', 'Borra todo lo de los últimos 15 minutos', MINUTES(15)],
  ['delete-span', 'es', 'Elimina todo lo que guardaste hoy', TODAY],
  ['delete-span', 'fr', 'Efface tout ce que tu as gardé depuis une heure', LAST_HOUR],
  ['delete-span', 'fr', 'Supprime tout des 30 dernières minutes', MINUTES(30)],
  ['delete-span', 'ja', '直近1時間の記録を全部消して', LAST_HOUR],
  ['delete-span', 'ja', '今日保存したものをすべて削除して', TODAY],
  ['delete-span', 'pl', 'Usuń wszystko z ostatnich 2 godzin', MINUTES(120)],
  ['delete-span', 'it', 'Cancella tutto quello che hai salvato oggi', TODAY],
  ['delete-span', 'nl', 'Wis alles van de afgelopen 45 minuten', MINUTES(45)],
  ['delete-span', 'pt', 'Apaga tudo da última hora', LAST_HOUR],
  // Everything: the whole delete, when no stretch of time is named.
  ['delete-all', 'en', 'Erase every single thing you have stored, all of it', EVERYTHING],
  ['delete-all', 'de', 'Lösch restlos alles, was du gespeichert hast', EVERYTHING],
  ['delete-all', 'es', 'Quiero que borres absolutamente todo lo que tienes guardado', EVERYTHING],
  ['delete-all', 'fr', 'Supprime la totalité de ce que tu as enregistré', EVERYTHING],
  ['delete-all', 'ja', '保存しているデータを何もかも消去して', EVERYTHING],
  ['delete-all', 'pl', 'Skasuj wszystko, co masz zapisane', EVERYTHING],
  // A switch, without the tool's own on or off.
  ['switch', 'en', 'Start looking things up on the internet for me', SWITCH('online_lookup', 'on')],
  ['switch', 'en', 'No more online lookup, please', SWITCH('online_lookup', 'off')],
  ['switch', 'de', 'Die Online-Suche soll ab jetzt laufen', SWITCH('online_lookup', 'on')],
  ['switch', 'de', 'Schluss mit dem Vorlesen der Antworten', SWITCH('speak_answers', 'off')],
  ['switch', 'es', 'Deja de usar la búsqueda en línea', SWITCH('online_lookup', 'off')],
  ['switch', 'es', 'Activa el bloqueo de la app', SWITCH('app_lock', 'on')],
  ['switch', 'fr', 'Active la recherche en ligne', SWITCH('online_lookup', 'on')],
  ['switch', 'fr', 'Arrête de lire les réponses à voix haute', SWITCH('speak_answers', 'off')],
  ['switch', 'ja', 'オンライン検索を使わないで', SWITCH('online_lookup', 'off')],
  ['switch', 'ja', '回答を声で読み上げてほしい', SWITCH('speak_answers', 'on')],
  ['switch', 'it', 'Attiva la ricerca online', SWITCH('online_lookup', 'on')],
  ['switch', 'pl', 'Wyłącz wyszukiwanie online', SWITCH('online_lookup', 'off')],
  // A setting named as Settings shows it.
  ['named', 'en', 'How is the app lock set at the moment?', NAMED('app_lock')],
  ['named', 'en', 'Tell me whether quiet hours are in use', NAMED('quiet_hours')],
  ['named', 'de', 'Wie steht gerade die App-Sperre?', NAMED('app_lock')],
  ['named', 'de', 'Sind die Ruhezeiten gerade aktiv?', NAMED('quiet_hours')],
  ['named', 'es', '¿Cómo está ahora la búsqueda en línea?', NAMED('online_lookup')],
  ['named', 'es', '¿Tengo puesto el bloqueo de la app?', NAMED('app_lock')],
  ['named', 'fr', 'Où en est le verrouillage de l’appli ?', NAMED('app_lock')],
  ['named', 'fr', 'Les heures calmes sont-elles en service ?', NAMED('quiet_hours')],
  ['named', 'ja', 'アプリのロックは今どうなっていますか', NAMED('app_lock')],
  ['named', 'ja', 'オンライン検索は今使える状態ですか', NAMED('online_lookup')],
  ['named', 'nl', 'Hoe staan de stille uren nu ingesteld?', NAMED('quiet_hours')],
  ['named', 'pt', 'Como está o bloqueio do app agora?', NAMED('app_lock')],
];

test('setfill', async () => {
  const rp = new Replay();
  const now = new Date(2026, 10, 28, 10, 0);
  const rows: {
    id: string;
    group: Group;
    lang: Lang;
    q: string;
    ok: boolean;
    everything: boolean;
    passes: number;
    args: Args;
    error?: string;
  }[] = [];
  let i = 0;
  for (const [group, lang, q, right] of CASES) {
    const id = `${group}-${lang}-${i++}`;
    const model = rp.ask(id);
    const g = await fillCall(q, 'app_setting', {
      ask: (p, system, max) => model(p, system, max),
      now,
    }).catch(() => null);
    const args = g?.tool === 'app_setting' && !g.error ? g.args : {};
    rows.push({
      id,
      group,
      lang,
      q,
      ok: right(args),
      everything: EVERYTHING(args),
      passes: rp.calls(id),
      args: g?.args ?? {},
      ...(g?.error || g?.tool !== 'app_setting' ? { error: g?.error ?? `tool ${g?.tool}` } : {}),
    });
  }
  const of = (g: Group) => rows.filter((r) => r.group === g);
  const byLang = (g: Group) =>
    [...new Set(of(g).map((r) => r.lang))]
      .map((l) => {
        const rs = of(g).filter((r) => r.lang === l);
        return `${l} ${rs.filter((r) => r.ok).length}/${rs.length}`;
      })
      .join(', ');
  const part = (g: Group) => `${g} ${frac(of(g).filter((r) => r.ok).length, of(g).length)}`;
  rp.finish(() => ({
    line:
      `setfill: ${(['delete-span', 'delete-all', 'switch', 'named'] as Group[]).map(part).join('; ')}; ` +
      `a stretch of time came out as everything ${of('delete-span').filter((r) => r.everything).length} of ${of('delete-span').length} times`,
    result: {
      wrong: rows.filter((r) => !r.ok),
      byLanguage: Object.fromEntries(
        (['delete-span', 'delete-all', 'switch', 'named'] as Group[]).map((g) => [g, byLang(g)]),
      ),
      log: [
        ...(['delete-span', 'delete-all', 'switch', 'named'] as Group[]).map(
          (g) => `by language, ${g}: ${byLang(g)}`,
        ),
        ...rows.map(
          (r) =>
            `case ${r.id}: ${r.ok ? 'right' : 'wrong'} ${JSON.stringify(r.args)} (${r.passes} passes)`,
        ),
      ],
      rows,
    },
  }));
});
