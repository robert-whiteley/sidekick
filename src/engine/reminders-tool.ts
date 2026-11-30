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
  listMark,
  namedList,
  onList,
  reminderLine,
  type ReminderItem,
  type RemindersIn,
  repeatWords,
  usesApple,
} from '@/integrations/reminders-logic';
import type { ItemLink, PlannedAction } from '@/integrations/types';
import { parseReminderRequest, parseWhen } from '@/memory/followup-logic';
import { deleteFollowup, listFollowups, updateFollowup } from '@/memory/followups';

import { needAccess } from './access';
import { record } from './activity';
import { continueAfter } from './continue-request';
import { answerFromData, pickFromList, type Ask } from './data-answer';
import { errorLabel } from './log';
import { notices } from './notices';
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
        repeats: repeatWords(f.repeat),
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
): Promise<PlannedAction | null> {
  if (!remindersInApple()) return null;
  const parsed = parseReminderRequest(`remind me to ${what} ${when}`.trim(), now);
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
    });
    const due = parsed?.dueAt != null ? `, due ${dueText(parsed.dueAt, parsed.allDay)}` : '';
    const again = repeatWords(parsed?.repeat);
    return reply(
      `Added “${title}” to Apple Reminders (${made.list})${due}${again ? `, ${again}` : ''}.`,
      [APPLE_LINK],
    );
  } catch (e) {
    console.log(`[reminders] add failed: ${errorLabel(e)}`);
    return reply('Apple Reminders didn’t take it. Nothing was added.');
  }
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
    const shown = on.map((r) =>
      reminderLine({ ...r, title: r.title.replace(listMark(list), '').trim() }),
    );
    const said = await answerFromData(
      ask,
      question,
      `The user's ${list} list (kept in ${name}), not done yet`,
      shown.join('\n'),
      now,
    );
    return reply(said ?? shown.join('\n'), [store.link]);
  }
  if (!items.length) return reply(`There is nothing to do in ${name}.`, [store.link]);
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
  const chosen = (picked ?? []).map((i) => items[i]);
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
