/**
 * Reads several things sent with one request into one attachment (many-inputs-logic.ts): each
 * photo is looked at once by the model and read by OCR, each file's text is taken (a long PDF
 * read whole), with progress for each and Stop between them.
 */
import { sheetSummary, sheetText } from '@/files/sheet';
import { ocrPromptLine } from '@/memory/photo-text';

import { answerStopped, askLlm } from './llm';
import { errorLabel } from './log';
import type { Section } from './long-read-logic';
import {
  type ChatInput,
  fileSection,
  mergedSheets,
  photoNotePrompt,
  photoSection,
  setName,
} from './many-inputs-logic';
import { photoTextOrNull } from './photo-ocr';
import { SYSTEM_PROMPT } from './prompts';
import { wholePdf } from './shared-doc';
import type { Attachment } from './shared-doc-logic';

/** Tokens for what the model writes down about one photo. */
const PHOTO_NOTE_TOKENS = 160;

/**
 * The inputs as one attachment. Null when Stop was pressed while they were read (nothing is
 * answered from half of them).
 */
export async function readInputs(
  inputs: ChatInput[],
  question: string,
  onStatus: (line: string) => void,
): Promise<Attachment | null> {
  const at = Date.now();
  const name = setName(inputs);
  const files = inputs.flatMap((i) => (i.kind === 'file' ? [i.attachment] : []));
  // Spreadsheets only: one workbook, so questions across them are worked out on the cells.
  if (
    files.length === inputs.length &&
    files.every((a) => a.kind === 'sheet' && a.sheets?.length)
  ) {
    const sheets = mergedSheets(files.map((a) => ({ name: a.name, sheets: a.sheets! })));
    return {
      kind: 'sheet',
      name: files.map((a) => a.name).join(', '),
      at,
      fileType: 'xlsx',
      sheets,
      summary: sheetSummary(sheets),
      text: sheetText(sheets),
      partial: files.some((a) => a.partial),
    };
  }
  const photos = inputs.filter((i) => i.kind === 'photo').length;
  const sections: Section[] = [];
  const skipped: string[] = [];
  let partial = false;
  let p = 0;
  for (const input of inputs) {
    if (answerStopped()) return null;
    if (input.kind === 'photo') {
      const i = p++;
      onStatus(`Looking at photo ${i + 1} of ${photos}…`);
      const ocr = await photoTextOrNull(input.path);
      let seen = '';
      try {
        seen = (
          await askLlm(
            photoNotePrompt(i, photos, question, ocrPromptLine(ocr)),
            input.path,
            () => {},
            {
              system: SYSTEM_PROMPT,
              maxTokens: PHOTO_NOTE_TOKENS,
              scratch: true,
            },
          )
        ).text;
      } catch (e) {
        console.log(`[inputs] photo not looked at: ${errorLabel(e)}`);
      }
      const section = photoSection(i, input.name, seen, ocr);
      if (section.text.trim()) sections.push(section);
      else skipped.push(section.label);
      continue;
    }
    let a = input.attachment;
    if (a.error || ((a.kind === 'audio' || a.kind === 'video') && !a.text)) {
      skipped.push(a.name);
      continue;
    }
    a = { ...a, ...(await wholePdf(a, onStatus)) };
    const section = fileSection(a);
    if (!section.text.trim()) {
      skipped.push(a.name);
      continue;
    }
    if (a.partial) partial = true;
    sections.push(section);
  }
  if (answerStopped()) return null;
  console.log(
    `[inputs] ${inputs.length} sent, ${sections.length} read, ${skipped.length} left out, ${Date.now() - at} ms`,
  );
  return {
    kind: 'set',
    name,
    at,
    sections,
    text: sections.map((s) => `[${s.label}]\n${s.text}`).join('\n\n'),
    partial,
    skipped: skipped.length ? skipped : undefined,
    photos: inputs.flatMap((i) => (i.kind === 'photo' ? [i.path] : [])),
    ...(sections.length ? {} : { error: `I couldn't read any of the ${name}.` }),
  };
}
