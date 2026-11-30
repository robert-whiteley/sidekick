/**
 * Which notes apps are on the phone, for the "Where notes go" setting and a note's "Open in"
 * buttons: the apps that take shared text (ACTION_SEND text/plain) and are notes apps, by a
 * known package or a notes-like name, plus known notes apps with a home-screen icon (for builds
 * whose native side can't list share targets yet). Pure; tested.
 */

export type NoteApp = { pkg: string; label: string };

/** The value of the setting that keeps notes in Sidekick itself. */
export const IN_SIDEKICK = 'sidekick';

/** Well-known notes apps, by package, with the name to show when the phone gives none. */
export const KNOWN_NOTE_APPS: Record<string, string> = {
  'com.google.android.keep': 'Google Keep',
  'com.samsung.android.app.notes': 'Samsung Notes',
  'com.microsoft.office.onenote': 'OneNote',
  'com.evernote': 'Evernote',
  'md.obsidian': 'Obsidian',
  'net.cozic.joplin': 'Joplin',
  'com.automattic.simplenote': 'Simplenote',
  'com.standardnotes': 'Standard Notes',
  'org.fossify.notes': 'Fossify Notes',
  'com.simplemobiletools.notes.pro': 'Simple Notes',
  'com.miui.notes': 'Notes',
  'com.oneplus.note': 'OnePlus Notes',
  'com.coloros.note': 'Notes',
  'com.huawei.notepad': 'Notepad',
  'com.nononsenseapps.notepad': 'NoNonsense Notes',
  'com.orgzly': 'Orgzly',
  'notion.id': 'Notion',
};

/** A share target that is a notes app by its name ("Keep Notes", "Notepad", "Memo"). */
const NOTES_NAME = /\b(notes?|notepad|memo|memos|journal|keep)\b/i;

/** Not notes apps even when their name says so (Sidekick itself, mail and chat apps). */
const NOT_NOTES = /^(app\.ondevice\.sidekick|com\.google\.android\.gm|com\.whatsapp|org\.telegram)/;

const isNoteApp = (a: NoteApp) =>
  !NOT_NOTES.test(a.pkg) && (a.pkg in KNOWN_NOTE_APPS || NOTES_NAME.test(a.label));

/**
 * The notes apps on the phone, by name: [shareTargets] (apps that take shared text) that are
 * notes apps, and [launchable] apps that are known notes apps. One entry per package.
 */
export function noteAppsFrom(shareTargets: NoteApp[], launchable: NoteApp[]): NoteApp[] {
  const out = new Map<string, NoteApp>();
  const add = (a: NoteApp) => {
    if (!a.pkg || out.has(a.pkg)) return;
    out.set(a.pkg, { pkg: a.pkg, label: a.label.trim() || KNOWN_NOTE_APPS[a.pkg] || a.pkg });
  };
  for (const a of shareTargets) if (isNoteApp(a)) add(a);
  for (const a of launchable) if (a.pkg in KNOWN_NOTE_APPS) add(a);
  return [...out.values()].sort((a, b) => a.label.localeCompare(b.label));
}

/** The name of the app [pkg], from the apps found, else a known name, else the package. */
export function noteAppLabel(pkg: string, apps: NoteApp[]): string {
  return apps.find((a) => a.pkg === pkg)?.label ?? KNOWN_NOTE_APPS[pkg] ?? pkg;
}

/** Google Keep may ask which account to save into before it shows the note. */
export const asksForAccount = (pkg: string) => pkg === 'com.google.android.keep';

/** Parses a native JSON list of {label, pkg}; [] when it can't be read. */
export function parseApps(json: string | null | undefined): NoteApp[] {
  try {
    const v = JSON.parse(json ?? '[]') as unknown;
    if (!Array.isArray(v)) return [];
    return v
      .filter(
        (x): x is NoteApp =>
          !!x && typeof x.pkg === 'string' && typeof (x as NoteApp).label === 'string',
      )
      .map((x) => ({ pkg: x.pkg, label: x.label }));
  } catch {
    return [];
  }
}
