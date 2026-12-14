import { getDb } from './db';
import { BENCH_PREFIX } from './bench-data';
import { saveNote } from './notes';
import { noteText } from './notes-logic';
import { addFollowup } from './followups';
import { addActivity } from './activity';

/**
 * Realistic made-up data for looking at the Memory pages (people, notes, to-dos, facts, a
 * timeline of days): started only from the test bench (`sidekick://bench?run=demo-load`, which
 * works only on a phone with a `bench-links` file, see src/app/bench.tsx). Nothing here runs in
 * normal use. Timeline rows carry the bench key prefix, so the bench's clear removes them too.
 */
const DAY = 86_400_000;

const PEOPLE = [
  { name: 'Maria Lopez', notes: 'School run on Tuesdays. Allergic to peanuts.' },
  { name: 'Sam', notes: '' },
  { name: 'Dr. Okafor', notes: 'Dentist. Next check-up in spring.' },
  { name: null, notes: '' },
];

const NOTES: [string, string][] = [
  ['Shopping', 'Oat milk, bread, lemons for the cake, batteries for the torch.'],
  ['Gift ideas', 'Maria: a board game. Sam: a book about sailing.'],
  ['Wi-Fi at the cabin', 'Network cabin-guest, the password is on the fridge.'],
];
const TODOS = [
  'Return the school trip form',
  'Call the plumber back',
  'Piano recital',
  'Book the dentist',
];
const FACTS = [
  'My daughter plays the piano.',
  'I do not eat peanuts.',
  'I park behind the library on Mondays.',
  'Likes sailing.',
];

const ACTIVITY: {
  tool: string;
  kind: 'calendar' | 'alarm' | 'message';
  app: string;
  item: string;
  note: string;
}[] = [
  {
    tool: 'event',
    kind: 'calendar',
    app: 'Calendar',
    item: 'Piano recital',
    note: 'Added to your calendar for Thursday at 6 pm.',
  },
  {
    tool: 'alarm',
    kind: 'alarm',
    app: 'Clock',
    item: 'Alarm 7:00',
    note: 'Set the alarm for 7:00.',
  },
  {
    tool: 'message',
    kind: 'message',
    app: 'WhatsApp',
    item: 'Maria Lopez',
    note: 'Opened the message to Maria, ready to send.',
  },
];

const LINES: [number, number, string][] = [
  [0, 0, 'Can you send the school trip form back before Friday?'],
  [0, 1, 'I can pick up the parcel on my way home, no problem.'],
  [1, 0, 'The recital starts at six, so we should leave by half past five.'],
  [1, 2, 'Your next appointment is in April; the reception will call to confirm.'],
  [2, 1, 'Did you see the match last night? That second goal was something else.'],
  [3, 3, 'Could we get a table by the window, please?'],
  [4, 0, 'Remember the bake sale on the twelfth, I said I would bring a lemon cake.'],
  [6, 1, 'The plumber says he can come on Thursday morning.'],
];

/** Adds the demo people, lines, notes, to-dos and facts (clearing earlier demo rows first). */
export async function loadDemoData(log: (line: string) => void): Promise<void> {
  const db = await getDb();
  const key = `${BENCH_PREFIX}demo-`;
  await db.execute("DELETE FROM moments WHERE substr(source_key, 1, 11) = 'bench:demo-'");
  const marks = (xs: string[]) => xs.map(() => '?').join(',');
  const notes: [string, string][] = NOTES;
  await db.execute(
    `DELETE FROM moments WHERE kind = 'note' AND text IN (${marks(NOTES.map(String))})`,
    notes.map(([title, body]) => noteText(title, body)),
  );
  await db.execute(`DELETE FROM followups WHERE title IN (${marks(TODOS)})`, TODOS);
  await db.execute(`DELETE FROM facts WHERE text IN (${marks(FACTS)})`, FACTS);
  await db.execute(
    `DELETE FROM speakers WHERE name IN (${marks(PEOPLE.flatMap((p) => (p.name ? [p.name] : [])))})`,
    PEOPLE.flatMap((p) => (p.name ? [p.name] : [])),
  );
  const now = Date.now();
  const ids: number[] = [];
  for (const p of PEOPLE) {
    const r = await db.execute(
      "INSERT INTO speakers (name, is_owner, centroid, count, consented_at, notes, description) VALUES (?, 0, '[]', 3, ?, ?, ?)",
      [p.name, now, p.notes, p.name ? null : 'asked for a window table'],
    );
    const id = r.insertId as number;
    await db.execute(
      'UPDATE speakers SET label_no = (SELECT COUNT(*) FROM speakers s2 WHERE s2.is_owner = 0 AND s2.id <= ?) WHERE id = ?',
      [id, id],
    );
    ids.push(id);
  }
  let n = 0;
  for (const [daysAgo, who, text] of LINES) {
    const at = now - daysAgo * DAY - (n % 5) * 3_600_000 - 600_000;
    await db.execute(
      'INSERT INTO moments (kind, at, text, speaker_id, source_key, source_ver, embedded, followups_scanned, facts_scanned, photo_ocr, image_embedded) VALUES (?, ?, ?, ?, ?, ?, 1, 1, 1, 1, 1)',
      ['speech', at, text, ids[who], `${key}${n}`, 'bench'],
    );
    n++;
  }
  await db.execute(
    'INSERT INTO moments (kind, at, text, source_key, source_ver, embedded, followups_scanned, facts_scanned, photo_ocr, image_embedded, from_at) VALUES (?, ?, ?, ?, ?, 1, 1, 1, 1, 1, ?)',
    [
      'conversation_note',
      now - 2 * DAY,
      'Talked with Maria about the school trip: the form is due on Friday and she will bring the lunch list.',
      `${key}note`,
      'bench',
      now - 2 * DAY - 20 * 60_000,
    ],
  );
  for (const [i, [title, body]] of NOTES.entries()) await saveNote(title, body, now - i * DAY);
  const due = (d: number, h: number) => {
    const x = new Date(now + d * DAY);
    x.setHours(h, 0, 0, 0);
    return x.getTime();
  };
  await addFollowup({
    kind: 'todo',
    title: TODOS[0],
    dueAt: due(2, 9),
    allDay: false,
    whenText: '',
  });
  await addFollowup({
    kind: 'reminder',
    title: TODOS[1],
    dueAt: due(1, 10),
    allDay: false,
    whenText: '',
  });
  await addFollowup({
    kind: 'event',
    title: TODOS[2],
    dueAt: due(3, 18),
    allDay: false,
    whenText: '',
  });
  await addFollowup({ kind: 'todo', title: TODOS[3], dueAt: null, allDay: false, whenText: '' });
  for (const [i, text] of FACTS.entries())
    await db.execute('INSERT INTO facts (text, status, at) VALUES (?, ?, ?)', [
      text,
      i < 3 ? 'saved' : 'suggested',
      now - i * DAY,
    ]);
  await db.execute(
    `DELETE FROM activity WHERE item IN (${marks(ACTIVITY.map((a) => a.item))})`,
    ACTIVITY.map((a) => a.item),
  );
  for (const [i, a] of ACTIVITY.entries())
    await addActivity({
      ...a,
      at: now - i * 3_600_000,
      open: null,
      status: 'done',
      by: 'sidekick',
    });
  log(`[demo] load ${JSON.stringify({ people: ids.length, lines: n, notes: NOTES.length })}`);
}
