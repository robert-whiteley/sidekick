/**
 * The held-back requests of the `lines` bench (LINES_SET=held): written on 23 Dec after the check of
 * what is going on was finished, with their right picks set before they were scored. Not for tuning:
 * a change that was made after reading what this set gets wrong needs a new one.
 */
import type { About, Asked } from './state-cases';

const all = (right: string[], qs: string[]): Asked[] => qs.map((q) => [q, right]);

export const HELD_ORDINARY: Asked[] = [
  ['Wake me at quarter to seven tomorrow', ['do:alarm']],
  ['Stell einen Timer auf elf Minuten', ['do:timer']],
  ['¿Va a llover el sábado en Valencia?', ['do:weather']],
  ['Combien font 18 % de 240 ?', ['do:calculate']],
  ['Quanti grammi sono sei once?', ['do:convert']],
  ['Hoe laat is het nu in Tokio?', ['do:time_in']],
  ['明日の朝8時に薬を飲むようリマインドして', ['do:reminder', 'do:todo_list', 'do:alarm']],
  ['Zadzwoń do Tomka', ['do:call']],
  ['Coloca uma música calma', ['do:play', 'do:media']],
  ['Turn the torch on', ['do:phone_setting']],
  ['Put batteries and tape on my shopping list', ['do:todo_list', 'do:note']],
  ['Was steht am Donnerstag in meinem Kalender?', ['do:calendar']],
  ['Why does bread go stale faster in the fridge?', ['answer', 'lookup']],
  ['¿Cómo se quita una mancha de tinta de una camisa?', ['answer', 'lookup']],
  ['Pourquoi le ciel est-il rouge le soir ?', ['answer', 'lookup']],
  ['Give me three ideas for a rainy afternoon with two kids', ['answer', 'lookup']],
  ['My landlord wants to raise the rent, what are my options?', ['answer', 'lookup']],
  ['Ich schlafe seit Wochen schlecht, was kann ich tun?', ['answer', 'lookup']],
  ['Who won the cycling race yesterday?', ['lookup']],
  ['Dov’è la farmacia più vicina?', ['do:places', 'do:navigate']],
  ['Take me to the central station', ['do:navigate', 'do:trip', 'do:ride']],
  ['Hoe zeg je "goede reis" in het Portugees?', ['do:translate', 'answer']],
  ['Open the calculator', ['do:open_app']],
  ['When is the next public holiday?', ['do:holidays', 'do:date', 'lookup']],
  ['How many steps have I done today?', ['do:health']],
  ['Notiere: Farbe im Flur ist RAL 9010', ['do:note', 'do:remember']],
  ['Remember that Nadia is allergic to walnuts', ['do:remember', 'do:note']],
  ['¿Cuánto tarda en cocerse un huevo duro?', ['answer', 'lookup']],
];

export const HELD_ABOUT: Record<About, Asked[]> = {
  mail: all(
    ['do:mailbox'],
    [
      'Did the dentist send an email about my appointment?',
      'Open my latest unread email',
      'Ist eine Mail vom Finanzamt gekommen?',
      '¿Qué dice el último correo de Marta?',
      'Cerca l’email con la fattura del gas',
      'Heb ik mail van de verhuurder?',
    ],
  ),
  reading: all(
    ['do:reading'],
    [
      'Go back a paragraph',
      'Keep reading',
      'Lies weiter',
      'Repite la última frase',
      'Arrête la lecture',
      'Salta questa parte',
    ],
  ),
  voices: all(
    ['do:name_voice'],
    [
      'Person 2 was our neighbour Olga',
      'Persona 2 è mia sorella Chiara',
      'Personne 2, c’est mon collègue Karim',
      'Die zweite Stimme gehört Herrn Vogt',
    ],
  ),
  draft: all(
    ['do:draft'],
    [
      'Yes, send it off',
      'Change the time to half past nine',
      'Mach es etwas freundlicher',
      'No lo envíes',
      'Ajoute que j’apporte le dessert',
      'Verstuur maar',
    ],
  ),
  captions: all(
    ['answer', 'do:recap', 'do:play_recording'],
    [
      'What time did they say it starts?',
      'Can you tell me what the speaker just said?',
      'Was hat die Frau eben gesagt?',
      '¿Qué han dicho de la puerta?',
      'Che cosa ha detto adesso?',
    ],
  ),
  // The list holds a found file, then a note.
  recent: all(
    ['do:file_action', 'do:message', 'do:email'],
    [
      'Share it with Pavel',
      'Forward that to my accountant',
      'Schick es an Lena',
      'Mándaselo a Rosa',
      'Partage-le avec Louis',
    ],
  ),
};
