import {
  tripDay,
  tripLeg,
  tripText,
  flightsUrl,
  mapsUrl,
  skyscannerUrl,
  rome2rioUrl,
} from '@/engine/trip-logic';
import { validateCall } from '@/engine/tools-logic';

const NOW = new Date(2026, 11, 10, 9, 0); // Thursday 10 December 2026

describe('the trip tool: links for one leg', () => {
  it('a full written date is read as its day', () => {
    expect(tripDay('Sat Nov 28 2026 10:00', NOW).iso).toBe('2026-11-28');
    expect(tripDay('next Friday', NOW).iso).toBeNull();
  });

  it('reads today, tomorrow and a written date; other wording is kept as said', () => {
    expect(tripDay('', NOW)).toEqual({ iso: '2026-12-10', label: 'today' });
    expect(tripDay('right now', NOW)).toEqual({ iso: '2026-12-10', label: 'today' });
    expect(tripDay('Tomorrow', NOW)).toEqual({ iso: '2026-12-11', label: 'tomorrow' });
    expect(tripDay('2026-12-20', NOW)).toEqual({ iso: '2026-12-20', label: '2026-12-20' });
    expect(tripDay('next Friday', NOW)).toEqual({ iso: null, label: 'next Friday' });
    // Month end rolls over.
    expect(tripDay('tomorrow', new Date(2026, 11, 31)).iso).toBe('2027-01-01');
  });

  it('a flight leg links Google Flights with the start, the end and the day', () => {
    const t = tripText(
      { to: 'Nuremberg', from: 'Birmingham', by: 'flight', when: 'tomorrow' },
      NOW,
    )!;
    expect(t).toMatch(/^\*\*Flights from Birmingham to Nuremberg, tomorrow:\*\*/);
    expect(t).toContain(
      '(https://www.google.com/travel/flights?q=Flights%20from%20Birmingham%20to%20Nuremberg%20on%202026-12-11%20one%20way)',
    );
    expect(t).toContain('https://www.rome2rio.com/s/Birmingham/Nuremberg');
    expect(t).toMatch(/nothing is booked from here/);
    expect(t).not.toMatch(/skyscanner/i);
  });

  it('quickest: the way to an airport, the flight for the day, and the way on from the far airport', () => {
    const t = tripText(
      { to: 'Nuremberg Christmas market', from: 'Rugby', by: 'quickest', when: 'tomorrow' },
      NOW,
    )!;
    expect(t.match(/google\.com\/travel\/flights/g)).toHaveLength(1);
    expect(t).toContain('2026-12-11');
    expect(t).toMatch(/airport/i);
    expect(t).toContain('Nuremberg%20Christmas%20market');
    expect(t.split('\n').filter((l) => l.startsWith('**')).length).toBeGreaterThanOrEqual(3);
  });

  it('Skyscanner only with airport codes; no start means near the phone', () => {
    expect(skyscannerUrl('BHX', 'NUE', '2026-12-11')).toBe(
      'https://www.skyscanner.net/transport/flights/bhx/nue/261211/?adultsv2=1',
    );
    expect(skyscannerUrl('Birmingham', 'NUE', null)).toBeNull();
    expect(flightsUrl('', 'NUE', { iso: '2026-12-10', label: 'today' })).toBe(
      'https://www.google.com/travel/flights?q=Flights%20to%20NUE%20on%202026-12-10%20one%20way',
    );
    expect(tripLeg({ to: 'NUE', from: 'BHX', by: 'flight' }, NOW)).toMatch(/Skyscanner/);
    // Rome2Rio needs both ends: with no start there is no Rome2Rio link at all.
    expect(tripLeg({ to: 'NUE', by: 'flight' }, NOW)).not.toMatch(/Rome2Rio/);
    expect(rome2rioUrl('Coventry', 'Paris')).toBe('https://www.rome2rio.com/s/Coventry/Paris');
  });

  it('a road or transit leg links Google Maps in that mode; no start means here', () => {
    expect(mapsUrl('', 'Birmingham Airport', 'drive')).toBe(
      'https://www.google.com/maps/dir/?api=1&destination=Birmingham%20Airport&travelmode=driving',
    );
    const t = tripText(
      { to: 'Nuremberg Christmas market', from: 'Nuremberg Airport', by: 'transit' },
      NOW,
    )!;
    expect(t).toMatch(
      /^\*\*Public transport from Nuremberg Airport to Nuremberg Christmas market:\*\*/,
    );
    expect(t).toContain(
      'origin=Nuremberg%20Airport&destination=Nuremberg%20Christmas%20market&travelmode=transit',
    );
    expect(t).not.toMatch(/booked/);
    expect(tripLeg({ to: 'the shop', by: 'walk' }, NOW)).toContain('travelmode=walking');
    expect(tripLeg({ to: 'the shop', by: 'cycle' }, NOW)).toContain('travelmode=bicycling');
  });

  it('any gives transit, driving and every way; nowhere to go gives nothing', () => {
    const t = tripText({ to: 'Nuremberg', by: 'any' }, NOW)!;
    expect(t).toMatch(/Public transport.*Driving/s);
    expect(t).not.toMatch(/Rome2Rio/);
    expect(tripText({ to: 'Nuremberg', from: 'Coventry', by: 'any' }, NOW)).toMatch(
      /Public transport.*Driving.*Rome2Rio/s,
    );
    expect(tripText({ to: '  ' }, NOW)).toBeNull();
  });

  it('is a catalog tool: to is required, by is one of the modes', () => {
    expect(validateCall({ tool: 'trip', args: { to: 'Nuremberg', by: 'flight' } }).ok).toBe(true);
    expect(validateCall({ tool: 'trip', args: { by: 'flight' } }).ok).toBe(false);
  });
});
