/**
 * "Add a note" and "Remember this" from Siri and Shortcuts (iPhone App Intents,
 * app-intents-logic.ts): the words the user gave are kept as they are, without the model, so
 * they work before it has loaded and cannot be reworded. A note goes to Sidekick's own notes
 * (nothing leaves the phone); a fact is saved like the remember tool's, unless the chat is off
 * the record.
 */
import { saveNote } from '@/memory/notes';
import { saveFact } from '@/memory/store';

/** Keeps [text]; the line to show in the chat. */
export async function keepFromIntent(
  kind: 'note' | 'remember',
  text: string,
  offRecord: boolean,
): Promise<string> {
  const words = text.trim();
  if (!words) return 'There was nothing to keep.';
  if (kind === 'note') {
    const id = await saveNote('', words);
    return id === null ? 'There was nothing to keep.' : 'Saved to your notes in Sidekick.';
  }
  if (offRecord)
    return "You're off the record, so I won't keep that. Leave Off the record and say it again.";
  await saveFact(words.replace(/[.!]+$/, ''));
  return "Got it, I'll remember that.";
}
