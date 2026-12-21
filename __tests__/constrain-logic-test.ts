/**
 * Constrained decoding (constrain-logic.ts): each side pass the app asks gets the pattern of what
 * its reader takes, built from the real prompts, and nothing else is constrained.
 */
import { CARE_CHECK_SYSTEM, careCheckPrompt, parseCareCheck } from '@/engine/care-logic';
import { constraintFor, sorterPattern, sorterWords } from '@/engine/constrain-logic';
import {
  ASKED_SYSTEM,
  CARD_SYSTEM,
  catalogSystem,
  coldSorterSystem,
  decidePrompt,
  DECIDE_TOOLS,
  DELETE_SYSTEM,
  deletePrompt,
  keptTools,
  parseAsked,
  parseClassify,
  parseDeleteKind,
  parseReply,
  REPLY_SYSTEM,
  replyPrompt,
  saysSeveral,
  SORTER_HEAD,
} from '@/engine/decide-logic';
import {
  fillAsk,
  fillRetryPrompt,
  fillSystem,
  ROUTER_SYSTEM,
  toolByName,
  TOOLS,
} from '@/engine/tools-logic';
import { SHEET_SYSTEM } from '@/engine/sheet-query';

const whole = (pattern: string) => new RegExp(`^(?:${pattern})$`);
const NOW = new Date(2026, 11, 21, 9, 30);

describe('the sorter', () => {
  const kept = keptTools(false);
  const system = catalogSystem(kept);
  const prompt = decidePrompt('Wake me at 7');

  it('is known by its head, the kept and the short prompt alike', () => {
    expect(system.startsWith(SORTER_HEAD)).toBe(true);
    expect(coldSorterSystem(kept).startsWith(SORTER_HEAD)).toBe(true);
    expect(constraintFor(system, prompt)?.kind).toBe('sorter');
    expect(constraintFor(coldSorterSystem(kept), prompt)?.kind).toBe('sorter');
  });

  it('allows every word the prompt offers, and only those', () => {
    const words = sorterWords(system, prompt);
    for (const t of kept) expect(words).toContain(t.name);
    for (const w of ['answer', 'memory', 'lookup', 'news', 'product', 'support', 'unsafe'])
      expect(words).toContain(w);
    // Tools of a rare state come with the request only: not offered here.
    expect(words).not.toContain('edit_photo');
    expect(words).not.toContain('draft');
    // Offered only for a heard line.
    expect(words).not.toContain('ignore');
    expect(words).not.toContain('memory_search');
  });

  it("offers the request's own extra tools and ignore when they are in the message", () => {
    const edit = DECIDE_TOOLS.filter((t) => t.name === 'edit_photo');
    const p = decidePrompt('make it black and white', undefined, true, false, false, edit);
    expect(sorterWords(system, p)).toContain('edit_photo');
    const heard = decidePrompt(
      'Sidekick is a daft name',
      undefined,
      false,
      false,
      false,
      [],
      false,
      {
        line: 'Sidekick is a daft name',
        voice: 'owner',
        named: false,
      } as never,
    );
    expect(sorterWords(system, heard)).toContain('ignore');
  });

  it('offers the short prompt its bare tool names too', () => {
    const words = sorterWords(coldSorterSystem(kept), prompt);
    for (const t of kept) expect(words).toContain(t.name);
  });

  it('leaves out a word named as not possible, so the next best comes back', () => {
    const again = `Not possible now: file_action. Choose another word.\n${prompt}`;
    expect(sorterWords(system, again)).not.toContain('file_action');
    const not = `Not possible: alarm, it can't do what is asked. Choose another word.\n${prompt}`;
    expect(sorterWords(system, not)).not.toContain('alarm');
    expect(sorterWords(system, not)).toContain('timer');
  });

  it('takes one word or several with commas, as the sorter is read', () => {
    const c = constraintFor(system, prompt)!;
    expect(c.type).toBe('regex');
    const re = whole(c.value);
    for (const ok of ['alarm', 'answer', 'phone_setting, call', 'lookup, message, alarm'])
      expect(re.test(ok)).toBe(true);
    for (const bad of ['Alarm', 'alarm.', 'set_alarm', ' alarm', 'alarm,call', '112', 'answer\n'])
      expect(re.test(bad)).toBe(false);
    // What it allows reads back as the word written.
    expect(parseClassify('timer')).toEqual({ kind: 'do', tool: 'timer' });
    expect(saysSeveral('phone_setting, call')).toBe(true);
  });

  it('lists a word that is the start of another without hiding it', () => {
    const re = whole(sorterPattern(['call', 'call_back', 'calls']));
    for (const w of ['call', 'call_back', 'calls', 'calls, call_back'])
      expect(re.test(w)).toBe(true);
  });
});

describe('the letter checks', () => {
  const cases: [string, string, string, string[]][] = [
    [CARE_CHECK_SYSTEM, careCheckPrompt('I feel low'), '[A-G]', ['A', 'G']],
    [ASKED_SYSTEM, 'Message: "x"', '[ABC]', ['A', 'C']],
    [CARD_SYSTEM, 'x', '[ABC]', ['B']],
    [REPLY_SYSTEM, replyPrompt('ok', { q: 'a', a: 'b' }), '[AB]', ['A', 'B']],
    [DELETE_SYSTEM, deletePrompt('Delete my 3pm'), '[A-I]', ['A', 'I']],
  ];
  it.each(cases)('%#: one of its letters', (system, prompt, pattern, ok) => {
    const c = constraintFor(system, prompt);
    expect(c).toEqual({ type: 'regex', value: pattern, kind: 'letter' });
    for (const l of ok) expect(whole(pattern).test(l)).toBe(true);
    expect(whole(pattern).test('Z')).toBe(false);
    expect(whole(pattern).test('AB')).toBe(false);
  });
  it('reads each letter as before', () => {
    expect(parseCareCheck('A')).toBe('support');
    expect(parseAsked('C')).toBe('cannot');
    expect(parseReply('A')).toBe(true);
    expect(parseDeleteKind('A')).not.toBeNull();
  });
});

describe('the argument pass', () => {
  it('is not constrained, whichever prompt asks it', () => {
    const alarm = toolByName('alarm')!;
    expect(constraintFor(fillSystem(alarm), 'Request: "wake me at 7"')).toBeNull();
    const asked = fillAsk('Wake me at 7', NOW, alarm);
    expect(constraintFor(asked.system, asked.prompt)).toBeNull();
    const look = TOOLS.find((t) => t.requestFirst)!;
    const first = fillAsk('what did the camera see', NOW, look);
    expect(constraintFor(first.system, first.prompt)).toBeNull();
    const retry = fillRetryPrompt('Wake me at 7', NOW, alarm, 'time missing');
    expect(constraintFor(ROUTER_SYSTEM, retry)).toBeNull();
    expect(constraintFor(SHEET_SYSTEM, 'Request: "total of column B"')).toBeNull();
  });
});

describe('everything else', () => {
  it('is not constrained', () => {
    expect(constraintFor(undefined, 'Hi')).toBeNull();
    expect(constraintFor('', 'Hi')).toBeNull();
    expect(constraintFor('You are Sidekick, a helpful assistant.', 'Hi')).toBeNull();
  });
});
