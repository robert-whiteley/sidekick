import { moonOn, sunTimes } from '@/integrations/sky-logic';

const minutes = (d: Date) => d.getUTCHours() * 60 + d.getUTCMinutes();

describe('sun and moon', () => {
  it('sunrise and sunset in London at midsummer, within a few minutes', () => {
    const t = sunTimes(2026, 5, 21, 51.5, -0.12);
    if (t.kind !== 'times') throw new Error('expected times');
    expect(Math.abs(minutes(t.rise) - (3 * 60 + 43))).toBeLessThan(4);
    expect(Math.abs(minutes(t.set) - (20 * 60 + 21))).toBeLessThan(4);
  });

  it('sunrise and sunset in New York at midwinter', () => {
    const t = sunTimes(2026, 11, 21, 40.71, -74.01);
    if (t.kind !== 'times') throw new Error('expected times');
    expect(Math.abs(minutes(t.rise) - (12 * 60 + 16))).toBeLessThan(4);
    expect(Math.abs(minutes(t.set) - (21 * 60 + 32))).toBeLessThan(4);
  });

  it('says when the sun stays up or down all day', () => {
    expect(sunTimes(2026, 5, 21, 69.65, 18.96).kind).toBe('up');
    expect(sunTimes(2026, 11, 21, 69.65, 18.96).kind).toBe('down');
  });

  it('knows the moon phase near a known full and new moon', () => {
    expect(moonOn(new Date(Date.UTC(2026, 11, 24, 1, 0))).phase).toBe('full moon');
    expect(moonOn(new Date(Date.UTC(2026, 11, 9, 23, 0))).phase).toBe('new moon');
    expect(moonOn(new Date(Date.UTC(2026, 11, 24, 1, 0))).lit).toBeGreaterThan(96);
  });
});
