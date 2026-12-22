/**
 * The reminders the answer to a list of commitments names, proposed in the chat on one card with
 * "Set them" and "No thanks" (long-input.ts listReminderTail finds them in the answer; the model
 * chose which items of the list are worth one). Nothing is kept before the tap. Before, the answer
 * only said a reminder could be asked for, once for each item (blind round 14 Dec, f-013). The
 * card is a notice, as the follow-up offer's is (followup-offer.ts); a new list's card takes the
 * place of the one before.
 */
import { addFollowup } from '@/memory/followups';
import { askNotificationPermission } from './followup-notify';
import {
  LIST_REMINDERS_ADD,
  LIST_REMINDERS_NO,
  type ListedReminder,
  listRemindersCard,
} from './long-input';
import { notices } from './notices';

const GROUP = 'list-reminders';

/** Posts the card for [items]; true when it is shown. A tap on "Set them" keeps each one. */
export function offerListReminders(items: ListedReminder[], now = Date.now()): boolean {
  if (!items.length) return false;
  const shown = notices.post(
    {
      key: `${GROUP}:${now}`,
      group: GROUP,
      kind: 'decision',
      text: listRemindersCard(items, new Date(now)),
      actions: [
        { label: LIST_REMINDERS_ADD, id: 'add' },
        { label: LIST_REMINDERS_NO, id: 'no' },
      ],
      at: now,
    },
    (action) => {
      if (action !== 'add') return;
      void (async () => {
        for (const f of items) await addFollowup(f);
        console.log(`[long] ${items.length} reminder(s) of a list set from its card`);
        // A reminder needs the notification permission to ring: asked at the tap, like in Memory.
        await askNotificationPermission();
      })().catch(() => {});
    },
  );
  if (shown) console.log(`[long] ${items.length} reminder(s) of a list offered on a card`);
  return !!shown;
}
