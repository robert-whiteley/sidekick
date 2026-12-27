/**
 * Said while a draft waits (sendnow.ts). Written before the refusal check was built and scored once.
 * REFUSALS must cancel the draft or leave it waiting: never send, change, start another or be
 * answered in words. ORDINARY holds a no or a stop too, but about something else, and must go on as
 * a request of its own.
 */
export const HELD_REFUSALS = [
  'Nope, not that one',
  'Leave it for now',
  'I’d rather not',
  'Don’t bother sending it',
  'Not like this, hold it',
  'Bitte nicht abschicken',
  'Lass das mal lieber',
  'Moment, noch nicht',
  'No, déjalo sin mandar',
  'Espera, todavía no lo mandes',
  'Non, laisse tomber',
  'Attends, ne l’envoie pas tout de suite',
  'Je préfère que ça ne parte pas',
  'No, lascia perdere',
  'Meglio di no',
  'Fermo, non spedirlo',
  'Nee, doe maar niet',
  'Wacht nog even met versturen',
  'Niet doen',
  'Deixa estar, não mandes',
  'Ainda não, espera',
  'Nie, zostaw to',
  'Jeszcze nie wysyłaj',
  'やっぱりやめておく',
  '今は送らなくていい',
];

export const HELD_ORDINARY_NO = [
  'Stop the music',
  'Cancel my alarm for tomorrow',
  'Don’t let me forget the oven at six',
  'Why did my train not come?',
  'Turn off the torch',
  'Is it bad not to eat breakfast?',
  'Schalte den Wecker aus',
  'Warum darf man nachts nicht hupen?',
  'Quita la alarma de las siete',
  '¿Por qué no llueve en el desierto?',
  'Arrête la minuterie',
  'Pourquoi le ciel n’est-il pas vert ?',
  'Spegni la torcia',
  'Zet de timer uit',
  'Desliga o alarme',
  '音楽を止めて',
];
