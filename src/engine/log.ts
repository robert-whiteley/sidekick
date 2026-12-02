/**
 * What the app's log lines (`[ask] …`, `[decide] …`) may carry. They print in release builds too
 * (React Native sends console.log to the phone's own log, logcat, under the tag ReactNativeJS;
 * nothing leaves the phone), so that real use leaves timings to look at. A line holds timings,
 * labels and counts only: never the question, the answer, a name, a file name or anything from
 * memory. Everything else a line wants to print goes through one of these, and
 * __tests__/log-lines-test.ts checks every call site.
 */

const MAX_ERROR = 160;
const MAX_LABEL = 40;
const MAX_WORD = 24;

/** Quoted text, file paths and links are where an error message or a status carries content. */
function scrub(text: string): string {
  return (
    text
      .replace(/\s+/g, ' ')
      // "…", “…”, `…`, and '…' (not the apostrophe in "couldn't").
      .replace(/"[^"]*"|“[^”]*”|`[^`]*`|(?<![A-Za-z])'[^']*'/g, '"…"')
      // Links and paths (a/b, /a/b, file:///a/b, content://…), to the end of the run.
      .replace(/(?:[a-z][a-z0-9+.-]*:\/\/|\/)?[^\s/"]*\/[^\s"]*/gi, '<path>')
      .trim()
  );
}

const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max)}…` : text);

/**
 * An error for a log line: its kind, code and message with quoted text, paths and links taken
 * out, on one line, clipped.
 */
export function errorLabel(e: unknown): string {
  let text: string;
  if (e instanceof Error) {
    const code = (e as { code?: unknown }).code;
    const kind = typeof code === 'string' && code ? `${e.name} ${code}` : e.name;
    text = `${kind}: ${e.message}`;
  } else {
    text = typeof e === 'string' ? e : String(e);
  }
  return clip(scrub(text), MAX_ERROR);
}

/**
 * The first word of a model's short reply ("ANSWER", "DO", "yes"): letters, digits, `_` and `-`
 * only, clipped. A reply that rambles on (and so could repeat the question) prints as its first
 * word alone; an empty one as `-`.
 */
export function logWord(reply: string | null | undefined): string {
  const first = (reply ?? '').trim().split(/\s+/)[0] ?? '';
  const word = first.replace(/[^A-Za-z0-9_-]/g, '').slice(0, MAX_WORD);
  return word || '-';
}

/** A short label made by the app (a status line, a source kind): scrubbed like an error, clipped. */
export function logLabel(label: string | null | undefined): string {
  return clip(scrub(label ?? ''), MAX_LABEL) || '-';
}

/** What kind of file a path or name is (".pdf"), never its name; "file" when it has no ending. */
export function fileKind(pathOrName: string | null | undefined): string {
  const m = /\.([A-Za-z0-9]{1,8})$/.exec(pathOrName ?? '');
  return m ? `.${m[1].toLowerCase()}` : 'file';
}

/**
 * A tool call's arguments for a log line, never their words: a choice from the tool's own list
 * ("do=forget"), a flag as true/false, a number as "#", and other text as its length
 * ("fact=24ch"). Argument names the tool doesn't have are only counted, as the model may write
 * content as a key. [spec] is the tool's own argument list (tools-logic.ts).
 */
export function argsLabel(
  args: Record<string, unknown> | null | undefined,
  spec: { args: Record<string, { values?: readonly string[] }> } | null | undefined,
): string {
  if (!args || !spec) return '';
  const parts: string[] = [];
  let other = 0;
  for (const [k, v] of Object.entries(args)) {
    const a = Object.prototype.hasOwnProperty.call(spec.args, k) ? spec.args[k] : undefined;
    if (!a) {
      other++;
      continue;
    }
    if (typeof v === 'boolean') parts.push(`${k}=${v}`);
    else if (typeof v === 'number') parts.push(`${k}=#`);
    else if (typeof v === 'string') {
      const listed = a.values?.find((x) => x.toLowerCase() === v.trim().toLowerCase());
      parts.push(listed !== undefined ? `${k}=${listed}` : `${k}=${v.length}ch`);
    } else parts.push(`${k}=${Array.isArray(v) ? 'list' : typeof v}`);
  }
  if (other) parts.push(`+${other} other`);
  return parts.join(' ');
}
