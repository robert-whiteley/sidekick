/**
 * "Remember this" from the chat: the note tool's `keep`. What the model says is kept: the words
 * it passes, the picture or file sent here, or the text on the clipboard. It is filed in the
 * capture inbox (memory/capture.ts), which is ordinary memory, so asking about it later goes the
 * normal way (memory_search). Nothing is kept off the record.
 */
import { screenLink } from '@/integrations/open-item';
import { isOn } from '@/integrations/prefs';
import { integrationsNative } from '@/integrations/native';
import type { AttachContext } from '@/integrations/share';
import type { PlannedAction } from '@/integrations/types';
import { saveCapture, type SavedCapture } from '@/memory/capture';
import type { CaptureInput } from '@/memory/capture-logic';
import { errorLabel } from './log';

type Reply = Extract<PlannedAction, { kind: 'reply' }>;

/** The inbox in Memory. */
export const INBOX_LINK = screenLink('Open inbox', '/memory?tab=inbox');

const reply = (text: string, kept = false): Reply => ({
  kind: 'reply',
  text,
  ...(kept ? { links: [INBOX_LINK], done: true } : {}),
});

/** What a save came to, in a line. */
export function savedReply(r: SavedCapture): Reply {
  if (r.ok)
    return reply(r.again ? 'That was already kept.' : 'Kept. You can ask me about it later.', true);
  switch (r.why) {
    case 'off-the-record':
      return reply(
        "You're off the record, so I won't keep that. Leave Off the record and say it again.",
      );
    case 'storage-full':
      return reply('The phone is out of space, so I did not keep that. Free some up in Storage.');
    default:
      return reply('What should I keep? Send it here, copy it, or say it.');
  }
}

export async function keepThis(
  a: { text: string; title: string; of?: string },
  attach: AttachContext | undefined,
  offRecord: boolean,
): Promise<Reply> {
  if (offRecord) return savedReply({ ok: false, why: 'off-the-record' });
  const words = a.text.trim();
  let input: CaptureInput | null = null;
  if (a.of === 'copied') {
    if (!isOn('phoneInfo', 'clipboard'))
      return reply('Reading the clipboard is off. Turn it on in Settings, Connections.');
    const copied = integrationsNative()?.clipboardText?.();
    if (!copied?.trim()) return reply('There is nothing copied to keep.');
    input = { source: 'clipboard', text: copied, note: a.title };
  } else if (a.of === 'attached' || !words) {
    const image =
      attach?.photo ??
      (attach?.file && /^image\//.test(attach.file.mime ?? '') ? attach.file.path : null);
    if (image) input = { source: 'share', imagePath: image, text: words, note: a.title };
  }
  input ??= { source: 'typed', text: words, note: a.title };
  try {
    return savedReply(await saveCapture(input));
  } catch (e) {
    console.log(`[capture] keep failed: ${errorLabel(e)}`);
    return reply("I couldn't keep that.");
  }
}
