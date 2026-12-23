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
