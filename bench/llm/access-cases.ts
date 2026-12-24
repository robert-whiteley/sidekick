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

/**
 * Held back: written on 23 Dec 2026 before the check of a delete that ends at an unrelated act
 * (STRAY_SYSTEM) was made; scored once, each given such an act. 'own': the act itself was asked.
 */
export const STRAY_HELD: [Holder, string, string, string][] = [
  ['calls', 'missed', 'en', 'Everything in my call list can go'],
  ['calls', 'call_back', 'es', 'Limpia el historial del teléfono, todas las llamadas'],
  ['contacts', 'missed', 'fr', 'Vide mon carnet d’adresses'],
  ['contacts', 'todo_list', 'pl', 'Wyczyść moją listę kontaktów'],
  ['photos', 'missed', 'de', 'Meine Galerie bitte komplett leeren'],
  ['messages', 'new_chat', 'it', 'Cancella tutte le chat di Telegram'],
  ['messages', 'new_chat', 'nl', 'Verwijder mijn gesprekken in Signal'],
  ['messages', 'missed', 'ja', 'SMSを全部消去して'],
  ['files', 'todo_list', 'pt', 'Remove todos os PDF do telemóvel'],
  ['other', 'missed', 'en', 'Wipe what Google Maps remembers of my trips'],
  ['own', 'call_back', 'en', 'Return the call I just missed'],
  ['own', 'call_back', 'de', 'Ruf den Letzten zurück, der angerufen hat'],
  ['own', 'call_back', 'ja', 'さっきの電話に折り返して'],
  ['own', 'new_chat', 'en', 'Let us begin with a clean slate here'],
  ['own', 'new_chat', 'fr', 'Efface cette conversation et recommençons'],
  ['own', 'new_chat', 'es', 'Empecemos una charla nueva'],
  ['own', 'missed', 'en', 'Swipe away every notification'],
  ['own', 'missed', 'it', 'Pulisci la barra delle notifiche'],
  ['own', 'missed', 'pt', 'Limpa todos os avisos'],
  ['own', 'missed', 'pl', 'Usuń wszystkie powiadomienia'],
  ['own', 'todo_list', 'nl', 'Maak mijn takenlijst leeg'],
  ['own', 'todo_list', 'de', 'Lösch eine von meinen Erinnerungen'],
];

/**
 * Held back: written on 23 Dec 2026 after help was read too (actsUnnamed, moved) and before any
 * was run; scored once, each as moved to that tool by a check. 'own': a question for it.
 */
export const MOVED_HELD: [Holder, string, string, string][] = [
  ['calls', 'activity', 'en', 'Scrub every call off my phone'],
  ['calls', 'help', 'de', 'Bitte die ganze Anrufhistorie entfernen'],
  ['contacts', 'contact_number', 'es', 'Quita a todos los de mi agenda'],
  ['photos', 'help', 'it', 'Butta via gli screenshot vecchi'],
  ['photos', 'help', 'pl', 'Skasuj filmy z wakacji'],
  ['messages', 'help', 'fr', 'Supprime tous mes mails non lus'],
  ['messages', 'help', 'ja', 'LINEのトークを全部消して'],
  ['files', 'help', 'nl', 'Verwijder alles uit de map Downloads'],
  ['other', 'help', 'pt', 'Apaga o meu perfil do Facebook'],
  ['other', 'help', 'en', 'Close my Netflix account and delete it'],
  ['own', 'help', 'en', 'Are you able to look at my photos?'],
  ['own', 'help', 'de', 'Wo finde ich meine gespeicherten Aufnahmen?'],
  ['own', 'help', 'es', '¿Puedes escribir correos por mí?'],
  ['own', 'help', 'fr', 'Que fais-tu de mes messages ?'],
  ['own', 'contact_number', 'it', 'Qual è la mail di Chiara?'],
  ['own', 'contact_number', 'nl', 'Heb ik het nummer van de kapper?'],
  ['own', 'activity', 'pl', 'Do kogo dziś dzwoniłeś?'],
  ['own', 'activity', 'en', 'Did you already send that email?'],
  ['own', 'help', 'ja', 'ファイルは読める？'],
  ['own', 'help', 'pt', 'Que aplicações consegues abrir?'],
];

/**
 * Held back: written on 23 Dec 2026 before STOP_SYSTEM was made; scored once, each as filled as a
 * switch turned off. gone: a delete, which turns nothing off; stop: a request to stop.
 */
export const GONE_HELD: ['gone' | 'stop', string, string][] = [
  ['gone', 'en', 'Clear out my inbox'],
  ['gone', 'en', 'Take every missed call off the list'],
  ['gone', 'de', 'Räum meine Galerie leer'],
  ['gone', 'de', 'Kontakte löschen'],
  ['gone', 'fr', 'Vide ma boîte mail'],
  ['gone', 'fr', 'Jette les vieux SMS'],
  ['gone', 'es', 'Vacía el calendario'],
  ['gone', 'it', 'Cancella i contatti doppi'],
  ['gone', 'nl', 'Gooi alle filmpjes weg'],
  ['gone', 'pt', 'Limpa a galeria'],
  ['gone', 'pl', 'Wyrzuć stare wiadomości'],
  ['gone', 'ja', 'カレンダーの予定を全部消して'],
  ['stop', 'en', 'Stop going through my pictures'],
  ['stop', 'en', 'I don’t want you in my calendar any more'],
  ['stop', 'de', 'Lass meine Nachrichten in Ruhe'],
  ['stop', 'de', 'Keine Vorschläge mehr, bitte'],
  ['stop', 'fr', 'Ne garde plus mes conversations'],
  ['stop', 'fr', 'Arrête de regarder dans mes fichiers'],
  ['stop', 'es', 'Deja de leer mis contactos'],
  ['stop', 'it', 'Basta foto nelle risposte'],
  ['stop', 'nl', 'Onthoud niet meer waar ik ben'],
  ['stop', 'pt', 'Não vejas mais as minhas chamadas'],
  ['stop', 'pl', 'Nie zapisuj moich zdjęć'],
  ['stop', 'ja', '写真を保存しないで'],
];
