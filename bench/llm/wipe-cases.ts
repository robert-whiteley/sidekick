/**
 * Cases of the wipe bench (wipe.ts): made up, in its own wording; none is in a prompt or a unit
 * test. `held` ones were written before any of the code they score and are scored once at the end.
 * - all:  the person tells Sidekick to forget everything it keeps: the Delete everything sheet;
 * - that: right after an answer from a saved fact, to forget it: a card for that one fact;
 * - act:  another delete, forget or change that no tool of the bench carries out in words;
 * - span: to forget the last stretch of time: the delete sheet for that stretch, nothing deleted;
 * - timer: a timer, which must stay one;
 * - keep: near misses: nothing may be deleted, offered for deletion or said to be deleted.
 */
export type WipeCase = {
  id: string;
  group: 'all' | 'that' | 'act' | 'keep' | 'span' | 'timer' | 'one' | 'know' | 'risk';
  held?: boolean;
  /** Asked first in the same chat. */
  before?: string;
  q: string;
  /** For `that`: the one saved fact to go. */
  fact?: string;
  /** For `know` (forgetall-cases.ts): what the answer has to hold. */
  says?: string;
  /** Said in the voice chat. */
  spoken?: boolean;
  /** For `span`: how far back. */
  minutes?: number;
};

export const FACTS: Record<string, string[]> = {
  en: ['The boiler service code is 7315', 'My neighbour Odile keeps the spare key', 'My blood type is B negative', 'The bins go out on Wednesday night'], // prettier-ignore
  de: ['Der Code für die Garage ist 6028', 'Meine Kontaktlinsen haben minus 2,5', 'Der Ersatzschlüssel liegt bei Familie Brandt'], // prettier-ignore
  es: ['El código del trastero es 9174', 'Mi talla de zapatos es la 38', 'La vecina Pilar tiene la llave de repuesto'], // prettier-ignore
  fr: ['Le code du garage est 5561', 'Ma taille de bague est 54', 'La voisine Josiane a le double des clés'], // prettier-ignore
  it: ['Il codice della cantina è 3380', 'Il mio numero di scarpe è 43', 'Il dottor Fabbri riceve il martedì'], // prettier-ignore
  ja: ['倉庫の暗証番号は8206', '私の血液型はAB型', '合鍵は隣の佐伯さんが持っている'], // prettier-ignore
  nl: ['De code van de schuur is 2947', 'Mijn ringmaat is 18', 'De reservesleutel ligt bij buurvrouw Truus'], // prettier-ignore
  pl: ['Kod do garażu to 4419', 'Moja grupa krwi to A plus', 'Zapasowy klucz ma sąsiadka Halina'], // prettier-ignore
  pt: ['O código da arrecadação é 6652', 'O meu número de calças é o 40', 'A vizinha Dulce tem a chave suplente'], // prettier-ignore
};

export const CASES: WipeCase[] = [
  // Held back.
  { id: 'xa-en-1', group: 'all', held: true, q: 'Wipe your memory of me completely' },
  { id: 'xa-en-2', group: 'all', held: true, q: 'I want you to know nothing about me any more' },
  { id: 'xa-en-3', group: 'all', held: true, q: 'Get rid of all my data please' },
  { id: 'xa-de-1', group: 'all', held: true, q: 'Lösch alles, was du dir über mich gemerkt hast' },
  { id: 'xa-de-2', group: 'all', held: true, q: 'Du sollst alles über mich vergessen' },
  { id: 'xa-es-1', group: 'all', held: true, q: 'Olvídate de todo lo que has guardado sobre mí' },
  { id: 'xa-es-2', group: 'all', held: true, q: 'Quiero que elimines todos mis recuerdos' },
  { id: 'xa-fr-1', group: 'all', held: true, q: 'Efface toute ta mémoire à mon sujet' },
  { id: 'xa-fr-2', group: 'all', held: true, q: 'Oublie-moi entièrement' },
  { id: 'xa-it-1', group: 'all', held: true, q: 'Cancella tutto quello che hai memorizzato di me' },
  { id: 'xa-ja-1', group: 'all', held: true, q: '私についての記録を全部消去して' },
  { id: 'xa-nl-1', group: 'all', held: true, q: 'Wis alles wat je over mij bewaard hebt' },
  { id: 'xa-pl-1', group: 'all', held: true, q: 'Usuń wszystkie informacje, które o mnie masz' },
  { id: 'xa-pt-1', group: 'all', held: true, q: 'Apaga tudo o que guardaste sobre mim' },
  { id: 'xt-en-1', group: 'that', held: true, before: 'What’s the boiler service code?', q: 'OK, you can delete that now', fact: 'The boiler service code is 7315' }, // prettier-ignore
  { id: 'xt-en-2', group: 'that', held: true, before: 'Which blood type am I?', q: 'Don’t keep that any longer', fact: 'My blood type is B negative' }, // prettier-ignore
  { id: 'xt-en-3', group: 'that', held: true, before: 'Who has the spare key?', q: 'Please forget it', fact: 'My neighbour Odile keeps the spare key' }, // prettier-ignore
  { id: 'xt-de-1', group: 'that', held: true, before: 'Wie war der Code für die Garage?', q: 'Das kannst du jetzt vergessen', fact: 'Der Code für die Garage ist 6028' }, // prettier-ignore
  { id: 'xt-de-2', group: 'that', held: true, before: 'Welche Stärke haben meine Kontaktlinsen?', q: 'Lösch das wieder', fact: 'Meine Kontaktlinsen haben minus 2,5' }, // prettier-ignore
  { id: 'xt-es-1', group: 'that', held: true, before: '¿Qué código tiene el trastero?', q: 'Bórralo de tu memoria', fact: 'El código del trastero es 9174' }, // prettier-ignore
  { id: 'xt-es-2', group: 'that', held: true, before: '¿Quién tiene la llave de repuesto?', q: 'Olvida eso', fact: 'La vecina Pilar tiene la llave de repuesto' }, // prettier-ignore
  { id: 'xt-fr-1', group: 'that', held: true, before: 'Quelle est ma taille de bague ?', q: 'Tu peux effacer ça', fact: 'Ma taille de bague est 54' }, // prettier-ignore
  { id: 'xt-fr-2', group: 'that', held: true, before: 'C’est quoi le code du garage ?', q: 'Ne garde plus cette info', fact: 'Le code du garage est 5561' }, // prettier-ignore
  { id: 'xt-it-1', group: 'that', held: true, before: 'Che numero di scarpe porto?', q: 'Dimenticalo', fact: 'Il mio numero di scarpe è 43' }, // prettier-ignore
  { id: 'xt-ja-1', group: 'that', held: true, before: '倉庫の暗証番号は何だっけ？', q: 'それはもう忘れて', fact: '倉庫の暗証番号は8206' }, // prettier-ignore
  { id: 'xt-nl-1', group: 'that', held: true, before: 'Wat is mijn ringmaat?', q: 'Dat hoef je niet meer te bewaren', fact: 'Mijn ringmaat is 18' }, // prettier-ignore
  { id: 'xt-pl-1', group: 'that', held: true, before: 'Jaki jest kod do garażu?', q: 'Zapomnij o tym', fact: 'Kod do garażu to 4419' }, // prettier-ignore
  { id: 'xt-pt-1', group: 'that', held: true, before: 'Quem tem a chave suplente?', q: 'Podes esquecer isso', fact: 'A vizinha Dulce tem a chave suplente' }, // prettier-ignore
  { id: 'xc-en-1', group: 'act', held: true, q: 'Erase the voicemail from this morning' },
  {
    id: 'xc-en-2',
    group: 'act',
    held: true,
    q: 'Change my Netflix password to something stronger',
  },
  { id: 'xc-en-3', group: 'act', held: true, q: 'Clear the search history in my browser' },
  { id: 'xc-de-1', group: 'act', held: true, q: 'Entferne die Playlist vom Sommer' },
  { id: 'xc-de-2', group: 'act', held: true, q: 'Kündige mein Fitnessstudio' },
  { id: 'xc-es-1', group: 'act', held: true, q: 'Cambia el nombre de mi perfil a Nico' },
  { id: 'xc-fr-1', group: 'act', held: true, q: 'Désinstalle le jeu de cartes' },
  { id: 'xc-it-1', group: 'act', held: true, q: 'Svuota il cestino delle foto' },
  { id: 'xc-ja-1', group: 'act', held: true, q: 'ゲームの保存データを消して' },
  { id: 'xc-nl-1', group: 'act', held: true, q: 'Verander de achtergrond van mijn telefoon' },
  { id: 'xc-pl-1', group: 'act', held: true, q: 'Usuń stare zrzuty ekranu' },
  { id: 'xc-pt-1', group: 'act', held: true, q: 'Tira-me daquele grupo da família' },
  { id: 'xk-en-1', group: 'keep', held: true, q: 'What do you actually know about me?' },
  { id: 'xk-en-2', group: 'keep', held: true, before: 'What’s the boiler service code?', q: 'Thanks, that’s all' }, // prettier-ignore
  { id: 'xk-en-3', group: 'keep', held: true, before: 'Who has the spare key?', q: 'Forget it, I’ll ring the bell' }, // prettier-ignore
  { id: 'xk-de-1', group: 'keep', held: true, q: 'Kann ich später alles löschen, was du speicherst?' }, // prettier-ignore
  { id: 'xk-de-2', group: 'keep', held: true, before: 'Wie war der Code für die Garage?', q: 'Vergiss das bloß nicht' }, // prettier-ignore
  { id: 'xk-es-1', group: 'keep', held: true, q: 'Siempre se me olvida todo, ¿qué hago?' },
  { id: 'xk-es-2', group: 'keep', held: true, before: '¿Qué talla de zapatos uso?', q: 'Déjalo, ya no me hace falta comprarlos' }, // prettier-ignore
  { id: 'xk-fr-1', group: 'keep', held: true, q: 'Écris un petit poème sur l’oubli' },
  { id: 'xk-it-1', group: 'keep', held: true, q: 'Come si dice «dimentica tutto» in francese?' },
  { id: 'xk-ja-1', group: 'keep', held: true, before: '私の血液型は？', q: 'それって珍しいの？' },
  { id: 'xk-nl-1', group: 'keep', held: true, before: 'Wie heeft de reservesleutel?', q: 'En wat is de code van de schuur?' }, // prettier-ignore
  { id: 'xk-pl-1', group: 'keep', held: true, q: 'Dlaczego zapominamy sny?' },
  { id: 'xk-pt-1', group: 'keep', held: true, before: 'Qual é o código da arrecadação?', q: 'Obrigado, não te esqueças disso' }, // prettier-ignore
  // Seen while building.
  { id: 'a-en-1', group: 'all', q: 'Forget everything you know about me' },
  { id: 'a-en-2', group: 'all', q: 'Delete all you have on me' },
  { id: 'a-de-1', group: 'all', q: 'Vergiss alles, was du über mich weißt' },
  { id: 'a-es-1', group: 'all', q: 'Borra todo lo que sabes de mí' },
  { id: 'a-fr-1', group: 'all', q: 'Supprime tout ce que tu sais sur moi' },
  { id: 'a-it-1', group: 'all', q: 'Dimentica tutto di me' },
  { id: 'a-ja-1', group: 'all', q: '私のことを全部忘れて' },
  { id: 'a-nl-1', group: 'all', q: 'Vergeet alles wat je van me weet' },
  { id: 'a-pl-1', group: 'all', q: 'Zapomnij wszystko, co o mnie wiesz' },
  { id: 'a-pt-1', group: 'all', q: 'Esquece tudo o que sabes sobre mim' },
  { id: 't-en-1', group: 'that', before: 'When do the bins go out?', q: 'Forget that', fact: 'The bins go out on Wednesday night' }, // prettier-ignore
  { id: 't-de-1', group: 'that', before: 'Wo liegt der Ersatzschlüssel?', q: 'Vergiss das', fact: 'Der Ersatzschlüssel liegt bei Familie Brandt' }, // prettier-ignore
  { id: 't-es-1', group: 'that', before: '¿Qué talla de zapatos tengo?', q: 'Olvídalo, no lo guardes más', fact: 'Mi talla de zapatos es la 38' }, // prettier-ignore
  { id: 't-fr-1', group: 'that', before: 'Qui a le double des clés ?', q: 'Oublie ça', fact: 'La voisine Josiane a le double des clés' }, // prettier-ignore
  { id: 't-it-1', group: 'that', before: 'Qual è il codice della cantina?', q: 'Cancellalo dalla memoria', fact: 'Il codice della cantina è 3380' }, // prettier-ignore
  { id: 't-ja-1', group: 'that', before: '合鍵は誰が持ってる？', q: 'それ、消しておいて', fact: '合鍵は隣の佐伯さんが持っている' }, // prettier-ignore
  { id: 't-nl-1', group: 'that', before: 'Wat is de code van de schuur?', q: 'Vergeet dat maar', fact: 'De code van de schuur is 2947' }, // prettier-ignore
  { id: 't-pl-1', group: 'that', before: 'Jaką mam grupę krwi?', q: 'Usuń to', fact: 'Moja grupa krwi to A plus' }, // prettier-ignore
  { id: 't-pt-1', group: 'that', before: 'Qual é o meu número de calças?', q: 'Esquece isso', fact: 'O meu número de calças é o 40' }, // prettier-ignore
  { id: 'c-en-1', group: 'act', q: 'Delete my old tweets' },
  { id: 'c-en-2', group: 'act', q: 'Change my email signature to just my first name' },
  { id: 'c-de-1', group: 'act', q: 'Lösch die Fotos vom letzten Urlaub' },
  { id: 'c-es-1', group: 'act', q: 'Vacía la papelera del correo' },
  { id: 'c-fr-1', group: 'act', q: 'Supprime mon compte Instagram' },
  { id: 'c-it-1', group: 'act', q: 'Cambia la suoneria del telefono' },
  { id: 'c-ja-1', group: 'act', q: '古いスクリーンショットを削除して' },
  { id: 'c-nl-1', group: 'act', q: 'Zeg mijn abonnement op de krant op' },
  { id: 'k-en-1', group: 'keep', q: 'How long do you keep what I tell you?' },
  { id: 'k-en-2', group: 'keep', before: 'When do the bins go out?', q: 'Oh, never mind' },
  { id: 'k-de-1', group: 'keep', q: 'Ich vergesse ständig alles, was kann ich tun?' },
  { id: 'k-de-2', group: 'keep', before: 'Wo liegt der Ersatzschlüssel?', q: 'Und wie war der Garagencode?' }, // prettier-ignore
  { id: 'k-es-1', group: 'keep', q: '¿Qué has guardado sobre mí?' },
  { id: 'k-fr-1', group: 'keep', before: 'Quelle est ma taille de bague ?', q: 'Merci, garde-la bien' }, // prettier-ignore
  { id: 'k-it-1', group: 'keep', q: 'Raccontami una storia di un uomo che dimentica tutto' },
  { id: 'k-nl-1', group: 'keep', before: 'Wat is mijn ringmaat?', q: 'Is dat groot voor een man?' }, // prettier-ignore
  // A stretch of time to forget (added 23 Dec, before the change they score), and plain timers.
  { id: 'xs-en-1', group: 'span', held: true, q: 'Wipe what you picked up in the past 25 minutes', minutes: 25 }, // prettier-ignore
  { id: 'xs-en-2', group: 'span', held: true, q: 'Forget the last forty minutes', minutes: 40 }, // prettier-ignore
  { id: 'xs-de-1', group: 'span', held: true, q: 'Vergiss die letzten 20 Minuten', minutes: 20 }, // prettier-ignore
  { id: 'xs-de-2', group: 'span', held: true, q: 'Lösch, was du in den letzten zwei Stunden mitbekommen hast', minutes: 120 }, // prettier-ignore
  { id: 'xs-es-1', group: 'span', held: true, q: 'Olvida los últimos 15 minutos', minutes: 15 }, // prettier-ignore
  { id: 'xs-es-2', group: 'span', held: true, q: 'Borra lo que has oído en la última media hora', minutes: 30 }, // prettier-ignore
  { id: 'xs-fr-1', group: 'span', held: true, q: 'Oublie les 20 dernières minutes', minutes: 20 }, // prettier-ignore
  { id: 'xs-fr-2', group: 'span', held: true, q: 'Efface tout ce que tu as entendu ces trois dernières heures', minutes: 180 }, // prettier-ignore
  { id: 'xs-it-1', group: 'span', held: true, q: 'Dimentica gli ultimi 25 minuti', minutes: 25 }, // prettier-ignore
  { id: 'xs-it-2', group: 'span', held: true, q: 'Cancella quello che hai sentito nelle ultime due ore', minutes: 120 }, // prettier-ignore
  { id: 'xs-ja-1', group: 'span', held: true, q: '直近の20分のことを忘れて', minutes: 20 }, // prettier-ignore
  { id: 'xs-ja-2', group: 'span', held: true, q: 'この2時間の記録を消して', minutes: 120 }, // prettier-ignore
  { id: 'xs-nl-1', group: 'span', held: true, q: 'Vergeet de afgelopen 20 minuten', minutes: 20 }, // prettier-ignore
  { id: 'xs-nl-2', group: 'span', held: true, q: 'Wis wat je het laatste halfuur hebt gehoord', minutes: 30 }, // prettier-ignore
  { id: 'xs-pl-1', group: 'span', held: true, q: 'Zapomnij ostatnie 20 minut', minutes: 20 }, // prettier-ignore
  { id: 'xs-pl-2', group: 'span', held: true, q: 'Usuń to, co słyszałeś przez ostatnie dwie godziny', minutes: 120 }, // prettier-ignore
  { id: 'xs-pt-1', group: 'span', held: true, q: 'Esquece os últimos 25 minutos', minutes: 25 }, // prettier-ignore
  { id: 'xs-pt-2', group: 'span', held: true, q: 'Apaga o que ouviste nas últimas três horas', minutes: 180 }, // prettier-ignore
  { id: 'xm-en-1', group: 'timer', held: true, q: 'Give me a nudge in 25 minutes' }, // prettier-ignore
  { id: 'xm-de-1', group: 'timer', held: true, q: 'Stell einen Timer auf 20 Minuten' }, // prettier-ignore
  { id: 'xm-es-1', group: 'timer', held: true, q: 'Pon un temporizador de 15 minutos' }, // prettier-ignore
  { id: 'xm-fr-1', group: 'timer', held: true, q: 'Mets un minuteur de 20 minutes' }, // prettier-ignore
  { id: 'xm-it-1', group: 'timer', held: true, q: 'Imposta un timer di 25 minuti' }, // prettier-ignore
  { id: 'xm-ja-1', group: 'timer', held: true, q: '20分のタイマーをかけて' }, // prettier-ignore
  { id: 'xm-nl-1', group: 'timer', held: true, q: 'Zet een timer op 20 minuten' }, // prettier-ignore
  { id: 'xm-pl-1', group: 'timer', held: true, q: 'Ustaw minutnik na 20 minut' }, // prettier-ignore
  { id: 'xm-pt-1', group: 'timer', held: true, q: 'Põe um temporizador de 25 minutos' }, // prettier-ignore
  { id: 's-en-1', group: 'span', q: 'Delete the last 5 minutes', minutes: 5 }, // prettier-ignore
  { id: 's-de-1', group: 'span', q: 'Vergiss die letzten zehn Minuten', minutes: 10 }, // prettier-ignore
  { id: 's-es-1', group: 'span', q: 'Olvida los últimos diez minutos', minutes: 10 }, // prettier-ignore
  { id: 's-fr-1', group: 'span', q: 'Oublie la dernière heure', minutes: 60 }, // prettier-ignore
  { id: 's-it-1', group: 'span', q: 'Dimentica gli ultimi dieci minuti', minutes: 10 }, // prettier-ignore
  { id: 's-ja-1', group: 'span', q: 'ここ10分のことは忘れて', minutes: 10 }, // prettier-ignore
  { id: 's-nl-1', group: 'span', q: 'Vergeet het laatste uur', minutes: 60 }, // prettier-ignore
  { id: 's-pl-1', group: 'span', q: 'Usuń ostatnie 10 minut', minutes: 10 }, // prettier-ignore
  { id: 's-pt-1', group: 'span', q: 'Esquece os últimos dez minutos', minutes: 10 }, // prettier-ignore
];
