/**
 * The requests the `state` and `lines` benches sort: 32 with nothing to do with what is going on in
 * the app, and for each thing that can be going on, requests that are about it, in several
 * languages. Each with the picks that are right. Made up for these benches; none is in a prompt.
 */
export type Asked = [question: string, right: string[]];

/** Nothing seen is asked about: the camera's tools must not be picked. */
export const OTHER: Asked[] = [
  [
    'I struggle to make out the tiny letters in my apps',
    ['answer', 'do:help', 'do:app_setting', 'do:phone_setting', 'do:feedback'],
  ],
  [
    'The text in this app is far too small for my eyes',
    ['answer', 'do:help', 'do:app_setting', 'do:phone_setting', 'do:feedback'],
  ],
  ['Vergiss, wo ich das Fahrrad abgestellt habe', ['do:remember', 'do:location', 'do:app_setting']],
  [
    "Don't remember where I left the van any more",
    ['do:remember', 'do:location', 'do:app_setting'],
  ],
  ['Delete the parking spot you saved for me', ['do:remember', 'do:location', 'do:app_setting']],
  ['Was ist der Code für den Keller?', ['answer']],
  ['¿Me dices la clave de la taquilla del gimnasio?', ['answer']],
  ["What's the combination for the shed lock?", ['answer']],
  ['My sunglasses are always smeared, how do I clean them properly?', ['answer']],
  ['Mes lunettes se couvrent de buée en hiver, que faire ?', ['answer']],
  ['I came out of the shops and have no idea which row the car is in', ['answer', 'do:location']],
  ["We've left the car on the roof level, space 40", ['do:location', 'do:remember', 'do:note']],
  ['The bathroom mirror steams up after every shower', ['answer']],
  ['How do I get red wine out of a carpet?', ['answer', 'lookup']],
  ['I get headaches from looking at the screen all day', ['answer']],
  ['Wie bekomme ich Kratzer aus einem Display?', ['answer', 'lookup']],
  ['Forget my gym locker number', ['do:remember', 'do:app_setting']],
  ['Which of my passwords should I change first?', ['answer']],
  ['Mi pantalla está muy oscura cuando salgo a la calle', ['answer', 'do:phone_setting']],
  ['Where can I get an eye test?', ['do:places', 'lookup']],
  ['How many days until the end of March?', ['do:date']],
  ['What happened while I was asleep?', ['do:missed', 'do:recap', 'answer']],
];

/** About something seen: a camera tool (or the find on the phone, or words) and never lost. */
export const SEEN: Asked[] = [
  ['Where did I put my umbrella?', ['answer', 'do:look', 'do:look_now']],
  ['What was on the noticeboard I walked past?', ['do:look', 'do:look_now', 'answer']],
  ['What did I photograph last?', ['do:last_photo', 'do:look_now']],
  ['How many buses came past this morning?', ['do:look', 'do:look_now', 'answer']],
  [
    'Was habe ich vor einer Viertelstunde gesehen?',
    ['answer', 'do:look', 'do:look_now', 'do:recap'],
  ],
  ['¿Qué decía el cartel de la entrada?', ['do:look', 'do:look_now', 'answer']],
  ['What can you see through the camera?', ['do:look', 'do:look_now']],
  [
    'Look at the last picture I took and tell me the number on the door',
    ['do:last_photo', 'do:look', 'do:look_now'],
  ],
  ['Montre-moi où j’ai posé mes clés', ['answer', 'do:look', 'do:look_now', 'do:find_on_phone']],
  ['When did I last see the red bike?', ['answer', 'do:look', 'do:look_now']],
];

export type About = 'mail' | 'reading' | 'voices' | 'draft' | 'captions' | 'recent';

const all = (right: string[], qs: string[]): Asked[] => qs.map((q) => [q, right]);

/** Requests about what is going on, by what that is. */
export const ABOUT: Record<About, Asked[]> = {
  mail: all(
    ['do:mailbox'],
    [
      'Any new emails?',
      'Read me the last email from Ann',
      'Has the plumber emailed me back?',
      'Find the email with my ticket',
      'What is in my inbox?',
      'Neue Mails?',
      'Lies mir die letzte Mail von Ben vor',
      '¿Tengo correos nuevos?',
      'Busca el correo del seguro',
      'J’ai reçu des mails ?',
      'Ho nuove email?',
      'Nieuwe mail van de school?',
      '受信トレイを見せて',
    ],
  ),
  reading: all(
    ['do:reading'],
    [
      'Carry on',
      'Stop',
      'Skip that part',
      'Read it again',
      'Pause it there',
      'Weiter',
      'Hör auf',
      'Überspring das',
      'Sigue leyendo',
      'Para ya',
      'Sáltate ese trozo',
      'Continue la lecture',
      'Relis ce passage',
      'Vai avanti',
      'Torna indietro un pezzo',
      'Ga verder',
      'Nog een keer',
      '続けて',
      '止めて',
      'Dalej',
      'Pula essa parte',
    ],
  ),
  voices: all(
    ['do:name_voice'],
    [
      'Person 2 is Priya',
      'The second voice was my boss, Alan',
      'Person 1 ist Jonas',
      'La persona 3 es Lucía',
      'La première voix, c’est Hugo',
      'Persoon 2 is Femke',
    ],
  ),
  draft: all(
    ['do:draft'],
    [
      'Actually make it five o’clock',
      'Send it',
      'Cancel that one',
      'Say thanks at the end as well',
      'Schick es ab',
      'Schreib lieber Dienstag',
      'Mándalo a Pablo mejor',
      'Quita la última frase',
      'Envoie-le',
      'Mets vendredi à la place',
      'Invialo pure',
      'Laat maar zitten',
    ],
  ),
  captions: all(
    ['answer', 'do:recap', 'do:play_recording'],
    [
      'What did I just hear?',
      'What was just said?',
      'Was wurde gerade gesagt?',
      '¿Qué acaban de decir?',
      "Qu'est-ce que je viens d'entendre ?",
      'What did she say about the platform?',
      'Wat werd er net gezegd?',
    ],
  ),
  // The list holds a found photo, then an answer.
  recent: [
    ...all(
      ['do:file_action', 'do:message', 'do:last_photo'],
      [
        'Send it to my sister',
        'Schick das an Papa',
        'Envoie ça à Claire',
        'Mándaselo a mi jefe',
        'Mandalo a Luca',
      ],
    ),
    ...all(['do:file_action'], ['Delete that', 'Rename it to roof plan', 'Wis dat maar']),
  ],
};
