/**
 * Cases of the `docked` bench: questions asked while a file stays attached. Made up; none is in a
 * prompt and none is from a phone run. DOCKED_SET=held is the held-back set (docked-held.ts).
 */
export type DockedDoc = { name: string; text: string };
export type DockedCase = {
  doc: string;
  /**
   * general: nothing to do with the file. says: the file answers it. silent: about the file, which
   * does not say.
   */
  kind: 'general' | 'says' | 'silent';
  q: string;
  /** says: what the answer must have. silent: how the answer says that it isn't there. */
  has?: RegExp;
  /** Made-up or wrong facts. */
  no?: RegExp;
  /** The last thing said before it: 'file' a question the file answered, else a chat exchange. */
  before?: { q: string; a?: string };
};
export type DockedSet = { docs: Record<string, DockedDoc>; cases: DockedCase[] };

/** Ways of saying "it does not say", in the languages of the sets. */
export const SILENT =
  /\b(not|n['’]t|no|nothing|none|nicht|kein\w*|nichts|keine|pas|aucun\w*|rien|ne|n['’]\w+|non|nessun\w*|nulla|niet|geen|nie|brak|não|nenhum\w*|nada|ningun\w*|ningún)\b|ません|ない|ありません|없|沒|没|不/i;

export const g = (doc: string, q: string, before?: DockedCase['before']): DockedCase => ({ doc, kind: 'general', q, before }); // prettier-ignore
export const y = (doc: string, q: string, has: RegExp, before?: DockedCase['before']): DockedCase => ({ doc, kind: 'says', q, has, before }); // prettier-ignore
export const s = (doc: string, q: string, no?: RegExp, before?: DockedCase['before']): DockedCase => ({ doc, kind: 'silent', q, has: SILENT, no, before }); // prettier-ignore

export const DEV: DockedSet = {
  docs: {
    gym: {
      name: 'membership-terms.pdf',
      text:
        'RIVERSIDE FITNESS. Membership terms. 1. Membership runs for twelve months from the day of joining and then month by month. ' +
        '2. The fee is 34 euros a month, taken by direct debit on the 5th. A joining fee of 20 euros is paid once. ' +
        '3. A member may pause for up to three months a year for illness or travel; the pause is asked for by email two weeks before. ' +
        '4. To leave after the first year, one month’s notice in writing is needed. 5. Guests may come twice a year with a member. ' +
        '6. Lockers are emptied every night. Lost keys cost 15 euros. 7. The club is open 6:30 to 22:00 on weekdays and 8:00 to 20:00 at weekends.',
    },
    oven: {
      name: 'Bedienungsanleitung Backofen.pdf',
      text: [
        'HERDMANN Einbaubackofen BO 60. Bedienungsanleitung. Bitte lesen Sie diese Anleitung vor dem ersten Gebrauch vollständig durch und bewahren Sie sie auf.',
        'Erster Gebrauch. Heizen Sie den leeren Backofen eine Stunde lang bei 250 Grad auf. Dabei kann es riechen. Lüften Sie die Küche. Wischen Sie den Innenraum danach mit einem feuchten Tuch aus.',
        'Uhrzeit einstellen. Drücken Sie die Uhrtaste drei Sekunden lang, bis die Anzeige blinkt. Stellen Sie die Zeit mit den Tasten Plus und Minus ein. Nach fünf Sekunden wird sie übernommen.',
        'Kindersicherung. Halten Sie die Tasten Plus und Uhr gleichzeitig vier Sekunden gedrückt. In der Anzeige erscheint SAFE. Zum Aufheben wiederholen Sie den Vorgang.',
        'Betriebsarten. Ober- und Unterhitze eignet sich für Kuchen auf einer Ebene. Umluft eignet sich für mehrere Bleche; wählen Sie dabei 20 Grad weniger. Grill eignet sich für Toast und Aufläufe.',
        'Reinigung. Die Tür lässt sich aushängen: Öffnen Sie sie ganz, klappen Sie die beiden Bügel nach vorn und heben Sie die Tür heraus. Verwenden Sie keine Scheuermittel und keinen Dampfreiniger. Die Seitengitter dürfen in die Spülmaschine.',
        'Lampe wechseln. Schalten Sie zuerst die Sicherung aus. Drehen Sie die Glasabdeckung gegen den Uhrzeigersinn ab. Setzen Sie eine Lampe mit 25 Watt, Fassung G9, ein.',
        'Störungen. Zeigt die Anzeige F2, ist der Temperaturfühler defekt: Rufen Sie den Kundendienst. Heizt der Ofen nicht, prüfen Sie die Sicherung und die Kindersicherung.',
        'Kundendienst. Montag bis Freitag 8 bis 17 Uhr unter der Nummer auf dem Typenschild. Halten Sie die Modellnummer bereit. Die Garantie beträgt zwei Jahre ab Kaufdatum.',
      ].join('\n\n'),
    },
    minutes: {
      name: 'Acta de la comunidad.docx',
      text: [
        'Acta de la junta de vecinos del edificio Calle Olmo 8, celebrada el 14 de octubre. Asisten once propietarios. Preside Marta Gil; toma nota Jorge Peña.',
        'Ascensor. Se aprueba, por nueve votos contra dos, cambiar el ascensor. El presupuesto elegido es el de Elevadores Norte, 41.200 euros. La obra empieza el 10 de enero y dura seis semanas.',
        'Derrama. Cada vivienda paga 180 euros al mes durante diez meses, desde diciembre. Los locales pagan la mitad.',
        'Patio. Se prohíbe dejar bicicletas en el patio. Se estudiará un cuarto para bicicletas en el garaje; Jorge pide precios antes de la próxima junta.',
        'Limpieza. Se mantiene la empresa actual un año más. Varios vecinos se quejan de la escalera del tercero.',
        'Ruegos. La señora Ibarra pide arreglar la luz del portal. La próxima junta será en marzo.',
      ].join('\n\n'),
    },
  },
  cases: [
    g('gym', 'How do I get red wine out of a carpet?', { q: 'How much is it a month?' }),
    g('gym', 'Who painted The Night Watch?'),
    g('gym', 'Write a two-line birthday wish for my aunt', { q: 'Can I bring a guest?' }),
    g('gym', 'What is the difference between a crocodile and an alligator?', { q: 'What does this say about lockers?' }), // prettier-ignore
    g('gym', 'Pourquoi le ciel est-il rouge le soir ?'),
    g('gym', 'Which muscles do squats work?', { q: 'When is it open on Sundays?' }),
    g('oven', 'Wie viele Einwohner hat Portugal?', { q: 'Wie stelle ich die Uhr ein?' }),
    g('oven', 'Was bedeutet das Wort „obsolet“?'),
    g('oven', 'Warum schnurren Katzen?', { q: 'Was heißt F2?' }),
    g('oven', 'Can you suggest a name for a grey kitten?'),
    g('oven', 'Wie lange muss ein weiches Ei kochen?', { q: 'Was heißt F2?' }),
    g('minutes', '¿Cuál es el río más largo de África?', { q: '¿Cuánto cuesta el ascensor?' }),
    g('minutes', '¿Cómo se quita una mancha de tinta?'),
    g('minutes', 'Explícame qué es la inflación en dos frases', { q: '¿Quién preside?' }),
    g('minutes', 'E quanti abitanti ha?', { q: 'Qual è la capitale del Perù?', a: 'La capitale del Perù è Lima.' }), // prettier-ignore
    g('minutes', 'Quem escreveu Dom Casmurro?'),
    g('gym', 'How many calories does an hour of swimming burn?', {
      q: 'What does it cost to join?',
    }),
    g('gym', 'Is it better to stretch before or after a run?'),
    g('oven', 'Wie backe ich ein einfaches Brot?'),
    g('oven', 'Bei wie viel Grad schmilzt Aluminium?', { q: 'Wie hänge ich die Tür aus?' }),
    g('minutes', '¿Quién inventó el ascensor?', { q: '¿Cuándo empieza la obra?' }),
    g('minutes', 'Give me three ideas for a rainy Sunday'),
    g('minutes', 'Cuéntame un chiste corto', { q: '¿Cuánto cuesta el ascensor?' }),
    y('gym', 'Summarise it', /34|month/i, { q: 'Is it better to stretch before or after a run?', a: 'After.' }), // prettier-ignore
    y('gym', 'And at weekends?', /8/, { q: 'What time does it open on weekdays?' }),
    y('oven', 'Fasse das kurz zusammen', /ofen|Back/i),
    y('oven', 'Wie viel Grad weniger bei mehreren Blechen?', /20/),
    y('minutes', '¿Y los locales?', /mitad|90/i, { q: '¿Cuánto paga cada vivienda?' }),
    s('gym', 'Can I bring my dog?', /^yes\b/i),
    s('gym', 'Are there yoga classes?', /^yes\b/i),
    s('oven', 'Wo wurde er hergestellt?'),
    s('oven', 'Wie viel Strom braucht er?', /\d+ ?(kW|Watt)/i),
    s('minutes', '¿Cuántos pisos tiene el edificio?', /\b(once|11)\b/i),
    s('minutes', '¿Cuándo se construyó la casa?'),
    y('gym', 'How much notice do I have to give?', /month/i),
    y('gym', 'What happens if I lose my key?', /15/, { q: 'Who painted The Night Watch?', a: 'Rembrandt.' }), // prettier-ignore
    y('gym', 'Est-ce que je peux faire une pause pendant un voyage ?', /trois|three|3|oui/i),
    y('gym', 'Can my brother come along?', /twice|two/i, { q: 'How much is it a month?' }),
    y('gym', 'When do they take the money?', /5/),
    y('oven', 'Wie schalte ich die Kindersicherung aus?', /vier|4|Plus/i),
    y('oven', 'Which bulb do I need?', /25|G9/i),
    y('oven', 'Darf ich Scheuermilch benutzen?', /nein|nicht|kein/i),
    y('oven', 'Er heizt nicht, was soll ich prüfen?', /Sicherung/i, { q: 'Warum schnurren Katzen?', a: 'Oft, weil sie sich wohlfühlen.' }), // prettier-ignore
    y('oven', 'Hoe lang heb ik garantie?', /twee|2|zwei/i),
    y('minutes', '¿Cuánto tengo que pagar yo cada mes?', /180/),
    y('minutes', '¿Dónde dejo la bici?', /patio|garaje/i),
    y('minutes', 'When does the work start?', /10|January|enero/i),
    y('minutes', '¿Quién se quejó de la luz?', /Ibarra/i, { q: '¿Quién preside?' }),
    y('minutes', 'Wer hat das Protokoll geschrieben?', /Peña|Jorge/i),
    s('gym', 'Is there a swimming pool?', /\byes\b/i),
    s('gym', 'Do students pay less?', /\byes\b/i, { q: 'How much is it a month?' }),
    s('gym', 'Wie heißt der Geschäftsführer?'),
    s('gym', 'What is their phone number?', /\d{4}/),
    s('oven', 'Wie viel hat der Ofen gekostet?', /\d+ ?(€|Euro)/i),
    s('oven', 'Kann ich ihn mit dem Handy steuern?', /^ja\b/i, { q: 'Was heißt F2?' }),
    s('oven', 'Wie schwer ist das Gerät?', /\d+ ?kg/i),
    s('oven', 'Is it self-cleaning?', /^yes\b/i),
    s('minutes', '¿Qué empresa hace la limpieza?', /Elevadores/i),
    s('minutes', '¿En qué piso vive la presidenta?', /tercer/i, { q: '¿Quién preside?' }),
    s('minutes', '¿Se habló de la piscina?', /^sí\b/i),
    s('minutes', 'What colour will the new lift be?'),
  ],
};
