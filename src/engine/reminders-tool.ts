/**
 * Reminders and to-dos by request, in whichever list the user chose (the reminders_list
 * setting): Sidekick's own list, or on iPhone the phone's Reminders app. The reminder tool adds
 * one; the todo_list tool reads the list, ticks off, changes and deletes (deleting after a
 * confirmation card that says exactly what and how many). Which reminder a request means is the
 * model's pick from the real list (data-answer.ts), never a guess in code.
 */
import { Platform } from 'react-native';

import {
  addAppleReminder,
  completeAppleReminders,
  deleteAppleReminders,
  listAppleReminders,
  remindersAccess,
  updateAppleReminder,
} from '@/integrations/apple-reminders';
import { screenLink } from '@/integrations/open-item';
import {
  deleteAsk,
  deleteCard,
  deletedLine,
  doneLine,
  dueText,
  LIST_NAME,
  LIST_MARK,
  listMark,
  listOut,
  namedList,
  namesItem,
  sharesTwoWords,
  sharedWords,
  onList,
  reminderLine,
  reminderRequest,
  type ReminderItem,
  type RemindersIn,
  repeatWords,
  usesApple,
  withListMark,
} from '@/integrations/reminders-logic';
import type { ItemLink, PlannedAction } from '@/integrations/types';
import { parseReminderRequest, parseWhen, untilText } from '@/memory/followup-logic';
import { addFollowup, deleteFollowup, listFollowups, updateFollowup } from '@/memory/followups';

import { needAccess } from './access';
import { record } from './activity';
import { continueAfter } from './continue-request';
import { answerFromData, pickFromList, type Ask } from './data-answer';
import { errorLabel } from './log';
import { notices } from './notices';
import type { ReminderSet } from './reminder-set';
import { getSettings } from './settings';

/** A reply; `done` is added by a path that acted (activity-logic.ts). */
type Reply = Extract<PlannedAction, { kind: 'reply' }>;
const reply = (text: string, links?: ItemLink[]): Reply => ({ kind: 'reply', text, links });

/** The Reminders app (Apple gives no link to one reminder). */
const APPLE_LINK: ItemLink = { label: 'Open Reminders', open: 'reminders:' };
const SIDEKICK_LINK = screenLink('Open to-dos', '/memory?tab=todos');

type Store = {
  where: RemindersIn;
  link: ItemLink;
  list(): Promise<ReminderItem[]>;
  complete(ids: string[]): Promise<void>;
  update(id: string, patch: { title?: string; dueAt?: number; allDay?: boolean }): Promise<void>;
  remove(ids: string[]): Promise<{ deleted: number; failed: number }>;
};

const sidekickStore: Store = {
  where: 'sidekick',
  link: SIDEKICK_LINK,
  list: async () =>
    (await listFollowups())
      .filter((f) => f.status === 'approved')
      .map((f) => ({
        id: String(f.id),
        title: f.title,
        dueAt: f.dueAt,
        allDay: f.allDay,
        done: false,
        repeats:
          [repeatWords(f.repeat), f.repeat ? untilText(f.until) : ''].filter(Boolean).join(' ') ||
          undefined,
      })),
  complete: async (ids) => {
    for (const id of ids) await updateFollowup(Number(id), { status: 'done' });
  },
  update: async (id, patch) => {
    await updateFollowup(Number(id), {
      title: patch.title,
      dueAt: patch.dueAt,
      allDay: patch.allDay,
      ...(patch.dueAt !== undefined ? { kind: 'reminder' as const } : {}),
    });
  },
  remove: async (ids) => {
    for (const id of ids) await deleteFollowup(Number(id));
    return { deleted: ids.length, failed: 0 };
  },
};

const appleStore: Store = {
  where: 'apple',
  link: APPLE_LINK,
  list: listAppleReminders,
  complete: async (ids) => {
    await completeAppleReminders(ids);
  },
  update: updateAppleReminder,
  remove: deleteAppleReminders,
};

export const remindersInApple = () => usesApple(getSettings().remindersIn, Platform.OS);

/**
 * "Remind me to call Jo at 5" while Apple Reminders is chosen on an iPhone: added there, read
 * with the same time reader as Sidekick's own list. Null when Sidekick's list is the place (the
 * caller adds it there as before).
 */
export async function addToAppleReminders(
  what: string,
  when: string,
  now: Date,
  repeat = '',
  until: number | null = null,
  /** What the card showed: kept as it is, never read a second time. */
  set?: ReminderSet,
): Promise<PlannedAction | null> {
  if (!remindersInApple()) return null;
  // The repeat goes in as its own field (reminderRequest), so it is not lost in the wording.
  const parsed = set ?? parseReminderRequest(reminderRequest(what, when, repeat), now);
  // Time words the reader can't place: asked, rather than saved without a time.
  if (when.trim() && (!parsed || parsed.dueAt == null))
    return reply(`When should I remind you to ${what}? Say a day or a time.`);
  const title = parsed?.title ?? what;
  if ((await remindersAccess()) !== 'allowed')
    return needAccess('reminders', 'add it to Apple Reminders');
  try {
    const made = await addAppleReminder({
      title,
      dueAt: parsed?.dueAt ?? null,
      allDay: parsed?.allDay ?? false,
      repeat: parsed?.repeat,
      until: parsed?.repeat ? until : null,
    });
    const due = parsed?.dueAt != null ? `, due ${dueText(parsed.dueAt, parsed.allDay)}` : '';
    const again = [repeatWords(parsed?.repeat), parsed?.repeat ? untilText(until) : '']
      .filter(Boolean)
      .join(' ');
    return reply(
      `Added “${title}” to Apple Reminders (${made.list})${due}${again ? `, ${again}` : ''}.`,
      [APPLE_LINK],
    );
  } catch (e) {
    console.log(`[reminders] add failed: ${errorLabel(e)}`);
    return reply('Apple Reminders didn’t take it. Nothing was added.');
  }
}

/**
 * Several things added in one request ("apples, bread and cheese to my shopping list"): each is
 * its own item, with the list's mark, in the list the user chose; the reply names them exactly as
 * kept.
 */
export async function addItems(
  things: string[],
  list: string | null,
  when: string,
  now: Date,
  offRecord = false,
  sets: ReminderSet[] = [],
): Promise<PlannedAction> {
  const marked = things.map((t) => (list ? withListMark(t, list) : t));
  const where = list ? `your ${list} list` : 'your to-dos';
  if (remindersInApple()) {
    const said: string[] = [];
    for (const [i, m] of marked.entries()) {
      const r = await addToAppleReminders(m, when, now, '', null, sets[i]);
      if (r?.kind === 'reply') said.push(r.text);
    }
    return { ...reply(said.join(' '), [APPLE_LINK]), done: true };
  }
  const added: string[] = [];
  for (const [i, m] of marked.entries()) {
    const f = sets[i] ??
      parseReminderRequest(`remind me to ${m} ${when}`.trim(), now) ?? {
        kind: 'todo' as const,
        title: m,
        dueAt: null,
        allDay: false,
        whenText: '',
      };
    await addFollowup(f);
    added.push(list ? f.title.replace(listMark(list), '').trim() : f.title);
    record(
      {
        tool: 'todo_list',
        kind: 'reminder',
        app: 'Sidekick',
        item: f.title,
        open: 'href:/memory?tab=todos',
        status: 'done',
        note: f.dueAt ? `Reminder for ${dueText(f.dueAt, f.allDay)}.` : 'Added to your to-dos.',
        by: 'sidekick',
      },
      offRecord,
    );
  }
  return {
    ...reply(`Added to ${where}: ${listOut(added)}.`, [SIDEKICK_LINK]),
    done: true,
  };
}

export type RemindersCall = { do: string; when: string; title: string };

/** The todo_list tool: show, done, change or delete, in the list the user chose. */
export async function remindersTool(
  a: RemindersCall,
  question: string,
  ask: Ask,
  now: Date,
): Promise<PlannedAction> {
  const store = remindersInApple() ? appleStore : sidekickStore;
  const name = LIST_NAME[store.where];
  if (store.where === 'apple' && (await remindersAccess()) !== 'allowed')
    return needAccess('reminders', 'read your reminders in Apple Reminders');
  let items: ReminderItem[];
  try {
    items = await store.list();
  } catch (e) {
    console.log(`[reminders] list failed: ${errorLabel(e)}`);
    return reply(`I couldn’t read ${name}.`);
  }
  // "What's on my shopping list?": the items marked for that list (added with its name).
  const list = a.do === 'show' ? namedList(question) : null;
  if (list) {
    const on = items.filter((r) => onList(r.title, list));
    if (!on.length) {
      const others = items.length
        ? ` There ${items.length === 1 ? 'is 1 other item' : `are ${items.length} other items`} in ${name}.`
        : '';
      return reply(`Nothing is on your ${list} list in ${name} yet.${others}`, [store.link]);
    }
    // Read back exactly as kept, in code: the model's wording once said "testing cheese" for
    // "Test cheese" (phone, vc13).
    const shown = on.map((r) => {
      const t = r.title.replace(listMark(list), '').trim();
      return r.dueAt == null ? t : `${t} (due ${dueText(r.dueAt, r.allDay)})`;
    });
    return reply(`On your ${list} list: ${listOut(shown)}.`, [store.link]);
  }
  if (!items.length) return reply(`There is nothing to do in ${name}.`, [store.link]);
  // "Remove bread from my shopping list": only that list's items can be meant.
  const named = namedList(question) ?? namedList(a.title);
  if (a.do !== 'show' && named) {
    const on = items.filter((r) => onList(r.title, named));
    if (!on.length) return reply(`Nothing is on your ${named} list in ${name}.`, [store.link]);
    items = on;
  }
  const lines = items.map(reminderLine);
  if (a.do === 'show') {
    const said = await answerFromData(
      ask,
      question,
      `The user's reminders and to-dos that are not done (from ${name})`,
      lines.join('\n'),
      now,
    );
    return reply(said ?? lines.join('\n'), [store.link]);
  }
  const picked = await pickFromList(ask, question, "The user's reminders and to-dos", lines);
  let chosen = (picked ?? []).map((i) => items[i]);
  // The thing named ("test bread"; for a change, the title is the new wording) must be the item,
  // or nearly: the model once offered to delete "Test cheese" for "Remove test bread" (vc13).
  const thing = a.do === 'change' ? '' : a.title.trim();
  if (thing && namesItem(thing, '', named) !== null) {
    const fits = (r: ReminderItem) => namesItem(thing, r.title, named) === true;
    const picks = chosen.filter(fits);
    chosen = picks.length ? picks : items.filter(fits);
    // No exact match for a delete, but exactly one item shares two or more of the thing's words (one is too few: "test bread" is not "Test cheese"): it goes on
    // the confirm card (the user taps Delete or Cancel) instead of a dead end (Pixel 5, 7 Dec:
    // "to-do about the test plants" for "water the test plants").
    if (!chosen.length && a.do === 'delete') {
      const close = items.filter((r) => sharesTwoWords(thing, r.title, named));
      console.log(
        `[reminders] no exact match for a delete: ${close.length} close of ${items.length}`,
      );
      if (close.length === 1) chosen = close;
      // Several close ones ("to water the test plan", heard for "plants", with other test to-dos
      // on the list; Pixel 5, 14 Dec): the one sharing the most words, else the user is asked
      // which, never told it isn't there.
      if (close.length > 1) {
        // Most shared words first; on a tie, the item with the fewest words of its own besides.
        const score = (r: ReminderItem) =>
          sharedWords(thing, r.title, named) - sharedWords(r.title, r.title, named) / 1000;
        const best = Math.max(...close.map(score));
        const top = close.filter((r) => score(r) === best);
        if (top.length === 1) chosen = top;
        else
          return reply(
            `Which one should I delete: ${top
              .slice(0, 5)
              .map((r) => `“${r.title}”`)
              .join(' or ')}?`,
            [store.link],
          );
      }
    }
    if (!chosen.length) {
      const where = named ? `your ${named} list` : name;
      const nothing = a.do === 'done' ? 'nothing was ticked off' : 'nothing was deleted';
      return reply(`“${thing}” isn’t on ${where}, so ${nothing}.`, [store.link]);
    }
  }
  if (!chosen.length)
    return reply(
      `I couldn’t tell which one you mean. In ${name}: ${lines.slice(0, 8).join('; ')}.`,
      [store.link],
    );
  if (a.do === 'done') {
    await store.complete(chosen.map((r) => r.id));
    return { ...reply(doneLine(chosen, store.where), [store.link]), done: true };
  }
  if (a.do === 'change') {
    if (chosen.length !== 1)
      return reply(
        `That could be ${chosen.map((r) => `“${r.title}”`).join(' or ')}. Which one should I change?`,
      );
    const w = a.when.trim() ? parseWhen(a.when, now) : null;
    if (a.when.trim() && !w)
      return reply(`When should “${chosen[0].title}” be? Say a day or a time.`);
    if (!w && !a.title.trim()) return reply(`What should change about “${chosen[0].title}”?`);
    await store.update(chosen[0].id, {
      ...(a.title.trim() ? { title: a.title.trim() } : {}),
      ...(w ? { dueAt: w.at, allDay: w.allDay } : {}),
    });
    const title = a.title.trim() || chosen[0].title;
    return {
      ...reply(
        `Changed in ${name}: “${title}”${w ? `, now due ${dueText(w.at, w.allDay)}` : ''}.`,
        [store.link],
      ),
      done: true,
    };
  }
  // Delete: nothing goes until the card is tapped; it says exactly what and how many.
  const card = deleteCard(chosen, store.where);
  continueAfter({
    key: 'reminders-delete',
    text: card.card,
    label: card.button,
    approval: true,
    noRerun: true,
    byVoice: true,
    run: async () => {
      let text: string;
      let ok = false;
      try {
        const r = await store.remove(chosen.map((x) => x.id));
        text = deletedLine(r.deleted, r.failed, store.where);
        ok = r.deleted > 0;
      } catch (e) {
        console.log(`[reminders] delete failed: ${errorLabel(e)}`);
        text = `Nothing was deleted from ${name}.`;
      }
      record({
        tool: 'todo_list',
        kind: 'reminder',
        app: name,
        item: chosen.map((x) => x.title).join(', '),
        open: null,
        status: ok ? 'done' : 'failed',
        note: text,
        by: 'sidekick',
      });
      notices.post({ key: `reminders-deleted:${Date.now()}`, kind: 'info', text });
      return true;
    },
  });
  return reply(deleteAsk(chosen, store.where), [store.link]);
}

/** The titles on the user's list, each without its list's mark: what a request may name (decide.ts). */
export async function openTitles(): Promise<string[]> {
  return (await openLists()).flatMap((l) => l.items);
}

/** The open to-dos by the list they are on, each title without its list's mark (carried.ts). */
export async function openLists(): Promise<{ name: string; items: string[] }[]> {
  const store = remindersInApple() ? appleStore : sidekickStore;
  if (store.where === 'apple' && (await remindersAccess()) !== 'allowed') return [];
  const lists = new Map<string, string[]>();
  for (const { title } of await store.list()) {
    const m = LIST_MARK.exec(title);
    const name = m ? `The ${m[1]} list` : 'The to-do list';
    lists.set(name, [...(lists.get(name) ?? []), (m ? title.replace(m[0], '') : title).trim()]);
  }
  return [...lists].map(([name, items]) => ({ name, items }));
}
