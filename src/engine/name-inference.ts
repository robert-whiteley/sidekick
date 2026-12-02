import SidekickNative from '../../modules/sidekick-native';
import { backgroundPassAllowed, heldBack } from './background-budget';
import { askLlmInBackground, cancelLlm } from './llm';
import {
  CONTEXT_WEIGHT,
  MAX_NAME_LINES,
  namePrompt,
  clashNumbers,
  parseWhoGuesses,
} from '@/memory/names';
import { currentConversationForNames, setSpeakerDescription, suggestName } from '@/memory/store';
import { errorLabel } from './log';

let running: Promise<void> | null = null;
let cancelled = false;
let again = false;
let lastId = 0;
/** When the last names pass started (ms). */
let lastPassAt = 0;
/**
 * The least time between names passes. It ran on every heard line (Listen's onTranscript and
 * each memory tick): under an hour of steady talk (vc18 battery test, 201 lines) that kept the
 * model busy most of the time. The next line or memory tick after this reads all lines since.
 */
export const NAMES_EVERY_MS = 2 * 60_000;
/** "conversation:voice:name" already counted: one reading per voice per conversation. */
const counted = new Set<string>();

/**
 * Live, as each line is heard: reads the conversation going on and works out who is who from
 * context, not only "my name is …": names (who answers to one, who is introduced) and otherwise
 * a description of what they said or did. A name is evidence for that voice (applied only once a
 * spoken cue agrees: readings alone never name anyone); the description, what they said or did
 * ("asked for bread"), is their label until then and is refined by each later reading. Only when the model is already
 * loaded; waits behind questions and is stopped by them.
 */
export function inferNamesIfIdle(): Promise<void> {
  if (running) {
    again = true; // read again with the newest lines once this one is done
    return running;
  }
  cancelled = false;
  again = false;
  running = (async () => {
    // Not on every line: at most every [NAMES_EVERY_MS], reading all the lines since at once.
    if (Date.now() - lastPassAt < NAMES_EVERY_MS) return;
    const convo = await currentConversationForNames(MAX_NAME_LINES, lastId);
    if (!convo) return;
    if (!SidekickNative.llmIsLoaded()) return;
    if (!backgroundPassAllowed('names')) return;
    lastPassAt = Date.now();
    const { text } = await askLlmInBackground(
      namePrompt(convo.lines),
      null,
      { maxTokens: 80 },
      'names',
    );
    if (cancelled) return; // partial output: read again on the next line
    lastId = convo.lastId;
    const heard = convo.lines.map((l) => l.text).join(' ');
    const guesses = parseWhoGuesses(text, [...convo.labels.keys()], heard);
    const numbers = clashNumbers(guesses);
    for (const g of guesses) {
      const id = convo.labels.get(g.label)!;
      if (g.description)
        await setSpeakerDescription(id, g.description, numbers.get(g.label) ?? null);
      const key = `${convo.startId}:${id}:${g.name}`;
      if (g.name && !counted.has(key)) {
        counted.add(key);
        await suggestName(id, g.name, CONTEXT_WEIGHT, true);
      }
    }
  })()
    .catch((e) => {
      if (!cancelled && !heldBack(e)) console.log(`[names] inference failed: ${errorLabel(e)}`);
    })
    .finally(() => {
      running = null;
      if (again && !cancelled) void inferNamesIfIdle();
    });
  return running;
}

/** Stops a running pass so a question gets the model at once. */
export async function stopNameInference() {
  if (!running) return;
  cancelled = true;
  cancelLlm();
  await running;
}
