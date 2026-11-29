import type { Settings } from '@/engine/settings';
import { REGISTRY, settingById } from '@/engine/settings-registry';

/**
 * A setting's name and one-line description for its row, taken from the settings registry
 * (settings-registry.ts): the screen and the assistant ("turn on …" by voice or chat) then use the
 * same words. The registry's descriptions are written lower-case without a full stop; here they
 * become a sentence.
 */
export function settingText(key: keyof Settings): { label: string; hint: string } {
  const def = REGISTRY.find((d) => d.key === key);
  if (!def) return { label: String(key), hint: '' };
  return { label: def.name, hint: sentence(def.desc) };
}

const sentence = (desc: string) => {
  const d = desc.trim();
  const s = d.charAt(0).toUpperCase() + d.slice(1);
  return !s || /[.!?]$/.test(s) ? s : `${s}.`;
};

/** The registry's one-line description of a setting or action, by its id, as a sentence. */
export const settingDesc = (id: string) => sentence(settingById(id)?.desc ?? '');
