import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

import { screenLines, STATUS_PARTS } from '@/engine/app-status-logic';
import { toolByName } from '@/engine/tools-logic';
import { OnScreen, ON_SCREEN_LINE_MAX, ON_SCREEN_MAX } from '@/ui/on-screen';

describe('the on-screen list', () => {
  it('holds what is drawn, changes it in place and drops it when it goes', () => {
    const o = new OnScreen();
    o.set('status', 'Status line: Thinking…');
    o.set('sheet:Voice', 'Sheet open: "Voice"');
    expect(o.lines()).toEqual(['Status line: Thinking…', 'Sheet open: "Voice"']);
    o.set('status', 'Status line: Done');
    expect(o.lines()).toEqual(['Sheet open: "Voice"', 'Status line: Done']);
    o.set('sheet:Voice', null);
    o.set('status', '');
    expect(o.lines()).toEqual([]);
  });

  it('keeps lines short and the list small', () => {
    const o = new OnScreen();
    o.set('long', 'x'.repeat(1000));
    expect(o.lines()[0].length).toBeLessThanOrEqual(ON_SCREEN_LINE_MAX);
    for (let i = 0; i < ON_SCREEN_MAX + 10; i++) o.set(`k${i}`, `line ${i}`);
    expect(o.lines()).toHaveLength(ON_SCREEN_MAX);
    expect(o.lines().at(-1)).toBe(`line ${ON_SCREEN_MAX + 9}`);
  });

  it('remembers the route and clears it all', () => {
    const o = new OnScreen();
    o.setPath('/settings/camera');
    o.set('a', 'x');
    expect(o.route).toBe('/settings/camera');
    o.clear();
    expect(o.route).toBeNull();
    expect(o.lines()).toEqual([]);
  });
});

describe('the help tool’s screen part', () => {
  it('is a part of the tool and says what is showing', () => {
    expect([...STATUS_PARTS]).toContain('screen');
    expect(toolByName('help')?.args.about.values).toContain('screen');
    const text = screenLines({
      where: 'The user is on the Settings › Camera & audio screen.',
      values: ['Speak answers: On', 'Voice: Natural'],
      pieces: ['Dialog open: Delete? [Cancel / Delete]'],
      notes: ['In the chat now: Card: Updated [Not now]'],
    }).join('\n');
    expect(text).toContain('Settings › Camera & audio');
    expect(text).toContain('Speak answers: On; Voice: Natural');
    expect(text).toContain('Dialog open: Delete?');
    expect(text).toContain('Card: Updated');
  });

  it('says plainly when nothing is showing, and that the chat is the default screen', () => {
    const text = screenLines({ where: '', values: [], pieces: [], notes: [] }).join('\n');
    expect(text).toContain('chat screen');
    expect(text).toContain('No banner, status line, error, sheet or dialog is showing.');
  });
});

describe('every banner, sheet, dialog, toast and error text is on the list', () => {
  const ROOT = join(__dirname, '..', 'src');
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((f) => {
      const p = join(dir, f);
      return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(f) ? [p] : [];
    });
  const all = files(ROOT).map((p) => ({ p: p.slice(ROOT.length + 1), s: readFileSync(p, 'utf8') }));
  const code = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const registers = (s: string) => /\buseOnScreen\(/.test(s);

  it('each full-screen Modal registers itself (a new one must be added here and register)', () => {
    const modals = all.filter((f) => /<Modal\b/.test(code(f.s))).map((f) => f.p);
    expect(modals.sort()).toEqual([
      'features/ask/AskScreen.tsx',
      'features/ask/PhotoGroup.tsx',
      'features/ask/ScreenCrop.tsx',
      'features/ask/VideoAttachment.tsx',
      'features/media/MomentPlayer.tsx',
      'features/screen/ScreenDisclosure.tsx',
      'ui/Dialog.tsx',
      'ui/Sheet.tsx',
    ]);
    for (const f of all.filter((x) => modals.includes(x.p))) expect(registers(f.s)).toBe(true);
  });

  it('a file that draws a banner registers it', () => {
    const banners = all.filter(
      (f) =>
        f.p.endsWith('.tsx') &&
        /\b(styles\.)?\w*[bB]anner\w*\s*[,=:}]|<\w*Banner\b/.test(code(f.s)),
    );
    expect(banners.length).toBeGreaterThan(0);
    for (const f of banners) expect([f.p, registers(f.s)]).toEqual([f.p, true]);
  });

  it('a file that draws error text registers it (or hands its words to a sheet)', () => {
    const errors = all.filter((f) => f.p.endsWith('.tsx') && /tone="danger"/.test(code(f.s)));
    expect(errors.length).toBeGreaterThan(0);
    for (const f of errors)
      expect([f.p, registers(f.s) || /\bsummary=/.test(f.s)]).toEqual([f.p, true]);
  });

  it('there is no toast or snackbar: a new one must be recorded first', () => {
    const toasts = all.filter((f) => /\bToast\w*|\bSnackbar\w*/.test(code(f.s))).map((f) => f.p);
    expect(toasts).toEqual([]);
  });

  it('the chat screen registers its status line', () => {
    const ask = all.find((f) => f.p === 'features/ask/AskScreen.tsx')!;
    expect(ask.s).toMatch(/useOnScreen\(\s*'chat:status'/);
  });
});
