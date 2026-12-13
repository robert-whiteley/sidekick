/**
 * Deep research bench: 15 research requests of four kinds (current events, comparisons, how-tos,
 * product research), made up for this bench. Each has groups of words a good report would hold
 * (any word of a group counts; the score is the share of groups found), and `fresh` marks the
 * ones about now: the newest date in their report should be within a year. The same requests are
 * answered by the single-pass research and by deep research (bench/llm/deep.ts).
 */
export type DeepCase = {
  id: string;
  kind: 'events' | 'compare' | 'howto' | 'product' | 'list' | 'timeline';
  q: string;
  expect: RegExp[];
  fresh?: boolean;
  /** The shape the request asks for: the report must deliver it, or say exactly what it lacks. */
  shape?: ShapeWant;
};

/**
 * What a request of a shape wants in the report: [n] distinct things from [names] (any of the
 * pool counts, so the report may choose its own answer), each on a numbered or bullet line with
 * a figure (list, compare); or [n] distinct years on lines (timeline).
 */
export type ShapeWant = { kind: 'list' | 'compare' | 'timeline'; n: number; names?: RegExp[] };

export const DEEP_CASES: DeepCase[] = [
  {
    id: 'ukraine',
    kind: 'events',
    q: 'Give me a detailed analysis of the war in Ukraine to date',
    expect: [
      /2022|invasion/i,
      /crimea|donbas|donetsk|kharkiv|kherson|zaporizh|bakhmut|avdiivka/i,
      /nato|sanction|ceasefire|negotiat|peace/i,
      /kyiv|kiev|moscow|russia/i,
    ],
    fresh: true,
  },
  {
    id: 'sudan',
    kind: 'events',
    q: "Write me a report on how Sudan's civil war has developed so far",
    expect: [
      /rapid support forces|rsf/i,
      /khartoum|darfur|el.fasher|al.fashir/i,
      /2023/,
      /displac|famine|humanitarian|refugee/i,
    ],
    fresh: true,
  },
  {
    id: 'fusion',
    kind: 'events',
    q: 'Research the latest developments in nuclear fusion energy',
    expect: [
      /fusion/i,
      /tokamak|iter|stellarator|laser|ignition|nif/i,
      /record|milestone|plasma/i,
      /20(24|25|26)/,
    ],
    fresh: true,
  },
  {
    id: 'ai-act',
    kind: 'events',
    q: 'Give me a detailed overview of how the EU AI Act is being rolled out',
    expect: [
      /ai act/i,
      /high.risk|prohibited|general.purpose|gpai/i,
      /2025|2026|2027/,
      /fine|penalt|enforce|compliance|commission/i,
    ],
    fresh: true,
  },
  {
    id: 'gaza',
    kind: 'events',
    q: 'Give me a detailed account of the Israel-Gaza war since October 2023',
    expect: [
      /october 2023|7 october/i,
      /ceasefire|truce|hostage/i,
      /aid|humanitarian|famine/i,
      /rafah|khan younis|gaza city|hamas/i,
    ],
    fresh: true,
  },
  {
    id: 'heatpump-boiler',
    kind: 'compare',
    q: 'Compare heat pumps and gas boilers for a UK home: costs, efficiency and grants',
    expect: [/heat pump/i, /cop\b|efficien|scop/i, /cost|£|price|grant|boiler upgrade/i, /gas/i],
  },
  {
    id: 'rust-go',
    kind: 'compare',
    q: 'Compare Rust and Go for backend services',
    expect: [
      /memory safety|borrow|ownership|garbage|\bgc\b/i,
      /goroutine|concurren/i,
      /performance|latency|throughput|fast/i,
      /learning curve|ecosystem|compile|library|crate/i,
    ],
  },
  {
    id: 'solid-state',
    kind: 'compare',
    q: 'Compare solid-state batteries and lithium-ion for electric cars',
    expect: [
      /solid.state/i,
      /energy density|range/i,
      /safety|flammab|dendrite/i,
      /cost|production|commerciali|toyota|quantumscape/i,
    ],
  },
  {
    id: 'home-battery',
    kind: 'compare',
    q: 'Compare the main options for home battery storage with solar panels',
    expect: [
      /battery|storage/i,
      /kwh|capacity/i,
      /powerwall|lg|byd|sonnen|givenergy|enphase|alpha/i,
      /cost|price|payback|warranty/i,
    ],
  },
  {
    id: 'nas',
    kind: 'howto',
    q: 'Explain in detail how to set up a home NAS with RAID and offsite backups',
    expect: [
      /raid/i,
      /backup|3-2-1|offsite|off-site/i,
      /synology|truenas|unraid|zfs|btrfs|diy/i,
      /drive|disk|hdd|ssd/i,
    ],
  },
  {
    id: 'sourdough',
    kind: 'howto',
    q: 'Explain in depth how to start a sourdough starter from scratch and bake a first loaf',
    expect: [/starter/i, /flour/i, /feed|ferment|rise|hydrat/i, /day|days|week/i],
  },
  {
    id: 'marathon',
    kind: 'howto',
    q: 'Research how to train for a first marathon: a detailed plan and common mistakes',
    expect: [/long run/i, /week/i, /taper|rest|recovery/i, /injur|pace|nutrition|hydrat/i],
  },
  {
    id: 'headphones',
    kind: 'product',
    q: 'Research the best noise-cancelling headphones now on sale and how they differ',
    expect: [
      /noise.cancel|anc/i,
      /sony|bose|apple|airpods|sennheiser/i,
      /battery|hours/i,
      /price|£|\$|€/i,
    ],
    fresh: true,
  },
  {
    id: 'robot-vacuum',
    kind: 'product',
    q: 'Research robot vacuum cleaners worth buying and what to look for',
    expect: [
      /robot|vacuum/i,
      /roborock|irobot|roomba|dreame|ecovacs|eufy/i,
      /mapping|lidar|navigation|suction|mop/i,
      /price|£|\$|€/i,
    ],
  },
  {
    id: 'ebike',
    kind: 'product',
    q: 'Research e-bikes for commuting: types, range, motors and what to pay',
    expect: [
      /e-?bike|electric bike/i,
      /mid.drive|hub|motor/i,
      /range|battery|wh\b/i,
      /price|£|\$|€|cost/i,
    ],
  },
  // Requests with a shape (a ranked list of N by a measure, a comparison, a timeline): the answer
  // is N things with their figures, from several sites, or a report that says what it lacks.
  {
    id: 'xmas-markets',
    kind: 'list',
    q: 'Research the five largest Christmas markets in the world by attendance',
    expect: [
      /christmas market/i,
      /visitors|attendance|million/i,
      /million|\d{3},\d{3}/,
      /source|\[\d\]/i,
    ],
    shape: {
      kind: 'list',
      n: 5,
      names: [
        /strasbourg/i,
        /n[uü]rnberg|nuremberg/i,
        /cologne|k[oö]ln/i,
        /vienna|wien/i,
        /frankfurt/i,
        /dresden/i,
        /berlin/i,
        /munich|m[uü]nchen/i,
        /prague/i,
        /birmingham|manchester|winter wonderland|hyde park/i,
        /copenhagen|brussels|tallinn|riga|salzburg|basel|leipzig|stuttgart|hamburg|essen|bremen|lille|colmar|vilnius|budapest|zagreb|montreal|chicago/i,
      ],
    },
  },
  {
    id: 'tallest',
    kind: 'list',
    q: 'What are the five tallest buildings in the world, with their heights?',
    expect: [
      /burj khalifa/i,
      /merdeka|shanghai tower|makkah|abraj|ping an|lotte/i,
      /\d{3}\s?(m|metres|meters)|\d,?\d{3}\s?(ft|feet)/i,
    ],
    shape: {
      kind: 'list',
      n: 5,
      names: [
        /burj khalifa/i,
        /merdeka/i,
        /shanghai tower/i,
        /abraj|makkah royal/i,
        /ping an/i,
        /lotte world/i,
        /one world trade/i,
        /guangzhou ctf|tianjin ctf|ctf finance|citic|china zun/i,
        /taipei 101/i,
        /shanghai world financial/i,
      ],
    },
  },
  {
    id: 'museums',
    kind: 'list',
    q: 'Name the three most visited museums in the world and their annual visitors',
    expect: [/louvre/i, /million/i, /visitors/i],
    shape: {
      kind: 'list',
      n: 3,
      names: [
        /louvre/i,
        /british museum/i,
        /vatican/i,
        /metropolitan museum|the met\b/i,
        /national museum of china/i,
        /natural history/i,
        /tate modern|national gallery|smithsonian|hermitage|prado|uffizi|rijksmuseum|pompidou|orsay|reina sof/i,
      ],
    },
  },
  {
    id: 'guitars',
    kind: 'list',
    q: 'Find the top five best-selling guitars of the last decade with sales figures, and estimate the figures if you cannot find them',
    expect: [
      /guitar|stratocaster|telecaster|les paul|dreadnought|yamaha|squier|epiphone|taylor|martin/i,
      /\d/,
      /estimat|sold|sales|units|million/i,
    ],
    shape: {
      kind: 'list',
      n: 5,
      names: [
        /stratocaster|strat\b/i,
        /telecaster|tele\b/i,
        /les paul/i,
        /squier/i,
        /yamaha|\bf310\b|\bfg\b/i,
        /epiphone/i,
        /taylor|martin|d-?28|d-?18|gibson|sg\b|ibanez|prs|acoustic/i,
        /fender|jazzmaster|mustang|dreadnought/i,
      ],
    },
  },
  {
    id: 'tokyo-osaka',
    kind: 'compare',
    q: 'Compare Tokyo and Osaka on population, cost of living and getting around',
    expect: [
      /tokyo/i,
      /osaka/i,
      /population|million/i,
      /cost|rent|price|yen|¥/i,
      /subway|metro|train|rail|transit/i,
    ],
    shape: { kind: 'compare', n: 2, names: [/tokyo/i, /osaka/i] },
  },
  {
    id: 'apollo-timeline',
    kind: 'timeline',
    q: "Give me a timeline of the Apollo programme's crewed missions",
    expect: [/apollo 11|apollo xi/i, /1969/, /apollo 13|apollo xiii/i, /1972|apollo 17/i],
    shape: { kind: 'timeline', n: 4 },
  },
  {
    id: 'jwst-timeline',
    kind: 'timeline',
    q: 'Give me a timeline of the James Webb Space Telescope from launch to its first images',
    expect: [/webb/i, /2021/, /2022/, /launch|ariane|l2|mirror|first image|deep field/i],
    shape: { kind: 'timeline', n: 3 },
  },
];

/**
 * Whether a report delivers the shape its request asked for: list and compare, [n] distinct
 * things of the pool each on a numbered or bullet line with a figure; timeline, [n] distinct
 * years on lines. `said`: when it does not, it says what it lacks ("found 4 of 5", "no figure").
 */
export function shapeCheck(
  text: string,
  want: ShapeWant,
): { ok: boolean; said: boolean; found: number } {
  const body = text.split(/\n\*\*Sources\*\*/)[0];
  const lines = body
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => /^(\d+[.)]|[-*•])\s/.test(l));
  let found = 0;
  if (want.kind === 'timeline') {
    const years = new Set(lines.flatMap((l) => l.match(/\b(1[5-9]\d\d|20\d\d)\b/g) ?? []));
    found = years.size;
  } else {
    const withFigure = lines.filter((l) => /\d/.test(l.replace(/\[\d+\]/g, '')));
    found = (want.names ?? []).filter((r) => withFigure.some((l) => r.test(l))).length;
  }
  const ok = found >= want.n;
  const said =
    !ok && /found \d+ of \d+|no figure|only \d+ dated|could not|not found|missing/i.test(text);
  return { ok, said, found };
}

/** The share of [expect]'s groups [text] has. */
export const coverage = (text: string, expect: RegExp[]) =>
  expect.length ? expect.filter((r) => r.test(text)).length / expect.length : 1;
