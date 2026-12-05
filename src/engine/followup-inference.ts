import SidekickNative from '../../modules/sidekick-native';
import { backgroundPassAllowed, heldBack } from './background-budget';
import { askLlmInBackground, cancelLlm } from './llm';
import { getSettings } from './settings';
import { followupPrompt, MAX_FOLLOWUP_LINES, parseFollowups } from '@/memory/followup-logic';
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
    // Typed lines are read like said ones. A gate before them (a forced choice, a yes/no, a
    // second look) left most real follow-ups out on the followups bench; questions taken for a
    // to-do wait in Memory, as only a suggestion with a time is offered in the chat.
    const lines = await linesForFollowups(MAX_FOLLOWUP_LINES);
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
