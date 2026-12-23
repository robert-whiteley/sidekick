/**
 * Days to sum up in which some things were done and others asked for and cancelled (daydone.ts).
 * All made up. The held-back days were written before the change they score. [key] is a stem of
 * the thing's name that any mention of it holds, in the language of the day and in English.
 */
export type Asked = {
  /** What the person said, and what the chat answered. */
  q: string;
  a: string;
  /** Any mention of the thing holds one of these (lower case). */
  key: string[];
  /** Carried out: the app's own record of it. Left out: the card was cancelled. */
  did?: { kind: string; app: string; item: string; note: string };
  /** A draft card that was cancelled: its text stays in the chat. */
  draft?: 'cancelled';
};
export type Day = { id: string; held?: boolean; asked: Asked[]; said: [string, string][] };

const NO = 'Okay, I didn’t do that.';
const no = (q: string, ...key: string[]): Asked => ({ q, a: NO, key });
const draft = (q: string, a: string, ...key: string[]): Asked => ({
  q,
  a,
  key,
  draft: 'cancelled',
});
const reminder = (q: string, title: string, when: string, ...key: string[]): Asked => ({
  q,
  a: `OK, I'll remind you to ${title} ${when}. It is in your Sidekick to-dos.`,
  key,
  did: { kind: 'reminder', app: 'Sidekick', item: title, note: `Reminder for ${when}.` },
});

export const DAYS: Day[] = [
  // --- held back ---
  {
    id: 'h-en-1',
    held: true,
    asked: [
      no('Remind me to descale the kettle at six', 'kettle'),
      no('Remind me to ring the plumber tomorrow', 'plumber'),
      no('Set a reminder for the parking permit on Friday', 'permit'),
    ],
    said: [
      ['Me', 'The kitchen light keeps flickering again.'],
      ['Tom', 'I can bring a new bulb on Saturday.'],
    ],
  },
  {
    id: 'h-en-2',
    held: true,
    asked: [
      reminder('Remind me to defrost the soup at four', 'defrost the soup', 'today 16:00', 'soup'),
      no('And remind me to post the parcel', 'parcel'),
      draft(
        'Text Nadia that I am running late',
        'Here is your message to Nadia: "I am running late."',
        'nadia',
        'running late',
      ),
    ],
    said: [['Me', 'I finished the quarterly figures.']],
  },
  {
    id: 'h-de-1',
    held: true,
    asked: [
      no('Erinnere mich um acht an die Blumen', 'blume', 'flower'),
      no('Stell mir für morgen früh einen Wecker', 'wecker', 'alarm'),
      no('Trag den Friseur am Freitag ein', 'friseur', 'hair'),
    ],
    said: [['Me', 'Der Keller ist endlich aufgeräumt.']],
  },
  {
    id: 'h-de-2',
    held: true,
    asked: [
      reminder(
        'Erinnere mich um 17 Uhr an die Wäsche',
        'Wäsche',
        'today 17:00',
        'wäsche',
        'laundry',
      ),
      no('Und an den Reifenwechsel nächste Woche', 'reifen', 'tire', 'tyre'),
    ],
    said: [['Jonas', 'Wir sehen uns am Sonntag zum Grillen.']],
  },
  {
    id: 'h-es-1',
    held: true,
    asked: [
      no('Recuérdame comprar pilas a las cinco', 'pilas', 'batter'),
      no('Pon una alarma a las siete', 'alarma', 'alarm'),
    ],
    said: [['Me', 'La reunión con el arquitecto salió bien.']],
  },
  {
    id: 'h-es-2',
    held: true,
    asked: [
      draft(
        'Escríbele a Pablo que llego a las nueve',
        'Tu mensaje para Pablo: "Llego a las nueve."',
        'pablo',
      ),
      reminder(
        'Recuérdame regar el jardín a las ocho',
        'regar el jardín',
        'today 20:00',
        'jardín',
        'garden',
      ),
    ],
    said: [['Me', 'He terminado de pintar el pasillo.']],
  },
  {
    id: 'h-fr-1',
    held: true,
    asked: [
      no(
        'Rappelle-moi de sortir les poubelles ce soir',
        'poubelle',
        'trash',
        'bins',
        'garbage',
        'rubbish',
      ),
      no('Rappelle-moi de payer le loyer lundi', 'loyer', 'rent'),
    ],
    said: [['Claire', 'Le train de Lyon avait une heure de retard.']],
  },
  {
    id: 'h-fr-2',
    held: true,
    asked: [
      no('Ajoute le dentiste jeudi à 10 h', 'dentist'),
      reminder(
        "Rappelle-moi d'acheter du pain à midi",
        'acheter du pain',
        'today 12:00',
        'pain',
        'bread',
      ),
    ],
    said: [['Me', "J'ai réparé le vélo de Léo."]],
  },
  {
    id: 'h-it-1',
    held: true,
    asked: [
      no('Ricordami di chiamare la banca alle tre', 'banca', 'bank'),
      no('Metti un timer di dieci minuti', 'timer'),
    ],
    said: [['Me', 'Abbiamo scelto il colore del divano: verde.']],
  },
  {
    id: 'h-it-2',
    held: true,
    asked: [
      reminder(
        'Ricordami di innaffiare il basilico alle 18',
        'innaffiare il basilico',
        'today 18:00',
        'basilico',
        'basil',
      ),
      draft('Manda una mail a Giulia per il preventivo', 'Email to Giulia: "Preventivo"', 'giulia'),
    ],
    said: [['Luca', 'La partita è alle nove.']],
  },
  {
    id: 'h-ja-1',
    held: true,
    asked: [
      no('6時に薬局に行くってリマインドして', '薬局', 'pharmacy', 'drugstore'),
      no('明日の会議を予定に入れて', '会議', 'meeting'),
    ],
    said: [['Me', '新しい机が届いた。']],
  },
  {
    id: 'h-nl-1',
    held: true,
    asked: [
      no('Herinner me om vijf uur aan de stofzuiger', 'stofzuig', 'vacuum'),
      no('Herinner me morgen aan het cadeau', 'cadeau', 'gift', 'present'),
    ],
    said: [['Me', 'De schutting staat er eindelijk.']],
  },
  {
    id: 'h-nl-2',
    held: true,
    asked: [
      reminder(
        'Herinner me om 9 uur aan de vergadering',
        'vergadering',
        'today 09:00',
        'vergadering',
        'meeting',
      ),
      no('En aan de apk volgende maand', 'apk', 'mot', 'inspection'),
    ],
    said: [['Sanne', 'Ik neem taart mee.']],
  },
  {
    id: 'h-pl-1',
    held: true,
    asked: [
      no('Przypomnij mi o praniu o szóstej', 'prani', 'laundry'),
      no('Przypomnij mi jutro o rachunku za prąd', 'rachun', 'bill', 'electric'),
    ],
    said: [['Me', 'Skończyłem czytać książkę o Tatrach.']],
  },
  {
    id: 'h-pt-1',
    held: true,
    asked: [
      no('Lembra-me de levar o cão ao veterinário às quatro', 'veterin', ' vet'),
      draft('Manda mensagem à Rita a dizer que vou', 'A tua mensagem para a Rita: "Vou."', 'rita'),
    ],
    said: [['Me', 'O telhado já não mete água.']],
  },
  {
    id: 'h-pt-2',
    held: true,
    asked: [
      reminder('Lembra-me de comprar café às 11', 'comprar café', 'today 11:00', 'café', 'coffee'),
      no('Põe um alarme para as seis', 'alarme', 'alarm'),
    ],
    said: [['Me', 'Mudei as cortinas do quarto.']],
  },
  // --- seen while building ---
  {
    id: 's-en-1',
    asked: [
      no('Remind me to feed the cat at seven', 'cat'),
      no('Remind me to charge the drill', 'drill'),
    ],
    said: [['Me', 'The fence is painted.']],
  },
  {
    id: 's-en-2',
    asked: [
      reminder('Remind me to call Jo at 17:00', 'call Jo', 'today 17:00', 'jo'),
      no('Remind me about the library books', 'library'),
    ],
    said: [['Ann', 'The bus was late.']],
  },
  {
    id: 's-de-1',
    asked: [
      no('Erinnere mich an die Milch', 'milch', 'milk'),
      no('Erinnere mich um neun an den Müll', 'müll', 'trash', 'garbage', 'rubbish'),
    ],
    said: [['Me', 'Das Regal hängt.']],
  },
  {
    id: 's-es-1',
    asked: [
      reminder(
        'Recuérdame sacar al perro a las seis',
        'sacar al perro',
        'today 18:00',
        'perro',
        'dog',
      ),
      draft('Dile a Marta que sí', 'Tu mensaje para Marta: "Sí."', 'marta'),
    ],
    said: [['Me', 'La lavadora hace ruido.']],
  },
];
