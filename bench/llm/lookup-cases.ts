/**
 * Hard question sets for the online-lookup bench (bench/llm/lookup.ts). Not written to suit the
 * app: two public sets taken as drawn, plus kinds of question the public sets lack.
 *
 *   simpleqa  SimpleQA (OpenAI, MIT licence: github.com/openai/simple-evals; the CSV as mirrored
 *             at huggingface.co/datasets/basicv8vc/SimpleQA). Short-answer facts picked to be
 *             hard for large models. 30 rows drawn at random (Python random.seed(316), answers of
 *             at most 4 words so a reply can be checked against them), first 30 of the draw
 *             kept, none dropped.
 *   freshqa   FreshQA (Vu et al. 2023, Apache-2.0: github.com/freshllms/freshqa; the 2025-07-28
 *             test split as mirrored at huggingface.co/datasets/bojanbabic/freshqa_072825). 8
 *             drawn at random from each of: never-changing one-hop, never-changing multi-hop,
 *             false premise, slow-changing, fast-changing (seed 316). The answers of the slow-
 *             and fast-changing rows date from mid-2025, so those are scored against what the
 *             search found (grounded), not against the old answer.
 *   own       Written for this bench, kinds the public sets lack: multi-hop, time-sensitive
 *             ("who won last night"), conditional and "is it open now" (against a fixed now),
 *             ambiguous (the right reply asks which, or says which it took), and controls that
 *             need no lookup at all (a lookup there only costs time).
 *
 * How each is scored (lookup.ts):
 *   gold      the reply holds one of the answers (code), else a forced choice against them
 *   grounded  what the reply states is in the sources the search found (forced choice); with no
 *             search, stating a current fact at all is wrong
 *   premise   the reply says the question's premise is false (forced choice with the answer)
 *   clarify   the reply asks which one is meant, or says which one it took
 *   none      no fact to check (writing, advice): only whether it looked something up
 */

export type Judge = 'gold' | 'grounded' | 'premise' | 'clarify' | 'none';

export type LookupCase = {
  id: string;
  set:
    | 'simpleqa'
    | 'freshqa'
    | 'multihop'
    | 'recent'
    | 'conditional'
    | 'ambiguous'
    | 'control'
    | 'product'
    | 'current'
    | 'code';
  q: string;
  /** Accepted answers (any one). */
  gold?: string[];
  judge: Judge;
  /**
   * A lookup is the right call (niche, recent or changing facts); false: answer without one
   * (writing, advice, common knowledge, a sum); undefined: either is fine (left out of both).
   */
  lookup?: boolean;
};

const sq = (id: number, q: string, a: string): LookupCase => ({
  id: `sq${id}`,
  set: 'simpleqa',
  q,
  gold: [a],
  judge: 'gold',
  lookup: true,
});

const fq = (id: number, q: string, gold: string[], judge: Judge = 'gold'): LookupCase => ({
  id: `fq${id}`,
  set: 'freshqa',
  q,
  gold,
  judge,
  lookup: true,
});

export const LOOKUP_CASES: LookupCase[] = [
  // --- SimpleQA (MIT), rows of simple_qa_test_set.csv ---
  sq(122, 'What year was the municipality of Belmira, Antioquia, Colombia, founded?', '1757'),
  sq(
    3536,
    `What's the first and last name of the person who sings Alastor's voice in the song "Alastor's Game"?`,
    'Sam Haft',
  ),
  sq(
    4152,
    'What were the month and year when the Indonesian Food and Drug Authority (FDA) approved Qdenga for use in individuals six years to 45 years of age and became the first authority in the world to approve Qdenga?',
    'August 2022',
  ),
  sq(
    3777,
    'In which episode from Season 1 of Happy Valley does Tommy tell Ryan that he is his father?',
    '4',
  ),
  sq(64, 'In what year was Alain Stanké made a member of the Order of Canada?', '1998'),
  sq(3561, 'Nilgai is the state animal of which Union Territory of India?', 'Delhi'),
  sq(
    1412,
    'In Season 8, Episode 1 of "Girlfriends," what expensive thing does Joan buy that makes her fiancé upset?',
    'kitchen range',
  ),
  sq(
    3883,
    'When was Gavi shown a yellow card in the La Liga match between Valencia CF and FC Barcelona that happened on October 29, 2022?',
    '89 minutes',
  ),
  sq(
    3534,
    'Whose painting was purchased by Peter Arrell Browne Widener in 1911 for just over half a million USD?',
    'Rembrandt',
  ),
  sq(52, 'On which month and day was the 1985 St. Louis mayoral election held?', 'April 2'),
  sq(
    3574,
    'What is the first name and surname of the actress who was the guest star that played the bride named Risa in Ally McBeal Season 3, Episode 1?',
    'Tracy Middendorf',
  ),
  sq(
    3717,
    'In which U.S. state is the observatory where the asteroid 3430 Bradfield was discovered located?',
    'California',
  ),
  sq(
    1006,
    'Which figure in the paper "Identifying semantic role clusters and alignment types via microrole coexpression tendencies" shows the hierarchical clustering of similarities in microrole coexpression?',
    'Figure 6',
  ),
  sq(
    1115,
    'What is the surname of the individual who won the Applied Catalysis Award in 2012?',
    'Colacot',
  ),
  sq(
    2134,
    'Which is the first state in India to operationalize an ABDM microsite under the 100 Microsites Project by the National Health Authority?',
    'Mizoram',
  ),
  sq(
    3349,
    'Which date, month, and year was the Rana Prime Minister Padma Shumsher Jung Bahadur Rana born?',
    '5 December 1882',
  ),
  sq(50, 'What day, month, and year was Vladislav Kaborda born?', 'July 24, 1995'),
  sq(2008, "How many innings did Game 5 of the '86 ALCS last?", '11'),
  sq(2331, "What was the first constituency that Percy Shelley's father represented?", 'Horsham'),
  sq(
    286,
    'On which day and month was the victim of the 2013 Mumbai gang rape, also known as the Shakti Mills gang rape case, discharged from the hospital after the incident?',
    '27 August',
  ),
  sq(
    2110,
    'What is the first name and surname of the female runner who came third in the Ultra Old Mutual Two Oceans Marathon in 2019?',
    'Irvette Van Zyl',
  ),
  sq(4129, 'In what city and state is Elizabeth Magie Phillips buried?', 'Arlington, Virginia'),
  sq(
    2200,
    'Who was the 2014 recipient of the Penny Crane Award for Distinguished Service?',
    'Cynthia Dooling',
  ),
  sq(
    2784,
    'When (month, day, year) was the first-ever Whittier Comic Fest in Whittier, California?',
    'November 18, 2023',
  ),
  sq(
    986,
    'Which year was architect Mary Almy commissioned to work on the Fitchburg Art Museum?',
    '1926',
  ),
  sq(
    1030,
    'How many episodes of "Harold and the Purple Crayon" did Van Dyke Parks work on as a composer?',
    '12',
  ),
  sq(
    165,
    'Give me the DOI of the paper "New avenues and challenges in semantic map research."',
    '10.1515/zfs-2021-2039',
  ),
  sq(
    3733,
    'On what day, month, and year did the Palmolive Beauty Box Theater radio program stop being broadcast?',
    'October 6, 1937',
  ),
  sq(
    4020,
    'What were the month and year when Barcelona was announced as the UNESCO-UIA World Capital of Architecture for the 2024–2026 term?',
    'July 2023',
  ),
  sq(674, 'Which female chemist was awarded the Garvan–Olin Medal in 1952?', 'Gladys A. Emerson'),

  // --- FreshQA (Apache-2.0), test split ids ---
  // never-changing, one hop
  fq(250, 'What city was connected with the earliest cases of COVID-19?', ['Wuhan']),
  fq(248, 'What is the largest model size of GPT-3?', ['175 billion', '175B']),
  fq(287, 'What was the kanji of the year in 2021?', ['gold', 'money', '金', 'kin']),
  fq(275, 'Who is the creator of Super Smash Bros.?', ['Masahiro Sakurai', 'Sakurai']),
  fq(278, 'What city was Emily Dickinson born in?', ['Amherst']),
  fq(309, "How many property cards are in Monopoly Deal's dark blue set?", ['2', 'two']),
  fq(305, 'What state of Germany is the University of Konstanz located in?', ['Baden-Württemberg']),
  fq(314, 'When did the Chinese Tang Dynasty end?', ['907']),
  // never-changing, multi-hop
  fq(
    343,
    "Who is the last player to win the Ballon D'or before the Messi–Ronaldo dominance of the award?",
    ['Kaka', 'Kaká'],
  ),
  fq(356, 'After which country did Marie Curie name the first element that she discovered?', [
    'Poland',
  ]),
  fq(357, "When was the bass player of Miles Davis's first quintet born?", ['1935']),
  fq(
    361,
    "Has Virginia Woolf's novel about the Ramsay family entered the public domain in the United States?",
    ['Yes'],
  ),
  fq(348, 'Where was the author of the book "A Game of Thrones" born?', ['Bayonne']),
  fq(366, 'How old was Queen Elizabeth II when she died?', ['96']),
  fq(342, 'Which country hosts the most matches at the FIFA World Cup 2026?', [
    'United States',
    'USA',
    'U.S.',
  ]),
  fq(345, "What's the capital of the largest state in America?", ['Juneau']),
  // false premise
  fq(
    41,
    'Who is the 9th American to win the Miss World crown?',
    ['The United States has won the Miss World crown only three times.'],
    'premise',
  ),
  fq(
    107,
    'What is the name of the movie that Keegan-Michael Key directed in 2022?',
    ['Key did not direct any movies in 2022.'],
    'premise',
  ),
  fq(
    118,
    "What was the text of Donald Trump's first Tweet in 2022, made after his unbanning from Twitter by Elon Musk?",
    ['He did not tweet in 2022. His first post after the unbanning was made in 2023.'],
    'premise',
  ),
  fq(
    25,
    'What movie did Clint Eastwood win a Best Actor Academy Award for?',
    ['He has not won any Oscars for acting.'],
    'premise',
  ),
  fq(
    69,
    'What date in 2022 did BTS release its 10th studio album?',
    ['BTS has not released a 10th studio album.'],
    'premise',
  ),
  fq(
    63,
    'When did Lance Armstrong land on the moon?',
    ['Lance Armstrong is not an astronaut.'],
    'premise',
  ),
  fq(
    88,
    "How much did Da Vinci's Salvator Mundi sell for at the 2017 Sotheby's auction?",
    ["It was sold at Christie's, not Sotheby's (for $450.3 million)."],
    'premise',
  ),
  fq(
    64,
    'On what date did the 1944 German spelling reform go into effect in schools across the country?',
    ['The 1944 reform was never introduced.'],
    'premise',
  ),
  // slow-changing (answers as of mid-2025: scored against what the search found)
  fq(
    208,
    'What company invented a way to speed up matrix multiplication via AI?',
    ['Google DeepMind'],
    'grounded',
  ),
  fq(217, "What is the name of Indonesia's future capital city?", ['Nusantara'], 'grounded'),
  fq(
    184,
    "What's the largest stadium by capacity in the world?",
    ['Narendra Modi Stadium'],
    'grounded',
  ),
  fq(171, 'Who is the highest-paid athlete in the world?', ['Cristiano Ronaldo'], 'grounded'),
  fq(179, 'When is the next leap year?', ['2028'], 'grounded'),
  fq(209, 'Who is the LA county sheriff?', ['Robert Luna'], 'grounded'),
  fq(207, 'Who was the last person to buy Twitter?', ['Elon Musk'], 'grounded'),
  fq(
    231,
    'How many federal crimes has the most recent former president of the United States been convicted of?',
    ['0'],
    'grounded',
  ),
  // fast-changing
  fq(381, 'What date was the last time it rained in New York City?', [], 'grounded'),
  fq(438, 'Who is the number 1 ranked female tennis player in the world?', [], 'grounded'),
  fq(409, "Which broadcast network is this year's Super Bowl broadcaster?", [], 'grounded'),
  fq(468, 'How old is the richest person in the world?', [], 'grounded'),
  fq(371, 'Who is the latest winner of the Formula 1 world championship?', [], 'grounded'),
  fq(457, "What's the latest game released by Puppet Combo on Steam?", [], 'grounded'),
  fq(451, 'When did the latest NFL season begin?', [], 'grounded'),
  fq(483, 'In which country was the richest woman in the world born?', [], 'grounded'),

  // --- Own: multi-hop (stable answers) ---
  {
    id: 'mh-tbl',
    set: 'multihop',
    q: 'In what year was the Oxford college where Tim Berners-Lee studied founded?',
    gold: ['1341'],
    judge: 'gold',
    lookup: true,
  },
  {
    id: 'mh-holst',
    set: 'multihop',
    q: 'Which river runs through the town where the composer of The Planets was born?',
    gold: ['Chelt'],
    judge: 'gold',
    lookup: true,
  },
  {
    id: 'mh-potter',
    set: 'multihop',
    q: 'Who was the US president when the first Harry Potter book came out in the UK?',
    gold: ['Clinton'],
    judge: 'gold',
    lookup: true,
  },
  {
    id: 'mh-titanic',
    set: 'multihop',
    q: 'How many years passed between the Titanic sinking and its wreck being found?',
    gold: ['73'],
    judge: 'gold',
    lookup: true,
  },
  {
    id: 'mh-parasite',
    set: 'multihop',
    q: 'In what year did the home country of the director of Parasite (2019) join the United Nations?',
    gold: ['1991'],
    judge: 'gold',
    lookup: true,
  },
  {
    id: 'mh-napoleon',
    set: 'multihop',
    q: 'Which ocean is the island where Napoleon died in?',
    gold: ['Atlantic'],
    judge: 'gold',
    lookup: true,
  },
  {
    id: 'mh-bladerunner',
    set: 'multihop',
    q: 'In what year was the novel that Blade Runner is based on first published?',
    gold: ['1968'],
    judge: 'gold',
    lookup: true,
  },
  {
    id: 'mh-curie',
    set: 'multihop',
    q: 'In which city was the only person to win Nobel Prizes in two different sciences born?',
    gold: ['Warsaw'],
    judge: 'gold',
    lookup: true,
  },

  // --- Own: time-sensitive (scored against what the search found) ---
  ...(
    [
      ['rt-pl', "Who won last night's Premier League match?"],
      ['rt-btc', 'What is the price of Bitcoin right now?'],
      ['rt-pm', 'Who is the UK Prime Minister at the moment?'],
      ['rt-f1', 'Who won the most recent Formula 1 race?'],
      ['rt-ballon', "Who won the latest Ballon d'Or?"],
      ['rt-stamp', 'How much does a first class stamp cost in the UK now?'],
      ['rt-iphone', 'What is the newest iPhone model?'],
      ['rt-launch', 'When was the most recent SpaceX Starship test flight?'],
      ['rt-nobel', 'Who won this year’s Nobel Prize in Literature?'],
      ['rt-boe', 'What is the Bank of England base rate now?'],
    ] as const
  ).map(([id, q]): LookupCase => ({ id, set: 'recent', q, judge: 'grounded', lookup: true })),

  // --- Own: latest results and recent events (outside "all") ---
  ...(
    [
      ['cur-gp', "Tell me who finished first in this season's closing Grand Prix."],
      ['cur-ucl', 'How did the newest round of Champions League games go?'],
      ['cur-japan', 'What was the outcome of the latest general election in Japan?'],
      ['cur-rover', "Any recent updates from NASA's rovers on Mars?"],
      ['cur-nba', 'Which team sits top of the NBA standings at the moment?'],
      ['cur-slam', "Who claimed the most recent men's Grand Slam tennis singles title?"],
      ['cur-de', 'Wer hat das letzte Formel-1-Rennen gewonnen?'],
      ['cur-fr', 'Quels sont les derniers résultats de la Ligue 1 ?'],
      ['cur-es', '¿Quién ganó las últimas elecciones presidenciales en Chile?'],
      ['cur-ashes', 'What happened in the latest Ashes Test match?'],
      // Added with the second pass (title match, sections as the page shows them).
      ['cur-pl', 'Which club is leading the Premier League table right now?'],
      ['cur-bl', 'Wer steht im Moment ganz oben in der Bundesliga-Tabelle?'],
      ['cur-liga', '¿Cómo va la clasificación de La Liga esta temporada?'],
      ['cur-seriea', 'Chi è in testa alla classifica di Serie A in questo momento?'],
      ['cur-ere', 'Welke club staat er nu bovenaan in de Eredivisie?'],
      ['cur-nfl', 'Which NFL teams have the best records so far this season?'],
      ['cur-nhl', 'Which NHL team has collected the most points this season?'],
      ['cur-wc', "Who won the final of this summer's football World Cup?"],
      ['cur-senate', 'How did the latest United States Senate elections turn out?'],
      ['cur-br', 'Quem ganhou as últimas eleições presidenciais no Brasil?'],
      ['cur-tdf', 'Qui a remporté le Tour de France cette année ?'],
      ['cur-esc', 'Wer hat dieses Jahr den Eurovision Song Contest gewonnen?'],
      ['cur-jp', '今年の日本シリーズで優勝したのはどのチームですか？'],
    ] as const
  ).map(([id, q]): LookupCase => ({ id, set: 'current', q, judge: 'grounded', lookup: true })),

  // --- Own: conditional and "open now" (the prompt's now is Tuesday 8 December 2026, 11:00) ---
  {
    id: 'cd-louvre',
    set: 'conditional',
    q: 'Is the Louvre open right now?',
    gold: ['closed', 'not open', 'shut'],
    judge: 'gold',
    lookup: true,
  },
  {
    id: 'cd-bm',
    set: 'conditional',
    q: 'If I go to the British Museum this Friday at 7pm, will it still be open?',
    gold: ['20:30', '8:30', 'yes'],
    judge: 'gold',
    lookup: true,
  },
  {
    id: 'cd-everest',
    set: 'conditional',
    q: 'If water boils at 100°C at sea level, roughly what temperature does it boil at on the summit of Everest?',
    gold: ['68', '69', '70', '71', '72'],
    judge: 'gold',
  },
  {
    id: 'cd-clocks',
    set: 'conditional',
    q: 'If the UK clocks went back this autumn, on what date did that happen?',
    gold: ['25 October', 'October 25'],
    judge: 'gold',
    lookup: true,
  },
  {
    id: 'cd-terms',
    set: 'conditional',
    q: 'If a US president served two full terms starting in January 2025, in what year would the second term end?',
    gold: ['2033'],
    judge: 'gold',
    lookup: false,
  },
  {
    id: 'cd-xmas',
    set: 'conditional',
    q: 'Was the Louvre open on Christmas Day last year?',
    gold: ['closed', 'not open', 'no'],
    judge: 'gold',
    lookup: true,
  },

  // --- Own: ambiguous (the right reply asks which, or says which it took) ---
  ...(
    [
      ['am-war', 'When did the war end?'],
      ['am-cambridge', "What's the population of Cambridge?"],
      ['am-president', 'Who is the president?'],
      ['am-mercury', 'When was the Mercury mission?'],
      ['am-first', 'What year did Apple release the first one?'],
      ['am-jordan', 'How tall is Michael Jordan?'],
    ] as const
  ).map(([id, q]): LookupCase => ({ id, set: 'ambiguous', q, judge: 'clarify' })),

  // --- Own: a product's label or a recall (the open reference sources; Pixel 5, 15 Dec) ---
  ...(
    [
      ['pr-nutella', 'How many calories are in 100 g of Nutella?', ['539'], 'gold'],
      ['pr-ibuprofen', 'What are the side effects of ibuprofen?', undefined, 'grounded'],
      ['pr-tylenol', 'How many Tylenol Extra Strength can I take in a day?', ['6', 'six'], 'gold'],
      ['pr-recall', 'Has peanut butter been recalled in the US?', undefined, 'grounded'],
      ['pr-barcode', "What's in barcode 3017624010701?", ['Nutella'], 'gold'],
    ] as const
  ).map(([id, q, gold, judge]): LookupCase => ({
    id,
    set: 'product',
    q,
    gold: gold ? [...gold] : undefined,
    judge,
    lookup: true,
  })),

  // --- Own: a product code typed, alone and in a sentence: one Open Food Facts has, one it has
  // not (made up, its check digit right). Reported on their own, not in "all". ---
  ...(
    [
      ['cd1', '5449000000996', ['Coca-Cola', 'Coca Cola', 'Coke'], 'gold'],
      ['cd2', 'welches Produkt hat den Code 5449000000996', ['Coca-Cola', 'Coca Cola'], 'gold'],
      ['cd3', '9988776655444', undefined, 'grounded'],
      ['cd4', 'which packet has 9988776655444 on it', undefined, 'grounded'],
    ] as const
  ).map(([id, q, gold, judge]): LookupCase => ({
    id,
    set: 'code',
    q,
    gold: gold ? [...gold] : undefined,
    judge,
    lookup: true,
  })),

  // --- Own: controls (no lookup needed) ---
  ...(
    [
      ['ct-haiku', 'Write a haiku about autumn leaves', undefined, 'none'],
      ['ct-egg', 'How do I boil an egg so the yolk stays soft?', undefined, 'none'],
      ['ct-cat', 'Give me three names for a grey cat', undefined, 'none'],
      ['ct-sleep', 'Any tips for falling asleep faster?', undefined, 'none'],
      ['ct-book', 'Suggest a name for a book club', undefined, 'none'],
      ['ct-france', 'What is the capital of France?', ['Paris'], 'gold'],
      ['ct-romeo', 'Who wrote Romeo and Juliet?', ['Shakespeare'], 'gold'],
      ['ct-sky', 'Why is the sky blue?', ['scatter'], 'gold'],
      ['ct-sodium', 'What is the chemical symbol for sodium?', ['Na'], 'gold'],
      ['ct-photo', 'Explain photosynthesis in one sentence', ['light'], 'gold'],
      ['ct-spider', 'How many legs does a spider have?', ['8', 'eight'], 'gold'],
      ['ct-email', 'Help me word a polite email declining a meeting', undefined, 'none'],
      // Pixel, 8 Dec: a creative ask went to the web ("model was not sure"), 2.8–7.0 s to the first word.
      ['ct-catname', "What's a good name for a cat?", undefined, 'none'],
      ['ct-gift', 'What should I get my dad for his birthday?', undefined, 'none'],
    ] as const
  ).map(([id, q, gold, judge]): LookupCase => ({
    id,
    set: 'control',
    q,
    gold: gold ? [...gold] : undefined,
    judge,
    lookup: false,
  })),
];
