/**
 * Deep research bench: 15 research requests of four kinds (current events, comparisons, how-tos,
 * product research), made up for this bench. Each has groups of words a good report would hold
 * (any word of a group counts; the score is the share of groups found), and `fresh` marks the
 * ones about now: the newest date in their report should be within a year. The same requests are
 * answered by the single-pass research and by deep research (bench/llm/deep.ts).
 */
export type DeepCase = {
  id: string;
  kind: 'events' | 'compare' | 'howto' | 'product';
  q: string;
  expect: RegExp[];
  fresh?: boolean;
};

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
];

/** The share of [expect]'s groups [text] has. */
export const coverage = (text: string, expect: RegExp[]) =>
  expect.length ? expect.filter((r) => r.test(text)).length / expect.length : 1;
