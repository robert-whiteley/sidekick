/**
 * Blind round 14 Dec, the findings open after run 50877329403 (f-029, f-027, f-013, f-005/f-021,
 * f-028): the pure parts. The sentences here are made up for these tests.
 */
import {
  mayListThings,
  parseThings,
  THINGS_SYSTEM,
  thingsPrompt,
  TITLE_ERROR,
  titleNotThings,
} from '@/engine/clarify-logic';
import { cardLines, requestFor } from '@/engine/approval-logic';
import { fillCall, retryLabel } from '@/engine/fill-call';
import { repairArgs } from '@/engine/tools-logic';
import { thingsToAdd } from '@/integrations/reminders-logic';
import { panelCardText } from '@/integrations/phone-controls-logic';
import {
  LIST_REMINDERS_ADD,
  LIST_REMINDERS_ASK,
  LIST_REMINDERS_LINE,
  LIST_REMINDERS_NO,
  type ListKind,
  listedReminders,
  listReminderTail,
  listRemindersCard,
  longInputLine,
  REGULAR_SYSTEM,
  regularPrompt,
  LIST_REMINDER_ITEMS,
  SUMMARY_ITEMS,
  withoutRegular,
} from '@/engine/long-input';
import { offerListReminders } from '@/engine/list-reminders';
import { notices } from '@/engine/notices';

const mockAdd = jest.fn(async (..._a: unknown[]) => {});
jest.mock('@/memory/followups', () => ({ addFollowup: (...a: unknown[]) => mockAdd(...a) }));
jest.mock('@/engine/followup-notify', () => ({ askNotificationPermission: async () => true }));

const NOW = new Date(2026, 11, 22, 10, 0);

describe('a list add holds only the things (f-029)', () => {
  const add = (title: string) => ({ do: 'add', title });

  it('finds the request copied as the title', () => {
    const q = 'stick candles, napkins and a corkscrew on my party list so I stop worrying';
    expect(titleNotThings(add(q), q)).toBe(true);
    expect(titleNotThings(add('candles, napkins, a corkscrew'), q)).toBe(false);
  });

  it('finds the closing words taken along with the last thing', () => {
    const q = 'Add candles, napkins and a corkscrew to my party list for Saturday night';
    expect(titleNotThings(add('candles, napkins and a corkscrew for Saturday night'), q)).toBe(
      true,
    );
    expect(titleNotThings(add('candles, napkins and a corkscrew'), q)).toBe(false);
  });

  it('reads it from where the words sit, in any language', () => {
    const q = 'Setz bitte Kerzen, Servietten und Korken auf meine Liste für Samstag Abend';
    expect(titleNotThings(add('Kerzen, Servietten und Korken für Samstag Abend'), q)).toBe(true);
    expect(titleNotThings(add('Kerzen, Servietten, Korken'), q)).toBe(false);
  });

  it('leaves a thing named after the list, a comma before it, and other words alone', () => {
    const q = 'Put candles on the party list and then also napkins';
    expect(titleNotThings(add('candles, napkins'), q)).toBe(false);
    // Reworded by the model: nothing to read from the request.
    expect(titleNotThings(add('wax candles'), 'we are out of those candle things again')).toBe(
      false,
    );
    // Only an add is read.
    expect(titleNotThings({ do: 'done', title: q }, q)).toBe(false);
    // A short request is its thing.
    expect(titleNotThings(add('add fish fingers'), 'add fish fingers')).toBe(false);
  });

  /** A model faked by system prompt: the things pass, else the argument replies in turn. */
  const faked = (things: string, fills: string[]) => {
    const seen: { system: string; prompt: string }[] = [];
    let n = 0;
    const ask = async (prompt: string, system: string) => {
      seen.push({ system, prompt });
      return system === THINGS_SYSTEM ? things : (fills[n++] ?? '');
    };
    return { ask, seen };
  };

  it('the model names the things in a pass of its own, and they are the title, a line each', async () => {
    const q = 'Add candles, napkins and a corkscrew to my party list for Saturday night';
    const m = faked('candles\nnapkins\na corkscrew', [
      '{"do":"add","title":"candles, napkins and a corkscrew for Saturday night"}',
    ]);
    const pick = await fillCall(q, 'todo_list', { now: NOW, ask: m.ask });
    expect(m.seen.map((x) => x.system === THINGS_SYSTEM)).toEqual([false, true]);
    expect(m.seen[1].prompt).toBe(thingsPrompt(q));
    expect(pick?.retry).toBeUndefined();
    expect(pick?.args).toEqual({ do: 'add', title: 'candles\nnapkins\na corkscrew' });
  });

  it('in another language its "and" is no part of a thing', async () => {
    const q = 'Setz bitte Kerzen, Servietten und Korken auf meine Liste, das wäre lieb';
    const m = faked('Kerzen\nServietten\nKorken', [
      '{"do":"add","title":"Kerzen, Servietten und Korken"}',
    ]);
    const pick = await fillCall(q, 'todo_list', { now: NOW, ask: m.ask });
    expect(pick?.args.title).toBe('Kerzen\nServietten\nKorken');
  });

  it('one short thing is not asked about; a show or a tick is never', async () => {
    for (const [q, fill] of [
      ['Add stamps to my to-do list', '{"do":"add","title":"stamps"}'],
      ['What is on my to-do list?', '{"do":"show"}'],
      ['Tick off candles, napkins and the corkscrew', '{"do":"done","title":"candles, napkins"}'],
    ]) {
      const m = faked('x', [fill]);
      await fillCall(q, 'todo_list', { now: NOW, ask: m.ask });
      expect(m.seen.some((x) => x.system === THINGS_SYSTEM)).toBe(false);
    }
  });

  it('reads the pass only when every word is the request’s own', () => {
    const q = 'Add candles, napkins and a corkscrew to my party list';
    expect(parseThings('candles\nnapkins\na corkscrew', q)).toEqual([
      'candles',
      'napkins',
      'a corkscrew',
    ]);
    expect(parseThings('- candles\n2. napkins', q)).toEqual(['candles', 'napkins']);
    // Made up, an answer in place of the things, or nothing: no answer.
    expect(parseThings('candles\nmatches', q)).toBeNull();
    expect(parseThings('Sure, I have added them for you.', q)).toBeNull();
    expect(parseThings('', q)).toBeNull();
    expect(mayListThings({ do: 'add', title: 'stamps' }, 'Add stamps to my to-do list')).toBe(
      false,
    );
    expect(mayListThings({ do: 'add', title: 'salt and vinegar crisps' }, 'Add them')).toBe(true);
  });

  it('with no clean answer from the pass, a title that is not the things is asked for once more', async () => {
    const q = 'Add candles, napkins and a corkscrew to my party list for Saturday night';
    const m = faked('I cannot do that.', [
      '{"do":"add","title":"candles, napkins and a corkscrew for Saturday night"}',
      '{"do":"add","title":"candles, napkins, a corkscrew"}',
    ]);
    const pick = await fillCall(q, 'todo_list', { now: NOW, ask: m.ask });
    // The things pass once, the arguments twice.
    expect(m.seen.filter((x) => x.system === THINGS_SYSTEM)).toHaveLength(1);
    expect(m.seen.at(-1)?.prompt).toContain(TITLE_ERROR);
    expect(pick?.retry).toBe('title not things');
    expect(pick?.args).toEqual({ do: 'add', title: 'candles\nnapkins\na corkscrew' });
    expect(retryLabel(TITLE_ERROR, ['do', 'when', 'title'])).toBe('title not things');
  });

  it('goes on with the call when the retry is no better: the card shows it', async () => {
    const q = 'Add candles, napkins and a corkscrew to my party list for Saturday night';
    const same = '{"do":"add","title":"candles, napkins and a corkscrew for Saturday night"}';
    const m = faked('', [same, same]);
    const pick = await fillCall(q, 'todo_list', { now: NOW, ask: m.ask });
    expect(pick?.tool).toBe('todo_list');
    expect(pick?.error).toBeUndefined();
  });

  it('several things are kept a line each; one thing with "and" in it stays one', () => {
    const q = 'Add candles, napkins and a corkscrew to my party list';
    expect(thingsToAdd('candles, napkins and a corkscrew', q, NOW)).toEqual([
      'candles',
      'napkins',
      'a corkscrew',
    ]);
    expect(
      repairArgs('todo_list', q, { do: 'add', title: 'candles, napkins and a corkscrew' }, NOW),
    ).toEqual({ do: 'add', title: 'candles\nnapkins\na corkscrew' });
    // A line each is read as it stands: no word in a thing is a separator.
    expect(thingsToAdd('a bottle of squash\nsalt and vinegar crisps', q, NOW)).toEqual([
      'a bottle of squash',
      'salt and vinegar crisps',
    ]);
    expect(
      repairArgs(
        'todo_list',
        'Add salt and vinegar crisps',
        { do: 'add', title: 'salt and vinegar crisps' },
        NOW,
      ),
    ).toEqual({ do: 'add', title: 'salt and vinegar crisps' });
    // Other operations are untouched.
    expect(repairArgs('todo_list', q, { do: 'done', title: 'candles, napkins' }, NOW)).toEqual({
      do: 'done',
      title: 'candles, napkins',
    });
  });

  it('shows each thing on a line of its own on the card', () => {
    const lines = cardLines(
      requestFor('todo_list', { do: 'add', title: 'candles\nnapkins\na corkscrew' }),
    ).join('\n');
    expect(lines).toContain('3 items:\n• candles\n• napkins\n• a corkscrew');
    expect(lines).not.toContain('title:');
    expect(
      cardLines(requestFor('todo_list', { do: 'add', title: 'candles' })).join('\n'),
    ).toContain('title: candles');
  });
});

describe('the reminders of a list are proposed, not only offered (f-013)', () => {
  // Tuesday 22 Dec 2026, 10:00.
  const list =
    'My week: yoga on Wednesday evening as usual, the roofer is coming on Thursday at 9, ' +
    'I must post the visa forms by Friday, choir on Saturday like every week, and on Sunday ' +
    'at 3 we have the school fair where I run the cake stall. What will I forget?';
  const answer =
    'A week with two visits and a deadline.\n\n' +
    '1. **Thursday at 9:** the roofer is coming.\n' +
    '2. By Friday: post the visa forms.\n' +
    '3. **Sunday at 3** – run the cake stall at the school fair.\n' +
    '4. Buy flowers on Monday.\n' +
    '5. Stay calm.';

  it('reads the dated items of the answer, on days the message names', () => {
    const found = listedReminders(answer, list, NOW);
    expect(found.map((f) => f.title)).toEqual([
      'The roofer is coming',
      'Post the visa forms',
      'Run the cake stall at the school fair',
    ]);
    expect(new Date(found[0].dueAt).getDate()).toBe(24);
    expect(new Date(found[0].dueAt).getHours()).toBe(9);
    expect(found[1].allDay).toBe(true);
    // A day the message does not name (made up by the model) and an item with no day: left out.
    expect(found.some((f) => /flowers|calm/i.test(f.title))).toBe(false);
  });

  it('a time the answer wrote without its half of the day is the message’s own', () => {
    const q =
      'This week: the dentist on Wednesday at 4pm, the roofer on Thursday at 9, a recital on ' +
      'Saturday at 7pm, lunch on Sunday at 1pm, and I must post the forms by Monday at noon.';
    const got = listedReminders(
      '1. Saturday at 7:00: the recital\n2. Thursday at 9: the roofer',
      q,
      NOW,
    );
    expect(got.map((r) => new Date(r.dueAt).getHours())).toEqual([19, 9]);
  });

  it('says they are on a card, and the card names each with its time', () => {
    const tail = listReminderTail(answer, list, NOW)!;
    expect(tail.text.endsWith(LIST_REMINDERS_LINE)).toBe(true);
    const card = listRemindersCard(tail.reminders, NOW);
    expect(card.split('\n')[0]).toBe('Set these 3 reminders?');
    expect(card).toMatch(/• The roofer is coming \(.*9.*\)/);
  });

  it('with no item the reader can date, says one can be asked for; other messages get nothing', () => {
    const tail = listReminderTail(
      'It is a busy week.\n\n1. The roofer.\n2. The forms.',
      list,
      NOW,
    )!;
    expect(tail.reminders).toEqual([]);
    expect(tail.text.endsWith(LIST_REMINDERS_ASK)).toBe(true);
    expect(listReminderTail(answer, 'What is on on Thursday at 9?', NOW)).toBeNull();
  });

  it('the prompt asks for no count and no offer', () => {
    const line = longInputLine(list);
    expect(line).not.toMatch(/how many more|It holds/);
    expect(line).toMatch(/Do not count/);
    expect(line).toMatch(/Do not offer reminders/);
    expect(line).toMatch(/each line as "day and time: the thing"/);
  });

  describe('what they do every week is taken out, a question a line', () => {
    const full =
      'A full week.\n\n' +
      '1. Wednesday evening: yoga\n' +
      '2. Thursday at 9: the roofer is coming\n' +
      '3. By Friday: post the visa forms\n' +
      '4. Saturday: choir\n' +
      '5. Sunday at 3: run the cake stall';
    /** A model that calls regular the things whose line holds one of these words. */
    const says = (regular: string[]) => {
      const asked: string[] = [];
      const ask = async (prompt: string, system: string) => {
        expect(system).toBe(REGULAR_SYSTEM);
        const thing = /\nThing: (".*")\nLetter:$/.exec(prompt)![1];
        asked.push(JSON.parse(thing) as string);
        return regular.some((w) => thing.includes(w)) ? 'A' : 'B';
      };
      return { ask, asked };
    };

    it('takes the regular lines out and numbers the rest again', async () => {
      const m = says(['yoga', 'choir']);
      const out = await withoutRegular(full, list, m.ask, NOW);
      expect(out).toBe(
        'A full week.\n\n' +
          '1. Thursday at 9: the roofer is coming\n' +
          '2. By Friday: post the visa forms\n' +
          '3. Sunday at 3: run the cake stall',
      );
      expect(m.asked).toHaveLength(5);
      expect(m.asked[0]).toBe('Wednesday evening: yoga');
      expect(regularPrompt(list, 'x')).toContain(JSON.stringify(list));
      // Its reminders are then the one-off things alone.
      expect(listReminderTail(out, list, NOW)!.reminders.map((r) => r.title)).toEqual([
        'The roofer is coming',
        'Post the visa forms',
        'Run the cake stall',
      ]);
    });

    it('keeps a line on anything but a clear A, and the answer when every line is regular', async () => {
      const unclear = async () => 'C';
      expect(await withoutRegular(full, list, unclear, NOW)).toBe(full);
      const failing = async () => {
        throw new Error('no model');
      };
      expect(await withoutRegular(full, list, failing, NOW)).toBe(full);
      expect(await withoutRegular(full, list, async () => 'A', NOW)).toBe(full);
    });

    it('holds a week’s worth of things at most, the things to do before the things to turn up for', async () => {
      const things = ['roofer', 'dentist', 'parcel', 'haircut', 'recital', 'tyres', 'vet'];
      const more = [...things, 'optician', 'notary', 'florist'];
      const long =
        'Busy.\n' + more.map((t, n) => `${n + 1}. Thursday at ${n + 1}: ${t}`).join('\n');
      const m = says([]);
      const out = await withoutRegular(long, list, m.ask, NOW);
      expect(LIST_REMINDER_ITEMS).toBeGreaterThan(SUMMARY_ITEMS);
      expect(out.split('\n')).toHaveLength(1 + LIST_REMINDER_ITEMS);
      // Every line is asked about: which are kept is known only after the last.
      expect(m.asked).toHaveLength(more.length);
      expect(out).not.toMatch(/notary|florist/);
      // A thing to do in the second half stays; the last thing only to turn up for goes.
      const kinds = new Map<string, ListKind>();
      const todo = async (prompt: string) => (/Thing: .*notary/.test(prompt) ? 'C' : 'B');
      const picked = await withoutRegular(long, list, todo, NOW, kinds);
      expect(picked).toMatch(/notary/);
      expect(picked).not.toMatch(/optician|florist/);
      expect(picked.split('\n')).toHaveLength(1 + LIST_REMINDER_ITEMS);
      expect(kinds.get('Thursday at 9: notary')).toBe('todo');
    });

    it('asks nothing for a message that is no list with days, or an answer with no list', async () => {
      const m = says([]);
      expect(await withoutRegular(full, 'What is on on Thursday at 9?', m.ask, NOW)).toBe(full);
      expect(await withoutRegular('Only one thing matters.', list, m.ask, NOW)).toBe(
        'Only one thing matters.',
      );
      expect(m.asked).toEqual([]);
    });
  });

  it('the card keeps each reminder on a tap of Set them, and nothing before', async () => {
    const tail = listReminderTail(answer, list, NOW)!;
    expect(offerListReminders(tail.reminders, NOW.getTime())).toBe(true);
    const card = notices.all.find((n) => n.group === 'list-reminders')!;
    expect(card.actions?.map((a) => a.label)).toEqual([LIST_REMINDERS_ADD, LIST_REMINDERS_NO]);
    expect(mockAdd).not.toHaveBeenCalled();
    notices.act(card.key, 'add', NOW.getTime() + 60_000);
    await new Promise((r) => setTimeout(r, 0));
    expect(mockAdd.mock.calls.map((c) => (c[0] as { title: string }).title)).toEqual(
      tail.reminders.map((r) => r.title),
    );
  });
});

describe('a card that opens a settings page says what is done there (f-021)', () => {
  it('names the page and the step, in place of the bare argument', () => {
    const lines = cardLines(requestFor('phone_setting', { setting: 'text_size' })).join('\n');
    expect(lines).toContain(panelCardText('text_size'));
    expect(lines).toMatch(/font size slider/);
    expect(lines).not.toMatch(/setting: text_size/);
    // A page with no steps of its own still says what the tap does.
    expect(panelCardText('vpn')).toMatch(
      /^Opens the phone’s settings for VPN\. You make the change/,
    );
  });

  it('a change the card itself makes is shown as before', () => {
    const lines = cardLines(requestFor('phone_setting', { setting: 'volume', change: 'up' }));
    expect(lines.join('\n')).toMatch(/setting: volume/);
  });
});
