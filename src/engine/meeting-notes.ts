/**
 * Meeting notes when asked ("give me the notes of that meeting", "what are the action items so
 * far?"): the recap tool with `meeting` set (tools.ts). It answers from the conversation note
 * the live notes wrote (conversation-notes.ts), or writes or updates that note now with the same
 * pass, then shows it as summary, decisions and action items. Open action items are offered as
 * reminders on a confirmation card; voices without a name are remembered for a few minutes so
 * "Person 2 is Sam" can name one (the name_voice tool, offered only then).
 */
import { Platform } from 'react-native';

import { askLlm } from './llm';
import { forgetMeetingVoices, showVoices, voicesToName } from './meeting-voices';
import { noteNow } from './conversation-notes';
import { continueAfter } from './continue-request';
import { errorLabel } from './log';
import { notices } from './notices';
import { getSettings } from './settings';
import {
  actionFollowups,
  type Conversation,
  type ConversationNote,
  meetingText,
  parseNoteText,
  peopleIn,
  pickVoice,
  remindersCard,
  splitConversations,
  unnamedVoices,
  withSomeone,
} from '@/memory/conversation-note-logic';
import { heardLinesSince, loadLive, noteStartedAt } from '@/memory/conversation-notes';
import { isDuplicate, type ProposedFollowup } from '@/memory/followup-logic';
import { addFollowup, listFollowups, updateFollowup } from '@/memory/followups';
import { nameSpeaker } from '@/memory/store';
import type { TimeRange } from '@/memory/time-range';

/** The latest conversation with someone else in it, in [range] when one was said. */
async function latestConversation(range: TimeRange | null, now: number) {
  const lines = (await heardLinesSince(range ? range.from - 1 : 0, now)).filter(
    (l) => !range || l.at < range.to,
  );
  const convs = splitConversations(lines).filter(withSomeone);
  return convs[convs.length - 1] ?? null;
}

/** The note as it stands when it already covers everything heard (no model pass needed). */
async function upToDate(c: Conversation): Promise<ConversationNote | null> {
  const live = await loadLive();
  if (live?.from === c.from)
    return live.note && !live.deleted && live.handled >= c.lines.length ? live.note : null;
  const stored = await noteStartedAt(c.from);
  const note = stored && stored.to >= c.to ? parseNoteText(stored.text) : null;
  return note ? { ...note, people: peopleIn(c.lines) } : null;
}

/**
 * Adds the action items as reminders in the list the user chose, each with the day and time its
 * card showed; returns how many went in.
 */
async function addReminders(items: ProposedFollowup[], endedAt: number): Promise<number> {
  // Loaded on use, as tools.ts does (it brings the phone's reminders and contacts code with it).
  const { addToAppleReminders, remindersInApple } =
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('./reminders-tool') as typeof import('./reminders-tool');
  const waiting = remindersInApple()
    ? []
    : (await listFollowups()).filter((f) => f.status === 'suggested');
  let n = 0;
  for (const p of items) {
    if (remindersInApple()) {
      const r = await addToAppleReminders(p.title, '', new Date(endedAt), '', null, p);
      if (r?.kind === 'reply' && /^Added/.test(r.text)) n++;
      continue;
    }
    // One the live notes already suggested is approved rather than added twice.
    const same = waiting.find((f) => isDuplicate(f, p));
    const kind = p.dueAt != null ? ('reminder' as const) : ('todo' as const);
    if (same)
      await updateFollowup(same.id, {
        status: 'approved',
        kind,
        title: p.title,
        dueAt: p.dueAt,
        allDay: p.allDay,
        whenText: p.whenText,
      });
    else
      await addFollowup({
        kind,
        title: p.title,
        dueAt: p.dueAt,
        allDay: p.allDay,
        whenText: p.whenText,
      });
    n++;
  }
  return n;
}

export type MeetingAnswer = { text: string; ms: number; local: boolean };

export async function answerMeetingNotes(
  range: TimeRange | null,
  onText: (full: string) => void,
  now = Date.now(),
): Promise<MeetingAnswer> {
  const local = (text: string): MeetingAnswer => {
    onText(text);
    return { text, ms: 0, local: true };
  };
  const c = await latestConversation(range, now);
  if (!c) {
    forgetMeetingVoices();
    // Listen is Android only (background microphone): said plainly on an iPhone.
    if (Platform.OS === 'ios')
      return local(
        'Meeting notes come from what Listen hears in the background, and Listen is not ' +
          'available on iPhone.',
      );
    return local(
      `I haven't heard a conversation with anyone else ${range ? range.label : 'lately'}. ` +
        'Meeting notes come from what Listen hears, so switch Listen on before the meeting.' +
        (getSettings().consent === 'off'
          ? ''
          : ' Where consent is needed, other people’s words are kept only after they agree.'),
    );
  }
  const t0 = Date.now();
  let note = await upToDate(c);
  const written = !note;
  if (!note) {
    onText('Writing the notes…');
    try {
      const r = await noteNow(
        c,
        (prompt) => askLlm(prompt, null, () => {}, { maxTokens: 240, scratch: true }),
        now,
      );
      note = r?.note ?? null;
    } catch (e) {
      console.log(`[meeting] notes failed: ${errorLabel(e)}`);
    }
  }
  if (!note) {
    forgetMeetingVoices();
    return local('I heard it, but there was nothing in it I could make notes of.');
  }
  const voices = unnamedVoices(c);
  showVoices(voices, now);
  console.log(
    `[meeting] notes ${written ? 'written' : 'from the note kept'}: ${note.actions.length} action(s), ${voices.length} unnamed voice(s)`,
  );
  const items = actionFollowups(note.actions, c.to, 0);
  if (items.length) {
    continueAfter({
      key: 'meeting-reminders',
      text: remindersCard(items),
      label: 'Add reminders',
      noRerun: true,
      byVoice: true,
      run: async () => {
        let text = 'Nothing was added to your reminders.';
        try {
          const n = await addReminders(items, c.to);
          if (n > 0) text = `Added ${n} ${n === 1 ? 'reminder' : 'reminders'} from the meeting.`;
        } catch (e) {
          console.log(`[meeting] reminders failed: ${errorLabel(e)}`);
        }
        notices.post({ key: `meeting-reminders:${Date.now()}`, kind: 'info', text });
        return true;
      },
    });
  }
  const text =
    meetingText(note, c) +
    (voices.length
      ? `\n\nTell me who ${voices[0].label} is and I’ll use their name; I know a voice again only on this phone.`
      : '');
  onText(text);
  return { text, ms: written ? Date.now() - t0 : 0, local: !written };
}

/** "Person 2 is Sam": the name_voice tool (offered while voicesToName() has any). */
export async function nameVoice(said: string, name: string, now = Date.now()): Promise<string> {
  const voices = voicesToName(now);
  const clean = name.trim().slice(0, 60);
  if (!voices.length) return 'There is no unnamed voice from a meeting to name right now.';
  const v = pickVoice(said, voices);
  if (!v || !clean) return `Who is who? I have ${voices.map((x) => x.label).join(', ')}.`;
  await nameSpeaker(v.id, clean);
  showVoices(voices.filter((x) => x.id !== v.id));
  return `${v.label} is ${clean} from now on, in the notes too. Their voice is kept only on this phone.`;
}
