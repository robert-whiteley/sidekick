/**
 * robots.txt for the pages the app chooses to open on its own (search results it reads for a
 * research answer). A page the user pasted or shared is their own request and is not checked
 * (page.ts). The rules are read as RFC 9309 says: the group naming this app, else the "*" group;
 * the longest matching rule wins, Allow beating Disallow on a tie; "*" and "$" in a path; no file
 * (or an error other than "unreachable for good") allows everything. Pure; tested in
 * __tests__/robots-test.ts. The fetch and the per-host cache are in research.ts.
 */

/** The product token this app answers to in a robots.txt group. */
export const ROBOTS_AGENT = 'sidekickapp';

export type Rule = { allow: boolean; path: string };

/** The rules that apply to [agent] (a group that names it, else "*"). */
export function parseRobots(txt: string, agent: string = ROBOTS_AGENT): Rule[] {
  const groups: { agents: string[]; rules: Rule[] }[] = [];
  let cur: { agents: string[]; rules: Rule[] } | null = null;
  let lastWasAgent = false;
  for (const raw of txt.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, '').trim();
    const m = /^([A-Za-z-]+)\s*:\s*(.*)$/.exec(line);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const val = m[2].trim();
    if (key === 'user-agent') {
      if (!cur || !lastWasAgent) {
        cur = { agents: [], rules: [] };
        groups.push(cur);
      }
      cur.agents.push(val.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!cur) continue;
    if (key === 'allow' || key === 'disallow')
      cur.rules.push({ allow: key === 'allow', path: val });
  }
  const named = groups.filter((g) => g.agents.some((a) => a !== '*' && agent.includes(a)));
  const pick = named.length ? named : groups.filter((g) => g.agents.includes('*'));
  return pick.flatMap((g) => g.rules);
}

/** A rule's path as a matcher: "*" any run, "$" the end, otherwise the start of the path. */
function matches(rule: string, path: string): number {
  if (!rule) return -1; // an empty Disallow allows everything
  const re = new RegExp(
    `^${rule
      .replace(/[.+?^{}()|[\]\\]/g, '\\$&')
      .replace(/\*/g, '.*')
      .replace(/\\\$$|\$$/, '$')}`,
  );
  return re.test(path) ? rule.replace(/\*/g, '').length : -1;
}

/** Whether [path] (with its query) may be fetched under [rules]. */
export function robotsAllows(rules: Rule[], path: string): boolean {
  let best = -1;
  let allowed = true;
  for (const r of rules) {
    const n = matches(r.path, path);
    if (n < 0) continue;
    if (n > best || (n === best && r.allow)) {
      best = n;
      allowed = r.allow;
    }
  }
  return allowed;
}

/** The robots.txt address for a page's host, or null for an address that is not https. */
export function robotsUrl(url: string): string | null {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' ? `${u.origin}/robots.txt` : null;
  } catch {
    return null;
  }
}

/** The path and query of [url], what robots rules are matched against. */
export function robotsPath(url: string): string {
  try {
    const u = new URL(url);
    return `${u.pathname}${u.search}`;
  } catch {
    return '/';
  }
}
