import {
  BROWSER_LIMITS,
  browsable,
  browserHint,
  browserStartUrl,
  canAskAbout,
  captureScript,
  openedAResult,
  pageClass,
  pageFromBrowser,
  parseCapture,
  questionForPage,
  startAddress,
} from '@/web/browser-logic';

describe('which pages are search results', () => {
  it.each([
    'https://www.google.com/search?q=otter+facts',
    'https://www.google.co.uk/search?q=otter&tbm=nws',
    'https://google.de/search?q=x',
    'https://duckduckgo.com/?q=otter&ia=web',
    'https://html.duckduckgo.com/html/?q=otter',
    'https://lite.duckduckgo.com/lite/?q=otter',
    'https://www.bing.com/search?q=otter',
    'https://search.brave.com/search?q=otter',
    'https://www.ecosia.org/search?q=otter',
    'https://www.startpage.com/sp/search',
    'https://search.yahoo.com/search?p=otter',
    'https://yandex.com/search/?text=otter',
  ])('%s is a results page', (u) => {
    expect(pageClass(u)).toBe('results');
    expect(canAskAbout(u)).toBe(false);
    expect(browserHint(u)).toBe('results');
  });

  it.each([
    'https://en.wikipedia.org/wiki/Otter',
    'https://www.bbc.co.uk/news/articles/c1',
    'https://www.google.com/maps/place/Coventry',
    'https://www.google.com/',
    'https://duckduckgo.com/',
    'https://duckduckgo.com/about',
    'https://www.bing.com/news',
    'https://example.com/search?q=hello',
  ])('%s can be asked about', (u) => {
    expect(pageClass(u)).toBe('page');
    expect(canAskAbout(u)).toBe(true);
    expect(browserHint(u)).toBeNull();
  });

  it('a check or consent page is not read either, and says so', () => {
    for (const u of [
      'https://www.google.com/sorry/index?continue=x',
      'https://consent.google.com/m?continue=https://www.google.com/search',
      'https://duckduckgo.com/anomaly.js?x=1',
    ]) {
      expect(pageClass(u)).toBe('check');
      expect(canAskAbout(u)).toBe(false);
      expect(browserHint(u)).toBe('check');
    }
  });

  it('an engine’s redirect on the way to a result is not a page to read', () => {
    expect(pageClass('https://www.google.com/url?q=https://example.org/')).toBe('none');
    expect(pageClass('https://duckduckgo.com/l/?uddg=https%3A%2F%2Fexample.org')).toBe('none');
  });

  it('opening a result is leaving a results page for an ordinary one', () => {
    expect(openedAResult(true, 'https://example.org/a')).toBe(true);
    expect(openedAResult(false, 'https://example.org/a')).toBe(false);
    expect(openedAResult(true, 'https://www.google.com/search?q=b')).toBe(false);
  });

  it('things that are not web pages are none', () => {
    for (const u of ['about:blank', 'file:///etc/passwd', 'intent://x#Intent;end', ''])
      expect(pageClass(u)).toBe('none');
  });
});

describe('what the browser opens', () => {
  it('starts on the search words, with only those in the address', () => {
    expect(browserStartUrl(' night train & sleeper ')).toBe(
      'https://www.google.com/search?q=night%20train%20%26%20sleeper',
    );
    expect(startAddress(undefined, 'otter')).toBe('https://www.google.com/search?q=otter');
    expect(startAddress('https://www.bing.com/search?q=otter', 'x')).toBe(
      'https://www.bing.com/search?q=otter',
    );
    expect(startAddress(undefined, '  ')).toBeNull();
  });
  it('refuses addresses that are not ordinary public web pages', () => {
    for (const u of [
      `http://${['192', '168', '1', '1'].join('.')}/`,
      'file:///sdcard/x',
      'javascript:alert(1)',
      'http://localhost:3000',
      'intent://scan#Intent;end',
    ]) {
      expect(browsable(u)).toBe(false);
    }
    expect(browsable('https://en.wikipedia.org/wiki/Otter')).toBe(true);
    // A start address that is not https falls back to the search.
    expect(startAddress(`http://${['192', '168', '1', '1'].join('.')}/`, 'otter')).toBe(
      'https://www.google.com/search?q=otter',
    );
    expect(startAddress('javascript:alert(1)', undefined)).toBeNull();
  });
});

const ARTICLE = `<html><head><title>Otter - Wikipedia</title></head><body><nav>Menu</nav>
<main><h1>Otter</h1><p>${'Otters are carnivorous mammals in the subfamily Lutrinae. '.repeat(10)}</p></main>
<footer>Footer</footer></body></html>`;

describe('the page read from the browser', () => {
  it('is the readable text of the page, through the same reader as a shared link', () => {
    const r = pageFromBrowser({ url: 'https://en.wikipedia.org/wiki/Otter', html: ARTICLE });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.page.title).toBe('Otter - Wikipedia');
    expect(r.page.site).toBe('en.wikipedia.org');
    expect(r.page.text).toContain('carnivorous mammals');
    expect(r.page.text).not.toContain('Menu');
    expect(r.page.text).not.toContain('Footer');
    expect(r.page.cut).toBe(false);
  });
  it('keeps no more than a shared link would, and says it was cut', () => {
    const body = `<main><p>${'word '.repeat(60_000)}</p></main>`;
    const r = pageFromBrowser({ url: 'https://example.com/long', html: `<body>${body}</body>` });
    expect(r.ok && r.page.text.length).toBeGreaterThanOrEqual(BROWSER_LIMITS.maxTextChars - 1);
    expect(r.ok && r.page.text.length).toBeLessThanOrEqual(BROWSER_LIMITS.maxTextChars);
    expect(r.ok && r.page.cut).toBe(true);
    const plain = pageFromBrowser({ url: 'https://example.com/long', body: 'x '.repeat(100_000) });
    expect(plain.ok && plain.page.text.length).toBe(BROWSER_LIMITS.maxTextChars);
  });
  it('falls back to the text the page shows when its HTML holds none', () => {
    const r = pageFromBrowser({
      url: 'https://app.example.com/',
      title: 'An app',
      html: '<html><body><div id=root></div></body></html>',
      body: 'Opening hours\nMon to Fri 9 to 5\nSat 10 to 2 and closed on Sundays',
    });
    expect(r.ok && r.page.text).toContain('Mon to Fri');
    expect(r.ok && r.page.title).toBe('An app');
  });
  it('refuses results pages, other addresses and empty pages', () => {
    expect(pageFromBrowser({ url: 'https://www.google.com/search?q=x', html: ARTICLE })).toEqual({
      ok: false,
      reason: 'results',
    });
    expect(pageFromBrowser({ url: 'file:///x', html: ARTICLE })).toEqual({
      ok: false,
      reason: 'address',
    });
    expect(pageFromBrowser({ url: 'https://example.com/', html: '<html></html>' })).toEqual({
      ok: false,
      reason: 'empty',
    });
  });
});

describe('the question carried over', () => {
  it('is the one typed here, else the one asked in the chat, else the gist', () => {
    expect(questionForPage('  how tall are they? ', 'about otters')).toBe('how tall are they?');
    expect(questionForPage('', 'What is the latest on the Webb telescope?')).toBe(
      'What is the latest on the Webb telescope?',
    );
    expect(questionForPage(undefined, undefined)).toBe('What does this page say?');
    expect(questionForPage('x'.repeat(2000), '')).toHaveLength(BROWSER_LIMITS.maxQuestionChars);
  });
});

describe('the one reply the page can give', () => {
  it('is accepted only with the code made for that tap', () => {
    const msg = JSON.stringify({
      nonce: 'abc',
      url: 'https://x.org/',
      title: 't',
      html: 'h',
      body: 'b',
    });
    expect(parseCapture(msg, 'abc')).toEqual({
      url: 'https://x.org/',
      title: 't',
      html: 'h',
      body: 'b',
    });
    expect(parseCapture(msg, 'other')).toBeNull();
    expect(parseCapture('not json', 'abc')).toBeNull();
    expect(parseCapture(JSON.stringify({ nonce: 'abc', error: true }), 'abc')).toBeNull();
  });
  it('script carries the code and the limits, and quotes it safely', () => {
    const s = captureScript('a"b');
    expect(s).toContain('"a\\"b"');
    expect(s).toContain(String(BROWSER_LIMITS.maxHtmlChars));
    expect(s).toContain('ReactNativeWebView.postMessage');
  });
});
