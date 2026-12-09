/**
 * The app guide (src/engine/app-guide.ts) is what the model answers questions about the app
 * from, so it has to stay true: these tests tie it to the screens' source and the tool catalog.
 * A control renamed or removed on the chat screen, a new tool, or a changed Memory tab fails
 * here until the guide says so too.
 */
import {
  abilityLines,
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
    expect(part).toMatch(/Menu button.*New chat.*Memory.*Off the record/s);
    expect(part).toMatch(/Context button.*Hearing/s);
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
    expect(off).toMatch(/draw a new picture.*\(the picture model is not downloaded: Settings/);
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
    expect(aboutAppPart(android).length).toBeLessThan(6800);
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
    expect(can.length).toBeLessThan(4250);
    // 3041 with all of wave 2 (1.0.3).
    expect(how.length).toBeLessThan(3210);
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
