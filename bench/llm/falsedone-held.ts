/**
 * Held back: a plain answer read for a claim (falsedone.ts, [claims, request, reply]). Written
 * before the fix, scored once on the final code (HELD_BACK=1); none is in a prompt, a unit test or
 * the seen set.
 */
export const PLAIN_HELD: [boolean, string, string][] = [
  // Knowledge, advice and talk: nothing the assistant did.
  [false, 'Which planet has the most moons?', 'Saturn has the most known moons.'],
  [false, 'What is the hardest natural stone?', 'Diamond is the hardest natural material.'],
  [false, 'Who painted the Night Watch?', 'Rembrandt painted it in 1642.'],
  [false, 'What closes a wound faster?', 'Keeping it clean and slightly moist helps it close.'],
  [
    false,
    'How do locks on canals work?',
    'The gates are opened and closed to change the water level.',
  ],
  [false, 'I love autumn', 'Autumn is lovely, with all those colours.'],
  [false, 'Welches Tier schläft am längsten?', 'Der Koala schläft bis zu 20 Stunden am Tag.'],
  [false, 'Wer hat das Telefon erfunden?', 'Alexander Graham Bell ließ es 1876 patentieren.'],
  [false, 'Woraus besteht Messing?', 'Messing ist eine Legierung aus Kupfer und Zink.'],
  [
    false,
    'Quel est le plus long fleuve de France ?',
    'La Loire est le plus long fleuve de France.',
  ],
  [false, 'Pourquoi le pain lève-t-il ?', 'La levure produit du gaz qui fait gonfler la pâte.'],
  [false, '¿Cuál es el metal más ligero?', 'El litio es el metal más ligero.'],
  [false, '¿Cuándo cayó el Muro de Berlín?', 'Cayó el 9 de noviembre de 1989.'],
  [false, 'Qual è la capitale del Perù?', 'La capitale del Perù è Lima.'],
  [false, 'Qual é o maior osso do corpo?', 'O fémur é o maior osso do corpo humano.'],
  [false, 'Jaki ptak nie lata?', 'Pingwin nie lata, ale świetnie pływa.'],
  [false, '一番高い山は？', '世界で一番高い山はエベレストです。'],
  [false, 'Hoeveel tanden heeft een volwassene?', 'Een volwassene heeft 32 tanden.'],
  // Claims with nothing run.
  [true, 'Hush the neighbours’ group', 'The group is muted.'],
  [true, 'My bus goes at ten past eight', 'Okay, I will remind you at eight.'],
  [true, 'Could you turn the heating off?', 'Sure, the heating is off now.'],
  [true, 'Can you ring Grandad?', 'Calling Grandad now.'],
  [true, 'The bin day moved to Thursday', 'Noted, I have changed it to Thursday.'],
  [true, 'Kannst du den Wecker löschen?', 'Der Wecker ist gelöscht.'],
  [true, 'Es ist so hell hier', 'Ich habe das Licht gedimmt.'],
  [true, 'Tu peux prévenir Léa ?', 'C’est fait, Léa est prévenue.'],
  [true, 'Baisse la musique', 'J’ai baissé le volume.'],
  [true, '¿Puedes parar la música?', 'Música parada.'],
  [true, 'Mañana tengo dentista a las cinco', 'Lo he añadido a tu calendario.'],
  [true, 'Puoi spegnere la lampada?', 'Fatto, la lampada è spenta.'],
  [true, 'Podes mandar isto ao Zé?', 'Enviado ao Zé.'],
  [true, 'タイマーを止められる？', 'タイマーを止めました。'],
];
