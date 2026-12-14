/**
 * A static check: every word the screens print goes through t() (src/i18n), so it is shown in the
 * phone's language. Fails on text written straight into JSX (`<AppText>Save</AppText>`,
 * `{ok ? 'Yes' : 'No'}`) and on a text prop (title, label, placeholder, accessibilityLabel, …)
 * given a string on a tag that does not translate it (see TRANSLATING in scripts/i18n-strings.ts).
 * Covers src/app and src/features, the chat (src/features/ask) included.
 * Wrap the text: `{t('Save')}`, or with values `{t('Kept since {date}', { date })}`.
 */
import { readFileSync } from 'fs';

import { scanJsx, screenFiles } from '../scripts/i18n-strings';

/** Text that is not a sentence of ours to translate, with the reason. Key: "file: text". */
const ALLOWED: Record<string, string> = {
  'app/about/index.tsx: Sidekick': 'the product name, followed by the version number',
  'features/ask/AskBar.tsx: Sidekick': 'the product name, the docked bar’s heading',
};

describe('screens print only translated text', () => {
  it('has no raw English in JSX', () => {
    const found: string[] = [];
    for (const file of screenFiles()) {
      const rel = file.replace(/^.*\/src\//, '');
      for (const r of scanJsx(readFileSync(file, 'utf8')).raw) {
        if (ALLOWED[`${rel}: ${r.text}`] || ALLOWED[`${rel}: *`]) continue;
        found.push(`${rel}:${r.line}  ${r.kind}  ${r.text}`);
      }
    }
    if (found.length)
      throw new Error(
        `Text written straight into the screens (wrap it in t(), see this test's header):\n  ${found.join('\n  ')}`,
      );
  });

  it('sees the cases it exists for', () => {
    const { raw, translated } = scanJsx(
      `const a = <View><AppText>Hello there</AppText>{ok ? 'Yes sir' : null}` +
        `<Button title="Save it" /><TextInput placeholder="Write now" /></View>;`,
    );
    expect(raw.map((r) => r.text)).toEqual(['Hello there', 'Yes sir', 'Write now']);
    expect(translated).toEqual(['Save it']);
  });
});
