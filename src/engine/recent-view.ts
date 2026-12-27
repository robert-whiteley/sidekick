import SidekickNative from '../../modules/sidekick-native';
import { dataDir } from './paths';
import { getSettings } from './settings';
import { errorLabel } from './log';
import {
  feedTail,
  keptView,
  pickViewImage,
  viewLine,
  type FeedFrame,
  type ViewFrame,
} from './recent-view-logic';

/**
 * The camera's last view for a follow-up. What the app itself captured (the live feed, a photo
 * taken or shared in here) is copied into the app's own storage, which needs no permission and no
 * setting: so "no, it's next to a train track, what is it?" after the feed was stopped looks at
 * the same pictures again, whether or not photo search or memory is on. Only a few pictures are
 * kept, for a short time and never longer than the retention setting. Off the record nothing is
 * copied and nothing is read.
 */

const KEY = 'recentView';
const dir = () => `${dataDir()}/recent-view`;

function read(): ViewFrame[] {
  try {
    const v: unknown = JSON.parse(SidekickNative.kvGet(KEY) ?? '[]');
    return Array.isArray(v) ? (v as ViewFrame[]) : [];
  } catch {
    return [];
  }
}

function write(frames: ViewFrame[]) {
  try {
    SidekickNative.kvSet(KEY, frames.length ? JSON.stringify(frames) : null);
  } catch (e) {
    console.log(`[view] not saved: ${errorLabel(e)}`);
  }
}

const offTheRecord = () => !!getSettings().offTheRecord;

/** The kept pictures (oldest first) that are still there and not too old. */
function current(now = Date.now()): ViewFrame[] {
  const all = read();
  const keep = keptView(all, now, getSettings().retentionDays).filter((f) => {
    try {
      return SidekickNative.fileExists(f.path);
    } catch {
      return false;
    }
  });
  if (keep.length !== all.length) {
    for (const f of all)
      if (!keep.includes(f)) {
        try {
          SidekickNative.deleteFile(f.path);
        } catch {
          // Already gone.
        }
      }
    write(keep);
  }
  return keep;
}

function add(frames: FeedFrame[], role: ViewFrame['role'], replace: boolean, offRecord: boolean) {
  if (offRecord || !frames.length) return;
  const now = Date.now();
  const kept = current(now).filter((f) => !(replace && f.role === role));
  if (replace)
    for (const f of read().filter((x) => x.role === role && !kept.includes(x)))
      try {
        SidekickNative.deleteFile(f.path);
      } catch {
        // Already gone.
      }
  const added: ViewFrame[] = [];
  for (const f of frames) {
    const to = `${dir()}/${role}-${f.at}.jpg`;
    try {
      if (SidekickNative.copyFile(f.path.replace(/^file:\/\//, ''), to))
        added.push({ at: f.at, path: to, role, sharp: f.sharp, dark: f.dark });
    } catch (e) {
      console.log(`[view] not copied: ${errorLabel(e)}`);
    }
  }
  const all = keptView([...kept, ...added], now, getSettings().retentionDays);
  write(all);
  console.log(`[view] kept ${added.length} pictures (${role === 'feed' ? 'feed' : 'answer'})`);
}

/** The live feed stopped: its last seconds are kept ([frames]: what the recorder had). */
export function noteFeedStopped(frames: FeedFrame[], stoppedAt = Date.now()) {
  add(feedTail(frames, stoppedAt), 'feed', true, offTheRecord());
}

/** An answer was about this picture (a frame, a photo taken or shared in here). */
export function noteAnswerPicture(
  path: string | null,
  offRecord = offTheRecord(),
  at = Date.now(),
) {
  // Already one of the kept pictures (a follow-up looked at it again): nothing to copy.
  if (path && !path.startsWith(`${dir()}/`)) add([{ at, path }], 'answer', true, offRecord);
}

/** The picture a follow-up looks at again and its prompt line; null when none is kept or off the record. */
export function recentViewImage(
  offRecord = offTheRecord(),
): { path: string; line: string; at: number; feed: boolean } | null {
  if (offRecord) return null;
  const f = pickViewImage(current());
  return f ? { path: f.path, line: viewLine(f), at: f.at, feed: f.role === 'feed' } : null;
}

/** Whether a follow-up has a picture to look at again (the sorter is told the camera's view is there). */
export const recentViewKept = () => recentViewImage() !== null;

/** Forget everything kept (Delete what Sidekick saved, off the record starting). */
export function forgetRecentView() {
  for (const f of read()) {
    try {
      SidekickNative.deleteFile(f.path);
    } catch {
      // Already gone.
    }
  }
  write([]);
}

/** A new feed starts: what was kept belongs to the one before, and the feed itself is the view now. */
export const noteFeedStarted = forgetRecentView;
