/**
 * Result cards (engine/cards.ts, features/ask/ResultCard.tsx): a tool's structured answer drawn
 * as a card chosen by its type, with the words kept as the answer's text. One test group per
 * card type: its data from the tool, and what the card shows.
 */
import { fireEvent, render, screen } from '@testing-library/react-native';

import { CARD_TYPES, type ResultCard } from '@/engine/cards';
import type { ChatMessage } from '@/features/ask/chat-logic';
import { MessageBubble } from '@/features/ask/MessageBubble';
import { ResultCardView } from '@/features/ask/ResultCard';
import { LIGHT } from '@/features/ask/theme';
import {
  calculateCard,
  calculateTool,
  convertCard,
  convertTool,
  timeInCard,
} from '@/integrations/compute';
import { type CalEvent, describeEvents, eventsCard } from '@/integrations/calendar-logic';
import { currencyResult } from '@/web/currency';
import {
  describeForecast,
  describeParts,
  parseForecast,
  skyOf,
  weatherCard,
} from '@/web/weather-logic';
import { exchangeToMessages } from '@/features/ask/chat-logic';
import { parseMarkdown, plainText } from '@/ui/markdown-logic';

jest.mock('expo-symbols', () => ({ SymbolView: () => null }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/features/ask/share-chat', () => ({ shareAsPdf: jest.fn() }));
jest.mock('@/memory/gallery', () => ({ openOriginal: jest.fn() }));
jest.mock('@/features/ask/MediaMoment', () => ({ MediaMoment: () => null }));
jest.mock('@/features/ask/picture-report', () => ({ reportPicture: jest.fn() }));
jest.mock('@/features/ask/WebLookupUi', () => ({ WebSearchLink: () => null }));
jest.mock('@/engine/hands-free', () => ({ haptic: jest.fn() }));
jest.mock('@/engine/settings', () => ({ getSettings: () => ({ webLookup: true }) }));
jest.mock('../modules/sidekick-native', () => ({
  __esModule: true,
  default: { kvGet: () => null, kvSet: () => {} },
}));
const mockOpen = jest.fn();
jest.mock('@/integrations/open-item', () => ({
  goneSnapshot: () => 0,
  hrefOf: () => null,
  isGone: () => false,
  onGone: () => () => {},
  openItem: (o: string) => mockOpen(o),
}));

const NOW = new Date(2026, 11, 7, 10, 0);
const at = (day: number, h: number) => new Date(2026, 11, day, h).toISOString();
/** Four days of hourly readings: cool mornings, a wet afternoon today, dry after. */
const forecast = () =>
  parseForecast({
    properties: {
      timeseries: Array.from({ length: 96 }, (_, i) => {
        const day = 7 + Math.floor(i / 24);
        const h = i % 24;
        const wet = day === 7 && h >= 15 && h <= 17;
        return {
          time: at(day, h),
          data: {
            instant: {
              details: { air_temperature: 6 + (h > 6 && h < 18 ? 5 : 0) + day - 7, wind_speed: 3 },
            },
            next_1_hours: {
              summary: {
                symbol_code: wet
                  ? 'lightrain'
                  : h >= 20 || h < 6
                    ? 'clearsky_night'
                    : 'partlycloudy_day',
              },
              details: { precipitation_amount: wet ? 1.2 : 0 },
            },
          },
        };
      }),
    },
  })!;

describe('weather card', () => {
  const ask = { when: 'today' as const, rain: false, town: null };

  it('reads the sky from the symbol code', () => {
    expect(skyOf('clearsky_day')).toBe('clear');
    expect(skyOf('clearsky_night')).toBe('clearNight');
    expect(skyOf('partlycloudy_night')).toBe('partlyNight');
    expect(skyOf('cloudy')).toBe('cloud');
    expect(skyOf('lightrain')).toBe('drizzle');
    expect(skyOf('heavyrainshowers_day')).toBe('rain');
    expect(skyOf('lightrainandthunder')).toBe('storm');
    expect(skyOf('snow')).toBe('snow');
    expect(skyOf('sleet')).toBe('sleet');
    expect(skyOf('fog')).toBe('fog');
    expect(skyOf(undefined)).toBe('clear');
  });

  it('has the day’s figures, hours across it and days ahead', () => {
    const c = weatherCard(forecast(), ask, NOW, { place: 'Leeds', note: 'Light rain.' })!;
    expect(c).toMatchObject({
      type: 'weather',
      place: 'Leeds',
      when: 'Today',
      unit: 'C',
      note: 'Light rain.',
    });
    expect(c.temp).toBe(11);
    expect(c.lo).toBeLessThan(c.temp!);
    expect(c.hours.length).toBeGreaterThan(1);
    expect(c.hours.length).toBeLessThanOrEqual(6);
    expect(c.hours.some((h) => h.sky === 'drizzle' && h.rainMm)).toBe(true);
    expect(c.days).toHaveLength(4);
    expect(c.days[0]).toMatchObject({ day: 'Mon' });
    expect(c.days[1].hi).toBe(c.days[0].hi + 1);
  });

  it('uses the temperature now for now, and Fahrenheit where asked', () => {
    const c = weatherCard(forecast(), { ...ask, when: 'now' }, NOW, { fahrenheit: true })!;
    expect(c.unit).toBe('F');
    expect(c.when).toBe('Now');
    expect(c.lo).toBeUndefined();
    expect(c.temp).toBe(Math.round((11 * 9) / 5 + 32));
  });

  it('has no card when there is no forecast for the span', () => {
    expect(weatherCard(forecast(), { ...ask, when: 5 }, new Date(2026, 11, 20), {})).toBeNull();
  });

  it('keeps the words as the answer and the rain line as the card’s note', () => {
    const p = describeParts(forecast(), ask, NOW, { place: 'Leeds' });
    expect(p.text).toBe(describeForecast(forecast(), ask, NOW, { place: 'Leeds' }));
    expect(p.note).toMatch(/^Rain from about 15:00/);
    expect(p.text).toContain(p.note);
  });

  it('draws the temperature, sky, note, hours and days', async () => {
    const c = weatherCard(forecast(), ask, NOW, { place: 'Leeds', note: 'Light rain.' })!;
    await render(<ResultCardView card={c} theme={LIGHT} />);
    expect(screen.getByText('11°C')).toBeTruthy();
    expect(screen.getByText('Leeds · Today')).toBeTruthy();
    expect(screen.getByText('Light rain.')).toBeTruthy();
    expect(screen.getByText('Mon')).toBeTruthy();
    expect(screen.getAllByText(/^\d\d:00$/).length).toBe(c.hours.length);
  });
});

describe('maths card', () => {
  it('is the sum and its answer, the same working as the words', () => {
    expect(calculateCard('17*23')).toEqual({ type: 'math', expression: '17 × 23', result: '391' });
    expect(calculateTool('17*23')).toBe('17 × 23 is 391.');
    expect(calculateCard('1,200 / 8')?.result).toBe('150');
    expect(calculateCard('hello')).toBeNull();
  });
  it('draws the sum and the answer', async () => {
    await render(<ResultCardView card={calculateCard('17*23')!} theme={LIGHT} />);
    expect(screen.getByText('17 × 23')).toBeTruthy();
    expect(screen.getByText('= 391')).toBeTruthy();
  });
});

describe('conversion card', () => {
  it('has both sides of a unit conversion', () => {
    expect(convertCard(5, 'kilometres', 'miles')).toEqual({
      type: 'convert',
      from: { value: '5', unit: 'kilometres' },
      to: { value: '3.10686', unit: 'miles' },
    });
    expect(convertTool(5, 'kilometres', 'miles')).toBe('5 kilometres is 3.10686 miles.');
    expect(convertCard(20, 'celsius', 'fahrenheit')).toMatchObject({
      from: { value: '20', unit: '°C' },
      to: { value: '68', unit: '°F' },
    });
  });
  it('has no card for units that don’t convert', () => {
    expect(convertCard(5, 'kilometres', 'litres')).toBeNull();
  });
  it('has the money and the rate’s day', async () => {
    const rates = {
      date: '2026-12-04',
      perEuro: { EUR: 1, USD: 1.25 },
      fetchedAt: Date.now(),
    };
    const kv = jest.requireMock('../modules/sidekick-native').default;
    kv.kvGet = () => JSON.stringify(rates);
    const r = await currencyResult(100, 'USD', 'EUR');
    expect(r.card).toMatchObject({
      type: 'convert',
      from: { value: '100', unit: 'US dollars' },
      to: { value: '80', unit: 'euros' },
      note: 'European Central Bank rate of 4 December 2026',
    });
    await render(<ResultCardView card={r.card!} theme={LIGHT} />);
    expect(screen.getByText('80')).toBeTruthy();
    expect(screen.getByText('euros')).toBeTruthy();
    expect(screen.getByText('European Central Bank rate of 4 December 2026')).toBeTruthy();
  });
  it('draws both sides', async () => {
    await render(<ResultCardView card={convertCard(5, 'kilometres', 'miles')!} theme={LIGHT} />);
    expect(screen.getByText('3.10686')).toBeTruthy();
    expect(screen.getByText('miles')).toBeTruthy();
    expect(screen.getByText('5')).toBeTruthy();
  });
});

describe('time card', () => {
  const now = new Date('2026-12-07T10:00:00Z');
  it('has the time, place and difference', () => {
    const c = timeInCard('tokyo', now)!;
    expect(c).toMatchObject({ type: 'time', place: 'Tokyo', time: '19:00' });
    expect(c.note).toMatch(/ahead of you|behind you|same as here/);
    expect(timeInCard('atlantis', now)).toBeNull();
  });
  it('draws them', async () => {
    await render(<ResultCardView card={timeInCard('tokyo', now)!} theme={LIGHT} />);
    expect(screen.getByText('19:00')).toBeTruthy();
    expect(screen.getByText(/Tokyo/)).toBeTruthy();
  });
});

describe('calendar card', () => {
  const ev = (
    id: string,
    title: string,
    day: number,
    h: number,
    extra: Partial<CalEvent> = {},
  ): CalEvent => ({
    id,
    title,
    start: new Date(2026, 11, day, h).getTime(),
    end: new Date(2026, 11, day, h + 1).getTime(),
    allDay: false,
    location: '',
    calendar: 'Personal',
    repeats: false,
    ...extra,
  });
  const today = {
    from: new Date(2026, 11, 7).getTime(),
    to: new Date(2026, 11, 8).getTime(),
    label: 'today',
  };
  const events = [ev('b', 'Dentist', 7, 15, { location: 'High St' }), ev('a', 'Stand-up', 7, 9)];

  it('lists the events in time order with their place and where to open them', () => {
    const c = eventsCard(events, today, '', (e) => `event:${e.id}`)!;
    expect(c.heading).toBe('2 events in your calendar today');
    expect(c.rows.map((r) => r.title)).toEqual(['Stand-up', 'Dentist']);
    expect(c.rows[1]).toMatchObject({ place: 'High St', open: 'event:b' });
    expect(c.rows[0].day).toBeUndefined();
    expect(describeEvents(events, today)).toContain('2 events in your calendar today');
  });
  it('names the day when the list spans days; says how many more', () => {
    const week = { ...today, to: today.from + 7 * 86_400_000, label: 'this week' };
    const c = eventsCard([ev('a', 'A', 8, 9)], week)!;
    expect(c.rows[0].day).toBeTruthy();
    const many = Array.from({ length: 15 }, (_, i) => ev(`e${i}`, `E${i}`, 7, 8 + (i % 10)));
    expect(eventsCard(many, today)?.more).toBe(3);
  });
  it('has no card for an empty calendar (the words say so)', () => {
    expect(eventsCard([], today)).toBeNull();
  });
  it('draws the rows; a row opens its event', async () => {
    const c = eventsCard(events, today, '', (e) => `event:${e.id}`)!;
    const onOpen = jest.fn();
    await render(<ResultCardView card={c} theme={LIGHT} onOpen={onOpen} />);
    expect(screen.getByText('2 events in your calendar today')).toBeTruthy();
    expect(screen.getByText('High St')).toBeTruthy();
    await fireEvent.press(screen.getByText('Dentist'));
    expect(onOpen).toHaveBeenCalledWith('event:b');
  });
});

describe('in the chat', () => {
  const card = calculateCard('17*23')!;
  const m: ChatMessage = { id: 'a', role: 'assistant', text: '17 × 23 is 391.', at: 1, card };

  it('draws the card in place of the words; the bubble is still named by its words', async () => {
    await render(<MessageBubble m={m} theme={LIGHT} />);
    expect(screen.getByText('= 391')).toBeTruthy();
    expect(screen.queryByText('17 × 23 is 391.')).toBeNull();
    expect(screen.getByLabelText('17 × 23 is 391.')).toBeTruthy();
  });
  it('draws the words when there is no card', async () => {
    await render(<MessageBubble m={{ ...m, card: undefined }} theme={LIGHT} />);
    expect(screen.getByText('17 × 23 is 391.')).toBeTruthy();
  });
  it('an event with a row in the card gets no second button', async () => {
    const e: ResultCard = {
      type: 'events',
      heading: '1 event',
      rows: [{ time: '9:00', title: 'Stand-up', open: 'event:a' }],
    };
    await render(
      <MessageBubble
        m={{ ...m, card: e, links: [{ label: 'Open Stand-up', open: 'event:a' }] }}
        theme={LIGHT}
      />,
    );
    expect(screen.queryByText('Open Stand-up')).toBeNull();
  });
  it('an event row opens through the app’s own opener', async () => {
    const e: ResultCard = {
      type: 'events',
      heading: '1 event',
      rows: [{ time: '9:00', title: 'Stand-up', open: 'event:a' }],
    };
    await render(<MessageBubble m={{ ...m, card: e }} theme={LIGHT} />);
    await fireEvent.press(screen.getByText('Stand-up'));
    expect(mockOpen).toHaveBeenCalledWith('event:a');
  });
});

describe('every card type has a drawing', () => {
  const samples = (): Record<ResultCard['type'], ResultCard> => ({
    weather: weatherCard(forecast(), { when: 'today', rain: false, town: null }, NOW, {})!,
    math: calculateCard('2+2')!,
    convert: convertCard(1, 'kilometres', 'miles')!,
    time: timeInCard('tokyo', NOW)!,
    events: { type: 'events', heading: 'h', rows: [{ time: '1', title: 't' }] },
  });
  it('has a sample for each type of the catalogue', () => {
    expect(Object.keys(samples()).sort()).toEqual([...CARD_TYPES].sort());
  });
  it.each(CARD_TYPES)('%s is drawn', async (type) => {
    const { toJSON } = await render(<ResultCardView card={samples()[type]} theme={LIGHT} />);
    expect(toJSON()).not.toBeNull();
  });
});

describe('markdown for model text', () => {
  it('checklists get boxes, quotes a bar; tables, lists, headings and code stay', () => {
    const b = parseMarkdown(
      '## Plan\n- [ ] buy milk\n- [x] pay rent\n> note this\n\n| a | b |\n|---|---|\n| 1 | 2 |',
    );
    expect(b[0]).toMatchObject({ kind: 'heading' });
    expect(b[1]).toMatchObject({ kind: 'item', marker: '☐', spans: [{ text: 'buy milk' }] });
    expect(b[2]).toMatchObject({ kind: 'item', marker: '☑' });
    expect(b[3]).toMatchObject({ kind: 'quote', spans: [{ text: 'note this' }] });
    expect(b[4]).toMatchObject({ kind: 'table' });
    expect(plainText('> note this')).toBe('note this');
  });
});

describe('a saved card comes back when the chat reloads', () => {
  const card = calculateCard('17*23')!;
  const row = { id: 7, at: 1, kind: 'answer', text: 'Q: 17 times 23\nA: 17 × 23 is 391.' };
  it('draws the saved card with its words', () => {
    const [, a] = exchangeToMessages({ ...row, card: JSON.stringify(card) });
    expect(a).toMatchObject({ text: '17 × 23 is 391.', card, momentId: 7 });
  });
  it('shows just the words when there is no card, or it is not one this build draws', () => {
    for (const bad of [null, undefined, '', '{', '{"type":"hologram"}', 'null'])
      expect(exchangeToMessages({ ...row, card: bad })[1].card).toBeUndefined();
  });
});
