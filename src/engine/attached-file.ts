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
import { type FileAsk, saveSheets, saveText, shapeFor } from './save-as';
import { contentFromAttachment } from './shared-doc';
import { type Attachment, docLabel } from './shared-doc-logic';

const say = (text: string): PlannedAction => ({ kind: 'reply', text });

export async function fileFromAttachment(
  a: Attachment,
  question: string,
  ask: FileAsk,
  onStatus: (line: string) => void,
  offRecord: boolean,
): Promise<PlannedAction> {
  if (a.error) return say(a.error);
  let plan: PlannedAction;
  if (ask.content === 'attached' && a.kind === 'sheet' && a.sheets?.length) {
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
    const content = await contentFromAttachment(a, question, shapeFor(ask), onStatus, offRecord);
    if (answerStopped()) return say('Stopped. No file was made.');
    if (!content.trim()) return say(`I found nothing in “${a.name}” to put in a file.`);
    onStatus('Making the file…');
    plan = await saveText(content, ask);
  }
  if (!offRecord && a.kind !== 'selection' && plan.kind === 'reply')
    await rememberExchange(`${question} (about ${docLabel(a)})`, plan.text).catch(() => {});
  return plan;
}

/** With no name from the model, the attached file's own name (without its ending). */
const namedAfter = (ask: FileAsk, a: Attachment): FileAsk =>
  ask.name.trim() ? ask : { ...ask, name: a.name.replace(/\.[^.]+$/, '') };
