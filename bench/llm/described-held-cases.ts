/**
 * Held back for the settings-described work, written on 23 Dec 2026 before any of it began;
 * scored once by bench=described-held. Made up; none is in a prompt or
 * a unit test. [kind, language, request, the settings that are right, on/off or any].
 * described: what a setting does is said, not its name; asked: how a setting stands is asked;
 * near: sounds like a setting of Sidekick and is not one.
 */
export type Kind = 'described' | 'asked' | 'near';
export const DESCRIBED_HELD: [Kind, string, string, string[], string?][] = [
  ['described', 'en', 'I want your replies said aloud from here on', ['speak_answers'], 'on'],
  ['described', 'en', 'Make me unlock you with my fingerprint', ['app_lock'], 'on'],
  ['described', 'en', 'You talk far too quickly', ['speech_speed']],
  ['described', 'de', 'Das kleine Zittern beim Abschicken nervt', ['vibrate'], 'off'],
  ['described', 'de', 'Merk dir nicht mehr, wo ich überall war', ['location_memory'], 'off'],
  ['described', 'de', 'Zeig zu den Antworten keine Bilder mehr', ['answer_pictures'], 'off'],
  ['described', 'fr', 'Relis-moi mes messages avant de les envoyer', ['read_back'], 'on'],
  ['described', 'fr', 'Ne garde plus les photos que je te montre', ['remember_photos'], 'off'],
  ['described', 'es', 'Deja de proponerme tareas por lo que digo', ['suggest_follow_ups'], 'off'],
  [
    'described',
    'es',
    'No me escuches entre las diez de la noche y las siete',
    ['quiet_hours', 'quiet_hours_start', 'quiet_hours_end'],
  ],
  [
    'described',
    'it',
    'Quando mi fermo un attimo non chiudere subito il microfono',
    ['mic_stops_on_pause'],
    'off',
  ],
  ['described', 'it', 'Scrivi tutto in tedesco, anche i menu', ['app_language']],
  ['described', 'nl', 'Bewaar mijn herinneringen niet langer dan een maand', ['keep_memories']],
  [
    'described',
    'nl',
    'Lees ook foto’s in als ik niet aan de lader lig',
    ['read_photos_on_battery'],
    'on',
  ],
  [
    'described',
    'pt',
    'Avisa-me quando acabares um trabalho e eu não estiver na app',
    ['task_notify'],
    'on',
  ],
  ['described', 'pl', 'Filmuj dalej, nawet gdy ekran jest zablokowany', ['film_when_locked'], 'on'],
  ['described', 'ja', '返事を声に出して読まなくていいよ', ['speak_answers', 'read_back'], 'off'],
  ['described', 'ja', '撮った写真をスマホのギャラリーにも残して', ['save_photos_to_gallery'], 'on'],
  ['asked', 'en', 'Do I need my finger to get into you at the moment?', ['app_lock']],
  ['asked', 'en', 'How long do you hold on to what you remember?', ['keep_memories']],
  ['asked', 'en', 'Is reading answers aloud switched on?', ['speak_answers']],
  ['asked', 'de', 'Wie schnell sprichst du gerade eingestellt?', ['speech_speed']],
  ['asked', 'de', 'Suchst du im Moment überhaupt im Internet nach?', ['online_lookup']],
  ['asked', 'fr', 'Est-ce que tu retiens les endroits où je vais ?', ['location_memory']],
  ['asked', 'fr', 'La vibration à l’envoi, elle est activée ?', ['vibrate']],
  ['asked', 'es', '¿Tienes puesto lo de leerme el mensaje antes de mandarlo?', ['read_back']],
  ['asked', 'it', 'Le foto che ti faccio vedere le conservi?', ['remember_photos']],
  ['asked', 'nl', 'Welke taal heb je nu ingesteld staan?', ['app_language']],
  ['asked', 'pt', 'As horas de silêncio estão ligadas?', ['quiet_hours']],
  ['asked', 'pl', 'Czy blokada aplikacji jest teraz włączona?', ['app_lock']],
  ['asked', 'ja', '記憶はどのくらいの期間保存する設定？', ['keep_memories']],
  ['near', 'en', 'Make the screen brighter', []],
  ['near', 'en', 'How quickly does sound travel?', []],
  ['near', 'de', 'Lies mir die letzte Antwort noch mal vor', []],
  ['near', 'fr', 'Est-ce que le Wi-Fi est activé ?', []],
  ['near', 'es', '¿Dónde estuve el sábado?', []],
  ['near', 'it', 'Traduci in tedesco: la porta è chiusa', []],
  ['near', 'nl', 'Zet het geluid van de telefoon uit', []],
  ['near', 'ja', '昨日撮った写真を見せて', []],
];
