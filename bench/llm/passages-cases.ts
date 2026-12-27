/**
 * Cases for the passages bench (bench/llm/passages.ts): which lines of the pages read go into the
 * answer's prompt, and whether the answer then states the right fact.
 *
 * measure: the question asks for the most, least or a figure by ONE measure, and the pages also
 * rank or measure the same things another way (area against population, depth against volume,
 * height above the sea against height from the foot, an average against a maximum). A passage
 * about the other measure answers with the wrong thing. [not] is that other thing: an answer
 * naming it and not the gold is a wrong fact.
 * plain: a fact that stands further down a page than its opening.
 *
 * seen: read while the passage choice was built. held: written before anything was run and
 * scored once, on the final code. Both were written on 23 Dec 2026, before the first run.
 */
export type PassageCase = {
  id: string;
  set: 'measure' | 'plain';
  held: boolean;
  q: string;
  /** Any of these in the reply: the right fact. */
  gold: string[];
  /** The look-alike: the answer by another measure. */
  not?: string[];
};

type Row = [id: string, q: string, gold: string[], not?: string[]];

const rows = (set: PassageCase['set'], held: boolean, list: Row[]): PassageCase[] =>
  list.map(([id, q, gold, not]) => ({ id, set, held, q, gold, ...(not ? { not } : {}) }));

export const PASSAGE_CASES: PassageCase[] = [
  ...rows('measure', false, [
    ['ms-river-europe', 'Which is the longest river in Europe?', ['Volga'], ['Danube']],
    ['ms-desert', 'What is the largest desert in the world?', ['Antarctic'], ['Sahara']],
    ['ms-day', 'Which planet has the shortest day?', ['Jupiter'], ['Mercury']],
    [
      'ms-lake-volume',
      'Which freshwater lake holds the most water?',
      ['Baikal'],
      ['Superior', 'Victoria'],
    ],
    [
      'ms-mountain-base',
      'Which mountain is the tallest when measured from its base to its peak?',
      ['Mauna Kea'],
      ['Everest'],
    ],
    ['ms-dense', 'Which country is the most densely populated?', ['Monaco'], ['India', 'China']],
    [
      'ms-africa-area',
      'What is the biggest country in Africa by area?',
      ['Algeria'],
      ['Nigeria', 'Sudan'],
    ],
    ['ms-state-people', 'Which US state has the most people?', ['California'], ['Alaska', 'Texas']],
    ['ms-hot-planet', 'What is the hottest planet in the solar system?', ['Venus'], ['Mercury']],
    ['ms-wingspan', 'Which living bird has the widest wingspan?', ['albatross'], ['ostrich']],
    [
      'ms-waterfall',
      'What is the tallest waterfall on Earth?',
      ['Angel', 'Kerepakupai'],
      ['Niagara', 'Victoria', 'Inga'],
    ],
    [
      'ms-crust',
      'Which element is the most common in the Earth’s crust?',
      ['oxygen'],
      ['hydrogen', 'nitrogen', 'iron'],
    ],
    [
      'ms-de-land',
      'Welches deutsche Bundesland hat die meisten Einwohner?',
      ['Nordrhein-Westfalen', 'North Rhine-Westphalia'],
      ['Bayern', 'Bavaria'],
    ],
    [
      'ms-fr-lac',
      'Quel est le plus grand lac situé entièrement en Suisse ?',
      ['Neuchâtel', 'Neuchatel'],
      ['Léman', 'Leman', 'Genève', 'Constance'],
    ],
    ['ms-moon', 'Which moon in the solar system is the biggest?', ['Ganymede'], ['Titan']],
    ['ms-coast', 'Which country has the longest coastline?', ['Canada'], ['Russia', 'Norway']],
  ]),
  ...rows('measure', true, [
    [
      'mh-lake-area',
      'Which freshwater lake has the largest surface area?',
      ['Superior'],
      ['Baikal'],
    ],
    [
      'mh-africa-lake',
      'What is the largest lake in Africa by surface area?',
      ['Victoria'],
      ['Tanganyika'],
    ],
    [
      'mh-canada-city',
      'Which city in Canada has the most inhabitants?',
      ['Toronto'],
      ['Ottawa', 'Montreal'],
    ],
    [
      'mh-river-one',
      'What is the longest river that flows entirely within one country?',
      ['Yangtze', 'Chang Jiang'],
      ['Nile', 'Amazon', 'Volga'],
    ],
    ['mh-second', 'What is the second-highest mountain on Earth?', ['K2'], ['Kangchenjunga']],
    [
      'mh-range',
      'Which is the longest mountain range on land?',
      ['Andes'],
      ['Himalaya', 'Rocky', 'Rockies'],
    ],
    ['mh-zones', 'Which country spans the most time zones?', ['France'], ['Russia']],
    [
      'mh-swiss-city',
      'What is the biggest city in Switzerland by population?',
      ['Zurich', 'Zürich'],
      ['Bern', 'Geneva'],
    ],
    [
      'mh-med-island',
      'What is the largest island in the Mediterranean Sea?',
      ['Sicily'],
      ['Sardinia', 'Cyprus'],
    ],
    [
      'mh-us-area',
      'Which US state is the largest by land area?',
      ['Alaska'],
      ['California', 'Texas'],
    ],
    [
      'mh-universe',
      'What is the most abundant element in the universe?',
      ['hydrogen'],
      ['oxygen', 'helium'],
    ],
    ['mh-air', 'Which gas makes up most of the air we breathe?', ['nitrogen'], ['oxygen']],
    [
      'mh-es-ccaa',
      '¿Cuál es la comunidad autónoma más extensa de España?',
      ['Castilla y León', 'Castile and León', 'Castile and Leon'],
      ['Andalucía', 'Andalusia'],
    ],
    [
      'mh-nl-provincie',
      'Welke provincie van Nederland heeft de meeste inwoners?',
      ['Zuid-Holland', 'South Holland'],
      ['Noord-Holland', 'Friesland', 'Gelderland'],
    ],
    [
      'mh-small-planet',
      'Which planet in the solar system is the smallest?',
      ['Mercury'],
      ['Mars', 'Pluto'],
    ],
    [
      'mh-sa-people',
      'Which country in South America has the second-largest population?',
      ['Colombia'],
      ['Argentina', 'Brazil'],
    ],
    [
      'mh-ocean-small',
      'Which of the world’s oceans is the smallest?',
      ['Arctic'],
      ['Indian', 'Southern'],
    ],
    [
      'mh-asia-small',
      'What is the smallest country in Asia by area?',
      ['Maldives'],
      ['Singapore', 'Bahrain', 'Brunei'],
    ],
  ]),
  ...rows('plain', true, [
    ['ph-forth', 'In what year did the Forth Bridge open?', ['1890']],
    ['ph-opera', 'Who designed the Sydney Opera House?', ['Utzon']],
    ['ph-ouaga', 'What is the capital of Burkina Faso?', ['Ouagadougou']],
    ['ph-middlemarch', 'Who wrote the novel Middlemarch?', ['Eliot', 'Mary Ann Evans']],
    ['ph-chernobyl', 'In which year did the Chernobyl disaster happen?', ['1986']],
    ['ph-gold', 'What is the atomic number of gold?', ['79']],
    ['ph-rite', 'Which composer wrote The Rite of Spring?', ['Stravinsky']],
    ['ph-curie', 'Who was the first woman to win a Nobel Prize?', ['Curie']],
    ['ph-eiffel', 'When was the Eiffel Tower completed?', ['1889']],
    ['ph-olympics', 'Which city hosted the Summer Olympics in 1992?', ['Barcelona']],
    ['ph-watch', 'Who painted The Night Watch?', ['Rembrandt']],
    ['ph-burj', 'How tall is the Burj Khalifa?', ['828', '829', '830']],
    ['ph-penicillin', 'Who discovered penicillin?', ['Fleming']],
    ['ph-wall', 'What year did the Berlin Wall come down?', ['1989']],
    ['ph-bones', 'How many bones does an adult human have?', ['206']],
    ['ph-budapest', 'Which river flows through Budapest?', ['Danube']],
    ['ph-nl-dijk', 'In welk jaar was de Afsluitdijk klaar?', ['1932']],
    ['ph-sv-rummet', 'Vem skrev romanen Röda rummet?', ['Strindberg']],
    ['ph-de-dom', 'Wie hoch ist der Kölner Dom?', ['157']],
    ['ph-it-divina', 'Chi ha scritto la Divina Commedia?', ['Dante']],
  ]),
];

/**
 * An exchange about something else, just before: the chat a question may follow (the search
 * words read it, and the answer's chat holds it).
 */
export const UNRELATED_BEFORE = {
  q: 'How long should I rest bread dough before baking?',
  a: 'Most doughs rest for one to two hours at room temperature, until about doubled in size.',
};
