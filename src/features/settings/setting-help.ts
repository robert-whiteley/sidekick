/**
 * "What does this do?" for a setting, without leaving Settings: press and hold a row (or its
 * accessibility action) and a small sheet shows the setting's description, with a field to ask
 * Sidekick a follow-up about that setting. The words come from the settings registry
 * (settings-registry.ts) when the row is a registry setting, else from the row's own text.
 * Pure parts tested in __tests__/setting-help-test.ts.
 */
import SidekickNative from '../../../modules/sidekick-native';
import { askLlmInBackground, ensureLlm } from '@/engine/llm';
import { REGISTRY, type SettingDef } from '@/engine/settings-registry';

export type SettingHelpEntry = {
  title: string;
  /** One line: what it does. */
  desc: string;
  /** The longer explanation, when there is one. */
  detail: string;
  /** What changes when it is switched on by voice (critical settings). */
  consequence: string;
};

const sentence = (t: string) => {
  const s = t.trim();
  const up = s.charAt(0).toUpperCase() + s.slice(1);
  return !up || /[.!?]$/.test(up) ? up : `${up}.`;
};
const key = (t: string) =>
  t
    .toLowerCase()
    .replace(/\(.*?\)/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** The registry setting a row shows, found by its name. */
export function registrySetting(title: string, registry: SettingDef[] = REGISTRY) {
  const k = key(title);
  return k ? registry.find((d) => key(d.name) === k) : undefined;
}

/**
 * What the sheet says about a row. Hook: once the registry carries a longer `detail` per setting
 * (branch feedback-routing), it is read here; until then the row's own full text is the detail.
 */
export function helpEntry(
  row: { title: string; text?: string | null },
  registry: SettingDef[] = REGISTRY,
): SettingHelpEntry {
  const def = registrySetting(row.title, registry);
  const own = (row.text ?? '').trim();
  const desc = def ? sentence(def.desc) : '';
  const detail = ((def as { detail?: string } | undefined)?.detail ?? '').trim() || own;
  return {
    title: row.title,
    desc: desc || own,
    detail: desc && detail !== desc ? detail : '',
    consequence: typeof def?.consequence === 'string' ? def.consequence : '',
  };
}

/** How much of an answer about one setting is written. */
export const HELP_MAX_TOKENS = 160;

/** What the model is asked: the setting's own entry is all it may answer from. */
export function helpPrompt(entry: SettingHelpEntry, question: string): string {
  const facts = [
    `Setting: ${entry.title}`,
    entry.desc ? `What it does: ${entry.desc}` : '',
    entry.detail ? `More: ${entry.detail}` : '',
    entry.consequence ? `When switched on: ${entry.consequence}` : '',
  ].filter(Boolean);
  return [
    'The user is looking at one setting of the Sidekick app and asks about it.',
    ...facts,
    'Answer in one or two short plain sentences, only from what is written above. If it does not say, say that you are not sure.',
    `Question: ${question.trim()}`,
  ].join('\n');
}

/** Asks the on-device model about a setting (waits its turn behind an answer being written). */
export async function askAboutSetting(entry: SettingHelpEntry, question: string): Promise<string> {
  await ensureLlm();
  const { text } = await askLlmInBackground(helpPrompt(entry, question), null, {
    maxTokens: HELP_MAX_TOKENS,
  });
  return text.trim();
}

const HINT_KEY = 'settings.helpHint.v1';

/** "Press and hold any setting to ask about it": shown until it was used or closed. */
export function helpHintDue(): boolean {
  try {
    return !SidekickNative.kvGet(HINT_KEY);
  } catch {
    return false;
  }
}

export function helpHintDone() {
  try {
    SidekickNative.kvSet(HINT_KEY, 'done');
  } catch {
    // Older native build: the hint shows once more.
  }
}
