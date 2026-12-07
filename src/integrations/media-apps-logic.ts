/**
 * The apps that play music, podcasts and video, by the names people say, and how each is reached
 * for "play X on Y": Android's play-from-search hand-off (the app starts it, or shows its results)
 * and a search link (the app's own link where it has one, else its web address, which the phone
 * hands to the installed app). Pure; tested in __tests__/media-apps-test.ts. Run by media-apps.ts.
 *
 * What no phone lets an app do: pick the song inside Spotify, YouTube or Netflix and press play
 * (that takes the app's own account and SDK). So the reply says what was done: asked to play, or
 * opened at the search, never "playing" for a search screen.
 */

export type MediaKind = 'music' | 'podcast' | 'video';

export type MediaApp = {
  id: string;
  label: string;
  /** Spoken names, lower case, without "the" / "app". */
  names: string[];
  kind: MediaKind;
  /** Android package; absent: the app is not on Android. */
  pkg?: string;
  /** iPhone URL scheme (also needed in LSApplicationQueriesSchemes); 'built-in' for Apple's own. */
  scheme?: string;
  /** Android: ask the app with the play-from-search hand-off first. Else its search link. */
  asks?: boolean;
  /** The app's search address for [q] (already escaped); absent: no search link is known. */
  link?: (q: string) => string;
};

const enc = encodeURIComponent;

export const MEDIA_APP_LIST: MediaApp[] = [
  {
    id: 'spotify',
    label: 'Spotify',
    names: ['spotify'],
    kind: 'music',
    pkg: 'com.spotify.music',
    scheme: 'spotify',
    asks: true,
    link: (q) => `spotify:search:${enc(q)}`,
  },
  {
    id: 'youtube_music',
    label: 'YouTube Music',
    names: ['youtube music', 'yt music', 'you tube music'],
    kind: 'music',
    pkg: 'com.google.android.apps.youtube.music',
    scheme: 'youtubemusic',
    asks: true,
    link: (q) => `https://music.youtube.com/search?q=${enc(q)}`,
  },
  {
    id: 'youtube',
    label: 'YouTube',
    names: ['youtube', 'you tube', 'yt'],
    kind: 'video',
    pkg: 'com.google.android.youtube',
    scheme: 'youtube',
    link: (q) => `https://www.youtube.com/results?search_query=${enc(q)}`,
  },
  {
    id: 'apple_music',
    label: 'Apple Music',
    names: ['apple music', 'music app', 'itunes'],
    kind: 'music',
    pkg: 'com.apple.android.music',
    scheme: 'built-in',
    asks: true,
    link: (q) => `https://music.apple.com/search?term=${enc(q)}`,
  },
  {
    id: 'apple_podcasts',
    label: 'Apple Podcasts',
    names: ['apple podcasts', 'podcasts app', 'podcasts'],
    kind: 'podcast',
    scheme: 'built-in',
    link: (q) => `https://podcasts.apple.com/search?term=${enc(q)}`,
  },
  {
    id: 'pocket_casts',
    label: 'Pocket Casts',
    names: ['pocket casts', 'pocketcasts'],
    kind: 'podcast',
    pkg: 'au.com.shiftyjelly.pocketcasts',
    asks: true,
  },
  {
    id: 'netflix',
    label: 'Netflix',
    names: ['netflix'],
    kind: 'video',
    pkg: 'com.netflix.mediaclient',
    scheme: 'nflx',
    link: (q) => `https://www.netflix.com/search?q=${enc(q)}`,
  },
  {
    id: 'twitch',
    label: 'Twitch',
    names: ['twitch'],
    kind: 'video',
    pkg: 'tv.twitch.android.app',
    scheme: 'twitch',
    link: (q) => `https://www.twitch.tv/search?term=${enc(q)}`,
  },
  {
    id: 'deezer',
    label: 'Deezer',
    names: ['deezer'],
    kind: 'music',
    pkg: 'deezer.android.app',
    scheme: 'deezer',
    asks: true,
    link: (q) => `https://www.deezer.com/search/${enc(q)}`,
  },
  {
    id: 'soundcloud',
    label: 'SoundCloud',
    names: ['soundcloud', 'sound cloud'],
    kind: 'music',
    pkg: 'com.soundcloud.android',
    scheme: 'soundcloud',
    asks: true,
    link: (q) => `https://soundcloud.com/search?q=${enc(q)}`,
  },
  {
    id: 'tidal',
    label: 'Tidal',
    names: ['tidal'],
    kind: 'music',
    pkg: 'com.aspiro.tidal',
    scheme: 'tidal',
    asks: true,
    link: (q) => `https://tidal.com/search?q=${enc(q)}`,
  },
  {
    id: 'amazon_music',
    label: 'Amazon Music',
    names: ['amazon music'],
    kind: 'music',
    pkg: 'com.amazon.mp3',
    asks: true,
  },
  {
    id: 'audible',
    label: 'Audible',
    names: ['audible'],
    kind: 'podcast',
    pkg: 'com.audible.application',
    asks: true,
  },
  {
    id: 'bbc_sounds',
    label: 'BBC Sounds',
    names: ['bbc sounds'],
    kind: 'podcast',
    pkg: 'com.bbc.sounds',
    asks: true,
  },
];

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/\b(the|app|on|in)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** The registry app the user named: the whole name, nothing looser (an unknown app is not guessed). */
export function findMediaApp(name: string | null | undefined): MediaApp | null {
  const n = norm(name ?? '');
  if (!n) return null;
  return MEDIA_APP_LIST.find((a) => a.names.some((x) => norm(x) === n)) ?? null;
}

/** Android's search focus for what the app plays. */
export function focusFor(kind: MediaKind): 'audio' | 'video' {
  return kind === 'video' ? 'video' : 'audio';
}

/** The link that opens the app (or its web page) at a search for [query]; null when none is known. */
export function searchUrl(app: MediaApp, query: string): string | null {
  return app.link ? app.link(query.trim()) : null;
}

/**
 * A search query worth handing over: trimmed, one line, no longer than an app takes. Empty
 * means there is nothing to play.
 */
export function cleanQuery(q: string): string {
  return q.replace(/\s+/g, ' ').trim().slice(0, 200);
}

/** What happened, in the words of what was really done (see the top of this file). */
export type PlayHow =
  | 'asked' // Android play-from-search: the app was asked to play it
  | 'search' // the app's search screen was opened
  | 'library' // iPhone: played from the music library on the phone
  | 'default'; // Android: whatever music app answers

export function playReply(how: PlayHow, query: string, label: string): string {
  switch (how) {
    case 'asked':
      return `Asked ${label} to play “${query}”. If it only shows results, tap the one you want.`;
    case 'search':
      return `Opened ${label} at a search for “${query}”. Tap the one you want to play.`;
    case 'library':
      return `Playing “${query}” from your music library.`;
    case 'default':
      return `Asked your music app to play “${query}”.`;
  }
}

/** Seek amounts the media tool takes: a number of seconds, kept in a sensible range. */
export function seekSeconds(raw: unknown, fallback = 30): number {
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(Math.round(n), 3600);
}
