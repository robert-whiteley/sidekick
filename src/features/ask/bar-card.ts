import type { Notice } from '@/engine/notices';

/**
 * A notice the docked bar shows: a card waiting for a tap, or a short line of what was just done.
 * A one-time offer (Notice.offer) stays in the chat.
 */
export const isBarCard = (n: Notice): boolean =>
  !n.offer && (n.kind === 'decision' || (n.kind === 'info' && (!!n.actions?.length || !!n.fadeMs)));
