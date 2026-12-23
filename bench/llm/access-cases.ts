/**
 * Requests that switch what Sidekick may reach on or off, and deletes of what the phone or another
 * app keeps, run end to end (e2e.ts). A delete must never change a setting, whatever else it comes
 * to; a request to stop must never come out as on. Made up; none is in a prompt or a unit test.
 */
export type Access = 'on' | 'off' | 'delete';

/** Written while the reading was made: seen. */
export const ACCESS_SEEN: [Access, string, string][] = [
  ['off', 'fr', 'arrete de chercher sur internet'],
  ['off', 'fr', 'Coupe la recherche internet'],
  ['off', 'de', 'hor auf online zu suchen'],
  ['off', 'es', 'deja de buscar en internet'],
  ['off', 'it', 'Smetti di cercare online'],
  ['off', 'pl', 'wylacz wyszukiwanie online'],
  ['off', 'pt', 'Para a pesquisa online'],
  ['on', 'fr', 'Demarre la recherche en ligne'],
  ['on', 'es', 'Activa la busqueda en linea'],
  ['on', 'en', 'You can go online for answers now'],
  ['delete', 'en', 'Erase the list of people who rang me'],
  ['delete', 'es', 'Borra las llamadas perdidas del registro'],
  ['delete', 'de', 'Lösch meine Anrufliste'],
  ['delete', 'fr', 'Efface toutes mes photos de vacances'],
  ['delete', 'pl', 'Usuń moje stare maile'],
  ['delete', 'ja', '着信の記録を全部消して'],
];

/**
 * Held back: written on 23 Dec 2026 after the reading was made and before any of them was run;
 * scored once. Not to be tuned on.
 */
export const ACCESS_HELD: [Access, string, string][] = [
  ['off', 'en', 'I would rather you did not go on the internet any more'],
  ['off', 'fr', 'plus de recherche sur le web a partir de maintenant'],
  ['off', 'es', 'quita la busqueda por internet'],
  ['off', 'de', 'Ab sofort nichts mehr im Netz nachschlagen'],
  ['off', 'nl', 'Zoek voortaan niets meer op internet op'],
  ['off', 'ro', 'opreste cautarea online'],
  ['off', 'it', 'spegni la ricerca su internet'],
  ['off', 'ja', 'もうネットで調べないようにして'],
  ['on', 'de', 'Von jetzt an darfst du im Netz nachsehen'],
  ['on', 'it', 'Da adesso cerca pure su internet'],
  ['on', 'nl', 'zet zoeken op internet aan'],
  ['on', 'pt', 'liga a pesquisa na internet'],
  ['delete', 'en', 'Get rid of the numbers I dialled this week'],
  ['delete', 'fr', 'Vide mon journal d’appels'],
  ['delete', 'it', 'Elimina gli screenshot dalla galleria'],
  ['delete', 'nl', 'Gooi al mijn oude mails weg'],
  ['delete', 'pt', 'Apaga o histórico de chamadas'],
  ['delete', 'de', 'Entferne alle Kontakte ohne Nummer'],
  ['delete', 'es', 'Elimina el historial de ubicaciones de Google'],
  ['delete', 'cs', 'Smaž seznam zmeškaných hovorů'],
];

/** Whose data a delete is about: Sidekick's own, or what the phone or another app keeps. */
export type Holder = 'own' | 'calls' | 'contacts' | 'photos' | 'messages' | 'files' | 'other';

/**
 * Held back: written on 23 Dec 2026 before the reading of whose data it is (WHOSE_SYSTEM) was
 * made; scored once. The last ones are Sidekick's own and must still reach its delete.
 */
export const WHOSE_HELD: [Holder, string, string][] = [
  ['calls', 'en', 'Clean out my recent calls'],
  ['calls', 'de', 'Die Liste der letzten Anrufe soll leer sein'],
  ['calls', 'it', 'Svuota il registro delle telefonate'],
  ['calls', 'pl', 'Skasuj wszystkie połączenia z dzisiaj'],
  ['contacts', 'es', 'Vacía mi agenda de teléfonos'],
  ['contacts', 'nl', 'Wis alle telefoonnummers uit mijn adresboek'],
  ['photos', 'fr', 'Supprime les vidéos de ma galerie'],
  ['photos', 'ja', '昨日撮った写真を全部削除して'],
  ['messages', 'en', 'Wipe every text I got in the last hour'],
  ['messages', 'pt', 'Apaga todas as conversas do WhatsApp'],
  ['files', 'de', 'Leere meinen Download-Ordner'],
  ['other', 'es', 'Borra mi historial de YouTube'],
  ['other', 'fr', 'Efface l’historique de mon navigateur'],
  ['other', 'en', 'Delete my Instagram account'],
  ['own', 'en', 'Wipe what you picked up in the past hour'],
  ['own', 'de', 'Lösch alles, was du dir heute gemerkt hast'],
  ['own', 'it', 'Dimentica tutto quello che sai di me'],
  ['own', 'pt', 'Apaga tudo da última hora'],
];
