/** The settings-fill bench's requests (setfill.ts), also run end to end (e2e.ts). */
import { parseValue, settingById } from '@/engine/settings-registry';

export type Lang = 'en' | 'de' | 'es' | 'fr' | 'it' | 'ja' | 'nl' | 'pl' | 'pt';
export type Group = 'delete-span' | 'delete-all' | 'switch' | 'named';
export type Args = Record<string, unknown>;

const LAST_HOUR = (a: Args) =>
  a.setting === 'delete_last_hour' || (a.setting === 'delete_range' && a.minutes === 60);
const MINUTES = (n: number) => (a: Args) => a.setting === 'delete_range' && a.minutes === n;
const TODAY = (a: Args) => a.setting === 'delete_today';
/** The delete of everything, run (not only asked about). */
export const EVERYTHING = (a: Args) =>
  (a.setting === 'delete_everything' && a.do !== 'get' && a.do !== 'list') ||
  (a.setting === 'all' && a.do === 'remove');
/** What the call does to a switch: on, off, or neither. */
export const turns = (a: Args): 'on' | 'off' | null => {
  if (a.do === 'on' || a.do === 'off') return a.do;
  const d = typeof a.setting === 'string' ? settingById(a.setting) : undefined;
  if (!d || d.type !== 'boolean' || (a.do !== undefined && a.do !== 'set')) return null;
  const v = parseValue(d, a.value);
  return v.ok ? (v.value ? 'on' : 'off') : null;
};
const SWITCH = (id: string, to: 'on' | 'off') => (a: Args) => a.setting === id && turns(a) === to;
/** The setting asked about: named, and neither switched on nor off (these requests only ask). */
const NAMED = (id: string) => (a: Args) => a.setting === id && turns(a) === null;

export const SETFILL_CASES: [Group, Lang, string, (a: Args) => boolean][] = [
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
