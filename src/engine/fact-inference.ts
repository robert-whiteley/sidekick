import SidekickNative from '../../modules/sidekick-native';
import { type BackgroundKind, backgroundPassAllowed, heldBack } from './background-budget';
import { askLlmInBackground, cancelLlm } from './llm';
import {
  factPrompt,
  MAX_FACT_LINES,
  notFactCheckPrompt,
  parseFacts,
  parseSensitive,
  saidAt,
  type SaidLine,
  sensitiveCheckPrompt,
  unmarked,
} from '@/memory/fact-extraction';
import { finishPersonFactCheck, uncheckedPersonFacts } from '@/memory/people';
import { markFactsScanned, ownerLinesToScan, suggestFacts } from '@/memory/store';
import { getSettings } from './settings';
import { errorLabel } from './log';

let running: Promise<void> | null = null;
let cancelled = false;

/**
 * Reads a batch of the owner's new lines and proposes facts for approval. Runs only when the
 * model is already in memory (never loads it just for this); a question cancels it.
 */
export function inferFactsIfIdle(): Promise<void> {
  if (running || !SidekickNative.llmIsLoaded()) return running ?? Promise.resolve();
  // Over the background budget, or the phone is hot: the lines wait for a later tick.
  if (!backgroundPassAllowed('facts')) return Promise.resolve();
  cancelled = false;
  running = (async () => {
    await checkPersonFacts();
    if (cancelled) return;
    const lines = await ownerLinesToScan(MAX_FACT_LINES);
    if (!lines.length) return;
    const sensitiveOk = getSettings().suggestSensitiveFacts;
    const prompt = factPrompt(lines, sensitiveOk);
    const { text } = await askLlmInBackground(prompt, null, { maxTokens: 120 }, 'facts');
    if (cancelled) return; // partial output: try these lines again later
    const parsed = parseFacts(
      text,
      lines.map((l) => l.text),
    );
    // The checks that follow are budgeted passes of their own ('checks'): each is checked as it
    // reaches the model; held back, these lines are read again on a later tick.
    const facts = await withoutNonFacts(parsed, lines, 'checks');
    if (cancelled) return;
    const kept = sensitiveOk ? facts : await withoutPrivate(facts, 'checks');
    if (cancelled) return;
    // Each fact is dated from when its line was said ("tomorrow" → that day's date).
    await suggestFacts(
      kept.map((f) => {
        const at = saidAt(f, lines);
        return { text: f, at, told: lines.some((l) => l.at === at && l.toAssistant) };
      }),
    );
    await markFactsScanned(lines.map((l) => l.id));
  })()
    .catch((e) => {
      if (!cancelled && !heldBack(e)) console.log(`[facts] inference failed: ${errorLabel(e)}`);
    })
    .finally(() => {
      running = null;
    });
  return running;
}

/**
 * What other people said about themselves waits here until the model has said which lines touch
 * a private topic (health, beliefs, sexuality, politics, money): those are deleted, the rest are
 * suggested on the person's page. With private topics allowed, nothing waits.
 */
async function checkPersonFacts() {
  const facts = await uncheckedPersonFacts(MAX_FACT_LINES);
  if (!facts.length) return;
  if (getSettings().suggestSensitiveFacts) {
    await finishPersonFactCheck(
      facts.map((f) => f.id),
      [],
    );
    return;
  }
  const { text } = await askLlmInBackground(
    sensitiveCheckPrompt(facts.map((f) => f.text)),
    null,
    { maxTokens: 20 },
    'checks',
  );
  if (cancelled) return;
  const marked = parseSensitive(text, facts.length);
  const drop = facts.filter((_, i) => !marked || marked.has(i)).map((f) => f.id);
  const keep = facts.filter((f) => !drop.includes(f.id)).map((f) => f.id);
  console.log(`[facts] person facts checked: ${keep.length} kept, ${drop.length} private`);
  await finishPersonFactCheck(keep, drop);
}

/**
 * The owner's suggested facts minus those the model marks as a private topic. The fact prompt
 * also asks to leave them out, but on the phone the model still suggested 5 of 5 private ones
 * (diagnosis, vote, debt, faith, partner; facts bench, 27 Nov), while this separate check, the
 * same one as for other people's facts, caught them. An unclear reply drops them all.
 */
export async function withoutPrivate(facts: string[], kind?: BackgroundKind): Promise<string[]> {
  if (!facts.length) return facts;
  const { text } = await askLlmInBackground(
    sensitiveCheckPrompt(facts),
    null,
    { maxTokens: 20 },
    kind,
  );
  return unmarked(facts, parseSensitive(text, facts.length));
}

/**
 * The suggested facts minus those the model, asked separately, says are not facts: a request or
 * question to the assistant or a person ("resume the camera" had become "My preference is to
 * resume the camera"), something about that moment only, or a line with no value. The fact
 * prompt says so too; like the private-topic check, the separate question is the one that holds.
 * An unclear reply drops them all.
 */
export async function withoutNonFacts(
  facts: string[],
  lines: SaidLine[],
  /** A budgeted pass when Listen sets it off ('checks'); the bench runs it unbudgeted. */
  kind?: BackgroundKind,
): Promise<string[]> {
  if (!facts.length) return facts;
  const { text } = await askLlmInBackground(
    notFactCheckPrompt(facts, lines),
    null,
    { maxTokens: 20 },
    kind,
  );
  return unmarked(facts, parseSensitive(text, facts.length));
}

/** Stops a running fact pass so a question gets the model at once. */
export async function stopFactInference() {
  if (!running) return;
  cancelled = true;
  cancelLlm();
  await running;
}
