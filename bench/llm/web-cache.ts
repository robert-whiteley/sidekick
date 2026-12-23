/**
 * The web for the online-lookup bench (bench/llm/lookup.ts): the app's own search code runs, and
 * every address it asks for is fetched once, for real, and kept in BENCH_DIR/web.json with what
 * came back and how long it took. Later rounds (run.sh asks jest again after each model round)
 * and the scoring run read the kept copy, so a case's prompt is the same in every round and the
 * score does not move with the web between rounds.
 *
 * Requests carry what the app's carry (net.ts privateFetch): the app's User-Agent and nothing
 * else about anyone. Wikimedia answers a busy shared address with 429: those wait and are asked
 * again a few times (a phone has its own address and the app's per-minute window, rate-limit.ts).
 * What still failed is kept as failed, so every round sees the same web; LOOKUP_WEB_REPAIR=1 asks
 * those again (run it before the answers are asked, never in the middle of a run).
 */
import { execFile } from 'child_process';
import { existsSync, readFileSync, writeFileSync } from 'fs';

import type { Getters } from '@/web/lookup';
import { LOOKUP_TIMEOUT_MS, USER_AGENT } from '@/web/lookup-logic';

import { missingIsAnswer } from '@/web/reference-logic';

import { benchDir } from './replay';

/**
 * Node's own fetch, in a child process: under jest the app's preset puts a stand-in in its place.
 * The app's time limit (LOOKUP_TIMEOUT_MS): a source slower than that gives the app nothing.
 * NODE_USE_ENV_PROXY lets it go through a proxy where the machine has one (a cloud session).
 */
const FETCH_SCRIPT = `
const [url, ua, accept, limit] = process.argv.slice(1);
const ctl = new AbortController();
const timer = setTimeout(() => ctl.abort(), Number(limit));
const t0 = Date.now();
const done = (o) => { clearTimeout(timer); process.stdout.write(JSON.stringify({ ...o, ms: Date.now() - t0 }), () => process.exit(0)); };
fetch(url, { signal: ctl.signal, headers: { 'User-Agent': ua, 'Api-User-Agent': ua, Accept: accept } })
  .then(async (r) => done({ status: r.status, body: await r.text() }))
  .catch(() => done({ status: 0, body: '' }));
`;

/**
 * BENCH_WEB_FAKE=1: made-up replies instead of the web, to check a bench's own code on a
 * machine that cannot reach it (nothing about the web is scored then).
 */
function fakeWeb(url: string): Kept {
  const topic = decodeURIComponent(
    (/srsearch=([^&]+)|[?&]q=([^&]+)|titles=([^&]+)/.exec(url) ?? [])[1] ?? 'topic',
  ).replace(/\+/g, ' ');
  const para = `The ${topic} began in 2022 and by October 2025 talks had opened in Doha with mediators present. Officials said the ceasefire collapsed after two days, and by March 2026 aid convoys reached the northern district again. `;
  if (/list=search/.test(url))
    return {
      status: 200,
      ms: 120,
      body: JSON.stringify({
        query: { search: [1, 2, 3].map((i) => ({ title: `Topic ${i}`, snippet: para })) },
      }),
    };
  if (/prop=extracts/.test(url))
    return {
      status: 200,
      ms: 200,
      body: JSON.stringify({ query: { pages: [{ extract: `${para}\n${para}\n${para}` }] } }),
    };
  if (/duckduckgo\.com\/\?q=/.test(url))
    return {
      status: 200,
      ms: 150,
      body: JSON.stringify({
        AbstractText: para,
        AbstractURL: 'https://example.org/a',
        Heading: 'Topic',
      }),
    };
  if (/\.xml|rss|gdelt/.test(url)) return { status: 0, ms: 0, body: '' };
  return {
    status: 200,
    ms: 300,
    body: `<html><body><article><p>${para.repeat(4)}</p><p>${para.repeat(3)}</p></article></body></html>`,
  };
}

function nodeFetch(url: string, accept: string, limit = LOOKUP_TIMEOUT_MS): Promise<Kept> {
  if (process.env.BENCH_WEB_FAKE) return Promise.resolve(fakeWeb(url));
  return new Promise((resolve) => {
    execFile(
      process.execPath,
      ['-e', FETCH_SCRIPT, url, USER_AGENT, accept, String(limit)],
      { env: { ...process.env, NODE_USE_ENV_PROXY: '1' }, maxBuffer: 8 << 20, timeout: 20000 },
      (err, stdout) => {
        try {
          resolve(JSON.parse(stdout));
        } catch {
          resolve({ status: 0, body: '', ms: 0 });
        }
      },
    );
  });
}

type Kept = { status: number; body: string; ms: number };

export class WebCache {
  private kept: Record<string, Kept>;
  private file: string;
  private lastWiki = 0;
  /** Addresses fetched live this run (not from the kept copy). */
  live = 0;

  /** LOOKUP_WEB_CACHE: one kept web shared by several runs (designs compared on the same pages). */
  constructor(dir = benchDir(), file = process.env.LOOKUP_WEB_CACHE) {
    this.file = file || `${dir}/web.json`;
    this.kept = existsSync(this.file) ? JSON.parse(readFileSync(this.file, 'utf8')) : {};
    // A page this machine's shared address was refused (429) or that did not answer in time is not
    // what a phone gets: asked again on a run that only fills the kept web, never between rounds.
    if (process.env.LOOKUP_WEB_REPAIR)
      for (const [url, k] of Object.entries(this.kept))
        if (k.status === 0 || k.status === 429) delete this.kept[url];
  }

  /** The addresses asked for inside the running [timed] call. */
  private touched: string[] | null = null;

  /**
   * Runs [fn] (a search, which asks for several addresses at once) and returns its result with
   * the time the web took: the slowest of its requests, each as long as it took when first
   * fetched (waits for a Wikimedia slot and 429 retries are the bench's, not counted).
   */
  async timed<T>(fn: () => Promise<T>): Promise<{ value: T; ms: number }> {
    this.touched = [];
    const value = await fn();
    const ms = Math.max(0, ...this.touched.map((u) => this.kept[u]?.ms ?? 0));
    this.touched = null;
    return { value, ms };
  }

  private async fetchOnce(url: string, accept: string, limit?: number): Promise<Kept> {
    const wiki = /wikipedia\.org|wikimedia\.org/.test(url);
    for (let attempt = 0; ; attempt++) {
      if (wiki) {
        // One Wikimedia request every 2.5 s, parallel ones queued in turn.
        const slot = Math.max(Date.now(), this.lastWiki + 2500);
        this.lastWiki = slot;
        if (slot > Date.now()) await new Promise((r) => setTimeout(r, slot - Date.now()));
      }
      try {
        // The request's own time (the child process's start is left out).
        const res = await nodeFetch(url, accept, limit);
        if (res.status === 0 && attempt < 1) continue;
        if (res.status === 429 && attempt < 6) {
          await new Promise((r) => setTimeout(r, 4000 * (attempt + 1)));
          continue;
        }
        return res;
      } catch {
        if (attempt < 1) continue;
        return { status: 0, body: '', ms: 0 };
      }
    }
  }

  /** [limit]: the request's time limit in ms (the app's lookup limit unless a page read asks more). */
  async get(url: string, accept = 'application/json', limit?: number): Promise<Kept> {
    this.touched?.push(url);
    let k = this.kept[url];
    if (!k) {
      k = await this.fetchOnce(url, accept, limit);
      this.live++;
      this.kept[url] = k;
      writeFileSync(this.file, JSON.stringify(this.kept));
    }
    return k;
  }

  /** The app's search getters (lookup.ts Getters), answered from the kept copy. */
  getters(): Getters {
    return {
      json: async (url) => {
        const k = await this.get(url);
        const missing = k.status === 404 && missingIsAnswer(url);
        if ((k.status < 200 || k.status >= 300) && !missing) return null;
        try {
          return JSON.parse(k.body);
        } catch {
          return null;
        }
      },
      text: async (url) => {
        const k = await this.get(url, 'application/rss+xml, application/xml, text/xml');
        return k.status >= 200 && k.status < 300 ? k.body : null;
      },
    };
  }
}
