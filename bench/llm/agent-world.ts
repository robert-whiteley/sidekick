/**
 * The made-up phone the compound-task bench (agent.ts) runs on: photos with what they show,
 * notes, contacts, the weather, and a simulation of each tool the cases use. A tool's result is
 * what the app's tool would give for the same arguments (text, and the photos or files it
 * found); an action is recorded as an effect (what it would draft or set) with the names of the
 * photos and files that went with it. The model is real; only the phone's data is made up.
 */
import type { Item } from '@/engine/agent-logic';
import { tripText } from '@/engine/trip-logic';
import { linksText } from '@/engine/links-logic';

export const NOW = new Date(2026, 10, 28, 10, 0); // Saturday 28 November 2026, 10:00
const DAY = 86_400_000;

export type World = {
  photos: { name: string; daysAgo: number; desc: string }[];
  files: { name: string; daysAgo: number; desc: string }[];
  notes: string[];
  weather: string;
  clipboard: string;
  texts: string;
  calendar: string;
};

export const WORLD: World = {
  photos: [
    {
      name: 'valve_a.jpg',
      daysAgo: 1,
      desc: 'a red pipe valve in a boiler room, a tag on it reads SN 48213',
    },
    {
      name: 'valve_b.jpg',
      daysAgo: 2,
      desc: 'a red pipe valve with a metal plate that reads serial RV-7731',
    },
    { name: 'valve_c.jpg', daysAgo: 3, desc: 'a blue pipe valve, its plate reads serial BV-1100' },
    {
      name: 'valve_d.jpg',
      daysAgo: 2,
      desc: 'a red pipe valve under a sink, label reads SN 90417',
    },
    { name: 'lunch.jpg', daysAgo: 1, desc: 'a burger and chips on a plate in a cafe' },
    { name: 'salad.jpg', daysAgo: 1, desc: 'a bowl of salad on a table' },
    { name: 'dog.jpg', daysAgo: 1, desc: 'a brown dog on a sofa' },
    {
      name: 'parking.jpg',
      daysAgo: 5,
      desc: 'a car parking space, bay B14, level 3 of a car park',
    },
    { name: 'fence.jpg', daysAgo: 6, desc: 'a broken garden fence, two panels have fallen over' },
    {
      name: 'whiteboard.jpg',
      daysAgo: 4,
      desc: 'a whiteboard that reads: Deadline Friday, send the report to Priya',
    },
    { name: 'hike_a.jpg', daysAgo: 2, desc: 'a hill with a path and walkers' },
    { name: 'hike_b.jpg', daysAgo: 2, desc: 'a view of a valley from a hill' },
  ],
  files: [
    {
      name: 'invoice_acme.pdf',
      daysAgo: 4,
      desc: 'Invoice from Acme Ltd, net 480.00, due 15 December',
    },
    { name: 'notes_march.txt', daysAgo: 60, desc: 'old meeting notes' },
  ],
  notes: [
    'Boiler service booked for Tuesday, engineer is Ken.',
    'Passport renewal: photo and form, send by 20 December.',
    'Gift ideas for Lena: scarf, book about birds.',
  ],
  weather: 'Tomorrow: rain, 11 C, wind 20 km/h. Today: cloudy, 14 C.',
  clipboard: 'Meeting moved to Thursday at 3pm in room 4',
  texts: 'Ann: Are you coming tonight?',
  calendar: 'Tomorrow: dentist 9:00, lunch with Ola 12:30.',
};

export type Effect = {
  tool: string;
  args: Record<string, unknown>;
  /** Names of the photos and files that go with it. */
  attach: string[];
};

export type Sim = {
  world: World;
  /** The photo sent with the request. */
  sent?: Item;
  lastFound: Item[];
  lastShot?: Item;
  effects: Effect[];
  /** The last text a tool said. */
  last: string;
};

const STOP = new Set([
  'photo',
  'photos',
  'picture',
  'pictures',
  'image',
  'images',
  'the',
  'all',
  'from',
  'last',
  'days',
  'day',
  'of',
  'and',
  'my',
  'with',
  'that',
  'this',
  'for',
  'latest',
  'newest',
  'a',
  'an',
  'in',
  'on',
  'file',
  'files',
  'invoice',
  'document',
]);

const words = (s: string) =>
  (s.toLowerCase().match(/[a-z]{3,}/g) ?? []).filter((w) => !STOP.has(w));

const when = (v: unknown): number | null => {
  if (typeof v !== 'string' || !v) return null;
  const t = new Date(v.replace(' ', 'T')).getTime();
  return Number.isNaN(t) ? null : t;
};

export const photoItem = (p: { name: string; desc: string }): Item => ({
  kind: 'photo',
  name: p.name,
  text: p.desc,
  path: `/photos/${p.name}`,
  mime: 'image/jpeg',
});

const str = (v: unknown) => (typeof v === 'string' ? v : '');

/** What a tool does, for the arguments the model filled. */
export function simTool(
  tool: string,
  args: Record<string, unknown>,
  sim: Sim,
  gathered: Item[] = [],
): { text: string; items: Item[] } {
  const { world } = sim;
  const act = (attach: string[] = [], text = 'Draft ready.') => {
    sim.effects.push({ tool, args, attach });
    return { text, items: [] as Item[] };
  };
  switch (tool) {
    case 'find_on_phone':
    case 'memory_search': {
      const from = when(args.from);
      const to = when(args.to);
      const kind = str(args.type);
      const q = words(`${str(args.what)} ${str(args.query)}`);
      const pool =
        tool === 'memory_search' && !str(args.query) && !str(args.what)
          ? []
          : [
              ...(kind === 'file' ? [] : world.photos),
              ...(kind === 'photo' ? [] : world.files),
            ].map((p) => ({ ...p, file: 'file' in p || /\.(pdf|txt)$/.test(p.name) }));
      let hits = pool.filter((p) => {
        const at = NOW.getTime() - p.daysAgo * DAY;
        if (from !== null && at < from - 3_600_000) return false;
        if (to !== null && at > to + DAY) return false;
        return !q.length || q.some((w) => `${p.name} ${p.desc}`.toLowerCase().includes(w));
      });
      hits = hits.sort((a, b) => a.daysAgo - b.daysAgo);
      if (args.newest === true) hits = hits.slice(0, 1);
      const items = hits
        .slice(0, 6)
        .map((p) => ({ ...photoItem(p), kind: p.file ? ('file' as const) : ('photo' as const) }));
      sim.lastFound = items;
      return {
        text: items.length
          ? `Found ${items.length}: ${items.map((i) => i.name).join(', ')}.`
          : "I couldn't find that.",
        items,
      };
    }
    case 'last_photo':
      return { text: sim.lastShot?.text ?? '', items: sim.lastShot ? [sim.lastShot] : [] };
    case 'weather':
      return { text: world.weather, items: [] };
    case 'contact_number':
      return { text: 'Dave Morris (manager): 07700 900123, dave.morris@acme.example', items: [] };
    case 'calendar':
      return { text: world.calendar, items: [] };
    case 'texts':
    case 'read_messages':
      return { text: world.texts, items: [] };
    case 'clipboard':
      return { text: world.clipboard, items: [] };
    case 'time_in':
      return { text: '19:00 in Tokyo.', items: [] };
    case 'location':
      return { text: "You're in Coventry, West Midlands, England.", items: [] };
    case 'trip': {
      // The app's own link builder: a leg's links, and the effect it records.
      sim.effects.push({ tool, args, attach: [] });
      const t = tripText(
        { to: str(args.to), from: str(args.from), by: str(args.by), when: str(args.when) },
        NOW,
      );
      return { text: t ?? 'Where do you want to go?', items: [] };
    }
    case 'links': {
      sim.effects.push({ tool, args, attach: [] });
      const t = linksText(
        {
          kind: str(args.kind),
          query: str(args.query),
          near: str(args.near),
          when: str(args.when),
        },
        NOW,
      );
      return { text: t ?? 'What do you want to find?', items: [] };
    }
    case 'date':
      return { text: '27 days until 25 December.', items: [] };
    case 'convert':
      return { text: '50 US dollars is about 47.30 euros.', items: [] };
    case 'calculate': {
      const e = str(args.expression).replace(/(\d+(?:\.\d+)?)%\s*\*?/g, '($1/100)*');
      try {
        if (!/^[\d+\-*/().\s]+$/.test(e)) throw new Error('x');
        const v = Function(`return (${e.replace(/\*$/, '')})`)() as number;
        return { text: String(Math.round(v * 100) / 100), items: [] };
      } catch {
        return { text: "I couldn't work that out.", items: [] };
      }
    }
    case 'note': {
      if (str(args.do) === 'find')
        return { text: world.notes.map((n, i) => `Note ${i + 1}: ${n}`).join('\n'), items: [] };
      return act();
    }
    case 'translate': {
      const text = str(args.text) || sim.sent?.text || '';
      sim.effects.push({ tool, args: { ...args, text }, attach: [] });
      return { text: `[${str(args.to)}] ${text}`, items: [] };
    }
    case 'camera': {
      const shot = photoItem({ name: 'shot_now.jpg', desc: 'a photo just taken' });
      sim.lastShot = shot;
      return act([], 'Photo taken.');
    }
    case 'message':
    case 'email':
    case 'reply_message': {
      const a = str(args.attach);
      const items =
        a === 'gathered'
          ? gathered
          : a === 'found'
            ? sim.lastFound.slice(0, 1)
            : a === 'this'
              ? sim.sent
                ? [sim.sent]
                : []
              : a === 'last'
                ? sim.lastShot
                  ? [sim.lastShot]
                  : []
                : [];
      return act(items.map((i) => i.name ?? ''));
    }
    case 'reminder':
    case 'event':
    case 'alarm':
    case 'timer':
    case 'add_contact':
    case 'save_as':
    case 'call':
    case 'navigate':
    case 'todo_list':
    case 'file_action':
    case 'phone_setting':
      return act();
    default:
      return { text: '(done)', items: [] };
  }
}

export const names = (e: Effect) => e.attach;
export const text = (e: Effect) => JSON.stringify(e.args);
