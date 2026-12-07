import { Linking, Platform } from 'react-native';

import {
  cleanQuery,
  findMediaApp,
  focusFor,
  MEDIA_APP_LIST,
  playReply,
  searchUrl,
  seekSeconds,
} from '@/integrations/media-apps-logic';
import {
  iphoneMedia,
  iphoneNowPlaying,
  playMedia,
  setMusicNative,
} from '@/integrations/media-apps';
import { setIntegrationsNative } from '@/integrations/native';

const setOs = (os: 'ios' | 'android') => {
  (Platform as { OS: string }).OS = os;
};
const realOs = Platform.OS;
afterEach(() => {
  setOs(realOs as 'ios');
  setIntegrationsNative(null);
  setMusicNative(undefined);
  jest.restoreAllMocks();
});

test('apps are found by the whole name they are said by, nothing looser', () => {
  expect(findMediaApp('Spotify')?.id).toBe('spotify');
  expect(findMediaApp('the YouTube app')?.id).toBe('youtube');
  expect(findMediaApp('YT Music')?.id).toBe('youtube_music');
  expect(findMediaApp('youtube music')?.id).toBe('youtube_music');
  expect(findMediaApp('you')).toBeNull();
  expect(findMediaApp('')).toBeNull();
  expect(findMediaApp(null)).toBeNull();
});

test('every name and package is unique and every link is escaped', () => {
  const names = MEDIA_APP_LIST.flatMap((a) => a.names);
  expect(new Set(names).size).toBe(names.length);
  const pkgs = MEDIA_APP_LIST.map((a) => a.pkg).filter(Boolean);
  expect(new Set(pkgs).size).toBe(pkgs.length);
  for (const a of MEDIA_APP_LIST) {
    const url = searchUrl(a, 'rock & roll?#x');
    if (url) {
      expect(url).toContain('rock%20%26%20roll%3F%23x');
      expect(url).not.toMatch(/\s/);
    }
  }
});

test('a search link per app, and the video apps ask for video', () => {
  expect(searchUrl(findMediaApp('youtube')!, 'daft punk')).toBe(
    'https://www.youtube.com/results?search_query=daft%20punk',
  );
  expect(searchUrl(findMediaApp('spotify')!, 'daft punk')).toBe('spotify:search:daft%20punk');
  expect(searchUrl(findMediaApp('pocket casts')!, 'x')).toBeNull();
  expect(focusFor('video')).toBe('video');
  expect(focusFor('music')).toBe('audio');
  expect(focusFor('podcast')).toBe('audio');
});

test('a query is one tidy line', () => {
  expect(cleanQuery('  hello \n  world ')).toBe('hello world');
  expect(cleanQuery('x'.repeat(500)).length).toBe(200);
});

test('the reply says only what was done', () => {
  expect(playReply('search', 'abba', 'YouTube')).toContain('Opened YouTube at a search');
  expect(playReply('search', 'abba', 'YouTube')).not.toMatch(/^Playing/);
  expect(playReply('asked', 'abba', 'Spotify')).toContain('Asked Spotify to play');
  expect(playReply('library', 'Dancing Queen, ABBA', '')).toContain('music library');
});

test('seek seconds are a sensible number', () => {
  expect(seekSeconds(undefined)).toBe(30);
  expect(seekSeconds(-5)).toBe(30);
  expect(seekSeconds('45')).toBe(45);
  expect(seekSeconds(99999)).toBe(3600);
});

function android(over: Record<string, unknown> = {}) {
  const n = {
    isInstalled: jest.fn(() => true),
    playFromSearch: jest.fn(() => true),
    openLink: jest.fn(() => true),
    launchableApps: jest.fn(() => JSON.stringify([{ label: 'Plex', pkg: 'com.plexapp.android' }])),
    ...over,
  };
  setIntegrationsNative(n as never);
  setOs('android');
  return n;
}

test('Android: an app that takes play-from-search is asked, with what it plays', async () => {
  const n = android();
  const r = await playMedia('Dancing Queen', 'Spotify');
  expect(n.playFromSearch).toHaveBeenCalledWith('Dancing Queen', 'com.spotify.music', 'audio');
  expect(r).toMatchObject({ kind: 'reply', done: true });
  expect((r as { text: string }).text).toContain('Asked Spotify to play');
});

test('Android: YouTube opens its search and does not claim to play', async () => {
  const n = android();
  const r = await playMedia('cat videos', 'youtube');
  expect(n.playFromSearch).not.toHaveBeenCalled();
  expect(n.openLink).toHaveBeenCalledWith(
    'https://www.youtube.com/results?search_query=cat%20videos',
    'com.google.android.youtube',
  );
  expect((r as { text: string }).text).toContain('Opened YouTube at a search');
});

test('Android: Netflix asks for video focus nowhere and opens its search', async () => {
  const n = android();
  await playMedia('The Crown', 'netflix');
  expect(n.openLink).toHaveBeenCalledWith(
    'https://www.netflix.com/search?q=The%20Crown',
    'com.netflix.mediaclient',
  );
});

test('Android: no app named uses the default player; an app that is not installed is said', async () => {
  const n = android();
  expect(((await playMedia('jazz', null)) as { text: string }).text).toContain('your music app');
  expect(n.playFromSearch).toHaveBeenCalledWith('jazz', '', 'audio');
  n.isInstalled.mockReturnValue(false);
  const r = await playMedia('jazz', 'tidal');
  expect((r as { text: string }).text).toBe("Tidal isn't installed.");
});

test('Android: an app the registry does not know is found among the installed ones', async () => {
  const n = android();
  await playMedia('a film', 'plex');
  expect(n.playFromSearch).toHaveBeenCalledWith('a film', 'com.plexapp.android', 'audio');
  const r = await playMedia('a film', 'nonexistent thing');
  expect((r as { text: string }).text).toContain("can't find nonexistent thing");
});

test('Android: nothing took it is not reported as done', async () => {
  android({ playFromSearch: jest.fn(() => false), openLink: jest.fn(() => false) });
  const r = await playMedia('x', 'spotify');
  expect(r).toMatchObject({ done: false });
  expect((r as { text: string }).text).toContain("Spotify didn't take the request");
});

test('an empty request plays nothing', async () => {
  android();
  expect(((await playMedia('   ', 'spotify')) as { text: string }).text).toBe(
    'What should I play?',
  );
});

describe('iPhone', () => {
  const open = (installed: boolean) => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never);
    openURL.mockClear();
    jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(installed);
    return openURL;
  };

  test('an installed app opens at its search', async () => {
    setOs('ios');
    const openURL = open(true);
    const r = await playMedia('Daft Punk', 'spotify');
    expect(openURL).toHaveBeenCalledWith('spotify:search:Daft%20Punk');
    expect(r).toMatchObject({ done: true });
  });

  test('an app that is not installed is said, and no browser opens by itself', async () => {
    setOs('ios');
    const openURL = open(false);
    const r = await playMedia('Daft Punk', 'youtube');
    expect(openURL).not.toHaveBeenCalled();
    expect((r as { text: string }).text).toBe("YouTube isn't installed on this iPhone.");
  });

  test('no app named: the music library first, then the Music app at a search', async () => {
    setOs('ios');
    const openURL = open(true);
    const lib = {
      musicStatus: jest.fn(() => 'ok'),
      musicRequest: jest.fn(async () => true),
      musicPlay: jest.fn(async () => 'Dancing Queen, ABBA'),
    };
    setMusicNative(lib);
    const r = await playMedia('dancing queen', null);
    expect((r as { text: string }).text).toContain('music library');
    expect(openURL).not.toHaveBeenCalled();
    lib.musicPlay.mockResolvedValue(null as never);
    const r2 = await playMedia('dancing queen', null);
    expect(openURL).toHaveBeenCalledWith('https://music.apple.com/search?term=dancing%20queen');
    expect((r2 as { text: string }).text).toContain('Opened Apple Music');
  });

  test('the permission is asked once, the first time', async () => {
    setOs('ios');
    open(true);
    const lib = {
      musicStatus: jest.fn(() => 'undetermined'),
      musicRequest: jest.fn(async () => false),
      musicPlay: jest.fn(async () => 'x'),
    };
    setMusicNative(lib);
    await playMedia('song', null);
    expect(lib.musicRequest).toHaveBeenCalledTimes(1);
    expect(lib.musicPlay).not.toHaveBeenCalled();
  });

  test('control reaches the Music app only, and says so when nothing plays', async () => {
    setOs('ios');
    setMusicNative({
      musicStatus: () => 'ok',
      musicCommand: jest.fn(() => false),
      musicNow: () => null,
    });
    const r = await iphoneMedia('next');
    expect(r).toMatchObject({ done: false });
    expect((r as { text: string }).text).toContain('Spotify');
    expect(((await iphoneNowPlaying()) as { text: string }).text).toContain('Nothing is playing');
  });

  test('now playing and a jump', async () => {
    setOs('ios');
    const cmd = jest.fn(() => true);
    setMusicNative({
      musicStatus: () => 'ok',
      musicCommand: cmd,
      musicNow: () => JSON.stringify({ title: 'Song', artist: 'Band', album: 'LP', playing: true }),
    });
    expect(((await iphoneNowPlaying()) as { text: string }).text).toBe(
      'Playing: Song by Band, from LP (Music).',
    );
    const r = await iphoneMedia('back', 10);
    expect(cmd).toHaveBeenCalledWith('back', 10);
    expect((r as { text: string }).text).toBe('Jumped back 10 seconds.');
  });
});
