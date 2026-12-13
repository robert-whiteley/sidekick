/**
 * The pre-meeting brief (brief-logic.ts), asked for in the chat: the calendar read at that moment,
 * a memory search for the meeting's name and place, the rows handed to the answer pass. Reading
 * only: nothing is kept, and the same rules as reading the calendar apply (the Connections switch
 * and the phone's permission).
 */
import { calendarAllowed, listEvents } from '@/integrations/calendar';
import { matchEvents, parseSpan } from '@/integrations/calendar-logic';
import { isOn } from '@/integrations/prefs';
import { searchMemory } from '@/memory/store';
import { briefData, briefQuery, BRIEF_LIMITS, NO_MEETING, upcoming } from './brief-logic';
import { errorLabel } from './log';

/** How far ahead a named meeting is looked for; without a name or a day, the next week. */
const AHEAD_MS = 366 * 86_400_000;
const WEEK_MS = 7 * 86_400_000;

export type BriefOutcome =
  { kind: 'answer'; data: string } | { kind: 'reply'; text: string } | null;

/**
 * The brief for the meeting asked about: the one named in [about], else the first on [when], else
 * the next one. Null when reading the calendar is off or not allowed, so the ordinary calendar
 * reply says why.
 */
export async function meetingBrief(when: string, about: string, now: Date): Promise<BriefOutcome> {
  if (!isOn('calendar', 'read') || !(await calendarAllowed(false))) return null;
  const t = now.getTime();
  const said = parseSpan(when, now);
  const span = said ?? { from: t, to: t + (about.trim() ? AHEAD_MS : WEEK_MS), label: '' };
  const events = upcoming(matchEvents(await listEvents(span.from, span.to), about), t);
  const event = events[0];
  if (!event) return { kind: 'reply', text: NO_MEETING };
  const found = await searchMemory(briefQuery(event), BRIEF_LIMITS.memories + 4, now).catch((e) => {
    console.log(`[brief] memory search failed: ${errorLabel(e)}`);
    return [];
  });
  return { kind: 'answer', data: `${briefData(event, found, t)}\n` };
}
