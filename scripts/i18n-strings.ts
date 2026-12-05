/**
 * Every piece of the app's own text that goes through the strings layer (src/i18n), found in the
 * source: what __tests__/i18n-test.ts holds each language's table to.
 *   - t('…') calls with the text written in the call;
 *   - <Page title="…"> and <Section title="…"> (translated inside those components);
 *   - the settings registry's row names and the settings pages' names and one-liners
 *     (translated in features/settings/registry-text.ts);
 *   - the backup page's failure texts (shown through t()).
 */
import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

import { FAILURE_TEXT } from '@/backup/backup-logic';
import { PAGES } from '@/engine/settings-detail';
import { REGISTRY } from '@/engine/settings-registry';

const ROOT = join(__dirname, '..', 'src');

function sources(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      if (path !== join(ROOT, 'i18n', 'locales')) sources(path, out);
    } else if (/\.tsx?$/.test(name)) out.push(path);
  }
  return out;
}

const unquote = (body: string) => body.replace(/\\(['"\\])/g, '$1');

/** The strings one source file sends through the layer. */
export function stringsIn(code: string): string[] {
  const out: string[] = [];
  for (const m of code.matchAll(/(?<![\w.])t\(\s*'((?:[^'\\\n]|\\.)+)'/g)) out.push(unquote(m[1]));
  for (const m of code.matchAll(/(?<![\w.])t\(\s*"((?:[^"\\\n]|\\.)+)"/g)) out.push(unquote(m[1]));
  for (const m of code.matchAll(/<(?:Page|Section)\s+title="([^"{}]+)"/g)) out.push(m[1]);
  return out;
}

export function appStrings(): string[] {
  const all = new Set<string>();
  for (const file of sources(ROOT))
    for (const s of stringsIn(readFileSync(file, 'utf8'))) all.add(s);
  for (const def of REGISTRY) {
    all.add(def.name);
    if (def.nameIos) all.add(def.nameIos);
  }
  for (const p of Object.values(PAGES)) {
    all.add(p.name);
    all.add(p.desc);
    if (p.descIos) all.add(p.descIos);
  }
  for (const text of Object.values(FAILURE_TEXT)) all.add(text);
  return [...all].sort();
}
