/**
 * The JS side of WarmWorker (Android): "SidekickWarm" runs once after an app update, while the
 * phone lies idle. It loads the chat model and reads this version's prompts in, so their read-in
 * states are saved before the app is next opened: the sorter's prompt changes with most updates
 * and takes about 50 s to read on a Pixel 5, which the first question after the update waited
 * for (22 Dec: the card at 58 s). Registered from the app entry (index.js) so it exists before
 * any screen.
 */
import { AppRegistry, AppState } from 'react-native';

import { errorLabel } from './log';
import { llmBusy, savedBackend, unloadLlm, warmAfterUpdate } from './llm';

export async function warmTask(): Promise<void> {
  // Only on a phone that has loaded the model before: the first load measures each chip, with
  // the person there (onboarding).
  if (!savedBackend()) return;
  const t0 = Date.now();
  try {
    // The assistant says which prompts are kept (setKeptPromptsSource); loaded here, not at the
    // top, so the task is registered before the app's modules load.
    await import('./assistant');
    await warmAfterUpdate();
    console.log(`[llm] prompts read in after the update in ${Date.now() - t0} ms`);
  } catch (e) {
    console.log(`[llm] prompts after the update: ${errorLabel(e)}`);
  }
  // Nobody has the app open: the model's memory goes back to the phone.
  if (AppState.currentState !== 'active' && !llmBusy()) await unloadLlm().catch(() => {});
}

AppRegistry.registerHeadlessTask('SidekickWarm', () => warmTask);
