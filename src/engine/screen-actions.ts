/**
 * What the screen_text tool does with a screen's words beyond answering: pulls out what can be
 * acted on, and drafts a reply. Both only prepare: a calendar event is a draft card (Add / Cancel),
 * a link or call or map opens on the user's tap, a reply goes to the clipboard, the share sheet or
 * the Sidekick keyboard and is never typed into the other app by anything. Logic:
 * screen-extract-logic.ts and screen-reply-logic.ts.
 */
import * as Clipboard from 'expo-clipboard';
import { Platform, Share } from 'react-native';

import SidekickNative from '../../modules/sidekick-native';
import type { PlannedAction } from './actions';
import {
  dateToIntent,
  extractFromScreen,
  extractLinks,
  extractSummary,
  nextDate,
} from './screen-extract-logic';
import { cleanDraft, deliveryLine, replyPrompt } from './screen-reply-logic';
import type { ItemLink } from '@/integrations/types';

export async function screenExtract(
  words: string,
  now = new Date(),
): Promise<{ text: string; links: ItemLink[]; plan: PlannedAction | null }> {
  const items = extractFromScreen(words, now);
  if (!items.length)
    return {
      text: 'I could not find a date, address, tracking number, phone number or link on this screen.',
      links: [],
      plan: null,
    };
  const summary = extractSummary(items, now);
  const date = nextDate(items, now);
  let plan: PlannedAction | null = null;
  if (date) {
    const { planIntent } = await import('./actions');
    plan = await planIntent(dateToIntent(date), now);
  }
  return { text: summary, links: extractLinks(items), plan };
}

/** The draft last made, for the Share button on its reply (a target is a short string, not the text). */
let lastDraft = '';
export const lastReplyDraft = () => lastDraft;

/**
 * Drafts a reply from the screen's conversation. [write] runs the model with the prompt. The draft
 * goes to the clipboard and is offered by the Sidekick keyboard; the Share button hands it to the
 * share sheet. Nothing is typed anywhere, and nothing is sent.
 */
export async function screenReply(
  words: string,
  instruction: string,
  write: (prompt: string) => Promise<string>,
): Promise<{ text: string; links: ItemLink[] }> {
  const draft = cleanDraft(await write(replyPrompt(words, instruction)));
  if (!draft)
    return { text: 'I could not write a reply to this. Try telling me what to say.', links: [] };
  lastDraft = draft;
  try {
    await Clipboard.setStringAsync(draft);
  } catch {
    // The clipboard is a convenience; the keyboard and the share button still work.
  }
  if (Platform.OS === 'android') SidekickNative.keyboardOfferDraft?.(draft);
  return {
    text: `${draft}\n\n${deliveryLine('clipboard')}${Platform.OS === 'android' ? ` ${deliveryLine('keyboard')}` : ''}`,
    links: [{ label: 'Share the reply', open: 'draft:share' }],
  };
}

export async function shareReplyDraft(): Promise<boolean> {
  if (!lastDraft) return false;
  try {
    await Share.share({ message: lastDraft });
    return true;
  } catch {
    return false;
  }
}
