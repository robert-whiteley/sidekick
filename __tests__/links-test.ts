import { linksLine, linksText, mapsSearchUrl, LINK_KINDS } from '@/engine/links-logic';
import { tripLeg, trainlineUrl } from '@/engine/trip-logic';
import { observed, linksSaid } from '@/engine/agent-logic';
import { validateCall, TOOLS, parseFillReply } from '@/engine/tools-logic';

const NOW = new Date(2026, 11, 10, 9, 0); // Thursday 10 December 2026

describe('the links tool: one link builder for errands', () => {
  it('every kind has a line of tappable https links', () => {
    for (const kind of LINK_KINDS) {
      const t = linksLine({ kind, query: 'pizza', near: 'Coventry', when: 'tomorrow' }, NOW)!;
      expect(t).toMatch(/^\*\*/);
      expect(t).toMatch(/\]\(https:\/\/[^ )]+\)/);
    }
    expect(TOOLS.find((t) => t.name === 'links')!.args.kind.values).toEqual([...LINK_KINDS]);
  });

  it('a restaurant: Maps search near the place and an OpenTable search for the day', () => {
    const t = linksText(
      { kind: 'restaurant', query: 'Thai', near: 'Leamington', when: '2026-12-12' },
      NOW,
    )!;
    expect(t).toContain(
      'https://www.google.com/maps/search/?api=1&query=Thai%20restaurant%20near%20Leamington',
    );
    expect(t).toContain(
      'opentable.com/s?covers=2&dateTime=2026-12-12T19%3A00&term=Thai%20Leamington',
    );
    expect(t).toMatch(/nothing is booked from here/);
  });

  it('no place means near the phone', () => {
    expect(mapsSearchUrl('plumber')).toBe(
      'https://www.google.com/maps/search/?api=1&query=plumber%20near%20me',
    );
    expect(linksLine({ kind: 'parking' }, NOW)).toContain('car%20park%20near%20me');
    expect(linksLine({ kind: 'charging', near: 'Rugby' }, NOW)).toContain(
      'EV%20charging%20station%20near%20Rugby',
    );
  });

  it('a hotel: Google Hotels and Booking.com with one night from the day', () => {
    const t = linksLine({ kind: 'hotel', near: 'Lisbon', when: 'tomorrow' }, NOW)!;
    expect(t).toContain(
      'booking.com/searchresults.html?ss=Lisbon&checkin=2026-12-11&checkout=2026-12-12',
    );
    expect(t).toContain('google.com/travel/search?q=hotels%20in%20Lisbon&checkin=2026-12-11');
    expect(linksLine({ kind: 'hotel' }, NOW)).toBeNull();
  });

  it('shopping, recipe, film, event, takeaway, service', () => {
    expect(linksLine({ kind: 'shopping', query: 'Sony WH-1000XM5' }, NOW)).toContain(
      'google.com/search?tbm=shop&q=Sony%20WH-1000XM5',
    );
    expect(linksLine({ kind: 'recipe', query: 'lamb tagine' }, NOW)).toContain(
      'bbcgoodfood.com/search?q=lamb%20tagine',
    );
    expect(linksLine({ kind: 'film', query: 'Dune' }, NOW)).toContain(
      'justwatch.com/search?q=Dune',
    );
    expect(linksLine({ kind: 'event', query: 'Coldplay', near: 'Birmingham' }, NOW)).toContain(
      'ticketmaster.com/search?q=Coldplay',
    );
    expect(linksLine({ kind: 'takeaway', query: 'curry', near: 'Coventry' }, NOW)).toContain(
      'ubereats.com/search?q=curry',
    );
    expect(linksLine({ kind: 'service', query: 'dentist', near: 'Rugby' }, NOW)).toContain(
      'dentist%20near%20Rugby',
    );
  });

  it('nothing to look for, or an unknown kind, is no line', () => {
    expect(linksLine({ kind: 'recipe' }, NOW)).toBeNull();
    expect(linksLine({ kind: 'spaceship', query: 'x' }, NOW)).toBeNull();
    expect(validateCall({ tool: 'links', args: { kind: 'film', query: 'Dune' } }).ok).toBe(true);
    expect(validateCall({ tool: 'links', args: { query: 'Dune' } }).ok).toBe(false);
  });

  it('trains and coaches: Trainline, Maps, Rome2Rio and a web search', () => {
    expect(trainlineUrl('London', 'Edinburgh')).toBe(
      'https://www.thetrainline.com/train-times/london-to-edinburgh',
    );
    const t = tripLeg({ to: 'Edinburgh', from: 'London', by: 'train', when: 'tomorrow' }, NOW)!;
    expect(t).toMatch(/^\*\*Trains from London to Edinburgh, tomorrow:\*\*/);
    expect(t).toContain('rome2rio.com/s/London/Edinburgh');
    expect(t).toContain('travelmode=transit');
    expect(tripLeg({ to: 'Bath', from: 'Bristol', by: 'coach' }, NOW)).toMatch(/^\*\*Coaches/);
    expect(tripLeg({ to: 'Edinburgh', by: 'train' }, NOW)).not.toMatch(/Trainline/);
  });

  it('a step that gave links is seen by the next step as its title, not its addresses', () => {
    const leg = tripLeg({ to: 'Nuremberg', from: 'Birmingham', by: 'flight' }, NOW)!;
    expect(linksSaid(leg)).toBe('Flights from Birmingham to Nuremberg, today: links ready');
    const seen = observed({
      step: { tool: 'trip', do: 'Flights today to Nuremberg' },
      text: leg,
      items: [],
    });
    expect(seen).toBe('"Flights from Birmingham to Nuremberg, today: links ready"');
    expect(linksSaid('Dave: 07700 900123')).toBe('Dave: 07700 900123');
  });

  it('the argument step may answer that the request only asks whether Sidekick can', () => {
    expect(parseFillReply('{"help":true}', 'alarm')).toEqual({ tool: 'help', args: {} });
    expect(parseFillReply('{"none":true}', 'alarm')).toEqual({ tool: 'none', args: {} });
    expect(parseFillReply('{"time":"07:00"}', 'alarm')).toEqual({
      tool: 'alarm',
      args: { time: '07:00' },
    });
  });
});
