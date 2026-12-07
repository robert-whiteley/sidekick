/**
 * A follow-up the model found in what was said or typed, offered in the chat: one quiet card
 * ("Keep it as a reminder?") with Add and No thanks, instead of waiting unseen in Memory. The
 * model chose what is worth offering (followup-inference.ts); code only limits how often: one
 * card at a time, a few a day (followup-logic.ts nextOffer). Off with "Suggest follow-ups".
 */
import { nextOffer, offerText } from '@/memory/followup-logic';
import { dismissFollowup, suggestedSince, updateFollowup } from '@/memory/followups';
import { askNotificationPermission } from './followup-notify';
import { notices } from './notices';

const GROUP = 'followup-offer';
let offered: number[] = [];

/** Offers one of the suggestions made since [since] (ms), when the day's offers allow. */
export async function offerNewFollowup(since: number, now = Date.now()): Promise<boolean> {
  const f = nextOffer(await suggestedSince(since), offered, now);
  if (!f) return false;
  const shown = notices.post(
    {
      key: `${GROUP}:${f.id}`,
      group: GROUP,
      kind: 'decision',
      text: offerText(f, new Date(now)),
      actions: [
        { label: 'Add', id: 'add' },
        { label: 'No thanks', id: 'no' },
      ],
      at: now,
    },
    (action) => {
      void (async () => {
        if (action !== 'add') return dismissFollowup(f.id);
        await updateFollowup(f.id, { status: 'approved' });
        // A reminder needs the notification permission to ring: asked at the tap, like in Memory.
        if (f.dueAt != null) await askNotificationPermission();
      })().catch(() => {});
    },
  );
  if (shown) {
    offered = [...offered.filter((at) => now - at < 86_400_000), now];
    console.log('[followups] one offered in the chat');
  }
  return shown;
}

/** For tests. */
export function resetOffers() {
  offered = [];
}
