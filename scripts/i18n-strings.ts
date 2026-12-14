/**
 * Every piece of the app's own text that goes through the strings layer (src/i18n), found in the
 * source: what __tests__/i18n-test.ts holds each language's table to.
 *   - t('…') calls with the text written in the call;
 *   - <Page title="…"> and <Section title="…"> (translated inside those components);
 *   - the settings registry's row names and one-liners, and the settings pages' names and one-liners
 *     (translated in features/settings/registry-text.ts);
 *   - the backup page's failure texts (shown through t()).
 */
import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';
import ts from 'typescript';

import { FAILURE_TEXT } from '@/backup/backup-logic';
import { PAGES } from '@/engine/settings-detail';
import { REGISTRY } from '@/engine/settings-registry';
import { sentence } from '@/features/settings/registry-text';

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
  for (const m of code.matchAll(/(?<![\w.])tx?\(\s*'((?:[^'\\\n]|\\.)+)'/g))
    out.push(unquote(m[1]));
  for (const m of code.matchAll(/(?<![\w.])tx?\(\s*"((?:[^"\\\n]|\\.)+)"/g))
    out.push(unquote(m[1]));
  for (const m of code.matchAll(/<(?:Page|Section)\s+title="([^"{}]+)"/g)) out.push(m[1]);
  return out;
}

/**
 * The components that put a prop's text through t() themselves: `<Button title="Save">` is shown
 * translated, so "Save" needs a translation in every language. A text prop on any other tag
 * (a native Text, TextInput, Pressable) is NOT translated: it must be written t('…') there.
 */
export const TRANSLATING: Readonly<Record<string, readonly string[]>> = {
  Button: ['title', 'accessibilityLabel'],
  TextButton: ['title', 'accessibilityLabel'],
  ActionRow: ['label', 'hint'],
  Page: ['title'],
  Section: ['title'],
  Sheet: ['title'],
  TextField: ['label', 'placeholder', 'accessibilityLabel'],
  ListRow: ['title', 'supporting'],
  OptionItem: ['label', 'supporting'],
  ChoiceRow: ['label', 'hint'],
  PickerRow: ['label', 'hint'],
  SwitchRow: ['title', 'supporting'],
  Row: ['label', 'hint'],
  NavRow: ['label', 'hint'],
  SliderRow: ['label', 'hint'],
  IconButton: ['accessibilityLabel'],
  Segmented: ['accessibilityLabel'],
  ProgressBar: ['label'],
  Toggle: ['accessibilityLabel', 'accessibilityHint'],
  // The chat's own small components, which put the text through t() themselves.
  Btn: ['label'],
  Action: ['label'],
  MiniSwitch: ['label', 'hint'],
};

/** Props that carry words for a person to read or hear. */
const TEXT_PROPS = new Set([
  'title',
  'label',
  'supporting',
  'hint',
  'placeholder',
  'message',
  'caption',
  'accessibilityLabel',
  'accessibilityHint',
]);

/** Words to translate: two letters in a row, and not an address or a code written as an example. */
const HAS_WORDS = /^(?![\w.:/@-]*[.:/][\w.:/@-]*$)(?=.*\p{L}{2})/su;

export type RawText = { line: number; kind: string; text: string };

const flat = (s: string) => s.replace(/\s+/g, ' ').trim();

/** Text written straight into a screen's JSX where it is not translated (and text props on tags that don't translate them). */
export function scanJsx(code: string): { translated: string[]; raw: RawText[] } {
  const sf = ts.createSourceFile('x.tsx', code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const translated: string[] = [];
  const raw: RawText[] = [];
  const at = (n: ts.Node) => sf.getLineAndCharacterOfPosition(n.getStart()).line + 1;
  /** Literal text a child expression would print: strings in its own value positions. */
  const literals = (e: ts.Expression, out: ts.Node[] = []): ts.Node[] => {
    if (ts.isParenthesizedExpression(e)) return literals(e.expression, out);
    if (ts.isStringLiteral(e) || ts.isNoSubstitutionTemplateLiteral(e)) out.push(e);
    else if (ts.isTemplateExpression(e)) out.push(e);
    else if (ts.isConditionalExpression(e)) {
      literals(e.whenTrue, out);
      literals(e.whenFalse, out);
    } else if (ts.isBinaryExpression(e)) {
      const op = e.operatorToken.kind;
      if (
        op === ts.SyntaxKind.AmpersandAmpersandToken ||
        op === ts.SyntaxKind.BarBarToken ||
        op === ts.SyntaxKind.QuestionQuestionToken
      )
        literals(e.right, out);
    }
    return out;
  };
  const wordsOf = (n: ts.Node): string => {
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) return n.text;
    if (ts.isTemplateExpression(n))
      return [n.head.text, ...n.templateSpans.map((sp) => sp.literal.text)].join(' ');
    return '';
  };
  (function visit(n: ts.Node) {
    if (ts.isJsxText(n) && HAS_WORDS.test(n.text))
      raw.push({ line: at(n), kind: 'text', text: flat(n.text) });
    if (
      ts.isJsxExpression(n) &&
      n.expression &&
      (ts.isJsxElement(n.parent) || ts.isJsxFragment(n.parent))
    )
      for (const lit of literals(n.expression))
        if (HAS_WORDS.test(wordsOf(lit)))
          raw.push({ line: at(lit), kind: 'expr', text: flat(wordsOf(lit)) });
    if (ts.isJsxAttribute(n) && n.initializer && TEXT_PROPS.has(n.name.getText())) {
      const prop = n.name.getText();
      const tag = (n.parent.parent as ts.JsxOpeningLikeElement).tagName.getText();
      const mine = TRANSLATING[tag]?.includes(prop);
      const given = ts.isStringLiteral(n.initializer)
        ? [n.initializer]
        : ts.isJsxExpression(n.initializer) && n.initializer.expression
          ? literals(n.initializer.expression)
          : [];
      for (const lit of given) {
        const text = wordsOf(lit);
        if (!HAS_WORDS.test(text)) continue;
        // A template has values in it, so the component cannot look the whole up: use t('… {x}', { x }).
        if (mine && !ts.isTemplateExpression(lit)) translated.push(text);
        else raw.push({ line: at(lit), kind: `${tag} ${prop}`, text: flat(text) });
      }
    }
    // A message kept in state to show later: setMsg('Saved.') prints English as written.
    if (
      ts.isCallExpression(n) &&
      ts.isIdentifier(n.expression) &&
      /^set(Msg|Message|Note|Notice|Error|Problem|Status|Hint|Info|Result|Reply)$/.test(
        n.expression.text,
      )
    )
      for (const arg of n.arguments)
        for (const lit of literals(arg))
          if (HAS_WORDS.test(wordsOf(lit)))
            raw.push({ line: at(lit), kind: n.expression.text, text: flat(wordsOf(lit)) });
    ts.forEachChild(n, visit);
  })(sf);
  return { translated, raw };
}

/** The screens' and components' source files, the chat's (src/features/ask) included. */
export function screenFiles(): string[] {
  return sources(ROOT).filter((f) => {
    const rel = f.slice(ROOT.length + 1).replace(/\\/g, '/');
    // bench.tsx is the developer speed test: raw engineering labels, never shown to an owner.
    return /\.tsx$/.test(f) && /^(app|features)\//.test(rel) && rel !== 'app/bench.tsx';
  });
}

export function appStrings(): string[] {
  const all = new Set<string>();
  for (const file of sources(ROOT))
    for (const s of stringsIn(readFileSync(file, 'utf8'))) all.add(s);
  for (const file of screenFiles())
    for (const s of scanJsx(readFileSync(file, 'utf8')).translated) all.add(s);
  for (const def of REGISTRY) {
    all.add(def.name);
    if (def.nameIos) all.add(def.nameIos);
    // The row's one line, as a sentence (registry-text.ts st()).
    all.add(sentence(def.desc));
    if (def.descIos) all.add(sentence(def.descIos));
  }
  for (const p of Object.values(PAGES)) {
    all.add(p.name);
    all.add(p.desc);
    if (p.descIos) all.add(p.descIos);
  }
  for (const text of Object.values(FAILURE_TEXT)) all.add(text);
  return [...all].sort();
}
