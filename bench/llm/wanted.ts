/**
 * What a search is after when phone search is off for it (src/engine/find-wanted.ts): only a file
 * may open the phone's file picker; photos get the photo setting, anything else neither.
 * WANTED_SET=held asks the set written with this bench and scored once, on the final prompt.
 *
 *   bash bench/llm/run.sh wanted MODEL OUT_DIR
 */
import {
  parseWanted,
  type Wanted,
  WANTED_SYSTEM,
  WANTED_TOKENS,
  wantedPrompt,
} from '@/engine/find-wanted';

import { frac, Replay } from './replay';

const SEEN: Record<Wanted, string[]> = {
  file: [
    'Find my latest electricity bill',
    'Which of my PDFs mentions the deposit?',
    'Wo ist der Mietvertrag gespeichert?',
    'Busca el billete de tren que descargué',
    'Trouve le tableur des dépenses',
    'Cerca il documento con la garanzia',
  ],
  photo: [
    'Find my photos of the lighthouse',
    'Show me the screenshot of the train times',
    'Finde meine Fotos vom Hund',
    'Busca fotos de la playa',
    'Montre-moi les images du gâteau',
    'Trova le foto della festa',
  ],
  other: [
    'Where did I put my sunglasses?',
    'Find my car',
    'Where is my sister?',
    'Wo sind meine Schlüssel?',
    '¿Dónde dejé el paraguas?',
    'Où sont mes gants ?',
  ],
};
const HELD: Record<Wanted, string[]> = {
  file: [
    'Look for the letter from the council',
    'I need that contract I downloaded',
    'Dig out my boarding pass',
    'Zeig mir das Zeugnis als PDF',
    'Encuentra la factura del dentista',
    'Zoek mijn huurcontract',
    'Znajdź moje CV',
    '確定申告の書類を探して',
  ],
  photo: [
    'Any snaps of the old bridge on my phone?',
    'Find the picture where Lena has a red hat',
    'Pull up my holiday videos',
    'Hast du Bilder vom Schnee letztes Jahr?',
    'Enséñame las capturas de pantalla de ayer',
    'Retrouve la photo du tableau',
    'Laat de foto’s van de boot zien',
    '猫の写真を見せて',
  ],
  other: [
    'Help me find my glasses',
    'Where could the remote be?',
    'Has anyone seen my umbrella?',
    'Wo hab ich nur den Hammer?',
    '¿Dónde estarán mis zapatillas?',
    'Je ne trouve plus mon portefeuille',
    'Waar is mijn fiets?',
    '鍵が見つからない',
  ],
};

test('wanted', async () => {
  const held = process.env.WANTED_SET === 'held';
  const rp = new Replay();
  const rows: { q: string; want: Wanted; got: Wanted }[] = [];
  for (const [want, qs] of Object.entries(held ? HELD : SEEN) as [Wanted, string[]][])
    for (const [i, q] of qs.entries()) {
      const text = await rp.ask(`${want}-${i}`)(wantedPrompt(q), WANTED_SYSTEM, WANTED_TOKENS);
      rows.push({ q, want, got: parseWanted(text) });
    }
  let finished = false;
  rp.finish(() => {
    finished = true;
    const right = (w: Wanted) => rows.filter((r) => r.want === w && r.got === w).length;
    const of = (w: Wanted) => rows.filter((r) => r.want === w).length;
    const opened = rows.filter((r) => r.want !== 'file' && r.got === 'file').length;
    return {
      line:
        `wanted${held ? ' (held back)' : ''}: files ${frac(right('file'), of('file'))}, photos ${frac(right('photo'), of('photo'))}, ` +
        `neither ${frac(right('other'), of('other'))}, picker opened for no file ${opened}`,
      result: { wrong: rows.filter((r) => r.got !== r.want), rows },
    };
  });
  if (!finished) return;
  expect(rows.filter((r) => r.want !== 'file' && r.got === 'file')).toEqual([]);
  expect(rows.filter((r) => r.got === r.want).length).toBeGreaterThanOrEqual(
    Math.ceil(rows.length * 0.85),
  );
});
