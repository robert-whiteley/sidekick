import { t } from '@/i18n';
import { currentOs, type Os } from '@/engine/platform-text';
import { type PageId, PAGES, settingById } from '@/engine/settings-registry';

/**
 * The words of every settings row, from the settings registry (settings-registry.ts): a row's
 * name and its one-line description are never written on a screen, so the screen, the
 * press-and-hold sheet and the assistant ("turn on …" by voice or chat) use the same words.
 * The registry's descriptions are written lower-case without a full stop; here they become a
 * sentence. __tests__/settings-registry-test.ts fails for a row that is not backed by it.
 */

export const sentence = (desc: string) => {
  const d = desc.trim();
  const s = d.charAt(0).toUpperCase() + d.slice(1);
  return !s || /[.!?]$/.test(s) ? s : `${s}.`;
};

export type RowText = { label: string; hint: string; settingId: string };

/** A setting's row: its name, its one line and its id, by registry id. Unknown ids throw. */
export function st(id: string, os: Os = currentOs()): RowText {
  const def = settingById(id);
  if (!def) throw new Error(`no setting "${id}" in the settings registry`);
  const ios = os === 'ios';
  return {
    label: t((ios && def.nameIos) || def.name),
    hint: t(sentence((ios && def.descIos) || def.desc)),
    settingId: def.id,
  };
}

/** The registry's one-line description of a setting or action, by its id, as a sentence. */
export const settingDesc = (id: string, os: Os = currentOs()) => st(id, os).hint;

/** What the registry says on an iPhone about an Android-only action (what there is instead). */
export const iphoneNote = (id: string) => settingById(id)?.ios ?? '';

/** A row that opens a page: the page's name and one line. */
export function pageText(id: PageId, os: Os = currentOs()): { label: string; hint: string } {
  const p = PAGES[id];
  return { label: t(p.name), hint: t((os === 'ios' && p.descIos) || p.desc) };
}
