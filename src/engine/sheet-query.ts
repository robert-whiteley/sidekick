/**
 * Questions about an attached spreadsheet: the model writes one Excel formula (the query_sheet
 * tool, tools-logic.ts), code works it out exactly (src/files/formula.ts) and the answer shows
 * the formula used (a question in parts may get several, separated by ";": each is shown with
 * its result). A formula that can't be read or worked out is asked for once more with the
 * reason. "Add a column" returns the changed sheet, which can be saved as CSV. The model call is
 * passed in, so this is tested without one (__tests__/sheet-query-test.ts).
 */
import { CHART_KINDS, type ChartKind } from '@/files/chart';
import {
  addColumn,
  Arr,
  findColumn,
  FormulaError,
  type FormulaContext,
  resultError,
  resultText,
  runFormula,
  splitFormulas,
  splitTop,
  type Value,
} from '@/files/formula';
import {
  colName,
  columnHolding,
  columnValues,
  formatValue,
  fullestColumn,
  isNumberColumn,
  onlyNumberColumn,
  type Scalar,
  type Sheet,
  sheetSummary,
  tableOf,
} from '@/files/sheet';
import {
  argExample,
  catalogText,
  earlierLine,
  parseFillReply,
  ROUTER_SYSTEM,
  SHEET_TOOL,
  type ToolSpec,
  validateCall,
} from './tools-logic';

type Ask = (prompt: string, system: string, maxTokens: number) => Promise<string>;

/** The sheet's description is cut here so the prompt fits the model's window with room left. */
const SUMMARY_CHARS = 3000;
/** A formula is short; the reply's tokens allow a long one. */
const FILL_TOKENS = 260;

export type SheetAnswer =
  /** Worked out: the answer text (result + formula), and the changed sheets after a new column. */
  | {
      kind: 'answer';
      text: string;
      formula: string;
      sheets?: Sheet[];
      /** The result when it is a table (a value for each group, matching rows), header first. */
      table?: Scalar[][];
      /** A chart of the table was asked for: its kind. */
      chart?: ChartKind;
    }
  /** The model said the tool doesn't fit (a question about the sheet's words): read it instead. */
  | { kind: 'read' }
  /** No formula worked, after one retry: the reason, for the reply. */
  | { kind: 'failed'; text: string; formula?: string; error?: string };

/** Columns offered by name as choices up to this many (a wider sheet's are written freely). */
const MAX_CHOICES = 40;

/** The names of [sheet]'s columns: each header, or its letter when it has none. */
export function columnNames(sheet: Sheet): string[] {
  const t = tableOf(sheet);
  return Array.from({ length: t.width }, (_, c) => t.headers[c]?.trim() || colName(c));
}

/** [names] as a list of choices, or null when there are too many or two read the same. */
function columnChoices(names: string[]): string[] | null {
  const lower = new Set(names.map((n) => n.toLowerCase()));
  const plain = names.every((n) => n && !n.includes('|'));
  return names.length && names.length <= MAX_CHOICES && lower.size === names.length && plain
    ? names
    : null;
}

/**
 * The tool for this workbook: its sheets and columns in the description, and the columns of
 * [sheet] as the choices for "of" and "group_by". The model picks the column from the header
 * list and code does the sum: asked "Total quantity", it added up Amount (phone, vc17).
 */
export function sheetTool(sheets: Sheet[], sheet = 0): ToolSpec {
  let summary = sheetSummary(sheets);
  if (summary.length > SUMMARY_CHARS) summary = `${summary.slice(0, SUMMARY_CHARS)}…`;
  const choices = sheets[sheet] ? columnChoices(columnNames(sheets[sheet])) : null;
  const args = choices
    ? {
        ...SHEET_TOOL.args,
        of: {
          ...SHEET_TOOL.args.of,
          desc: `${SHEET_TOOL.args.of.desc}, the header of the one the request names: ${choices.join(', ')}`,
        },
      }
    : SHEET_TOOL.args;
  return { ...SHEET_TOOL, args, desc: `${SHEET_TOOL.desc}.\nThe spreadsheet:\n${summary}` };
}

/**
 * The formula pass's system prompt: the tool and its arguments, the same for every sheet and
 * question, so the phone keeps it read in (askLlm cacheSystem) and a question reads only its own
 * words and the sheet's few lines. Read whole with every question (the tool's ~430 tokens and the
 * sheet's), the pass took 11–16 s of a 21–24 s sheet answer on a Pixel 5 (phone, vc18).
 */
export const SHEET_SYSTEM = `${ROUTER_SYSTEM}\nThe tool:\n${catalogText([SHEET_TOOL])}`;

/**
 * The formula pass's prompt: the request, the sheet's summary (its sheets, and each column's
 * kind and a few values: no rows, which only add tokens) and its headers, which "of" and
 * "group_by" name. The tool itself is in [SHEET_SYSTEM].
 */
export function sheetPrompt(
  question: string,
  now: Date,
  sheets: Sheet[],
  sheet = 0,
  previous?: { q: string; a: string },
): string {
  let summary = sheetSummary(sheets);
  if (summary.length > SUMMARY_CHARS) summary = `${summary.slice(0, SUMMARY_CHARS)}…`;
  const choices = sheets[sheet] ? columnChoices(columnNames(sheets[sheet])) : null;
  // One line of headers: restated as the tool's own of and group_by lines here, the model
  // filled them for questions that name no column (cloud bench, vc18 branch: 15/18 twice).
  const args = choices
    ? `\nIts headers (of and group_by take the header of the one the request names): ${choices.join(', ')}`
    : '';
  const lookups = sheets[sheet] ? lookupLines(sheets, sheet) : '';
  return `Now: ${now.toDateString()} ${two(now.getHours())}:${two(now.getMinutes())}.
${previous ? `${earlierLine(previous)}\n` : ''}Request: ${JSON.stringify(question)}
The spreadsheet:
${summary}${args}${lookups}

Reply with one JSON object of ${SHEET_TOOL.name}'s arguments, keyed by the argument names before the colons (for example ${argExample(SHEET_TOOL)}), only those said or implied by the request. When the request names one value of a column (a category, team, month), only the rows with that value count: use a condition. If this tool does not fit the request, reply {"none":true}.`;
}

const two = (n: number) => String(n).padStart(2, '0');

/**
 * For each other sheet sharing a column with [sheet] (a key, like Item on Sales and Prices): its
 * values for each row as the formula would read them, XLOOKUP on that key. Without it the model
 * multiplied the two sheets' ranges directly (=SUMPRODUCT(Sales!D2:D61 * Prices!B2:B6), #N/A).
 */
export function lookupLines(sheets: Sheet[], sheet: number): string {
  const mine = columnNames(sheets[sheet]);
  const lower = new Map(mine.map((n) => [n.toLowerCase(), n]));
  const lines: string[] = [];
  sheets.forEach((other, i) => {
    if (i === sheet) return;
    const theirs = columnNames(other);
    const key = theirs.find((n) => lower.has(n.toLowerCase()));
    if (!key) return;
    const name = other.name.replace(/'/g, "''");
    for (const v of theirs.filter((n) => n !== key).slice(0, 3))
      lines.push(
        `- ${v} from "${other.name}" for each row: XLOOKUP([${lower.get(key.toLowerCase())}],'${name}'![${key}],'${name}'![${v}])`,
      );
  });
  return lines.length ? `\nValues from other sheets (in a formula):\n${lines.join('\n')}` : '';
}

/** Whether [name] is a column of [sheet] (by header or letter). */
const findColumnIn = (sheet: Sheet | undefined, name: string) =>
  !!sheet && findColumn(tableOf(sheet), name) >= 0;

/**
 * A follow-up's missing column, from the sheet answer before it: "And the least?" after "Which
 * team sold the most?" (=…GROUPBY([Team],[Amount],SUM)…) filled group_by and aggregate but no
 * "of" (cloud bench). Returns the column (not [group]) and the earlier aggregate, if any.
 */
export function previousMeasure(
  previous: { q: string; a: string } | undefined,
  sheet: Sheet,
  group: string,
): { of: string; aggregate?: string } | null {
  const formula = previous?.a.match(/Formula: (=.*)$/m)?.[1];
  if (!formula) return null;
  const t = tableOf(sheet);
  const g = group ? findColumn(t, group.replace(/^\[|\]$/g, '').trim()) : -1;
  const named = [...formula.matchAll(/\[([^\]]+)\]/g)]
    .map((m) => m[1].trim())
    .filter((n) => {
      const c = findColumn(t, n);
      return c >= 0 && c !== g;
    });
  const of = named.at(-1);
  if (!of) return null;
  const aggregate = formula.match(/GROUPBY\([^)]*,\s*(SUM|AVERAGE|COUNT|MAX|MIN)\s*\)/i)?.[1];
  return { of, aggregate: aggregate?.toLowerCase() };
}

/**
 * "of" and "group_by" as the sheet's column names: a letter ("D") or a name in brackets is the
 * column it names. Returns the reason when one names no column of the sheet, for the retry
 * (left to the schema, it would be dropped without a word and the answer be over all rows).
 */
export function resolveColumns(args: Record<string, unknown>, sheet: Sheet): string | null {
  const t = tableOf(sheet);
  const names = columnNames(sheet);
  valueAsOf(args, sheet);
  for (const key of ['of', 'group_by']) {
    const raw = args[key];
    if (typeof raw !== 'string' || !raw.trim()) continue;
    const c = findColumn(
      t,
      raw
        .trim()
        .replace(/^\[|\]$/g, '')
        .trim(),
    );
    if (c >= 0) args[key] = names[c];
    else
      return `${key} "${raw.trim()}" is not a column of the sheet: its columns are ${names.join(', ')}`;
  }
  return null;
}

/**
 * "of" naming a value of a column, not a column ({"of": "<a team>"} for a follow-up about one
 * more group): the rows with that value are meant, so it becomes a named group of the column that
 * holds it, and "of" is left to the sheet's column of numbers. Read on the sheet's cells; a value
 * that is also a column's name stays the column.
 */
function valueAsOf(args: Record<string, unknown>, sheet: Sheet): void {
  const raw = typeof args.of === 'string' ? args.of.replace(/^\[|\]$/g, '').trim() : '';
  if (!raw || findColumn(tableOf(sheet), raw) >= 0) return;
  const holder = columnHolding(sheet, [raw]);
  if (!holder) return;
  const group = typeof args.group_by === 'string' ? args.group_by.trim() : '';
  if (
    group &&
    findColumn(tableOf(sheet), group.replace(/^\[|\]$/g, '').trim()) !==
      findColumn(tableOf(sheet), holder)
  )
    return;
  args.group_by = holder;
  args.show = 'named';
  args.groups = raw;
  delete args.of;
}

/**
 * A sum or an average needs a column of numbers: "of" naming a column of text or dates (the group
 * column itself, of = group_by with aggregate sum, for a follow-up about one more group: expect
 * bench, 15 to 20 Dec) added up to 0 for every group. The sheet's one column
 * of numbers is meant then; with several, the reason goes to the retry. Read on the sheet's
 * cells, never the request's words. Call after resolveColumns.
 */
export function numbersFor(args: Record<string, unknown>, sheet: Sheet): string | null {
  const aggregate = String(args.aggregate ?? '')
    .trim()
    .toLowerCase();
  const of = typeof args.of === 'string' ? args.of.trim() : '';
  // Left out, the aggregate is a sum when "of" is given (answerSheetQuestion). A formula or a new
  // column of the model's own is read as written.
  const own = (typeof args.formula === 'string' && args.formula.trim()) || args.new_column;
  if (!of || own || !['', 'sum', 'average'].includes(aggregate)) return null;
  const c = findColumn(tableOf(sheet), of.replace(/^\[|\]$/g, '').trim());
  if (c < 0 || isNumberColumn(sheet, c)) return null;
  const numbers = onlyNumberColumn(sheet);
  if (numbers) {
    args.of = numbers;
    return null;
  }
  return `of "${of}" holds no numbers to ${aggregate || 'sum'}: say in "of" which column of numbers`;
}

/** "What columns does it have?": the sheets and their columns, from code. */
export function columnsText(sheets: Sheet[]): string {
  return `The spreadsheet's columns:\n${sheetSummary(sheets)}`;
}

/**
 * An average of one range divided by another (=AVERAGE(Minutes / Km)) is the mean of each row's
 * ratio, not the overall rate asked for ("average pace": 6.05 for 158 min over 25.8 km, whose
 * rate is 6.12, emulator h2h F03). Written as the total over the total instead.
 */
export function overallRate(formula: string): string {
  const m = /^\s*=?\s*AVERAGE\(\s*([^()/,;]+?)\s*\/\s*([^()/,;]+?)\s*\)\s*$/i.exec(formula);
  return m ? `=SUM(${m[1]})/SUM(${m[2]})` : formula;
}

const asFormula = (f: string) => (f.trim().startsWith('=') ? f.trim() : `=${f.trim()}`);

/** Conditional totals: one value each, for the rows matching their conditions. */
const CONDITIONAL = /^=?\s*(SUMIFS?|COUNTIFS?|AVERAGEIFS?|MAXIFS|MINIFS)\s*\(/i;

/** Whether [term] is one call whose bracket closes at its end. */
function oneCall(term: string): boolean {
  let depth = 0;
  let quote = '';
  for (let i = 0; i < term.length; i++) {
    const c = term[i];
    if (quote) {
      if (c === quote) quote = '';
    } else if (c === '"' || c === "'") quote = c;
    else if (c === '(') depth++;
    else if (c === ')' && --depth === 0) return i === term.length - 1;
  }
  return false;
}

/**
 * The terms of [formula] when it adds up conditional totals (SUMIF(...)+SUMIF(...)), else null.
 * Asked for "a total per team", the model wrote one SUMIF per team added together, so the answer
 * was one grand total (cloud emulator; a description with a GROUPBY example didn't stop it on the
 * laptop). Each term is then shown with its own result, and the sum after them.
 */
export function conditionalTerms(formula: string): string[] | null {
  const terms = splitTop(formula, '+');
  return terms.length > 1 && terms.every((t) => CONDITIONAL.test(t) && oneCall(t)) ? terms : null;
}

/** Aggregate → [over all rows, with conditions]. */
const AGGREGATES: Record<string, [string, string]> = {
  sum: ['SUM', 'SUMIFS'],
  count: ['COUNTA', 'COUNTIFS'],
  average: ['AVERAGE', 'AVERAGEIFS'],
  max: ['MAX', 'MAXIFS'],
  min: ['MIN', 'MINIFS'],
};

/**
 * What the model asked of column [group] (query_sheet's "show"): a result for each value, the one
 * value with the largest or smallest result, the values it names, or one result over all rows.
 */
export type GroupShow = { each: true } | { top: 'most' | 'least' } | { values: string[] } | null;

/**
 * The model's "show" and "groups" read as a [GroupShow]: each (also when left out), most, least,
 * or named with the groups it lists (comma-separated or a list). The model decides; the
 * question's words are not read. One result over all rows is asked by leaving group_by out: a
 * "total" choice next to the others was picked for "a total for each team" (cloud bench, 29 Nov).
 */
export function readShow(show: unknown, groups?: unknown): GroupShow {
  if (show === 'most' || show === 'least') return { top: show };
  if (show !== 'named') return { each: true };
  const raw = typeof groups === 'string' ? groups.split(',') : Array.isArray(groups) ? groups : [];
  const values = raw.map((v) => String(v).trim()).filter(Boolean);
  return values.length ? { values } : { each: true };
}

/**
 * Named groups that are values of column [group]; none of them (the model named the column
 * itself: {"group_by": "Team", "show": "named", "groups": "Team"} for "the most expensive item",
 * cloud bench 30 Nov): a result for each value instead. Compared in code, on the sheet's cells.
 */
export function inColumn(asked: GroupShow, sheet: Sheet, group: string): GroupShow {
  if (!asked || !('values' in asked)) return asked;
  const t = tableOf(sheet);
  const c = findColumn(t, group.replace(/^\[|\]$/g, '').trim());
  if (c < 0) return asked;
  const have = new Set(columnValues(t, c).map((v) => formatValue(v).trim().toLowerCase()));
  const values = asked.values.filter((v) => have.has(v.trim().toLowerCase()));
  return values.length ? { values } : { each: true };
}

/**
 * The formula for [aggregate] of column [of] by column [group], as [asked]: one result for each
 * value, largest first (smallest first for min); the one value with the largest or smallest
 * result ("which team spent the most", "the most expensive item" names it); one for each named
 * value; or one over all rows. The model only names the columns and the
 * aggregate: it wrote per-group formulas wrongly (SUMIF+SUMIF+SUMIF, a grand total; GROUPBY with
 * COUNT inside; one team's average). [numbers] is the sheet's only column of numbers, meant
 * when "of" is left out ("how much did each team spend").
 */
export function groupedFormula(
  group: string,
  aggregate: string,
  of: string,
  asked: GroupShow,
  numbers: string | null = null,
): string {
  const col = (c: string) => `[${c.trim().replace(/^\[|\]$/g, '')}]`;
  const name = aggregate.trim().toLowerCase();
  const over = of.trim() || (name === 'count' && group ? '' : (numbers ?? ''));
  const [all, ifs] = AGGREGATES[name] ?? AGGREGATES[over ? 'sum' : 'count'];
  const each = group ? ` for each ${group}` : '';
  if (!over && (all !== 'COUNTA' || !group))
    throw new FormulaError(`say in "of" which column to ${name || 'sum'}${each}`);
  const g = col(group);
  const values = over ? col(over) : g;
  if (asked && 'values' in asked) {
    const cond = (v: string) => `${g},"${v.replace(/"/g, '""')}"`;
    return asked.values
      .map((v) => (all === 'COUNTA' ? `=${ifs}(${cond(v)})` : `=${ifs}(${values},${cond(v)})`))
      .join('; ');
  }
  if (asked && 'top' in asked)
    return `=TAKE(SORT(GROUPBY(${g},${values},${all}),2,${asked.top === 'most' ? -1 : 1}),1)`;
  if (asked) return `=SORT(GROUPBY(${g},${values},${all}),2,${all === 'MIN' ? 1 : -1})`;
  return `=${all}(${values})`;
}

/** "All rows: 378 (=SUM([Quantity]))" under a result for each group; null if it can't be had. */
function overallLine(formula: string, aggregate: string, ctx: FormulaContext): string | null {
  try {
    const v = runFormula(formula, ctx);
    if (resultError(v)) return null;
    const name = aggregate.trim().toLowerCase();
    const what = name === 'count' ? 'All rows' : name === 'sum' || !name ? 'Total' : 'All rows';
    return `${what}: ${resultText(v)} (${asFormula(formula)})`;
  } catch {
    return null;
  }
}

/**
 * A result as rows, header first, when it is a table of at least two rows: what a chart or a
 * file is made from, cell for cell. [head]: the columns' names when the result has none.
 */
export function resultRows(v: Value, head: string[] = []): Scalar[][] | undefined {
  if (!(v instanceof Arr) || v.rows < 2 || !v.cols) return undefined;
  const names = v.headers?.some(Boolean) ? v.headers : head;
  const rows: Scalar[][] = names.some(Boolean)
    ? [Array.from({ length: v.cols }, (_, c) => names[c] ?? '')]
    : [];
  for (let r = 0; r < v.rows; r++) rows.push(Array.from({ length: v.cols }, (_, c) => v.at(r, c)));
  return rows;
}

/** The answer text: what it is, the result, and the formula used. */
export function sheetAnswerText(result: string, formula: string, label?: string): string {
  const multi = result.includes('\n');
  const head = label ? (multi ? `${label}:\n` : `${label}: `) : '';
  return `${head}${result}\n\nFormula: ${asFormula(formula)}`;
}

/**
 * Works out [question] on [sheets] (bare columns refer to [sheet]). [previous]: the last question
 * about this sheet and its answer, so a follow-up ("and the least?") is read with it.
 */
export async function answerSheetQuestion(
  question: string,
  sheets: Sheet[],
  sheet: number,
  ask: Ask,
  now = new Date(),
  previous?: { q: string; a: string },
): Promise<SheetAnswer> {
  const tool = sheetTool(sheets, sheet);
  const prompt = sheetPrompt(question, now, sheets, sheet, previous);
  const ctx: FormulaContext = { sheets, sheet, now: now.getTime() };
  let p = prompt;
  let last: { formula?: string; error: string } = { error: '' };
  for (let attempt = 0; attempt < 2; attempt++) {
    const reply = await ask(p, SHEET_SYSTEM, FILL_TOKENS).catch(() => '');
    const call = parseFillReply(reply, tool.name);
    if (call?.tool === 'none') return attempt === 0 ? { kind: 'read' } : failed(last);
    // groups as a list (["Red", "Blue"]) is text to the schema, which would drop it.
    if (call && Array.isArray(call.args?.groups)) call.args.groups = call.args.groups.join(', ');
    // {"group_by": "none"} for "How many rows are there?" (cloud bench, vc18 branch): no groups.
    const g = call?.args?.group_by;
    if (
      typeof g === 'string' &&
      /^(none|null|all|-)$/i.test(g.trim()) &&
      !findColumnIn(sheets[sheet], g)
    )
      delete call!.args.group_by;
    const notColumn = call
      ? (resolveColumns(call.args, sheets[sheet]) ?? numbersFor(call.args, sheets[sheet]))
      : null;
    const v = call && !notColumn ? validateCall(call, [tool]) : null;
    if (notColumn) {
      last = { error: notColumn };
    } else if (!v || !v.ok) {
      last = { error: v && !v.ok ? v.error : 'no formula in the reply' };
    } else if (
      v.args.columns === true &&
      !v.args.formula &&
      !v.args.aggregate &&
      !v.args.group_by &&
      !v.args.new_column
    ) {
      // Which columns it has: listed from the sheet, not written by the model.
      return { kind: 'answer', text: columnsText(sheets), formula: '' };
    } else {
      const label = typeof v.args.label === 'string' ? v.args.label : undefined;
      const column = typeof v.args.new_column === 'string' ? v.args.new_column : undefined;
      let group = typeof v.args.group_by === 'string' ? v.args.group_by.trim() : '';
      // Groups named with no group_by ("the total for Red and the total for Blue" filled
      // {"of": "Cost", "aggregate": "sum", "groups": ["Red", "Blue"]}, cloud bench 30 Nov): the
      // column that holds them, found on the sheet.
      const named = readShow('named', v.args.groups);
      const given = typeof v.args.formula === 'string' && v.args.formula.trim();
      if (!group && !column && !given && named && 'values' in named) {
        group = columnHolding(sheets[sheet], named.values) ?? '';
        if (group && v.args.show == null) v.args.show = 'named';
      }
      let formula = overallRate(typeof v.args.formula === 'string' ? v.args.formula : '');
      const chart = CHART_KINDS.find((k) => k === v.args.chart);
      try {
        let aggregate = String(v.args.aggregate ?? '').trim();
        // A follow-up with no column: the earlier answer's, and its aggregate. "the least" written
        // as min (with show most) is then the other end of the same measure.
        // Also with the same column named: "And the least?" filled {"aggregate": "min", "of":
        // "Amount", "show": "most"}, the team with the largest smallest sale (cloud bench).
        const before =
          group && !column && !formula.trim()
            ? previousMeasure(previous, sheets[sheet], group)
            : null;
        const table = tableOf(sheets[sheet]);
        const ofNow = String(v.args.of ?? '')
          .replace(/^\[|\]$/g, '')
          .trim();
        if (before && (!ofNow || findColumn(table, ofNow) === findColumn(table, before.of))) {
          v.args.of = before.of;
          const end = aggregate.toLowerCase();
          if (before.aggregate && (end === 'min' || end === 'max') && before.aggregate !== end) {
            v.args.show = end === 'min' ? 'least' : 'most';
            aggregate = before.aggregate;
          }
        }
        // A count with no column ({"aggregate": "count"} for "how many rows are there?", cloud
        // bench 30 Nov) counts the rows by the fullest column.
        if (aggregate.toLowerCase() === 'count' && !group && !formula.trim() && !v.args.of)
          v.args.of = fullestColumn(sheets[sheet]) ?? '';
        // aggregate and of alone, with no formula, are one result over all rows ("add up the net
        // prices" filled {"aggregate": "sum", "of": "B"}: cloud emulator, 28 Nov).
        if ((group || (aggregate && !formula.trim())) && !column) {
          // A chart of groups shows each of them, whatever "show" was left at.
          const asked = group
            ? (inColumn(readShow(v.args.show, v.args.groups), sheets[sheet], group) ??
              (chart ? { each: true as const } : null))
            : null;
          // The model's formula is kept unless it asked for each value or the top one, or gave none.
          if ((asked && ('each' in asked || 'top' in asked)) || !formula.trim())
            formula = groupedFormula(
              group,
              aggregate,
              String(v.args.of ?? ''),
              asked,
              onlyNumberColumn(sheets[sheet]),
            );
        }
        // A result for each group also gets the one over all rows, as Excel's GROUPBY adds a
        // total: asked "what is the total quantity?", the model still named a group_by
        // ({"aggregate": "sum", "of": "D", "group_by": "B"}, cloud bench 30 Nov; "how many
        // rows" gave a count per team on the phone), and the answer asked for is then there too.
        const of = String(v.args.of ?? '').trim();
        const agg = aggregate || (of ? 'sum' : 'count');
        let overall: string | null = null;
        if (group && !column && formula.startsWith('=SORT(GROUPBY('))
          try {
            overall = groupedFormula(
              '',
              agg,
              of || (agg.toLowerCase() === 'count' ? group : ''),
              null,
              onlyNumberColumn(sheets[sheet]),
            );
          } catch {}
        if (!formula.trim()) throw new FormulaError('formula missing');
        if (column) {
          const r = addColumn(ctx, column, formula);
          const changed = sheets.map((s, i) => (i === sheet ? r.sheet : s));
          const shown = r.values.slice(0, 5).map(formatValue).join(', ');
          const more = r.values.length > 5 ? ', …' : '';
          // A column of numbers also gets its total, summed here: "add 20% VAT and give me the new
          // total" answered with the rows only, no total (emulator h2h F04).
          const nums = r.values.filter((x): x is number => typeof x === 'number' && isFinite(x));
          const total =
            nums.length > 1 && nums.length === r.values.length
              ? ` Total: ${formatValue(Math.round(nums.reduce((a, b) => a + b, 0) * 1e6) / 1e6)}.`
              : '';
          const text = sheetAnswerText(
            `Added the column "${column}" (${r.values.length} row${r.values.length === 1 ? '' : 's'}: ${shown}${more}).${total} Save the sheet to keep it.`,
            formula,
          );
          return { kind: 'answer', text, formula: asFormula(formula), sheets: changed };
        }
        const split = splitFormulas(formula);
        const terms = split.length === 1 ? conditionalTerms(formula) : null;
        const parts = terms ?? split;
        if (parts.length > 1) {
          // Several formulas for a question in parts: each result with its own formula.
          const values = parts.map((f) => runFormula(f, ctx));
          const bad = values.findIndex((v) => resultError(v));
          if (bad >= 0)
            last = { formula, error: `${asFormula(parts[bad])} gives ${resultError(values[bad])}` };
          else {
            const lines = values.map((v, i) => `${resultText(v)} (${asFormula(parts[i])})`);
            if (terms) lines.push(`Together: ${resultText(runFormula(formula, ctx))}`);
            return {
              kind: 'answer',
              text: `${label ? `${label}:\n` : ''}${lines.join('\n')}`,
              formula: parts.map(asFormula).join('; '),
            };
          }
        } else {
          const value = runFormula(formula, ctx);
          const err = resultError(value);
          if (err) last = { formula, error: `the formula gives ${err}` };
          else {
            const all = overall ? overallLine(overall, agg, ctx) : null;
            return {
              kind: 'answer',
              text: sheetAnswerText(
                all ? `${resultText(value)}\n${all}` : resultText(value),
                formula,
                label,
              ),
              formula: asFormula(formula),
              table: resultRows(value, group ? [group, of ? `${agg} of ${of}` : agg] : []),
              chart,
            };
          }
        }
      } catch (e) {
        if (!(e instanceof FormulaError)) throw e;
        last = { formula, error: e.message };
      }
    }
    p = `${prompt}\nYour reply ${reply.trim().slice(0, 300)} didn't work: ${last.error}. Reply again with a corrected formula.`;
  }
  return failed(last);
}

function failed(last: { formula?: string; error: string }): SheetAnswer {
  const text = last.formula
    ? `I couldn't work that out from the sheet: ${last.error}.\n\nFormula tried: ${asFormula(last.formula)}`
    : "I couldn't work that out from the sheet. Try asking with the column names.";
  return { kind: 'failed', text, formula: last.formula, error: last.error };
}
