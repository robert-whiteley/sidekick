/**
 * The label of the button that carries out a draft's card. The card (DraftCard.tsx) and the
 * sentence said with it (actions.ts draftSummary) both take it from here: a move's card had Save
 * and its sentence said "Tap Add" (emulator, 23 Dec).
 */
import { tx } from '@/i18n';
import type { Draft } from '@/integrations/types';

const ACTION: Record<Draft['kind'], string> = {
  message: tx('Send'),
  email: tx('Send'),
  event: tx('Add'),
  call: tx('Call'),
  lens: tx('Search with Google Lens'),
};

/** In English, as the catalogues' keys are: the card translates it. */
export const draftButton = (d: Draft): string =>
  d.kind === 'event' && d.fields.eventId ? tx('Save') : ACTION[d.kind];
