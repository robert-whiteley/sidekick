import type { Settings } from '@/engine/settings';
import { REGISTRY } from '@/engine/settings-registry';

/**
 * A setting's name and one-line description for its row, taken from the settings registry
 * (settings-registry.ts): the screen and the assistant ("turn on …" by voice or chat) then use the
 * same words. The registry's descriptions are written lower-case without a full stop; here they
 * become a sentence.
 */
export function settingText(key: keyof Settings): { label: string; hint: string } {
  const def = REGISTRY.find((d) => d.key === key);
  if (!def) return { label: String(key), hint: '' };
  const desc = def.desc.trim();
  const sentence = desc.charAt(0).toUpperCase() + desc.slice(1);
  return { label: def.name, hint: /[.!?]$/.test(sentence) ? sentence : `${sentence}.` };
}
