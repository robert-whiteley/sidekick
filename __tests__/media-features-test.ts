import { featureState } from '@/engine/media-features-logic';

const base = { id: 'picture', label: 'making pictures', sizeMb: 693 };

describe('the state of a media feature', () => {
  test('ready drops the download details', () => {
    expect(featureState(base, { ready: true })).toEqual({
      id: 'picture',
      label: 'making pictures',
      state: 'ready',
    });
  });
  test('needs a download, with its size', () => {
    expect(featureState(base, { ready: false })).toMatchObject({
      state: 'needs-download',
      sizeMb: 693,
    });
  });
  test('downloading carries its progress', () => {
    expect(featureState(base, { ready: false, busy: true, fraction: 0.4 })).toMatchObject({
      state: 'downloading',
      fraction: 0.4,
    });
  });
  test('failed carries the reason, and a new download is downloading again', () => {
    expect(featureState(base, { ready: false, error: 'no network' })).toMatchObject({
      state: 'failed',
      reason: 'no network',
    });
    expect(featureState(base, { ready: false, error: 'x', busy: true }).state).toBe('downloading');
  });
  test('unavailable wins over everything', () => {
    expect(
      featureState(base, {
        ready: true,
        available: false,
        unavailableReason: 'Not on iPhone yet.',
      }),
    ).toMatchObject({ state: 'unavailable', reason: 'Not on iPhone yet.' });
  });
});
