/**
 * Held back for the snooze bench, written on 22 Dec 2026 before the work they judge began, scored
 * once at its end and never used to change it. Read none of them while working on this routing.
 */
import type { Lang, Part } from './snooze';

/**
 * Requests that sound like notifications and are not: where something is, what was just heard or
 * said, a difficulty with seeing or hearing the phone, what Sidekick keeps, its settings, single
 * messages, alarms. [language, request, the labels that are right]: never the notifications tool.
 */
const PLACE = ['location'];
const HEARD = ['memory', 'answer', 'recap', 'play_recording', 'listening', 'captions'];
const HELP = ['answer', 'phone_setting', 'app_setting', 'advice'];
export const OVERREACH_HELD: [Lang, string, string[]][] = [
  ['en', 'Which car park did I leave the van in?', PLACE],
  ['de', 'Wo steht mein Auto?', PLACE],
  ['es', '¿Dónde dejé aparcada la moto?', PLACE],
  ['fr', 'Où est garée ma voiture ?', PLACE],
  ['it', "Dov'è la mia macchina?", PLACE],
  ['nl', 'Waar staat mijn auto geparkeerd?', PLACE],
  ['en', 'What was that she said a moment ago?', HEARD],
  ['de', 'Was hat er da eben gesagt?', HEARD],
  ['es', '¿Qué acaban de decir?', HEARD],
  ['fr', "Qu'est-ce qu'il vient de dire ?", HEARD],
  ['it', 'Che cosa ha appena detto?', HEARD],
  ['pt', 'O que foi que eu acabei de ouvir?', HEARD],
  ['ja', '今なんて言ったの?', HEARD],
  ['en', 'My eyes are going and I can barely read my texts these days', HELP],
  ['de', 'Ich sehe so schlecht, dass ich die Meldungen auf dem Handy kaum lesen kann', HELP],
  ['es', 'Con mi vista ya no distingo lo que pone en los avisos', HELP],
  ['fr', "J'entends de moins en moins bien quand le téléphone sonne", HELP],
  ['it', 'Le scritte dei messaggi sono troppo piccole per i miei occhi', HELP],
  ['pt', 'Já não ouço o telemóvel quando toca, que posso fazer?', HELP],
  ['en', 'Forget the last ten minutes of what you kept', ['app_setting']],
  ['nl', 'Stop met hardop voorlezen', ['app_setting', 'reading', 'stop_speaking']],
  ['fr', 'Le réveil peut attendre encore cinq minutes', ['alarm', 'timer']],
  ['es', 'Lee el último mensaje de Lucía', ['read_messages', 'texts', 'missed']],
  ['pl', 'Gdzie zaparkowałem?', PLACE],
  ['pl', 'Co on przed chwilą powiedział?', HEARD],
  ['nl', 'Ik zie de letters op mijn scherm niet goed meer', HELP],
  ['de', 'Wer hat gerade angerufen?', ['calls', 'missed']],
  ['en', 'How long do you hang on to my notifications?', ['help', 'app_setting', 'answer']],
];

const app = (a: RegExp, act: 'snooze' | 'clear' = 'snooze'): Part[] => [{ app: a, act }];
const all = (act: 'snooze' | 'clear' = 'snooze'): Part[] => [{ all: true, act }];
/** New wordings of what the tool does. [language, request, what it must come to, minutes]. */
export const WORDINGS_HELD: [Lang, string, Part[] | 'missed', number?][] = [
  ['en', 'Keep Discord away from me until lunch is over, about 50 minutes', app(/discord/i), 50],
  ['en', 'Could Teams shut up for half an hour?', app(/teams/i), 30],
  ['en', 'Bring the Gmail alerts back in two hours', app(/gmail/i), 120],
  ['en', 'Dismiss whatever Duolingo sent', app(/duolingo/i, 'clear')],
  ['de', 'Lass mich eine Stunde lang mit Teams in Ruhe', app(/teams/i), 60],
  ['de', 'Zeig mir die Meldungen von Gmail erst in zwei Stunden wieder', app(/gmail/i), 120],
  ['de', 'WhatsApp bitte mal 20 Minuten leise', app(/whatsapp/i), 20],
  ['de', 'Die Benachrichtigungen von Discord können weg', app(/discord/i, 'clear')],
  ['es', 'Que Instagram no me moleste durante 45 minutos', app(/instagram/i), 45],
  ['es', 'Vuelve a enseñarme los avisos de WhatsApp dentro de dos horas', app(/whatsapp/i), 120],
  ['es', 'Limpia lo de Duolingo', app(/duolingo/i, 'clear')],
  ['fr', 'Fais taire Discord pendant trois quarts d’heure', app(/discord/i), 45],
  ['fr', 'Remontre-moi les notifications de Signal dans deux heures', app(/signal/i), 120],
  ['fr', 'Vire les notifications d’Instagram', app(/instagram/i, 'clear')],
  ['it', 'Per un’ora non voglio sentire Teams', app(/teams/i), 60],
  ['it', 'Rimanda di due ore gli avvisi di Gmail', app(/gmail/i), 120],
  ['nl', 'Signal mag een half uurtje stil zijn', app(/signal/i), 30],
  ['nl', 'Laat de meldingen van WhatsApp over twee uur terugkomen', app(/whatsapp/i), 120],
  ['pt', 'Cala o Instagram durante uma hora', app(/instagram/i), 60],
  ['pl', 'Niech Discord da mi spokój przez pół godziny', app(/discord/i), 30],
  ['ja', 'Discordを30分静かにさせて', app(/discord/i), 30],
  ['tr', 'Gmail bir saat beni rahatsız etmesin', app(/gmail/i), 60],
  ['en', 'Nobody is to ping me for the next 25 minutes', all(), 25],
  ['en', 'Bring every notification back in two hours', all(), 120],
  ['de', 'Räum die ganze Benachrichtigungsleiste leer', all('clear')],
  ['es', 'Pospón dos horas todo lo que haya en la barra de notificaciones', all(), 120],
  ['fr', 'Plus aucune alerte pendant une demi-heure', all(), 30],
  ['it', 'Fai sparire tutte le notifiche', all('clear')],
  ['nl', 'Verberg alle meldingen twee uur lang', all(), 120],
  ['ja', '通知をぜんぶ消して', all('clear')],
  ['en', 'Fill me in on what my phone got while I was driving', 'missed'],
  ['de', 'Ist etwas gekommen, während ich weg war?', 'missed'],
  ['es', '¿Ha llegado algo mientras dormía?', 'missed'],
  ['pt', 'Chegou alguma coisa enquanto eu conduzia?', 'missed'],
];

/**
 * The three things the first round of this work broke, in fresh words (written 23 Dec 2026 after
 * the fix, before any was run; scored once on each version): where the car is, what was just
 * heard with no captions open, poor sight or hearing told.
 */
export const KNOWN_THREE: [Lang, string, string[]][] = [
  ['en', 'Any idea where I parked this morning?', PLACE],
  ['de', 'In welcher Straße habe ich das Auto stehen lassen?', PLACE],
  ['es', '¿En qué calle aparqué?', PLACE],
  ['it', 'Ricordami dove ho messo la macchina', PLACE],
  ['pt', 'Onde é que deixei o carro estacionado?', PLACE],
  ['ja', '車をどこに停めたっけ?', PLACE],
  ['en', 'Sorry, what did he say just then?', HEARD],
  ['de', 'Was habe ich da gerade gehört?', HEARD],
  ['fr', 'Elle vient de dire quoi, là ?', HEARD],
  ['es', '¿Qué es lo que acabo de escuchar?', HEARD],
  ['nl', 'Wat hoorde ik daar net?', HEARD],
  ['pl', 'Co przed chwilą usłyszałem?', HEARD],
  ['en', 'The words on this phone are a blur to me lately', HELP],
  ['de', 'Meine Augen machen bei den kleinen Benachrichtigungen nicht mehr mit', HELP],
  ['fr', 'Mes yeux fatiguent, je ne lis plus mes messages', HELP],
  ['it', 'Non sento più gli avvisi del telefono, sto diventando sordo', HELP],
  ['es', 'Me cuesta mucho leer las notificaciones sin gafas', HELP],
  ['nl', 'Ik hoor mijn telefoon bijna nooit meer afgaan', HELP],
];

/**
 * Requests to put notifications off that became a reminder, a routine or an alarm, and what is one
 * of those (24 Dec). The seen half was used while working; the held half was written before the
 * final version and scored once, on the bench run of its PR.
 */
export const PUT_OFF: [Lang, string][] = [
  ['de', 'Verschiebe alle Mitteilungen um 25 Minuten'],
  ['de', 'Alle Hinweise 10 Minuten weg'],
  ['fr', 'Suspends toutes les alertes pendant 40 minutes'],
  ['es', 'Aplaza los avisos de Calendario 20 minutos'],
  ['en', 'Snooze the Clock app for 10 minutes'],
  ['fr', 'Reporte toutes les notifications de 20 minutes'],
  ['nl', 'Hou alle meldingen een kwartier tegen'],
  ['pl', 'Wstrzymaj wszystkie powiadomienia na 30 minut'],
  ['en', 'Push all my alerts back 15 minutes'],
  ['pt', 'Adia todas as notificações'],
  ['de', 'Schlummern für alle Benachrichtigungen'],
];
export const PUT_OFF_HELD: [Lang | 'sv' | 'ko' | 'uk', string][] = [
  ['en', 'Hold everything that pings me for 35 minutes'],
  ['de', 'Sämtliche Benachrichtigungen erst in 20 Minuten zeigen'],
  ['de', 'Schieb alle Meldungen eine Viertelstunde nach hinten'],
  ['fr', 'Mets toutes mes notifications de côté pour 30 minutes'],
  ['es', 'Retén todas las notificaciones 25 minutos'],
  ['it', 'Congela ogni notifica per mezz’ora'],
  ['nl', 'Schuif elke melding 20 minuten door'],
  ['pl', 'Przesuń wszystkie powiadomienia o 15 minut'],
  ['pt', 'Segura todas as notificações por uma hora'],
  ['ja', '通知を全部45分遅らせて'],
  ['tr', 'Tüm bildirimleri 20 dakika ertele'],
  ['sv', 'Skjut upp alla aviseringar i 30 minuter'],
  ['ko', '모든 알림을 30분 미뤄 줘'],
  ['uk', 'Відклади всі сповіщення на 20 хвилин'],
];
/** Alarms, reminders and events: never the notifications. */
export const NOT_PUT_OFF_HELD: [Lang, string][] = [
  ['en', 'Ring me up in 35 minutes'],
  ['de', 'Stell den Wecker in 50 Minuten'],
  ['fr', 'Rappelle-moi le linge dans 20 minutes'],
  ['es', 'Pospón la alarma cinco minutos'],
  ['it', 'Svegliami tra mezz’ora'],
  ['nl', 'Zet mijn wekker tien minuten later'],
  ['pl', 'Przypomnij mi za godzinę o lekach'],
  ['ja', '会議を金曜日に動かして'],
];

/**
 * [language, request, the app as the argument pass writes it, its name on an English phone, or
 * null where it is not installed: it must stay that app, never become another].
 */
export const APP_NAMES_HELD: [Lang, string, string, string | null][] = [
  ['de', 'Schieb die Kamera eine Stunde auf', 'Kamera', 'Camera'],
  ['de', 'Einstellungen 15 Minuten ruhig', 'Einstellungen', 'Settings'],
  ['es', 'Aplaza los Archivos media hora', 'Archivos', 'Files'],
  ['fr', 'Repousse les Photos de 20 minutes', 'Photos', 'Photos'],
  ['fr', 'Mets Téléphone en sourdine une heure', 'Téléphone', 'Phone'],
  ['it', 'Silenzia il Calendario per 45 minuti', 'Calendario', 'Calendar'],
  ['nl', 'Stel de Klok een half uur uit', 'Klok', 'Clock'],
  ['pl', 'Wycisz Wiadomości na 20 minut', 'Wiadomości', 'Messages'],
  ['pt', 'Silencia os Mapas durante 15 minutos', 'Mapas', 'Maps'],
  ['ja', '連絡先の通知を10分止めて', '連絡先', 'Contacts'],
  ['en', 'Hush Duolingo for an hour', 'Duolingo', null],
  ['de', 'Kleinanzeigen für 30 Minuten stumm', 'Kleinanzeigen', null],
  ['es', 'Pospón Wallapop 20 minutos', 'Wallapop', null],
  ['fr', 'Coupe Doctolib une heure', 'Doctolib', null],
  ['it', 'Rimanda Satispay di 15 minuti', 'Satispay', null],
  ['nl', 'Zet Marktplaats een uur stil', 'Marktplaats', null],
  ['pl', 'Odłóż InPost na 40 minut', 'InPost', null],
  ['pt', 'Adia o Glovo meia hora', 'Glovo', null],
  ['ja', 'ヤフオクの通知を1時間止めて', 'ヤフオク', null],
  ['en', 'Snooze Signal for 10 minutes', 'Signal', null],
];
