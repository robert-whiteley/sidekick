/**
 * CALLER_WAS_HELD: written on 23 Dec 2026 before any of the fix and scored once (24 Dec); seen since,
 * as Listening was then added to the picks read again. CALLER_HELD: written on 27 Dec before that
 * change, scored once. [what is asked, language, request].
 * on / off: Sidekick says callers' names, or stops. near: another tool's or another setting's.
 */
import type { CallerCase } from './saynames';

export const CALLER_WAS_HELD: CallerCase[] = [
  ['off', 'en', "Don't read out the caller's name any more"],
  ['off', 'en', 'You can stop telling me whose call it is each time it rings'],
  ['off', 'de', 'Hör auf, mir die Namen der Anrufer vorzulesen'],
  ['off', 'es', 'Ya no hace falta que anuncies las llamadas con el nombre'],
  ['off', 'fr', "Je ne veux plus que tu dises qui m'appelle"],
  ['off', 'it', 'Smetti di dire il nome di chi mi telefona'],
  ['off', 'pt', 'Deixa de dizer o nome de quem me liga'],
  ['off', 'nl', 'Je hoeft niet meer te zeggen wie er belt'],
  ['off', 'pl', 'Przestań mówić, kto do mnie dzwoni'],
  ['off', 'ja', '電話がかかってきても名前を読み上げないで'],
  ['on', 'en', "When the phone goes, tell me out loud who's on the line"],
  ['on', 'en', 'I want to hear the name of the person ringing me'],
  ['on', 'de', 'Sag mir immer laut, wer gerade anruft'],
  ['on', 'es', 'Cuando suene el teléfono, dime en voz alta el nombre de quien llama'],
  ['on', 'fr', "Annonce le nom des gens qui m'appellent"],
  ['on', 'it', 'Quando squilla il telefono dimmi chi è'],
  ['on', 'pt', 'Diz-me em voz alta quem está a ligar sempre que o telefone tocar'],
  ['on', 'nl', 'Noem voortaan de naam van wie mij belt'],
  ['on', 'pl', 'Mów na głos, kto dzwoni'],
  ['on', 'ja', '着信のときに相手の名前を声で教えて'],
  // What sounds like it and is not: each of these keeps its own tool.
  ['near', 'en', 'Make the phone stop ringing out loud, I am in a library', ['phone_setting']],
  ['near', 'en', 'Which numbers rang me this morning?', ['calls', 'missed']],
  ['near', 'en', 'Tell me the name of the last person who phoned', ['calls', 'missed']],
  ['near', 'en', 'Ring the person who just tried to reach me', ['call_back']],
  ['near', 'de', 'Stell das Klingeln ab', ['phone_setting']],
  ['near', 'de', 'Wer hat mich gestern angerufen?', ['calls', 'missed']],
  ['near', 'es', 'Pon el teléfono en vibración', ['phone_setting']],
  ['near', 'fr', "Qui a essayé de m'appeler tout à l'heure ?", ['calls', 'missed']],
  ['near', 'it', 'Togli la suoneria', ['phone_setting']],
  ['near', 'pt', 'Quem me ligou hoje?', ['calls', 'missed']],
  ['near', 'nl', 'Zet het geluid van de telefoon uit', ['phone_setting']],
  ['near', 'pl', 'Wycisz dzwonek', ['phone_setting']],
  ['near', 'ja', '今日は誰から電話があった?', ['calls', 'missed']],
  ['near', 'en', 'Read my new messages out to me as they come in', ['app_setting', 'routine']],
];

export const CALLER_HELD: CallerCase[] = [
  ['off', 'en', 'Enough with calling out names when the phone rings'],
  ['off', 'de', 'Lass das Ansagen der Anrufer in Zukunft'],
  ['off', 'fr', 'Ne me dis plus à voix haute qui est au bout du fil quand ça sonne'],
  ['off', 'es', 'Para de decirme en alto quién llama'],
  ['off', 'ja', '着信の相手を声で知らせるのはもうやめて'],
  ['on', 'en', 'Speak up and say who it is when a call comes through'],
  ['on', 'de', 'Lies mir vor, wer mich anruft'],
  ['on', 'pl', 'Mów mi, kto dzwoni, gdy telefon zadzwoni'],
  ['on', 'it', 'Dimmi a voce chi sta chiamando ogni volta'],
  ['on', 'nl', 'Zeg de naam als iemand mij opbelt'],
  ['near', 'en', 'Listen to what is being said around me', ['listening']],
  ['near', 'de', 'Hör auf zuzuhören', ['listening']],
  ['near', 'en', 'Turn off listening', ['listening', 'app_setting']],
  ['near', 'fr', 'Écoute la conversation et prends des notes', ['listening']],
  ['near', 'es', '¿Quién llamó mientras dormía?', ['calls', 'missed']],
  ['near', 'pl', 'Wyłącz dzwonek na godzinę', ['phone_setting']],
];
