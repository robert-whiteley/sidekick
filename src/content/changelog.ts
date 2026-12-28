/**
 * What's new, one entry per released version, newest first. Plain words, written for users.
 * Shown in the app (/whats-new, once after an update) and used for the Google Play
 * "What's new" text (scripts/changelog.mjs writes fastlane/metadata/.../changelogs/).
 * scripts/release.sh adds new entries at the top; keep this file plain data (no imports).
 */

export type ChangelogEntry = {
  /** The app version users see (app.json "version"), e.g. "1.0.1". */
  version: string;
  /** Release date, YYYY-MM-DD. */
  date: string;
  /** Short lines, one change each. */
  items: string[];
};

export const CHANGELOG: ChangelogEntry[] = [
  // NEXT ENTRY (scripts/changelog.mjs inserts here)
  {
    version: '1.2.0',
    date: '2026-12-28',
    items: [
      'Nearby places and their opening hours.',
      'Latest results and recent news, with sources.',
      'Finds free time in your calendar and can say who is calling.',
      'Reads the screen aloud in parts, and edits a draft by voice.',
      'Pictures in answers, and clearer steps and tables.',
      'Faster first words.',
      'Dates, times and settings understood in more languages.',
      'Backups are always encrypted; privacy policy updated.',
      'Many fixes.',
    ],
  },
  {
    version: '1.1.1',
    date: '2026-12-15',
    items: [
      'Faster first words and quicker confirm cards.',
      'Search the web in a built-in browser, and open any source.',
      'Food and medicine facts from Open Food Facts and openFDA.',
      'Remembers facts you tell it, and finds them later.',
      'Better at screen questions, alarms and multi-part requests.',
      'Dictation no longer stops when you pause.',
      'Less battery use while idle.',
    ],
  },
  {
    version: '1.1.0',
    date: '2026-12-08',
    items: [
      'Opens instantly; what you type while it starts is kept.',
      'Rich cards for results, events and files.',
      '"Just this once" looks something up online.',
      'Sources tucked into one small chip.',
      'Fresh chat after a gap; search earlier chats and jump to them.',
      'See the thinking behind an answer.',
      'Voice toggle, and mute mid-answer.',
      'Calendar and backup fixes.',
      'Faster interpreter and 3-part commands.',
      'Better memory and recall, with pictures from videos.',
      'File tasks: sheets, charts and PDFs.',
    ],
  },
  {
    version: '1.0.5',
    date: '2026-12-04',
    items: [
      'Say "Stop" to stop a spoken answer.',
      'Answer a delete card by voice; its question is read out.',
      'The interpreter speaks reliably and hears German, Spanish and French better.',
      'Faster first answer after the app starts.',
      'Listen uses less battery.',
      'Many fixes.',
    ],
  },
  {
    version: '1.0.4',
    date: '2026-12-03',
    items: [
      'Answer a waiting delete card by voice: say yes or no.',
      'Send with the mic and the answer is read aloud.',
      'Listen hears "Sidekick" anywhere in a sentence, and uses less battery.',
      'Show conversation marks when things were said.',
      'Better interpreter for quiet speech and German.',
      'Faster start and many fixes.',
    ],
  },
  {
    version: '1.0.3',
    date: '2026-11-30',
    items: [
      'Ask for several things in one sentence; each runs on its own.',
      'Tap the mic to talk, then tap Send; or hold, speak and let go.',
      'Edit your contacts by asking.',
      'Control your smart home, if you turn it on.',
      'Memory → Activity shows what Sidekick did for you.',
      'Chats pick up where they left off after a restart.',
      'Simpler settings, one short sentence each, and many fixes.',
    ],
  },
  {
    version: '1.0.2',
    date: '2026-11-29',
    items: [
      'Speak into the text box: your words appear as you talk, to edit or send.',
      'Photos and files wait in the text box until you send.',
      'Copy, Try again, Read aloud and Share under each answer.',
      'Ask about your calendar; changes and deletes ask you first.',
      'Bigger buttons, a clearer layout, and New chat in the menu.',
      'Press and hold any setting to ask about it.',
      'Faster answers and many fixes.',
    ],
  },
  {
    version: '1.0.1',
    date: '2026-11-29',
    items: [
      'Attach any file to the chat; table questions are worked out exactly.',
      'An offline two-way interpreter.',
      'Change any setting by asking, with your OK first.',
      'Find photos and files on your phone (only ones you allow).',
      'Short replies like "yes" are understood from what was said before.',
      'Online work waits until you are back online.',
      'Send a message while Sidekick is answering.',
      'Many fixes.',
    ],
  },
  {
    version: '1.0.0',
    date: '2026-11-25',
    items: [
      'First release: a private helper that runs on your phone and works offline.',
      'Ask by voice or typing; answers are spoken and shown in the chat.',
      'Remembers what you see and hear, so you can ask about it later.',
      'Reminders, to-dos and message drafts, each waiting for your OK.',
      'Online lookup is off until you turn it on.',
    ],
  },
];
