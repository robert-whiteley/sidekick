import { asksPhotoPlace, withLensOffer } from '@/engine/photo-where-logic';

describe('photo where', () => {
  it('asks for the place of a photo', () => {
    for (const q of [
      'Where was this photo taken?',
      'Where is this?',
      'where was that picture shot',
      'What city is this?',
    ])
      expect(asksPhotoPlace(q)).toBe(true);
    for (const q of ['Which bus goes to the harbour?', 'Where is the nearest pharmacy?'])
      expect(asksPhotoPlace(q)).toBe(false);
  });
  it('adds the Lens offer once', () => {
    const a = withLensOffer('Where was this photo taken?', 'A sign says Route 42 to Harbour Road.');
    expect(a).toMatch(/Route 42/);
    expect(a).toMatch(/Lens/);
    expect(withLensOffer('Where was this photo taken?', a)).toBe(a);
    expect(withLensOffer('What does the sign say?', 'Route 42.')).toBe('Route 42.');
  });
});
