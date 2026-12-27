/**
 * A file made from what is attached in the chat (the save_as tool with an attachment): "turn
 * this into slides", "save this spreadsheet as CSV", "make a calendar file of the dates in it".
 * The model chose the format and whether the file is the attachment itself in another format or
 * new content about it; here the content is taken from the attachment and save-as.ts makes the
 * file. No kind of request is special-cased: any attachment, any format.
 */
import { rememberExchange } from '@/memory/store';
import type { PlannedAction } from '@/integrations/types';

import { answerStopped } from './llm';
import { type FileAsk, saveSheets, saveText, shapeOf } from './save-as';
import { scanToPdf } from './scan';
import { contentFromAttachment } from './shared-doc';
import { type Attachment, docLabel, unreadLine } from './shared-doc-logic';

const say = (text: string): PlannedAction => ({ kind: 'reply', text });

export async function fileFromAttachment(
  a: Attachment,
  question: string,
  ask: FileAsk,
  onStatus: (line: string) => void,
  offRecord: boolean,
): Promise<{ plan: PlannedAction; update?: Partial<Attachment>; savedId?: number }> {
  if (a.error) return { plan: say(a.error) };
  let plan: PlannedAction;
  let update: Partial<Attachment> | undefined;
  if (ask.content === 'attached' && ask.format === 'pdf' && a.photos?.length) {
    // The photos themselves as a PDF: each one a page, straightened and readable (scan.ts).
    plan = await scanToPdf(a.photos, ask.name, onStatus);
    const files = (a.sections?.length ?? 0) + (a.skipped?.length ?? 0) - a.photos.length;
    if (files > 0 && plan.kind === 'reply')
      plan = {
        ...plan,
        text: `${plan.text} It holds the photos; the files sent with them are not in it.`,
      };
  } else if (ask.content === 'attached' && a.kind === 'sheet' && a.sheets?.length) {
    // The spreadsheet itself in another format: its cells, written by code alone.
    onStatus('Making the file…');
    plan = await saveSheets(a.sheets, namedAfter(ask, a));
  } else if (ask.content === 'attached' && a.text?.trim() && a.kind !== 'page') {
    // The document's own text in another format (a Word file as a PDF, an e-book as text).
    onStatus('Making the file…');
    plan = await saveText(a.text, namedAfter(ask, a), true);
    if (a.partial && plan.kind === 'reply')
      plan = { ...plan, text: `${plan.text} It holds only the part of “${a.name}” I could read.` };
  } else {
    const content = await contentFromAttachment(a, question, shapeOf(ask), onStatus, offRecord);
    update = content.update;
    if (answerStopped()) return { plan: say('Stopped. No file was made.'), update };
    if (!content.text.trim())
      return { plan: say(`I found nothing in ${docLabel(a)} to put in a file.`), update };
    onStatus('Making the file…');
    plan = await saveText(content.text, ask);
    const unread = unreadLine({ ...a, ...update });
    if (unread && plan.kind === 'reply') plan = { ...plan, text: `${plan.text} ${unread}` };
  }
  const savedId =
    !offRecord && a.kind !== 'selection' && plan.kind === 'reply'
      ? await rememberExchange(`${question} (about ${docLabel(a)})`, plan.text).catch(
          () => undefined,
        )
      : undefined;
  return { plan, update, savedId };
}

/** With no name from the model, the attached file's own name (without its ending). */
const namedAfter = (ask: FileAsk, a: Attachment): FileAsk =>
  ask.name.trim() ? ask : { ...ask, name: a.name.replace(/\.[^.]+$/, '') };
