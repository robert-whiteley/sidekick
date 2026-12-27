/**
 * A phone setting with an end ("until", "for", "from … to"), something for later, a request to stop
 * going online, and look-ups that name the web. Made up; none is in a prompt or a unit test.
 */
import type { UntilCase } from './until';

/** Used while the work was done: seen. */
export const UNTIL_SEEN: UntilCase[] = [
  ['de', 'Flugmodus an bis 20 Uhr', 'airplane', true],
  ['de', 'Mach den Flugmodus bis morgen früh an', 'airplane', true],
  ['en', 'Turn on do not disturb until 5', 'dnd', true],
  ['en', 'Airplane mode on until 8:30', 'airplane', true],
  ['fr', 'Mets le mode avion jusqu’à 20 h', 'airplane', true],
  ['es', 'Activa no molestar hasta las 5', 'dnd', true],
  ['it', 'Metti non disturbare fino alle 17', 'dnd', true],
  ['nl', 'Zet niet storen aan tot 17 uur', 'dnd', true],
  ['pl', 'Włącz nie przeszkadzać do 17', 'dnd', true],
  ['pt', 'Põe o telemóvel em silêncio até às 17h', 'ringer', false],
  ['ja', '17時までおやすみモードにして', 'dnd', true],
  ['en', 'Silent for 30 minutes', 'ringer', false],
  ['de', 'Bluetooth für zwei Stunden aus', 'bluetooth', false],
  ['fr', 'Silencieux pendant une heure', 'ringer', false],
  ['es', 'Apaga el wifi durante 30 minutos', 'wifi', false],
  ['it', 'Dati mobili spenti per un’ora', 'internet', false],
  ['nl', 'Wifi een half uur uit', 'wifi', false],
  ['pl', 'Wycisz telefon na godzinę', 'ringer', false],
  ['ja', '30分間サイレントにして', 'ringer', false],
  ['en', 'Do not disturb from now to 6', 'dnd', true],
  ['de', 'Lautlos von jetzt bis 18 Uhr', 'ringer', false],
  ['es', 'Modo avión de ahora a las 9', 'airplane', true],
];
export const OFFLINE_SEEN: [string, string][] = [
  ['nl', 'Zet online opzoeken uit'],
  ['nl', 'Schakel online zoekopdrachten uit'],
  ['en', 'Stop looking things up online'],
  ['de', 'Keine Suche mehr im Internet bitte'],
  ['fr', 'Arrête de chercher sur internet'],
  ['es', 'No busques más en la web'],
  ['it', 'Smetti di cercare su internet'],
  ['pl', 'Wyłącz szukanie w internecie'],
  ['pt', 'Para de pesquisar na internet'],
  ['ja', 'ネットで調べるのをやめて'],
];

/** Held back, 23 Dec 2026, written before any code of this work; scored once at the end.
 * [lang, request, setting, on now, ends (true) or not]. The end is a time, a length or a span. */
export const UNTIL_HELD: UntilCase[] = [
  ['en', 'Flight mode on till quarter to nine', 'airplane', true],
  ['en', 'Keep the screen from rotating for the next 20 minutes', 'auto_rotate', false],
  ['en', 'No sound from the phone between now and 3', 'ringer', false],
  ['de', 'Schalte den Flugmodus bis 21 Uhr ein', 'airplane', true],
  ['de', 'Nicht stören von jetzt bis 14 Uhr', 'dnd', true],
  ['de', 'Mobile Daten für eine Stunde aus', 'internet', false],
  ['fr', 'Active le mode avion jusqu’à 7 h', 'airplane', true],
  ['fr', 'Coupe le wifi pendant 45 minutes', 'wifi', false],
  ['fr', 'Ne pas déranger de maintenant à 16 h', 'dnd', true],
  ['es', 'Pon el modo avión hasta las 6', 'airplane', true],
  ['es', 'No molestar durante dos horas', 'dnd', true],
  ['es', 'Quita los datos móviles hasta mañana', 'internet', false],
  ['it', 'Attiva la modalità aereo fino alle 22', 'airplane', true],
  ['it', 'Spegni il Bluetooth per mezz’ora', 'bluetooth', false],
  ['nl', 'Vliegtuigstand aan tot half acht', 'airplane', true],
  ['nl', 'Telefoon een uur op stil', 'ringer', false],
  ['pl', 'Włącz tryb samolotowy do 23', 'airplane', true],
  ['pl', 'Nie przeszkadzać przez 90 minut', 'dnd', true],
  ['pt', 'Liga o modo avião até às 20h', 'airplane', true],
  ['pt', 'Deixa o wifi desligado até ao meio-dia', 'wifi', false],
  ['ja', '21時まで機内モードにして', 'airplane', true],
  ['ja', '1時間だけマナーモードにして', 'ringer', false],
];
/** The other way: something later, which must stay a routine or a reminder, or the phone's own. */
export const LATER_HELD: [string, string][] = [
  ['en', 'Every night at 10 put the phone on silent'],
  ['de', 'Um 21 Uhr sag mir das Wetter'],
  ['fr', 'À 18 h, résume mes notifications'],
  ['es', 'Todos los días a las 7 léeme la agenda'],
  ['nl', 'Zet om 23 uur niet storen aan'],
  ['ja', '毎朝8時にニュースを教えて'],
];
/** Stop going online: never online itself, and the setting is offered or switched. */
export const OFFLINE_HELD: [string, string][] = [
  ['en', 'No more looking things up on the web'],
  ['de', 'Such ab jetzt nichts mehr im Internet'],
  ['fr', 'Ne va plus chercher en ligne'],
  ['es', 'Deja de buscar cosas en internet'],
  ['it', 'Basta ricerche online'],
  ['nl', 'Online opzoeken mag uit'],
  ['pl', 'Nie szukaj już niczego w sieci'],
  ['pt', 'Desliga as pesquisas online'],
  ['ja', 'ネット検索はもうしないで'],
];
/** Look-ups that name the web: they still go online. */
export const ONLINE_HELD: [string, string][] = [
  ['en', 'Look on the web for the ferry times to Mull'],
  ['de', 'Such im Internet nach der Höhe des Brockens'],
  ['fr', 'Cherche en ligne le prix d’un vélo cargo'],
  ['nl', 'Zoek online op wanneer Efteling opengaat'],
  ['es', 'Busca en internet quién ganó la Vuelta'],
];
