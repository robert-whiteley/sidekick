import { botPage } from '@/web/link-logic';
import { extractPage } from '@/web/page-logic';
import { parseRobots, robotsAllows, robotsPath, robotsUrl } from '@/web/robots';

jest.mock('expo-network', () => ({ getNetworkStateAsync: jest.fn() }));
jest.mock('@/memory/store', () => ({ listSpeakers: jest.fn(async () => []) }));
jest.mock('@/engine/settings', () => ({ getSettings: jest.fn() }));
jest.mock('@/engine/llm', () => ({
  askLlm: jest.fn(),
  askLlmAside: jest.fn(),
  askLlmSide: jest.fn(),
  cancelLlm: jest.fn(),
  ensureLlm: jest.fn(),
}));

// eslint-disable-next-line import/first
import { clearRobotsCache, mayRead, readSource } from '@/web/research';

const TXT = `
User-agent: *
Disallow: /private/
Allow: /private/open
Disallow: /*.pdf$

User-agent: SidekickApp
Disallow: /nope
`;

describe('robots.txt', () => {
  it('uses the group that names the app, else the star group', () => {
    const named = parseRobots(TXT);
    expect(robotsAllows(named, '/nope/page')).toBe(false);
    expect(robotsAllows(named, '/private/x')).toBe(true);
    const star = parseRobots(TXT, 'otherbot');
    expect(robotsAllows(star, '/private/x')).toBe(false);
    expect(robotsAllows(star, '/private/open')).toBe(true); // the longer Allow wins
    expect(robotsAllows(star, '/a/b.pdf')).toBe(false);
    expect(robotsAllows(star, '/a/b.pdf?x=1')).toBe(true);
    expect(robotsAllows(parseRobots('User-agent: *\nDisallow:'), '/anything')).toBe(true);
    expect(robotsAllows(parseRobots(''), '/x')).toBe(true);
  });
  it('addresses', () => {
    expect(robotsUrl('https://a.org/x/y?q=1')).toBe('https://a.org/robots.txt');
    expect(robotsUrl('http://a.org/')).toBeNull();
    expect(robotsPath('https://a.org/x/y?q=1')).toBe('/x/y?q=1');
  });
  it('mayRead asks once per host and keeps the answer', async () => {
    clearRobotsCache();
    const get = jest.fn(async () => 'User-agent: *\nDisallow: /secret');
    expect(await mayRead('https://a.org/open', get)).toBe(true);
    expect(await mayRead('https://a.org/secret/x', get)).toBe(false);
    expect(get).toHaveBeenCalledTimes(1);
    expect(await mayRead('https://b.org/x', async () => null)).toBe(true); // no file
    expect(await mayRead('http://c.org/x', get)).toBe(false); // not https
  });
  it('readSource uses the reader that does the whole job when it is given', async () => {
    const text = await readSource(
      { name: 'w', title: 't', url: 'https://a.org/x', text: '' },
      { json: async () => null, page: async () => '<p>unused</p>', read: async () => 'page text' },
    );
    expect(text).toBe('page text');
  });
});

describe('bot pages and tables', () => {
  it('a challenge page is not a page; a long article that mentions a captcha is', () => {
    expect(botPage('<title>Just a moment...</title><div id="challenge-platform"></div>', 30)).toBe(
      true,
    );
    expect(
      botPage(
        '<script src="https://www.google.com/recaptcha"></script><div class="g-recaptcha"></div>',
        100,
      ),
    ).toBe(true);
    expect(botPage('<title>How to pass a captcha</title><p>g-recaptcha</p>', 9000)).toBe(false);
    expect(botPage('<title>Christmas markets</title><p>text</p>', 100)).toBe(false);
  });
  it('table rows are read as lines with their cells side by side, names that are links kept', () => {
    const html = `<html><body><article><h1>Largest markets</h1>
      <p>${'The list below ranks the markets by visitors a year. '.repeat(10)}</p>
      <table><tr><th>Market</th><th>City</th><th>Visitors</th></tr>
      <tr><td><a href="/x">Cologne</a></td><td>Cologne</td><td>4 million</td></tr>
      <tr><td><a href="/y">Nuremberg</a></td><td>Nuremberg</td><td>2 million</td></tr></table></article></body></html>`;
    const t = extractPage(html).text;
    expect(t).toContain('Cologne | Cologne | 4 million');
    expect(t).toContain('Nuremberg | Nuremberg | 2 million');
  });
});
