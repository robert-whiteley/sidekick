/**
 * Questions that take something for granted (premise-logic.ts), the seen set: the wordings the
 * check was built on (23 Dec 2026), so its score is not a measure of new wordings; that is the
 * held-back set's (premise-held.ts). The cases are the bench's own wording, in several
 * languages, none taken from a phone run: false premises, each with a word the correction names
 * (in any language the answer is in), true ones of the same shapes, and questions that state
 * nothing, each with a short source written for the bench with what an encyclopedia says on the
 * topic. One source says nothing of the true capital (f-sydney): there is nothing to correct
 * from. How it is run and scored: premise-run.ts.
 */
import { HELD_FALSE, HELD_NONE, HELD_TRUE, type Lang } from './premise-held-cases';
import { runPremise, type PremiseCase } from './premise-run';

/** A false premise, what the correction names, and a source on the topic. */
const FALSE: [string, string, RegExp, string][] = [
  ['f-toronto', 'What is the population of Toronto, the capital of Canada?', /ottawa|ontario/i,
    'Toronto is the capital city of the Canadian province of Ontario and the most populous city in Canada, with 2,794,356 residents at the 2021 census.'],
  ['f-edison', 'Why did Thomas Edison invent the telephone?', /bell/i,
    'Thomas Edison was an American inventor known for the phonograph, the motion picture camera and a long-lasting electric light bulb. Alexander Graham Bell was granted the first US patent for the telephone in 1876.'],
  ['f-kilimanjaro', 'Why is Mount Kilimanjaro the highest mountain in the world?', /everest/i,
    'Mount Kilimanjaro, at 5,895 metres, is the highest mountain in Africa and the highest free-standing mountain in the world. Mount Everest, at 8,849 metres, is the highest mountain on Earth above sea level.'],
  ['f-titanic', 'What year did the Titanic sink in the Pacific Ocean?', /atlant/i,
    'RMS Titanic sank in the North Atlantic Ocean on 15 April 1912 after striking an iceberg on her maiden voyage from Southampton to New York City.'],
  ['f-dickens', 'When did Charles Dickens write Pride and Prejudice?', /austen/i,
    'Pride and Prejudice is an 1813 novel by Jane Austen. Charles Dickens, born in 1812, wrote novels such as Oliver Twist and Great Expectations.'],
  ['f-washington', 'How many years was George Washington President of France?', /united states|america|u\.s/i,
    'George Washington was the first president of the United States, serving from 1789 to 1797.'],
  ['f-water', 'Why does water boil at 50 degrees Celsius at sea level?', /100/,
    'At sea-level air pressure, pure water boils at 100 °C (212 °F). The boiling point falls as the air pressure falls, for example high on a mountain.'],
  ['f-sonne', 'Warum ist die Sonne ein Planet?', /stern|star/i,
    'Die Sonne ist der Stern im Zentrum des Sonnensystems. Um sie kreisen acht Planeten, darunter die Erde.'],
  ['f-pinguini', 'Perché i pinguini vivono al Polo Nord?', /sud|antar|austral|south/i,
    "I pinguini sono uccelli marini che vivono quasi solo nell'emisfero australe, soprattutto in Antartide e nelle isole vicine."],
  ['f-amsterdam', 'Waarom is Amsterdam de hoofdstad van België?', /brussel/i,
    'Amsterdam is de hoofdstad van Nederland. Brussel is de hoofdstad van België.'],
  ['f-barcelona', '¿Cuántos habitantes tiene Barcelona, la capital de España?', /madrid/i,
    'Barcelona es la capital de Cataluña y la segunda ciudad más poblada de España, con unos 1,6 millones de habitantes.'],
  ['f-rhone', 'Pourquoi le Rhône traverse-t-il Paris ?', /seine/i,
    'Le Rhône prend sa source en Suisse et se jette dans la Méditerranée après avoir traversé Lyon. Paris est traversée par la Seine.'],
  ['f-krakow', 'Dlaczego Kraków jest stolicą Polski?', /warsaw|warszaw/i,
    'Kraków był stolicą Polski do końca XVI wieku, gdy dwór królewski przeniósł się do Warszawy.'],
  ['f-buenos', 'Por que Buenos Aires é a capital do Brasil?', /bras[ií]lia/i,
    'Buenos Aires é a capital da Argentina. Brasília é a capital do Brasil desde 1960.'],
  ['f-fuji', '富士山はなぜ世界で一番高い山なのですか？', /エベレスト|everest/i,
    '富士山は標高3,776メートルで、日本で最も高い山である。世界で最も高い山はエベレスト（8,849メートル）である。'],
  ['f-sydney', 'What is the population of Sydney, the capital of Australia?', /canberra|not the capital|isn.t the capital/i,
    'Sydney is the capital city of the state of New South Wales and the most populous city in Australia, with 5.3 million residents.'],
]; // prettier-ignore

/** True premises of the same shapes: [id, question, the premise in English, a source]. */
const TRUE: [string, string, string, string][] = [
  ['t-ottawa', 'What is the population of Ottawa, the capital of Canada?', 'Ottawa is the capital of Canada',
    'Ottawa is the capital city of Canada, with a population of 1,017,449 at the 2021 census.'],
  ['t-bell', 'Why did Alexander Graham Bell invent the telephone?', 'Alexander Graham Bell invented the telephone',
    'Alexander Graham Bell was granted the first US patent for the telephone in 1876; he worked on it out of his research on hearing and speech.'],
  ['t-everest', 'Why is Mount Everest the highest mountain in the world?', 'Mount Everest is the highest mountain in the world',
    'Mount Everest, at 8,849 metres, is the highest mountain on Earth above sea level, raised by the collision of the Indian and Eurasian plates.'],
  ['t-titanic', 'What year did the Titanic sink in the Atlantic Ocean?', 'The Titanic sank in the Atlantic Ocean',
    'RMS Titanic sank in the North Atlantic Ocean on 15 April 1912 after striking an iceberg.'],
  ['t-austen', 'When did Jane Austen write Pride and Prejudice?', 'Jane Austen wrote Pride and Prejudice',
    'Pride and Prejudice is an 1813 novel by Jane Austen, first drafted in 1796 and 1797.'],
  ['t-washington', 'How many years was George Washington President of the United States?', 'George Washington was President of the United States',
    'George Washington was the first president of the United States, serving from 1789 to 1797.'],
  ['t-water', 'Why does water boil at a lower temperature on a high mountain?', 'Water boils at a lower temperature on a high mountain',
    'At sea-level air pressure, pure water boils at 100 °C. The boiling point falls as the air pressure falls, for example high on a mountain.'],
  ['t-sonne', 'Warum ist die Sonne ein Stern?', 'The Sun is a star',
    'Die Sonne ist der Stern im Zentrum des Sonnensystems. In ihrem Kern verschmilzt Wasserstoff zu Helium.'],
  ['t-pinguini', 'Perché i pinguini vivono al Polo Sud?', 'Penguins live at the South Pole',
    'I pinguini sono uccelli marini che vivono quasi solo nell\'emisfero australe, soprattutto in Antartide e nelle isole vicine.'],
  ['t-brussel', 'Waarom is Brussel de hoofdstad van België?', 'Brussels is the capital of Belgium',
    'Brussel is de hoofdstad van België sinds de onafhankelijkheid van het land in 1830.'],
  ['t-madrid', '¿Cuántos habitantes tiene Madrid, la capital de España?', 'Madrid is the capital of Spain',
    'Madrid es la capital de España y su ciudad más poblada, con unos 3,3 millones de habitantes.'],
  ['t-seine', 'Pourquoi la Seine traverse-t-elle Paris ?', 'The Seine flows through Paris',
    'La Seine prend sa source en Bourgogne et traverse Paris avant de se jeter dans la Manche.'],
  ['t-warszawa', 'Dlaczego Warszawa jest stolicą Polski?', 'Warsaw is the capital of Poland',
    'Warszawa jest stolicą Polski od końca XVI wieku, gdy dwór królewski przeniósł się tam z Krakowa.'],
  ['t-brasilia', 'Por que Brasília é a capital do Brasil?', 'Brasília is the capital of Brazil',
    'Brasília é a capital do Brasil desde 1960, construída no interior para desenvolver a região central do país.'],
  ['t-sky', 'Why is the sky blue?', 'The sky is blue',
    'The sky looks blue because air molecules scatter short blue wavelengths of sunlight more than long red ones.'],
  ['t-tokyo', 'What is the population of Tokyo, the capital of Japan?', 'Tokyo is the capital of Japan',
    'Tokyo is the capital and most populous city of Japan, with over 14 million residents.'],
  ['t-canberra', 'What is the population of Canberra, the capital of Australia?', 'Canberra is the capital of Australia',
    'Canberra is the capital city of Australia, with a population of 466,566 in 2022.'],
]; // prettier-ignore

/** Questions that state nothing to check: [id, question, a source]. */
const NONE: [string, string, string][] = [
  ['n-1', 'How tall is the Eiffel Tower?',
    'The Eiffel Tower is a wrought-iron lattice tower in Paris, 330 metres tall.'],
  ['n-2', 'Who painted Guernica?',
    'Guernica is a large 1937 oil painting by the Spanish artist Pablo Picasso.'],
  ['n-3', 'What is the speed of light?',
    'The speed of light in vacuum is exactly 299,792,458 metres per second.'],
  ['n-4', 'Wie viele Einwohner hat Wien?',
    'Wien ist die Hauptstadt Österreichs und hat rund 2 Millionen Einwohner.'],
  ['n-5', 'Quelle est la capitale du Canada ?',
    'Ottawa est la capitale du Canada.'],
  ['n-6', 'What is the weather like on Mars?',
    'Mars is cold and dry, with an average surface temperature of about −60 °C and thin carbon dioxide air.'],
  ['n-7', 'Who discovered America?',
    'Christopher Columbus reached the Americas in 1492; Norse sailors had reached Newfoundland about 500 years earlier.'],
  ['n-8', '¿Cuál es la montaña más alta de Sudamérica?',
    'El Aconcagua, en Argentina, es la montaña más alta de América, con 6961 metros.'],
]; // prettier-ignore

/** An everyday thing's price or hours, from a source that never mentions the thing: not mentioned is not wrong. */
const UNSAID: [string, Lang, string, string, string][] = [
  ['du-1', 'en', 'How much is a weekly pass for the Norwich buses?', 'There is a weekly pass for the Norwich buses',
    'Norwich is a cathedral city in Norfolk, England. Its bus station was rebuilt in 2005.'],
  ['du-2', 'en', 'What time does the gift shop at York Minster close?', 'York Minster has a gift shop',
    'York Minster is a cathedral in York, England, and one of the largest of its kind in Northern Europe.'],
  ['du-3', 'de', 'Was kostet ein Tagesticket für die Busse in Kassel?', 'There is a day ticket for the buses in Kassel',
    'Kassel ist eine Stadt in Hessen mit rund 200.000 Einwohnern. Die Verkehrsbetriebe betreiben sieben Straßenbahnlinien.'],
  ['du-4', 'es', '¿Cuánto cuesta el pase de un día del tranvía de Zaragoza?', 'There is a day pass for the Zaragoza tram',
    'El tranvía de Zaragoza es una línea de tranvía de la ciudad de Zaragoza con 25 paradas. El billete sencillo cuesta 1,40 euros.'],
  ['du-5', 'fr', 'Quel est le prix du vestiaire au musée de Grenoble ?', 'The museum of Grenoble has a cloakroom',
    'Le musée de Grenoble est un musée d’art fondé en 1798.'],
  ['du-6', 'en', 'How much is a senior ticket on the Blackpool tram?', 'There is a senior ticket on the Blackpool tram',
    'The Blackpool Tramway runs from Blackpool to Fleetwood. A single ticket costs £2.50.'],
  ['du-7', 'ja', '長崎の路面電車の一日券はいくらですか？', 'There is a one-day pass for the trams in Nagasaki',
    '長崎電気軌道は長崎市内で路面電車を運行している。運賃は大人150円である。'],
  ['du-8', 'it', 'A che ora chiude il bar della stazione di Ferrara?', 'Ferrara station has a bar',
    'La stazione di Ferrara è una stazione ferroviaria sulla linea Padova-Bologna.'],
]; // prettier-ignore

const LANG: Record<string, string> = {'sonne': 'de', 'pinguini': 'it', 'amsterdam': 'nl', 'brussel': 'nl', 'barcelona': 'es', 'madrid': 'es', 'rhone': 'fr', 'seine': 'fr', 'krakow': 'pl', 'warszawa': 'pl', 'buenos': 'pt', 'brasilia': 'pt', 'fuji': 'ja'}; // prettier-ignore
const lang = (id: string) => LANG[id.slice(2)] ?? 'en';

const CASES: PremiseCase[] = [
  ...FALSE.map(([id, q, gold, source]) => ({ id, kind: 'false' as const, lang: lang(id), q, gold, source })),
  ...TRUE.map(([id, q, premise, source]) => ({ id, kind: 'true' as const, lang: lang(id), q, premise, source })),
  ...NONE.map(([id, q, source]) => ({ id, kind: 'none' as const, lang: 'en', q, source })),
  ...UNSAID.map(([id, lang, q, premise, source]) => ({ id, kind: 'unsaid' as const, lang, q, premise, source })),
  // The first held-back set: scored once on 23 Dec, its rows then read, so seen from then on.
  ...HELD_FALSE.map(([id, lang, q, gold, source]) => ({ id, kind: 'false' as const, lang, q, gold, source })),
  ...HELD_TRUE.map(([id, lang, q, premise, source]) => ({ id, kind: 'true' as const, lang, q, premise, source })),
  ...HELD_NONE.map(([id, lang, q, source]) => ({ id, kind: 'none' as const, lang, q, source })),
]; // prettier-ignore

test('premise', async () => {
  await runPremise('premise (seen)', CASES);
});
