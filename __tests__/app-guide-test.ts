/**
 * The app guide (src/engine/app-guide.ts) is what the model answers questions about the app
 * from, so it has to stay true: these tests tie it to the screens' source and the tool catalog.
 * A control renamed or removed on the chat screen, a new tool, or a changed Memory tab fails
 * here until the guide says so too.
 */
import {
  abilityLines,
  capability,
  needNotes,
  NEED_KINDS,
  aboutAppPart,
  feedbackPart,
  CAN_DO,
  CONTROLS,
  type GuideState,
  MEMORY_TABS,
  memoryTab,
} from '@/engine/app-guide';
import { ANDROID_ONLY_WORDS } from '@/engine/platform-text';
import { SECTION_NAMES } from '@/engine/settings-registry';
import { MEMORY_PAGES, TOOLS } from '@/engine/tools-logic';

declare const __dirname: string;
const fs = jest.requireActual<{ readFileSync: (p: string, enc: string) => string }>('fs');
const source = (file: string) => fs.readFileSync(`${__dirname}/../${file}`, 'utf8');

const android: GuideState = {
  os: 'android',
  online: false,
  listening: false,
  liveCamera: false,
  pictureModel: false,
  phoneSearch: false,
  locationMemory: true,
  speakAnswers: false,
  calendar: true,
  messages: true,
  email: true,
};

describe('the controls', () => {
  it('each is on the screen it names, with the text that shows it', () => {
    for (const c of CONTROLS) {
      const src = source(c.file);
      for (const mark of c.marks)
        expect({ id: c.id, found: src.includes(mark) }).toEqual({ id: c.id, found: true });
    }
  });

  it('every button label on the composer and the header belongs to a control', () => {
    const marks = CONTROLS.flatMap((c) => c.marks).join('\n');
    for (const file of ['src/features/ask/Composer.tsx', 'src/features/ask/ChatHeader.tsx']) {
      const labels = [...source(file).matchAll(/accessibilityLabel=\{t\('([^']+)'\)\}/g)].map(
        (m) => m[1],
      );
      expect(labels.length).toBeGreaterThan(2);
      for (const label of labels)
        expect({
          file,
          label,
          known: marks.includes(`accessibilityLabel={t('${label}')}`),
        }).toEqual({
          file,
          label,
          known: true,
        });
    }
  });

  it('says how the mic, camera, paperclip, menu and Listen work', () => {
    const part = aboutAppPart(android);
    expect(part).toMatch(/Microphone button.*tap it to dictate.*hold it while talking/s);
    expect(part).toMatch(/Camera button/);
    expect(part).toMatch(/Paperclip/);
    expect(part).toMatch(/More button.*Memory.*Live captions.*Settings.*About/s);
    expect(part).toMatch(/Context button.*Hearing/s);
  });

  it('names the whole top bar and the bottom row: Off the record is a button, not only a setting', () => {
    const part = aboutAppPart(android, 'controls');
    expect(part).toMatch(/Off the record button \(top left, beside the Online pill\)/);
    expect(part).toMatch(/not only a setting/);
    expect(part).toMatch(/Online pill \(top left\).*Online lookup/s);
    expect(part).toMatch(/Spoken answers button \(top right/);
    expect(part).toMatch(/Tasks button \(clock, top right\)/);
    expect(part).toMatch(/Voice chat button \(bottom right\)/);
    // The settings part no longer sends the user to a cog that is not there.
    expect(aboutAppPart(android, 'settings', 'x')).toMatch(/More, top right, then Settings/);
    expect(aboutAppPart(android, 'settings', 'x')).not.toMatch(/cog/);
  });
});

/**
 * The guide's words about where things are, tied to the screens. A control moved, renamed or
 * removed in the header or the composer fails here until the guide says so too.
 */
describe('the guide’s places and names are the screen’s', () => {
  const header = source('src/features/ask/ChatHeader.tsx');
  const rightAt = header.indexOf('<View style={styles.right}>');
  const labelStrings = (file: string) =>
    new Set([...source(file).matchAll(/\bt\('([^']+)'/g)].map((m) => m[1]));

  it('the header’s left and right sides are where the guide puts them', () => {
    expect(rightAt).toBeGreaterThan(0);
    for (const c of CONTROLS.filter((x) => x.file.endsWith('ChatHeader.tsx'))) {
      const at = Math.min(...c.marks.map((m) => header.indexOf(m)).filter((i) => i >= 0));
      if (c.where === 'header-left')
        expect({ id: c.id, left: at < rightAt }).toEqual({ id: c.id, left: true });
      if (c.where === 'header-right')
        expect({ id: c.id, right: at > rightAt }).toEqual({ id: c.id, right: true });
    }
    // The Online pill is the header's first control, before Off the record.
    expect(header.indexOf('<OnlineBadge')).toBeLessThan(header.indexOf("t('Off the record')"));
  });

  it('the bottom row is the composer’s', () => {
    for (const c of CONTROLS.filter((x) => x.where === 'bottom'))
      expect(c.file).toMatch(/Composer/);
  });

  it('a line says top left, top right or bottom only for a control that is there', () => {
    const WHERE: Record<string, RegExp> = {
      'header-left': /top left/i,
      'header-right': /top right/i,
      bottom: /bottom|message box/i,
    };
    for (const c of CONTROLS) {
      if (!['header-left', 'header-right', 'bottom'].includes(c.where) || !c.says) continue;
      // The place in the first brackets after the control's own name is the control's.
      const said = /^[^(]*\(([^)]*)\)/.exec(c.says)?.[1] ?? c.says;
      for (const [where, re] of Object.entries(WHERE))
        if (re.test(said)) expect({ id: c.id, says: where }).toEqual({ id: c.id, says: c.where });
      expect({ id: c.id, has: WHERE[c.where].test(c.says) }).toEqual({ id: c.id, has: true });
    }
  });

  it('every name a line uses is a label the screen shows (t(…)), and the line uses it', () => {
    for (const c of CONTROLS) {
      const shown = labelStrings(c.file);
      const everywhere = new Set([
        ...labelStrings('src/features/ask/ChatHeader.tsx'),
        ...labelStrings('src/features/ask/Composer.tsx'),
        ...labelStrings('src/features/ask/ScreenGrabBar.tsx'),
        'Online',
      ]);
      for (const label of c.labels ?? []) {
        expect({ id: c.id, label, shown: shown.has(label) || everywhere.has(label) }).toEqual({
          id: c.id,
          label,
          shown: true,
        });
        if (c.says)
          expect({
            id: c.id,
            label,
            said: c.says.includes(label) || (c.ios ?? '').includes(label),
          }).toMatchObject({ said: true });
      }
    }
  });

  it('every button the header and composer show belongs to a control', () => {
    const known = CONTROLS.flatMap((c) => [...c.marks, ...(c.labels ?? [])]).join('\n');
    for (const file of ['src/features/ask/Composer.tsx', 'src/features/ask/ChatHeader.tsx']) {
      // The first t() string after each accessibilityLabel: the button's name (a ternary's other
      // branch is the same button's other state).
      const names = [...source(file).matchAll(/accessibilityLabel=\{[^}]*?t\('([^']+)'/g)].map(
        (m) => m[1],
      );
      expect(names.length).toBeGreaterThan(4);
      for (const name of names)
        expect({
          file,
          name,
          known: known.includes(name) || known.includes(name.split(',')[0]),
        }).toEqual({
          file,
          name,
          known: true,
        });
    }
  });

  it('settings text that says where Off the record is, says the header’s top left', () => {
    const registry = source('src/engine/settings-registry.ts');
    for (const m of registry.matchAll(
      /[^.\n]*Off the record[^.\n]*(top (?:left|right)|menu)[^.\n]*/g,
    ))
      expect(m[0]).toMatch(/top left/);
    expect(registry).not.toMatch(/Also in the menu at the top left/);
  });
});

describe('the Memory pages', () => {
  it("are the Memory screen's tabs, with the same labels", () => {
    const src = source('src/app/memory/index.tsx');
    const tabs = [...src.matchAll(/\{ id: '(\w+)', label: '([^']+)' \}/g)].map((m) => ({
      tab: m[1],
      label: m[2],
    }));
    expect(tabs.length).toBeGreaterThan(3);
    expect(MEMORY_TABS.map(({ tab, label }) => ({ tab, label }))).toEqual(tabs);
  });

  it('every page show_saved offers opens a tab', () => {
    for (const page of MEMORY_PAGES) {
      const { tab } = memoryTab(page);
      expect(MEMORY_TABS.find((t) => t.page === page)?.tab).toBe(tab);
    }
    expect(memoryTab('people')).toEqual({ tab: 'people', label: 'People' });
    expect(memoryTab('facts')).toEqual({ tab: 'you', label: 'You' });
  });
});

describe('what it can do', () => {
  it('covers every catalog tool exactly once, and names no tool that is gone', () => {
    const names = TOOLS.map((t) => t.name);
    const listed = CAN_DO.flatMap((a) => a.tools);
    expect(names.filter((n) => !listed.includes(n))).toEqual([]);
    expect(listed.filter((n) => !names.includes(n))).toEqual([]);
    expect(listed.filter((n, i) => listed.indexOf(n) !== i)).toEqual([]);
  });

  it('follows what is switched on and installed now', () => {
    const off = abilityLines(android).join('\n');
    expect(off).toMatch(
      /NOT DOWNLOADED YET \(one-time, 0\.7 GB\): say so and offer it, Settings → Make pictures: draw a new picture/,
    );
    expect(off).toMatch(/research a topic.*\(Online lookup is off/);
    expect(off).toMatch(/\(the live camera is off now\)/);
    expect(off).toMatch(/\(Phone search is off/);
    const on = abilityLines({
      ...android,
      online: true,
      liveCamera: true,
      listening: true,
      pictureModel: true,
      phoneSearch: true,
    }).join('\n');
    expect(on).not.toMatch(/is off|off now|not downloaded/);
    expect(aboutAppPart({ ...android, online: true })).toMatch(/Now: Online lookup on, Listen off/);
  });

  it('the iPhone is offered only what its app has, in its own words', () => {
    const part = aboutAppPart({ ...android, os: 'ios' });
    expect(part).not.toMatch(ANDROID_ONLY_WORDS);
    expect(part).not.toMatch(/Ear button|routines:|draw a new picture|phone controls/);
    expect(part).toMatch(/This is the iPhone app: the live camera sees only while the app is open/);
    expect(part).toMatch(/Seeing switch/);
    expect(part).not.toMatch(/Live memory|storage while it is on/);
    expect(part).toMatch(/Microphone button/);
  });
});

describe('a capability question ("can you make images, edit photos?") is answered from the data', () => {
  const abilities = (os: 'android' | 'ios', pictureModel = false) =>
    aboutAppPart({ ...android, os, pictureModel }, 'abilities');

  it('Android says yes to drawing and editing, and offers the download when it is missing', () => {
    const part = abilities('android');
    expect(part).toMatch(
      /NOT DOWNLOADED YET \(one-time, 0\.7 GB\).*: draw a new picture on the phone/,
    );
    expect(part).toMatch(/say so and offer it/);
    expect(part).toMatch(/edit it \(rotate, crop[^)]*erase something/);
    expect(part).toMatch(/Asked if you can do something: yes if listed/);
    expect(part).not.toMatch(/no photo editing|no picture drawing/);
    expect(abilities('android', true)).not.toMatch(/NOT DOWNLOADED YET/);
  });

  it('the iPhone says what it cannot do, so it does not offer it', () => {
    const part = abilities('ios');
    expect(part).not.toMatch(/draw a new picture|erase something/);
    expect(part).toMatch(/no photo editing and no picture drawing/);
  });

  it('every tool in the catalog has a capability, with a state, on both platforms', () => {
    const states = ['ready', ...NEED_KINDS];
    for (const os of ['android', 'ios'] as const) {
      const off = { ...android, os, online: false, pictureModel: false, phoneSearch: false };
      for (const t of TOOLS) {
        const c = capability(t.name, off);
        if (!c) throw new Error(`${t.name} has no line in CAN_DO, so no capability or state`);
        expect(states).toContain(c.state);
        if (c.state !== 'ready') expect(c.what).toBeTruthy();
      }
    }
  });

  it('the state follows the phone: ready, a download, a switch, or not on this platform', () => {
    expect(capability('make_picture', { ...android, pictureModel: true })?.state).toBe('ready');
    expect(capability('make_picture', android)?.state).toBe('download');
    expect(capability('make_picture', { ...android, os: 'ios' })?.state).toBe('unavailable');
    expect(capability('research', { ...android, online: false })?.state).toBe('setting');
    expect(capability('calendar', { ...android, calendar: false })?.state).toBe('permission');
    expect(capability('edit_photo', android)?.state).toBe('ready');
    expect(capability('edit_photo', { ...android, os: 'ios' })?.says).not.toMatch(/erase/);
    expect(capability('routine', { ...android, os: 'ios' })?.state).toBe('unavailable');
  });
});

describe('what an answer about the app left out', () => {
  it('adds the download offer when the answer speaks of a feature waiting on one', () => {
    const a = 'I can generate pictures you ask for, and I can edit images like cropping.';
    expect(needNotes(a, android)).toEqual([
      expect.stringMatching(/needs a one-time 0\.7 GB download.*Want me to start it/),
    ]);
    // Already said, installed, off the phone, or not about it: nothing added.
    expect(needNotes('Pictures need the download first.', android)).toEqual([]);
    expect(needNotes('Picture making is in the downloaded files.', android)).toHaveLength(1);
    expect(needNotes(a, { ...android, pictureModel: true })).toEqual([]);
    expect(needNotes(a, { ...android, os: 'ios' })).toEqual([]);
    expect(needNotes('I can set alarms and timers.', android)).toEqual([]);
  });
});

describe('the prompt part', () => {
  it('lists the Settings parts from the settings registry and asks for an answer in its own words', () => {
    const part = aboutAppPart(android);
    for (const name of Object.values(SECTION_NAMES)) expect(part).toContain(name);
    expect(part).toMatch(/in plain words for someone who is not technical, and say where to tap/);
    // A follow-up carries on instead of repeating.
    expect(part).toMatch(/if this chat already gave some, go on with others/);
    // Not covered: say so, never guess.
    expect(part).toMatch(/say you don't know rather than guess/);
  });

  it('stays short: it is read on the phone before the first word of the answer', () => {
    // Wave 2 added file actions, files from answers, the screen bar, calls and the keyboard
    // (5600), automations, the reminders list, smart home and health, and the record of what
    // Sidekick did, several requests in one: 6281 with all of wave 2 (1.0.3); see
    // prompt-sizes-test.ts.
    // 6480 with the phone's state and controls, Sidekick's own state (5 Dec) and Live captions; 6776 with the camera's controls and shots by asking and meeting notes.
    // 7218 with the whole top bar and bottom row named and a trip line (10 Dec).
    expect(aboutAppPart(android).length).toBeLessThan(7650); // 7631 with the run_js tool named (13 Dec)
    // 7446 with the links line (10 Dec, general assistant).;
  });

  it('brings only the half the model said the question is about', () => {
    const can = aboutAppPart(android, 'abilities');
    expect(can).toMatch(/You can:/);
    expect(can).not.toMatch(/Chat screen:|Microphone button/);
    expect(can).toMatch(/Now: Online lookup off/);
    const how = aboutAppPart(android, 'controls');
    expect(how).toMatch(/Microphone button/);
    expect(how).toMatch(/Memory screen pages: You /);
    expect(how).not.toMatch(/You can:/);
    // 3905 with all of wave 2 (1.0.3).
    // 4064 with the phone's state and controls and Sidekick's own state (5 Dec).
    // 4278 with the trip line (10 Dec).
    expect(can.length).toBeLessThan(4730); // 4704 with the run_js tool named (13 Dec)
    // 3041 with all of wave 2 (1.0.3).
    // 3607 with the whole top bar and bottom row named (10 Dec).
    expect(how.length).toBeLessThan(3770);
    expect(aboutAppPart(android, 'both')).toBe(aboutAppPart(android));
  });

  it('for a settings question it carries the settings it is given, not the rest', () => {
    const part = aboutAppPart(android, 'settings', 'Privacy: Online lookup (off)');
    expect(part).toMatch(/Your settings and their values now.*\nPrivacy: Online lookup \(off\)\n/s);
    expect(part).toMatch(/You can change any of them when asked/);
    expect(part).not.toMatch(/You can:|Microphone button/);
  });
});

describe('feedback about the app', () => {
  it('the model is told the facts and to promise nothing', () => {
    const part = feedbackPart(true);
    expect(part).toMatch(/nothing about it is saved or sent/);
    expect(part).toMatch(/you cannot change how you work/);
    expect(part).toMatch(/Promise nothing/);
    expect(part).toMatch(/Settings → About Sidekick → Send feedback/);
    expect(feedbackPart(false)).not.toMatch(/Send feedback/);
  });
});
