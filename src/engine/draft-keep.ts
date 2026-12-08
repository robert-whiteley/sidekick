/**
 * A draft card's last state is kept with the saved reply that showed it (memory: moments.shown),
 * so the chat draws the card as it ended (sent, added, cancelled) after a restart.
 */
import type { Draft } from '@/integrations/types';

const keptAt = new Map<string, number>();

/** The saved reply [momentId] shows draft [id]: its later changes are kept there. */
export function keepDraftAt(id: string, momentId: number) {
  keptAt.set(id, momentId);
}

/** A draft changed (edited, sent, cancelled): its saved copy follows. */
export function keptDraftChanged(id: string, d: Draft) {
  const at = keptAt.get(id);
  if (at == null) return;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { saveShownDraft } = require('@/memory/store') as typeof import('@/memory/store');
  void saveShownDraft(at, d).catch(() => {});
}
