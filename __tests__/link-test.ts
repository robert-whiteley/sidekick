/**
 * Reading any link (src/web/link-logic.ts, page.ts): what a reply is, redirects, feeds, video
 * pages with captions, paywalls and sign-ins, files handed to the file readers. All made up; no
 * network.
 */
import {
  bodyText,
  captionsText,
  feedText,
  isoSeconds,
  joinLinks,
  jsonObjectAt,
  LINK_LIMITS,
  linkFileName,
  linkKind,
  NO_CAPTIONS_NOTE,
  pageAccess,
  PAYWALL_NOTE,
  redirectTarget,
  statusProblem,
  urlsIn,
  videoInfo,
} from '@/web/link-logic';
import { encodeUtf8, type Fetch } from '@/web/net';
import { fetchLink, type FileSink } from '@/web/page';
import { readableUrl } from '@/web/page-logic';

const bytes = (s: string) => encodeUtf8(s);
const PARA =
  'Otters are carnivorous mammals in the subfamily Lutrinae. There are 14 extant otter species, all semiaquatic, and they eat fish and shellfish. ';
const ARTICLE = `<!doctype html><html><head><title>Otters</title></head><body><main><h1>Otters</h1>${`<p>${PARA}</p>`.repeat(4)}</main></body></html>`;

type Reply = {
  status?: number;
  type?: string;
  body?: string | Uint8Array;
  headers?: Record<string, string>;
  url?: string;
};

/** A fake server: address → reply; records every request made. */
function server(pages: Record<string, Reply>) {
  const calls: { url: string; init: RequestInit }[] = [];
  const doFetch: Fetch = async (url, init) => {
    calls.push({ url, init: init! });
    const p = pages[url];
    if (!p) throw new Error('network');
    const body = typeof p.body === 'string' ? bytes(p.body) : (p.body ?? new Uint8Array(0));
    const headers: Record<string, string> = {
      ...(p.type ? { 'content-type': p.type } : {}),
      ...p.headers,
    };
    let sent = false;
    return {
      ok: (p.status ?? 200) < 400,
      status: p.status ?? 200,
      url: p.url ?? url,
      headers: { get: (n: string) => headers[n.toLowerCase()] ?? null },
      body: {
        getReader: () => ({
          // Two pieces, like a real download.
          read: async () => {
            if (sent) return { done: true };
            sent = true;
            return { done: false, value: body };
          },
          cancel: async () => {},
        }),
      },
    } as unknown as Response;
  };
  return { doFetch, calls };
}

function sinks() {
  const made: { name: string; chunks: Uint8Array[]; closed: boolean; discarded: boolean }[] = [];
  const openFile = (name: string): FileSink => {
    const f = { name, chunks: [] as Uint8Array[], closed: false, discarded: false };
    made.push(f);
    return {
      path: `/cache/${name}`,
      write: (c) => {
        f.chunks.push(c);
      },
      close: () => {
        f.closed = true;
      },
      discard: () => {
        f.discarded = true;
      },
    };
  };
  return { made, openFile };
}

describe('the links in a message', () => {
  it('finds each address once, in order, without the punctuation after it', () => {
    expect(
      urlsIn('Compare https://a.org/x, https://b.org/y?z=1 and (https://a.org/x). Thanks!'),
    ).toEqual(['https://a.org/x', 'https://b.org/y?z=1']);
    expect(urlsIn('no link here')).toEqual([]);
    expect(
      urlsIn('https://a.org/1 https://a.org/2 https://a.org/3 https://a.org/4 https://a.org/5'),
    ).toHaveLength(LINK_LIMITS.maxLinks);
  });
});

describe('private addresses are refused, however they are written', () => {
  it.each([
    'http://localhost/',
    'http://router.local/',
    'http://printer.lan/',
    'http://10.1.2.3/', // privacy-allow: made-up private address
    'http://192.168.0.1:8123/', // privacy-allow
    'http://172.20.1.1/', // privacy-allow
    'http://169.254.169.254/latest/meta-data', // privacy-allow
    'http://100.100.1.1/', // privacy-allow
    'http://127.0.0.1/', // privacy-allow
    'http://user@10.0.0.1/', // privacy-allow
    'http://example.org@192.168.1.1/', // privacy-allow
    'http://2130706433/',
    'http://0x7f.0.0.1/',
    'http://0177.0.0.1/',
    'http://127.1/',
    'http://[::1]/',
    'http://[fd00::1]/',
    'http://0.0.0.0/',
    'ftp://example.org/',
    'file:///etc/hosts',
    'http://intranet/',
  ])('%s', (u) => expect(readableUrl(u)).toBe(false));
  it.each([
    'https://en.wikipedia.org/wiki/Otter',
    'https://example.org:8443/a',
    'http://93.184.216.34/',
    'https://münchen.de/',
    'https://www.youtube.com/watch?v=abc',
  ])('%s is read', (u) => expect(readableUrl(u)).toBe(true));
});

describe('what a reply is', () => {
  it('goes by the first bytes, then the type, then the name', () => {
    expect(linkKind('text/html', 'report', bytes('%PDF-1.7 …'))).toEqual({
      kind: 'file',
      type: 'pdf',
    });
    expect(
      linkKind('application/octet-stream', 'a.bin', Uint8Array.from([0x89, 0x50, 0x4e, 0x47])),
    ).toEqual({
      kind: 'file',
      type: 'image',
    });
    expect(linkKind('text/html; charset=utf-8', 'x', bytes('<!doctype html><html>')).kind).toBe(
      'html',
    );
    expect(
      linkKind('application/xml', 'feed', bytes('<?xml version="1.0"?><rss version="2.0">')).kind,
    ).toBe('feed');
    expect(linkKind('application/atom+xml', 'x', bytes('<feed xmlns="…">')).kind).toBe('feed');
    expect(linkKind('application/json', 'x', bytes('{"a":1}')).kind).toBe('json');
    expect(linkKind('application/ld+json', 'x', bytes('{"a":1}')).kind).toBe('json');
    expect(linkKind('text/plain', 'notes.txt', bytes('hello')).kind).toBe('text');
    expect(linkKind('text/csv', 'data', bytes('a,b\n1,2'))).toEqual({ kind: 'file', type: 'csv' });
    expect(linkKind('', 'talk.mp3', bytes('ID3\u0003'))).toEqual({ kind: 'file', type: 'audio' });
    expect(linkKind('', 'x', bytes('<html><head><title>a</title>')).kind).toBe('html');
  });

  it('names the file from the server, else the address, with its type', () => {
    expect(
      linkFileName(
        'https://a.org/dl?id=7',
        'attachment; filename="Q3 report.pdf"',
        'application/pdf',
        'pdf',
      ),
    ).toBe('Q3 report.pdf');
    expect(
      linkFileName(
        'https://a.org/dl',
        "attachment; filename*=UTF-8''r%C3%A9sum%C3%A9.docx",
        null,
        'docx',
      ),
    ).toBe('résumé.docx');
    expect(linkFileName('https://a.org/files/annual%20report.pdf?x=1', null, null, 'pdf')).toBe(
      'annual report.pdf',
    );
    expect(linkFileName('https://a.org/view/123', null, 'application/pdf', 'pdf')).toBe('123.pdf');
    expect(linkFileName('https://a.org/', null, 'application/pdf', 'pdf')).toBe('Linked file.pdf');
  });

  it('a body cut at the limit loses only its broken last character', () => {
    const whole = bytes('café crème');
    expect(bodyText(whole.subarray(0, 4), true)).toBe('caf');
    expect(bodyText(whole, false)).toBe('café crème');
  });
});

describe('redirects', () => {
  it('gives the full address a redirect points at', () => {
    expect(redirectTarget(302, '/b?x=1', 'https://a.org/a')).toBe('https://a.org/b?x=1');
    expect(redirectTarget(301, 'https://b.org/', 'https://a.org/a')).toBe('https://b.org/');
    expect(redirectTarget(200, '/b', 'https://a.org/a')).toBeNull();
    expect(redirectTarget(302, null, 'https://a.org/a')).toBeNull();
  });

  it('follows them by hand and reads the page at the end', async () => {
    const s = server({
      'https://a.org/short': { status: 302, headers: { location: 'https://b.org/long' } },
      'https://b.org/long': { type: 'text/html', body: ARTICLE },
    });
    const r = await fetchLink('https://a.org/short', { doFetch: s.doFetch });
    expect(r.ok && r.kind === 'page' && r.page.url).toBe('https://b.org/long');
    expect(s.calls.map((c) => c.init.redirect)).toEqual(['manual', 'manual']);
  });

  it('never follows one into the home network', async () => {
    const s = server({
      'https://a.org/x': { status: 302, headers: { location: 'http://192.168.1.1/admin' } }, // privacy-allow
    });
    expect(await fetchLink('https://a.org/x', { doFetch: s.doFetch })).toEqual({
      ok: false,
      reason: 'private',
    });
    expect(s.calls).toHaveLength(1);
  });

  it('gives up on a loop', async () => {
    const s = server({
      'https://a.org/x': { status: 302, headers: { location: 'https://a.org/x' } },
    });
    const r = await fetchLink('https://a.org/x', { doFetch: s.doFetch });
    expect(r.ok).toBe(false);
    expect(s.calls.length).toBe(LINK_LIMITS.maxRedirects + 1);
  });
});

describe('every request for a link', () => {
  it('carries no cookies, no referrer and only the app name', async () => {
    const s = server({ 'https://a.org/': { type: 'text/html', body: ARTICLE } });
    await fetchLink('https://a.org/', { doFetch: s.doFetch });
    const init = s.calls[0].init;
    expect(init.credentials).toBe('omit');
    expect(init.referrerPolicy).toBe('no-referrer');
    expect(Object.keys(init.headers as object).sort()).toEqual([
      'Accept',
      'Accept-Language',
      'User-Agent',
    ]);
  });
});

describe('feeds, JSON and text', () => {
  const RSS = `<?xml version="1.0"?><rss version="2.0"><channel><title>River News</title>
<description>News from the river</description>
<item><title>Otters return to the Thames</title><link>https://n.org/1</link>
<pubDate>Mon, 30 Nov 2026 09:00:00 GMT</pubDate>
<description><![CDATA[<p>After fifty years, otters have been seen again in the Thames near Oxford, wardens say.</p>]]></description></item>
<item><title>Beavers build a dam</title><link>https://n.org/2</link><description>A new dam was found on the Avon this week.</description></item>
</channel></rss>`;

  it('reads a feed as its entries: title, date, summary, link', () => {
    const f = feedText(RSS);
    expect(f.title).toBe('River News');
    expect(f.text).toContain('1. Otters return to the Thames (2026-11-30)');
    expect(f.text).toContain('otters have been seen again in the Thames');
    expect(f.text).toContain('https://n.org/2');
    expect(f.text).not.toContain('<p>');
  });

  it('a feed link is answered from its entries', async () => {
    const s = server({ 'https://n.org/feed': { type: 'application/rss+xml', body: RSS } });
    const r = await fetchLink('https://n.org/feed', { doFetch: s.doFetch });
    expect(r.ok && r.kind === 'page' && r.page.title).toBe('River News');
  });

  it('JSON is laid out a value a line', async () => {
    const body = JSON.stringify({
      name: 'otter',
      legs: 4,
      eats: ['fish', 'shellfish', 'frogs'],
      home: { river: 'Thames', country: 'England' },
    });
    const s = server({ 'https://api.a.org/otter': { type: 'application/json', body } });
    const r = await fetchLink('https://api.a.org/otter', { doFetch: s.doFetch });
    expect(r.ok && r.kind === 'page' && r.page.text).toContain('"river": "Thames"');
  });

  it('plain text is read as it is', async () => {
    const s = server({ 'https://a.org/notes.txt': { type: 'text/plain', body: PARA.repeat(2) } });
    const r = await fetchLink('https://a.org/notes.txt', { doFetch: s.doFetch });
    expect(r.ok && r.kind === 'page' && r.page.text).toContain('Otters are carnivorous');
  });
});

describe('files behind a link go to the file readers', () => {
  it('a PDF is saved to the cache whole and named', async () => {
    const pdf = bytes(`%PDF-1.7\n${'x'.repeat(9000)}`);
    const s = server({
      'https://a.org/dl?id=7': {
        type: 'application/pdf',
        body: pdf,
        headers: { 'content-disposition': 'attachment; filename="Q3 report.pdf"' },
      },
    });
    const f = sinks();
    const r = await fetchLink('https://a.org/dl?id=7', {
      doFetch: s.doFetch,
      openFile: f.openFile,
    });
    expect(r).toEqual({
      ok: true,
      kind: 'file',
      url: 'https://a.org/dl?id=7',
      path: '/cache/Q3 report.pdf',
      name: 'Q3 report.pdf',
      mime: 'application/pdf',
      type: 'pdf',
    });
    expect(f.made[0].chunks.reduce((n, c) => n + c.length, 0)).toBe(pdf.length);
    expect(f.made[0].closed).toBe(true);
    expect(f.made[0].discarded).toBe(false);
  });

  it('a PDF sent as a web page is still a PDF (the bytes win)', async () => {
    const s = server({ 'https://a.org/paper': { type: 'text/html', body: '%PDF-1.4 small' } });
    const f = sinks();
    const r = await fetchLink('https://a.org/paper', { doFetch: s.doFetch, openFile: f.openFile });
    expect(r.ok && r.kind === 'file' && r.name).toBe('paper.pdf');
  });

  it('a picture, a spreadsheet, a recording and a video are each recognised', async () => {
    const cases: [string, Reply, string][] = [
      [
        'https://a.org/p.jpg',
        { type: 'image/jpeg', body: Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 1, 2]) },
        'image',
      ],
      [
        'https://a.org/sales.xlsx',
        {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          body: Uint8Array.from([0x50, 0x4b, 3, 4, 0, 0]),
        },
        'zip',
      ],
      ['https://a.org/talk.mp3', { type: 'audio/mpeg', body: bytes('ID3\u0004 sound') }, 'audio'],
      [
        'https://a.org/clip',
        { type: 'video/mp4', body: bytes('\u0000\u0000\u0000\u0018ftypisom') },
        'video',
      ],
      ['https://a.org/data.csv', { type: 'text/csv', body: 'a,b\n1,2\n' }, 'csv'],
    ];
    for (const [url, reply, type] of cases) {
      const s = server({ [url]: reply });
      const r = await fetchLink(url, { doFetch: s.doFetch, openFile: sinks().openFile });
      expect(r.ok && r.kind === 'file' && r.type).toBe(type);
    }
  });

  it('a file the server says is too big is not downloaded, and what was saved is removed', async () => {
    const s = server({
      'https://a.org/big.pdf': {
        type: 'application/pdf',
        body: bytes(`%PDF-1.7 ${'x'.repeat(5000)}`),
        headers: { 'content-length': String(LINK_LIMITS.fileBytes + 1) },
      },
    });
    const f = sinks();
    const r = await fetchLink('https://a.org/big.pdf', {
      doFetch: s.doFetch,
      openFile: f.openFile,
    });
    expect(r).toEqual({ ok: false, reason: 'too-big', megabytes: 30 });
    expect(f.made).toHaveLength(0);
  });
});

describe('video pages', () => {
  const player = {
    videoDetails: {
      title: 'How otters use tools',
      author: 'River Channel',
      lengthSeconds: '754',
      shortDescription:
        'A short film about sea otters and the stones they carry. {braces} "quotes"',
    },
    captions: {
      playerCaptionsTracklistRenderer: {
        captionTracks: [
          { baseUrl: 'https://www.youtube.com/api/timedtext?v=abc&lang=en&kind=asr', kind: 'asr' },
          { baseUrl: 'https://www.youtube.com/api/timedtext?v=abc&lang=en', languageCode: 'en' },
        ],
      },
    },
  };
  const WATCH = `<html><head><title>How otters use tools - YouTube</title></head><body>
<script>var ytInitialPlayerResponse = ${JSON.stringify(player)};var meta = {};</script><div id="player"></div></body></html>`;
  const TIMEDTEXT = `<?xml version="1.0" encoding="utf-8" ?><transcript>
<text start="0.5" dur="3">Sea otters carry a favourite stone</text>
<text start="3.5" dur="3">in a pocket of skin under the arm.</text>
<text start="61" dur="4">They use it to crack open shells &amp;amp; crabs.</text></transcript>`;

  it('reads the player data a page carries: title, channel, length, description, caption track', () => {
    const v = videoInfo(WATCH, 'https://www.youtube.com/watch?v=abc')!;
    expect(v.title).toBe('How otters use tools');
    expect(v.author).toBe('River Channel');
    expect(v.seconds).toBe(754);
    expect(v.description).toContain('{braces} "quotes"');
    // Captions someone wrote win over the automatic ones.
    expect(v.captionUrl).toBe('https://www.youtube.com/api/timedtext?v=abc&lang=en');
  });

  it('answers from the title, description and captions', async () => {
    const s = server({
      'https://www.youtube.com/watch?v=abc': { type: 'text/html', body: WATCH },
      'https://www.youtube.com/api/timedtext?v=abc&lang=en': { type: 'text/xml', body: TIMEDTEXT },
    });
    const r = await fetchLink('https://www.youtube.com/watch?v=abc', { doFetch: s.doFetch });
    if (!r.ok || r.kind !== 'page') throw new Error('not read');
    expect(r.page.title).toBe('How otters use tools');
    expect(r.page.text).toContain('By: River Channel');
    expect(r.page.text).toContain('Length: 12:34');
    expect(r.page.text).toContain('[0:00] Sea otters carry a favourite stone in a pocket of skin');
    expect(r.page.text).toContain('[1:01] They use it to crack open shells & crabs.');
    expect(r.note).toBeUndefined();
    // Only the page and the captions it points at were fetched.
    expect(s.calls.map((c) => c.url)).toEqual([
      'https://www.youtube.com/watch?v=abc',
      'https://www.youtube.com/api/timedtext?v=abc&lang=en',
    ]);
  });

  it('says so when the captions cannot be had', async () => {
    const s = server({ 'https://www.youtube.com/watch?v=abc': { type: 'text/html', body: WATCH } });
    const r = await fetchLink('https://www.youtube.com/watch?v=abc', { doFetch: s.doFetch });
    if (!r.ok || r.kind !== 'page') throw new Error('not read');
    expect(r.page.text).toContain('A short film about sea otters');
    expect(r.note).toBe(NO_CAPTIONS_NOTE);
  });

  it('reads schema.org video data and a caption track on any site', () => {
    const html = `<html><head><script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"VideoObject","name":"Dam building","description":"Beavers at work.","duration":"PT1H2M3S","transcript":"First they fell a tree."}]}</script></head>
<body><video><track kind="captions" src="/subs/en.vtt" srclang="en"></video></body></html>`;
    const v = videoInfo(html, 'https://films.example.org/v/1')!;
    expect(v).toMatchObject({
      title: 'Dam building',
      seconds: 3723,
      transcript: 'First they fell a tree.',
      captionUrl: 'https://films.example.org/subs/en.vtt',
    });
    expect(videoInfo(ARTICLE, 'https://a.org/')).toBeNull();
    expect(isoSeconds('PT4M13S')).toBe(253);
  });

  it('never fetches captions from a private address', () => {
    const html = `<video><track kind="subtitles" src="http://192.168.1.5/s.vtt"></video>`; // privacy-allow
    expect(videoInfo(html, 'https://a.org/')).toBeNull();
  });

  it('reads WebVTT and the JSON caption form, dropping rolled-over repeats', () => {
    const vtt = `WEBVTT\n\n1\n00:00:01.000 --> 00:00:03.000\n<v Ann>Hello there\n\n2\n00:00:03.000 --> 00:00:05.000\nHello there\n\n3\n00:01:05.000 --> 00:01:08.000\nHello there and welcome`;
    expect(captionsText(vtt)).toBe('[0:01] Hello there\n[1:05] and welcome');
    const json3 = JSON.stringify({
      events: [
        { tStartMs: 0, segs: [{ utf8: 'One ' }, { utf8: 'two' }] },
        { tStartMs: 2000, segs: [{ utf8: '\n' }] },
        { tStartMs: 4000, segs: [{ utf8: 'three' }] },
      ],
    });
    expect(captionsText(json3)).toBe('[0:00] One two three');
  });

  it('cuts a JSON object out of a script by its braces, not by a pattern', () => {
    const s = 'x = {"a":"}{","b":{"c":"\\"}"}};tail';
    expect(jsonObjectAt(s, 4)).toBe('{"a":"}{","b":{"c":"\\"}"}}');
    expect(jsonObjectAt('{"a":', 0)).toBeNull();
  });
});

describe('sign-ins, paywalls and refusals are said plainly', () => {
  it('reads them from the status', () => {
    expect(statusProblem(200)).toBeNull();
    expect(statusProblem(401)).toBe('login');
    expect(statusProblem(402)).toBe('paywall');
    expect(statusProblem(403)).toBe('blocked');
    expect(statusProblem(429)).toBe('blocked');
    expect(statusProblem(404)).toBe('gone');
    expect(statusProblem(500)).toBe('unreadable');
  });

  it('reads them from the markup, never from the wording', () => {
    const paywalled = `<script type="application/ld+json">{"@type":"NewsArticle","isAccessibleForFree":"False","hasPart":{"@type":"WebPageElement","isAccessibleForFree":"False","cssSelector":".paywall"}}</script>`;
    expect(pageAccess(paywalled, 5000)).toBe('paywall');
    expect(pageAccess('<form><input type="email"><input type="password"></form>', 40)).toBe(
      'login',
    );
    // A long article with a sign-in box in its header is still an article.
    expect(pageAccess('<input type="password">', 6000)).toBeNull();
    // The words alone decide nothing.
    expect(pageAccess('<p>Subscribe to read. Sign in. Paywall.</p>', 40)).toBeNull();
  });

  it.each([
    [401, 'login'],
    [402, 'paywall'],
    [403, 'blocked'],
    [404, 'gone'],
  ])('status %i', async (status, reason) => {
    const s = server({ 'https://a.org/x': { status, type: 'text/html', body: '<p>no</p>' } });
    expect(await fetchLink('https://a.org/x', { doFetch: s.doFetch })).toEqual({
      ok: false,
      reason,
    });
  });

  it('a paywalled article is read as far as it shows, and says so', async () => {
    const html = ARTICLE.replace(
      '</head>',
      '<script type="application/ld+json">{"@type":"NewsArticle","isAccessibleForFree":false}</script></head>',
    );
    const s = server({ 'https://news.example.org/a': { type: 'text/html', body: html } });
    const r = await fetchLink('https://news.example.org/a', { doFetch: s.doFetch });
    expect(r.ok && r.kind === 'page' && r.note).toBe(PAYWALL_NOTE);
  });

  it('a sign-in page is not read as if it were the article', async () => {
    const html = `<html><head><title>Sign in</title></head><body><form><input type="text"><input type="password"><p>${'Welcome back to the members area of the site. '.repeat(3)}</p></form></body></html>`;
    const s = server({ 'https://a.org/members': { type: 'text/html', body: html } });
    expect(await fetchLink('https://a.org/members', { doFetch: s.doFetch })).toEqual({
      ok: false,
      reason: 'login',
    });
  });
});

describe('pages that need JavaScript', () => {
  const SHELL =
    '<!doctype html><html><head><title>App</title></head><body><div id="root"></div><script src="/app.js"></script></body></html>';

  it('are tried in the on-device browser only when the plain read gives too little', async () => {
    const render = jest.fn(async (url: string) => ({
      url,
      title: 'App',
      html: ARTICLE,
      text: PARA.repeat(4),
    }));
    const s = server({
      'https://app.example.org/': { type: 'text/html', body: SHELL },
      'https://a.org/': { type: 'text/html', body: ARTICLE },
    });
    const thin = await fetchLink('https://app.example.org/', { doFetch: s.doFetch, render });
    expect(thin.ok && thin.kind === 'page' && thin.rendered).toBe(true);
    expect(thin.ok && thin.kind === 'page' && thin.page.text).toContain('Otters are carnivorous');
    const full = await fetchLink('https://a.org/', { doFetch: s.doFetch, render });
    expect(full.ok && full.kind === 'page' && full.rendered).toBeUndefined();
    expect(render).toHaveBeenCalledTimes(1);
  });

  it('without that browser the page is said to have no text', async () => {
    const s = server({ 'https://app.example.org/': { type: 'text/html', body: SHELL } });
    expect(await fetchLink('https://app.example.org/', { doFetch: s.doFetch })).toEqual({
      ok: false,
      reason: 'empty',
    });
  });
});

describe('several links as one text', () => {
  it('gives each link its heading and an equal share of the room', () => {
    const j = joinLinks(
      [
        { url: 'https://a.org/1', title: 'One', text: 'a'.repeat(50) },
        { url: 'https://b.org/2', title: 'Two', text: 'b'.repeat(500) },
      ],
      400,
    );
    expect(j.text).toContain('Link 1: One (https://a.org/1)\n' + 'a'.repeat(50));
    expect(j.text).toContain('Link 2: Two (https://b.org/2)\n' + 'b'.repeat(200));
    expect(j.text).not.toContain('b'.repeat(201));
    expect(j.clipped).toEqual(['Two']);
  });
});
