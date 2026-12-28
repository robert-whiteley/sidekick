// The words of a search are read by the model before they leave (query-check-test.ts): not here.
import { readFileSync } from 'fs';
import { join } from 'path';

import { setPrefsStore, setSwitch } from '@/integrations/prefs';
import {
  appleDirections,
  callUrl,
  dialDigits,
  iosSearch,
  matchIosApp,
  QUERY_SCHEMES,
  rideUrl,
} from '@/integrations/ios-links-logic';
import { iosCall, iosExtra, iosNavigate, iosOpenApp, type Opener } from '@/integrations/ios-links';
import { MEDIA_APP_LIST } from '@/integrations/media-apps-logic';

jest.mock('@/engine/query-check', () => ({
  mayAsk: async () => true,
  mayOffer: async () => true,
  mayFind: async () => true,
  stoppedReply: () => '',
}));

declare const __dirname: string;

const opener = (installed: string[] = [], opens = true) => {
  const opened: string[] = [];
  const o: Opener = {
    open: async (u) => {
      opened.push(u);
      return opens;
    },
    canOpen: async (u) => installed.some((s) => u.startsWith(`${s}:`)),
  };
  return { o, opened };
};
const online = async () => true;
const offline = async () => false;

describe('iPhone links', () => {
  it('builds Apple Maps directions with the travel mode', () => {
    expect(appleDirections('Café Rouge, 5 High St', 'walking')).toBe(
      'https://maps.apple.com/?daddr=Caf%C3%A9%20Rouge%2C%205%20High%20St&dirflg=w',
    );
    expect(appleDirections('x', 'transit')).toContain('dirflg=r');
    expect(appleDirections('x', 'driving')).toContain('dirflg=d');
  });

  it('keeps only dialable characters in a call link', () => {
    expect(dialDigits('+44 (7700) 900-123')).toBe('+447700900123');
    expect(callUrl('+44 7700 900123', 'phone')).toBe('tel:+447700900123');
    expect(callUrl('0207 123 456', 'facetime')).toBe('facetime:0207123456');
    expect(callUrl('0207 123 456', 'facetime-audio')).toBe('facetime-audio:0207123456');
    expect(callUrl('abc', 'phone')).toBeNull();
    // Nothing else can ride along in the number.
    expect(callUrl('123;rm', 'phone')).toBe('tel:123');
  });

  it('searches in maps, Waze, YouTube, Spotify, and has nothing for the Play Store', () => {
    expect(iosSearch('maps', 'coffee near me')?.url).toBe(
      'https://maps.apple.com/?q=coffee%20near%20me',
    );
    expect(iosSearch('waze', 'work')?.url).toBe('https://waze.com/ul?q=work&navigate=yes');
    expect(iosSearch('spotify', 'jazz')?.url).toBe('spotify:search:jazz');
    expect(iosSearch('amazon', 'shoes', 'en-GB')?.url).toBe('https://www.amazon.co.uk/s?k=shoes');
    expect(iosSearch('playstore', 'x')).toBeNull();
  });

  it('puts the destination in the Uber link only', () => {
    expect(rideUrl('uber', 'Heathrow')).toContain('dropoff[formatted_address]=Heathrow');
    expect(rideUrl('lyft', 'Heathrow')).toBe('lyft://ridetype?id=lyft');
  });

  it('finds apps by name and says nothing for an unknown one', () => {
    expect(matchIosApp('apple maps')?.url).toBe('maps://');
    expect(matchIosApp('Google Maps')?.url).toBe('comgooglemaps://');
    expect(matchIosApp('whatsapp')?.url).toBe('whatsapp://');
    expect(matchIosApp('twitter')?.name).toBe('X');
    expect(matchIosApp('My Bank')).toBeNull();
  });

  it('declares every scheme it asks canOpenURL about, at most 50', () => {
    const app = JSON.parse(readFileSync(join(__dirname, '..', 'app.json'), 'utf8'));
    const declared: string[] = app.expo.ios.infoPlist.LSApplicationQueriesSchemes;
    expect([...declared].sort()).toEqual([...QUERY_SCHEMES].sort());
    expect(declared.length).toBeLessThanOrEqual(50);
  });

  it('declares the scheme of every music and video app it looks for', () => {
    for (const a of MEDIA_APP_LIST) {
      if (a.scheme && a.scheme !== 'built-in') expect(QUERY_SCHEMES).toContain(a.scheme);
    }
  });
});

describe('iPhone hand-offs', () => {
  beforeEach(() => {
    const m = new Map<string, string>();
    setPrefsStore({ get: (k) => m.get(k) ?? null, set: (k, v) => void m.set(k, v) });
  });

  it('opens Maps directions and says to tap Start', async () => {
    const { o, opened } = opener();
    const r = await iosNavigate('the station', 'cycling', o);
    expect(opened).toEqual(['https://maps.apple.com/?daddr=the%20station&dirflg=b']);
    expect(r).toMatchObject({ kind: 'reply', done: true });
  });

  it('does not claim success when the link does not open', async () => {
    const { o } = opener([], false);
    expect(await iosNavigate('x', 'driving', o)).toMatchObject({ done: false });
    expect(await iosOpenApp('Spotify', o)).toMatchObject({ done: false });
  });

  it('opens a named app, and does not guess an unknown one', async () => {
    const { o, opened } = opener();
    expect(await iosOpenApp('Spotify', o)).toMatchObject({ done: true });
    expect(opened).toEqual(['spotify://']);
    const none = opener();
    const r = await iosOpenApp('Zork', none.o);
    expect(none.opened).toEqual([]);
    expect(r).toMatchObject({ kind: 'reply' });
  });

  it('respects the switches', async () => {
    setSwitch('maps', 'navigate', false);
    const { o, opened } = opener();
    expect(await iosNavigate('x', 'driving', o)).toMatchObject({ done: false });
    expect(opened).toEqual([]);
    setSwitch('maps', 'navigate', true);
  });

  it('picks an installed ride app, and never opens a missing one', async () => {
    const a = opener(['uber']);
    const r = await iosExtra(
      { type: 'ride', app: null, destination: 'Gatwick' },
      'en-GB',
      online,
      a.o,
    );
    expect(a.opened[0]).toContain('m.uber.com/ul');
    expect(r).toMatchObject({ done: true });
    const b = opener([]);
    expect(
      await iosExtra({ type: 'ride', app: 'uber', destination: null }, 'en-GB', online, b.o),
    ).toMatchObject({ text: 'Uber isn’t installed.' });
    expect(b.opened).toEqual([]);
    expect(
      await iosExtra({ type: 'ride', app: 'bolt', destination: null }, 'en-GB', online, b.o),
    ).toMatchObject({ kind: 'reply' });
    expect(b.opened).toEqual([]);
  });

  it('does not open a browser search while offline', async () => {
    const a = opener();
    const r = await iosExtra({ type: 'search', app: 'web', query: 'rain' }, 'en-GB', offline, a.o);
    expect(a.opened).toEqual([]);
    expect(r).toMatchObject({ browserQuery: 'rain' });
    const b = opener();
    await iosExtra({ type: 'search', app: 'maps', query: 'pharmacy' }, 'en-GB', offline, b.o);
    expect(b.opened).toEqual(['https://maps.apple.com/?q=pharmacy']);
  });

  it('starts a call only for a dialable number', async () => {
    const a = opener();
    expect(await iosCall('+44 20 7946 0000', 'facetime', a.o)).toBe(true);
    expect(a.opened).toEqual(['facetime:+442079460000']);
    expect(await iosCall('none', 'phone', a.o)).toBe(false);
  });
});
