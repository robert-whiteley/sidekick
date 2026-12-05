import SidekickNative from '../../modules/sidekick-native';
import { backgroundPassAllowed, heldBack } from './background-budget';
import { askLlmInBackground, cancelLlm } from './llm';
import { getSettings } from './settings';
import {
  followupPrompt,
  MAX_FOLLOWUP_LINES,
  MAX_TYPED_LINES,
  parseFollowups,
  parseTyped,
  TYPED_SYSTEM,
  typedPrompt,
} from '@/memory/followup-logic';
import { linesForFollowups, markFollowupsScanned, suggestFollowups } from '@/memory/followups';
import { offerNewFollowup } from './followup-offer';
import { errorLabel } from './log';

let running: Promise<void> | null = null;
let cancelled = false;

/**
 * Reads a batch of recent lines (conversations, questions, photo notes) and proposes to-dos,
 * events and reminders for approval. Like fact inference: only when the model is already loaded,
 * and a question cancels it.
 */
export function inferFollowupsIfIdle(): Promise<void> {
  if (
    running ||
    !getSettings().suggestFollowups ||
    !SidekickNative.llmIsLoaded() ||
    // Over the background budget, or the phone is hot: the lines wait for a later tick.
    !backgroundPassAllowed('followups')
  ) {
    return running ?? Promise.resolve();
  }
  cancelled = false;
  running = (async () => {
    const all = await linesForFollowups(MAX_FOLLOWUP_LINES);
    // A typed line is read only when the model says it holds something still to do (a forced
    // choice, one short pass each, a few per go; the rest of this batch waits for the next).
    const lines: typeof all = [];
    let asked = 0;
    for (const l of all) {
      if (!l.typed) {
        lines.push(l);
        continue;
      }
      if (asked >= MAX_TYPED_LINES) break;
      asked++;
      const said = await askLlmInBackground(
        typedPrompt(l.typed),
        null,
        { system: TYPED_SYSTEM, maxTokens: 3 },
        'followups',
      );
      if (cancelled) return;
      if (parseTyped(said.text)) lines.push(l);
      else await markFollowupsScanned([l.id]);
    }
    if (!lines.length) return;
    const { text } = await askLlmInBackground(
      followupPrompt(lines),
      null,
      { maxTokens: 160 },
      'followups',
    );
    if (cancelled) return; // partial output: try these lines again later
    const t0 = Date.now();
    const added = await suggestFollowups(parseFollowups(text, lines), t0);
    await markFollowupsScanned(lines.map((l) => l.id));
    // Found something: one is offered in the chat now, the rest wait in Memory (followup-offer.ts).
    if (added) await offerNewFollowup(t0).catch(() => false);
  })()
    .catch((e) => {
      if (!cancelled && !heldBack(e)) console.log(`[followups] inference failed: ${errorLabel(e)}`);
    })
    .finally(() => {
      running = null;
    });
  return running;
}

/** Stops a running pass so a question gets the model at once. */
export async function stopFollowupInference() {
  if (!running) return;
  cancelled = true;
  cancelLlm();
  await running;
}
