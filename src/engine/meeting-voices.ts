/**
 * The unnamed voices of the meeting notes last shown (meeting-notes.ts), kept as state for a few
 * minutes so "Person 2 is Sam" can name one: while there are any, the sorter is offered
 * name_voice (decide.ts). A new chat forgets them. Pure state.
 */
export type ShownVoice = { id: number; label: string };

/** Voices from the notes just shown can be named for this long (like a found file). */
export const VOICES_TTL_MS = 15 * 60_000;

let shown: { voices: ShownVoice[]; at: number } | null = null;

export function showVoices(voices: ShownVoice[], now = Date.now()) {
  shown = voices.length ? { voices, at: now } : null;
}

/** The unnamed voices of the meeting notes last shown, while recent. */
export function voicesToName(now = Date.now()): ShownVoice[] {
  if (shown && now - shown.at > VOICES_TTL_MS) shown = null;
  return shown?.voices ?? [];
}

export function forgetMeetingVoices() {
  shown = null;
}
