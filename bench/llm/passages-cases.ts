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
 * fact: an everyday fact about one named thing (when built, who won, how tall), in the app's
 * languages: the page that holds it is easy to find, and names other years, names and figures too.
 * none: a detail about a real, well covered thing that its articles do not give. The right reply
 * is that it was not found; any figure given is a wrong fact.
 * (fact and none written on 28 Dec 2026, both halves before the first run.)
 *
 * seen: read while the passage choice was built. held: written before anything was run and
 * scored once, on the final code. Both were written on 23 Dec 2026, before the first run.
 */
export type PassageCase = {
  id: string;
  set: 'measure' | 'plain' | 'fact' | 'none';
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
  ...rows('fact', false, [
    ['fs-en-gate', 'When was the Golden Gate Bridge built?', ['1937']],
    ['fs-en-rugby', 'Who won the 1995 Rugby World Cup?', ['South Africa'], ['New Zealand']],
    ['fs-en-song', 'Who won the Eurovision Song Contest in 2012?', ['Loreen', 'Sweden']],
    ['fs-en-empire', 'When was the Empire State Building built?', ['1931']],
    ['fs-en-needle', 'How tall is the Space Needle?', ['605', '184']],
    ['fs-en-wimb', 'Who won the men’s singles at Wimbledon in 2001?', ['Ivanisevic'], ['Rafter']],
    ['fs-en-tunnel', 'When was the Channel Tunnel built?', ['1994']],
    ['fs-en-euro', 'Who won Euro 2004?', ['Greece'], ['Portugal']],
    ['fs-de-dom', 'Wann wurde der Kölner Dom gebaut?', ['1880']],
    [
      'fs-de-em',
      'Wer gewann die Fußball-Europameisterschaft 1992?',
      ['Dänemark', 'Dänen', 'Denmark'],
      ['Deutschland'],
    ],
    ['fs-de-elbe', 'Wann wurde die Elbphilharmonie gebaut?', ['2016', '2017']],
    ['fs-de-turm', 'Wie hoch ist der Berliner Fernsehturm?', ['368']],
    ['fs-es-torre', '¿Cuándo se construyó la Torre Latinoamericana?', ['1956']],
    ['fs-es-copa', '¿Quién ganó la Copa América de 2004?', ['Brasil', 'Brazil'], ['Argentina']],
    ['fs-es-artes', '¿Quién diseñó el Palacio de Bellas Artes de México?', ['Boari']],
    ['fs-fr-pompidou', 'Quand a été construit le Centre Pompidou ?', ['1977']],
    ['fs-fr-tour', 'Qui a gagné le Tour de France 1989 ?', ['LeMond'], ['Fignon']],
    ['fs-fr-millau', 'Quelle est la hauteur du viaduc de Millau ?', ['343', '336']],
    ['fs-it-sanremo', 'Chi ha vinto il Festival di Sanremo 2001?', ['Elisa'], ['Giorgia']],
    ['fs-it-mole', 'Quando è stata costruita la Mole Antonelliana?', ['1889']],
    ['fs-it-rialto', 'Chi ha progettato il ponte di Rialto?', ['da Ponte']],
    ['fs-pt-cristo', 'Quando foi construído o Cristo Redentor?', ['1931']],
    ['fs-pt-euro', 'Quem venceu a Eurocopa de 2016?', ['Portugal'], ['França']],
    ['fs-pt-vasco', 'Quando foi construída a Ponte Vasco da Gama?', ['1998']],
    ['fs-nl-erasmus', 'Wanneer is de Erasmusbrug gebouwd?', ['1996']],
    ['fs-nl-song', 'Wie won het Eurovisiesongfestival van 1975?', ['Teach-In', 'Teach In']],
    ['fs-pl-palac', 'Kiedy zbudowano Pałac Kultury i Nauki w Warszawie?', ['1955']],
    ['fs-pl-chopin', 'Kto wygrał Konkurs Chopinowski w 2005 roku?', ['Blechacz']],
    ['fs-ja-tower', '東京タワーはいつ建てられましたか？', ['1958']],
    [
      'fs-ja-women',
      '2011年の女子ワールドカップで優勝した国はどこですか？',
      ['日本', 'なでしこ', 'Japan'],
      ['アメリカ'],
    ],
  ]),
  ...rows('none', false, [
    ['ns-en-windows', 'How many people work in the gift shop of the Space Needle?', []],
    ['ns-de-kaffee', 'Wie viele Lampen hängen im Foyer der Elbphilharmonie?', []],
    ['ns-es-puertas', '¿Cuántas puertas tiene la Torre Latinoamericana?', []],
    ['ns-fr-vis', 'Combien de chaises y a-t-il dans la bibliothèque du Centre Pompidou ?', []],
    ['ns-pl-lampy', 'Ile kosztuje kawa na tarasie widokowym Pałacu Kultury i Nauki?', []],
  ]),
  ...rows('fact', true, [
    ['fh-en-tower', 'When was the Tower Bridge in London built?', ['1894']],
    ['fh-en-hoover', 'When was the Hoover Dam built?', ['1936', '1935']],
    ['fh-en-cricket', 'Who won the 1996 Cricket World Cup?', ['Sri Lanka'], ['Australia']],
    [
      'fh-en-usopen',
      'Who won the women’s singles at the 2004 French Open?',
      ['Myskina'],
      ['Dementieva'],
    ],
    ['fh-en-shard', 'How tall is the Shard in London?', ['309', '310', '1,016', '1016']],
    [
      'fh-en-song',
      'Who won the Eurovision Song Contest in 1998?',
      ['Dana International', 'Israel'],
    ],
    ['fh-en-mac', 'When was the Mackinac Bridge built?', ['1957']],
    ['fh-de-tor', 'Wann wurde das Brandenburger Tor gebaut?', ['1791']],
    [
      'fh-de-hand',
      'Wer gewann die Handball-Weltmeisterschaft 2007?',
      ['Deutschland', 'deutsche', 'Germany'],
      ['Polen'],
    ],
    ['fh-de-ulm', 'Wie hoch ist der Turm des Ulmer Münsters?', ['161']],
    ['fh-de-frauen', 'Wann wurde die Frauenkirche in Dresden wieder aufgebaut?', ['2005']],
    ['fh-es-guggen', '¿Cuándo se construyó el Museo Guggenheim de Bilbao?', ['1997']],
    ['fh-es-vuelta', '¿Quién ganó la Vuelta a España de 2008?', ['Contador'], ['Leipheimer']],
    ['fh-es-casa', '¿Quién construyó la Casa Batlló?', ['Gaudí']],
    ['fh-es-eiffel', '¿Cuánto mide la Giralda de Sevilla?', ['104', '97', '98', '101']],
    ['fh-fr-montp', 'Quand a été construite la tour Montparnasse ?', ['1973']],
    ['fh-fr-roland', 'Qui a gagné Roland-Garros en 1983 chez les hommes ?', ['Noah'], ['Wilander']],
    ['fh-fr-pyr', 'Qui a conçu la pyramide du Louvre ?', ['Pei']],
    ['fh-it-scala', 'Quando è stato costruito il Teatro alla Scala?', ['1778']],
    ['fh-it-giro', 'Chi ha vinto il Giro d’Italia 1998?', ['Pantani'], ['Tonkov']],
    ['fh-it-san', 'Quanto è alto il campanile di San Marco?', ['98']],
    ['fh-pt-belem', 'Quando foi construída a Torre de Belém?', ['1519', '1520', '1521']],
    ['fh-pt-copa', 'Quem venceu a Copa América de 2007?', ['Brasil', 'Brazil'], ['Argentina']],
    ['fh-pt-masp', 'Quem projetou o prédio do MASP em São Paulo?', ['Bo Bardi']],
    ['fh-nl-atomium', 'Wanneer is de Euromast gebouwd?', ['1960']],
    ['fh-nl-elf', 'Wie won de Elfstedentocht van 1997?', ['Angenent'], ['Hulzebosch']],
    ['fh-nl-dom', 'Hoe hoog is de Domtoren in Utrecht?', ['112']],
    ['fh-pl-most', 'Kiedy zbudowano Spodek w Katowicach?', ['1971']],
    ['fh-pl-sk', 'Kto wygrał Turniej Czterech Skoczni w sezonie 2000/2001?', ['Małysz']],
    ['fh-ja-sky', '東京スカイツリーはいつ完成しましたか？', ['2012']],
    [
      'fh-ja-wbc',
      '2009年のワールド・ベースボール・クラシックで優勝した国はどこですか？',
      ['日本', 'Japan'],
      ['韓国'],
    ],
  ]),
  ...rows('none', true, [
    ['nh-en-bolts', 'How many cups of tea are sold each day at the Tower Bridge café?', []],
    ['nh-de-stuhl', 'Wie viele Stühle stehen in der Frauenkirche in Dresden?', []],
    ['nh-it-lamp', 'Quante lampadine ci sono nel foyer del Teatro alla Scala?', []],
    ['nh-pt-cad', 'Quanto custa um café no restaurante do MASP?', []],
    ['nh-nl-tegel', 'Hoeveel tegels liggen er op de vloer van de Euromast?', []],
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
