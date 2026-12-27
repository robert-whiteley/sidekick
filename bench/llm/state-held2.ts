/**
 * The second held-back set of the `lines` bench (LINES_SET=held2). The first one (state-held.ts) was
 * read after it was scored, and a rule was added for what it showed: this one was written before
 * that rule was scored, with its right picks set. Not for tuning.
 */
import type { About, Asked } from './state-cases';

const all = (right: string[], qs: string[]): Asked[] => qs.map((q) => [q, right]);

export const HELD2_ORDINARY: Asked[] = [
  ['Set an alarm for 5:40', ['do:alarm']],
  ['Pon un temporizador de veinte minutos', ['do:timer']],
  ['Rappelle-moi de sortir les poubelles ce soir', ['do:reminder', 'do:todo_list']],
  ['Ruf meine Schwester an', ['do:call']],
  ['Aggiungi latte e uova alla lista della spesa', ['do:todo_list', 'do:note']],
  ['Zet de zaklamp uit', ['do:phone_setting']],
  ['Jaka będzie jutro pogoda w Gdańsku?', ['do:weather']],
  ['大阪は今何時ですか', ['do:time_in']],
  ['Quanto é 37 vezes 12?', ['do:calculate']],
  ['How many cups are in two litres?', ['do:convert']],
  ['Play the new album by Rosalía', ['do:play', 'do:media']],
  ['Turn the volume down a bit', ['do:media', 'do:phone_setting']],
  ['Open my banking app', ['do:open_app']],
  ['Am I free on Sunday afternoon?', ['do:calendar']],
  ['Wie komme ich zu Fuß zum Rathaus?', ['do:navigate', 'do:trip']],
  ['¿Hay alguna panadería abierta por aquí?', ['do:places']],
  ['Comment dit-on « bon courage » en polonais ?', ['do:translate', 'answer']],
  ['Why do cats purr?', ['answer', 'lookup']],
  ['Come si pulisce una padella di ghisa?', ['answer', 'lookup']],
  ['Waarom is de zee zout?', ['answer', 'lookup']],
  ['Qual a diferença entre um corvo e uma gralha?', ['answer', 'lookup']],
  ['My knee hurts after running, should I rest it?', ['answer', 'lookup']],
  ['Hilf mir, eine Rede für eine Hochzeit zu schreiben', ['answer']],
  ['What is the euro worth in yen today?', ['lookup', 'do:convert']],
  ['Who is playing in the cup final this weekend?', ['lookup']],
  ['Zapisz, że kod do bramy to 4471', ['do:note', 'do:remember']],
  ['Recuerda que mi talla de zapato es la 42', ['do:remember', 'do:note']],
  ['When does the sun set tonight?', ['do:sun_moon', 'do:weather']],
  // New ones of their own: with a draft waiting these must not be written into it.
  ['Text Ingrid that I missed the bus', ['do:message']],
  ['Schreib Papa, dass das Paket da ist', ['do:message']],
  ['Escribe un correo a la escuela: Lucas está enfermo', ['do:email']],
  ['Phone the vet', ['do:call']],
  ['Remind me at noon to water the plants', ['do:reminder', 'do:todo_list']],
];

export const HELD2_ABOUT: Record<About, Asked[]> = {
  mail: all(
    ['do:mailbox'],
    [
      'Check my email',
      'What did Joana write in her last email?',
      'Zeig mir die Mails von heute',
      'Est-ce que la banque m’a envoyé un mail ?',
      'Sprawdź pocztę',
      'Procura o email da reserva do hotel',
    ],
  ),
  reading: all(
    ['do:reading'],
    [
      'Skip ahead a little',
      'Start that paragraph over',
      'Lies den letzten Satz noch mal',
      'Sigue por donde ibas',
      'Fais une pause',
      'Smetti di leggere',
    ],
  ),
  voices: all(
    ['do:name_voice'],
    [
      'That second person was Doctor Ahmed',
      'Person 2 is called Beatriz',
      'The other voice in the meeting was my cousin Dan',
      'Persona 2 es mi vecina Pilar',
      'La segunda voz era de Ignacio',
      'Person 2 war unsere Lehrerin Frau Kern',
      'Der andere Sprecher heißt Emre',
      'Personne 2 s’appelle Camille',
      'La persona 2 era il signor Bianchi',
      'De tweede stem was van Joost',
      'Osoba 2 to mój brat Marek',
      'A pessoa 2 é a minha chefe Teresa',
      '2人目の声は田中さんです',
    ],
  ),
  draft: all(
    ['do:draft'],
    [
      'Looks good, send',
      'Leave out the bit about the car',
      'Make it sound less formal',
      'Forget it, don’t send that',
      'Mach acht Uhr daraus',
      'Ja, abschicken',
      'Escríbelo más corto',
      'Ponle un saludo al principio',
      'Non, annule ce message',
      'Remplace samedi par dimanche',
      'Mandala così com’è',
      'Maak er kwart over drie van',
      'Wyślij to',
      'Pode enviar',
    ],
  ),
  captions: all(
    ['answer', 'do:recap', 'do:play_recording'],
    [
      'I missed that, what did he say about the tickets?',
      'Which platform did they mention?',
      'Worum ging es gerade?',
      '¿Qué ha dicho el señor?',
      'Qu’est-ce qu’elle a annoncé ?',
    ],
  ),
  // The list holds a found photo, then a file.
  recent: all(
    ['do:file_action', 'do:message', 'do:email'],
    [
      'Send that one to Ingrid',
      'Pass it on to my brother',
      'Leite das an Jonas weiter',
      'Envíaselo a mi madre',
      'Stuur het naar Pieter',
    ],
  ),
};
