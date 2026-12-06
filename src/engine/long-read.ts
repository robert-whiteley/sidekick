/**
 * Reads a long document or several things at once with the model, part by part
 * (long-read-logic.ts): progress as each part is read with the time left, Stop ends it between
 * parts, and what could not be read is said under the answer.
 */
import { answerStopped, askLlm } from './llm';
import { DOC_SYSTEM } from './shared-doc-logic';
import {
  combinePrompt,
  joinSections,
  joinTables,
  lookupLine,
  lookupPassages,
  noteBatches,
  notesPrompt,
  NOTHING_FOUND,
  parseScope,
  READ_LIMITS,
  readParts,
  rowsPrompt,
  SCOPE_SYSTEM,
  scopePrompt,
  type Section,
  shorterPrompt,
  timeLeft,
  usefulNotes,
  wholePrompt,
} from './long-read-logic';

export type ReadAsk = {
  /** What is read, named for the model: the PDF "x.pdf" (312 pages), the 4 things sent. */
  what: string;
  sections: Section[];
  question: string;
  /**
   * The answer is the content of a file (save-as.ts): the shape its kind needs, said after the
   * question; [rows] when that shape is a table, so the parts' rows are joined by code.
   */
  shape?: string;
  rows?: boolean;
  /** Tokens for the answer (a file's content gets more room than a chat reply). */
  answerTokens?: number;
  /** Read all of it whatever the request (the caller knows; else the model says). */
  all?: boolean;
};

export type ReadResult = {
  text: string;
  ms: number;
  /** Parts read of the parts there are (1 of 1 for a short text). */
  read: number;
  of: number;
  /** Stop was pressed before the answer was complete. */
  stopped?: boolean;
};

const ask = (
  prompt: string,
  maxTokens: number,
  stream: (full: string) => void,
  system = DOC_SYSTEM,
) => askLlm(prompt, null, stream, { system, maxTokens, scratch: true });

export async function readAndAnswer(
  r: ReadAsk,
  onText: (full: string) => void,
  onStatus: (line: string) => void = () => {},
): Promise<ReadResult> {
  const t0 = Date.now();
  const question = r.shape ? `${r.question.trim()}\n${r.shape}` : r.question;
  const answerTokens = r.answerTokens ?? READ_LIMITS.answerTokens;
  const { parts, partial } = readParts(r.sections);
  const done = (text: string, read: number, stopped = false): ReadResult => {
    onText(text);
    console.log(
      `[read] parts=${parts.length} read=${read}${r.rows ? ' rows' : ''}${stopped ? ' stopped' : ''} ${Date.now() - t0} ms`,
    );
    return { text, ms: Date.now() - t0, read, of: parts.length, stopped: stopped || undefined };
  };
  if (parts.length <= 1) {
    onStatus('Reading…');
    const one = await ask(
      wholePrompt(question, r.what, parts[0]?.text ?? ''),
      answerTokens,
      onText,
    );
    return done(one.text.trim(), parts.length, answerStopped());
  }
  // A long text: the model says whether the request needs all of it or a look-up.
  if (!r.all) {
    onStatus('Reading…');
    const scope = parseScope((await ask(scopePrompt(r.question), 3, () => {}, SCOPE_SYSTEM)).text);
    const found = scope === 'lookup' ? lookupPassages(r.sections, r.question) : null;
    if (found) {
      onStatus('Reading the passages that match…');
      const one = await ask(
        wholePrompt(question, `passages from ${r.what}`, found.text),
        answerTokens,
        onText,
      );
      const text = one.text.trim();
      if (answerStopped()) return done(text, 0, true);
      return done(`${text}\n\n${lookupLine(found.used, found.of)}`, 0);
    }
  }
  const replies: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    if (answerStopped())
      return done(`Stopped after reading ${i} of ${parts.length} parts.`, i, true);
    onStatus(
      `Reading part ${i + 1} of ${parts.length}${timeLeft(i, parts.length, Date.now() - t0)}…`,
    );
    const prompt = r.rows
      ? rowsPrompt(r.question, r.shape ?? '', r.what, i, parts.length, parts[i].text)
      : notesPrompt(r.question, r.what, i, parts.length, parts[i].text);
    replies.push(
      (await ask(prompt, r.rows ? READ_LIMITS.rowTokens : READ_LIMITS.noteTokens, () => {})).text,
    );
  }
  if (answerStopped())
    return done(
      `Stopped after reading ${parts.length} of ${parts.length} parts.`,
      parts.length,
      true,
    );
  const left = partial
    ? `\n\n(It is too long to read all of it: this is from the first ${parts.length} parts.)`
    : '';
  if (r.rows) {
    // A table asked for: the parts' rows, joined by code. Nothing is summarised away.
    return done(joinTables(replies), parts.length);
  }
  if (!usefulNotes(replies).length) return done(NOTHING_FOUND, parts.length);
  // Notes of many parts are first written shorter, batch by batch, until one pass holds them.
  let notes = usefulNotes(replies).map((x) => `Part ${x.i + 1}: ${x.n}`);
  for (let round = 0; round < 4 && notes.join('\n').length > READ_LIMITS.partChars; round++) {
    const batches = noteBatches(notes);
    const shorter: string[] = [];
    for (const [k, b] of batches.entries()) {
      if (answerStopped())
        return done('Stopped while putting the notes together.', parts.length, true);
      onStatus(`Putting the notes together (${k + 1} of ${batches.length})…`);
      shorter.push((await ask(shorterPrompt(r.question, r.what, b), 260, () => {})).text.trim());
    }
    notes = shorter.filter(Boolean);
  }
  onStatus('Writing the answer…');
  let shown = '';
  const combined = await ask(combinePrompt(question, r.what, notes, true), answerTokens, (full) =>
    onText((shown = full)),
  );
  const text = combined.text.trim() || shown.trim();
  return done(`${text}${left}`, parts.length, answerStopped());
}

/** For callers that only need to know a text is one reading (no parts, no scope pass). */
export const fitsOneReading = (sections: Section[]) =>
  joinSections(sections).length <= READ_LIMITS.singleChars;
