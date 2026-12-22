/**
 * Tasks and their measured step times, kept on the phone (the same key-value store as routines),
 * so a task survives the app closing and the estimates keep improving. Logic: tasks-logic.ts.
 * Nothing here leaves the phone; a task's words are the owner's own request and what it found.
 */
import { afterRestart, trimTasks, type Task, type Timings } from './tasks-logic';
import type { KvStore } from '@/integrations/prefs';

const TASKS_KEY = 'tasks.v1'; // gitleaks:allow (storage key name, not a secret)
// v1 held a tool's own time in the chat (no model pass) and a deep research's minutes as one kind.
const TIMINGS_KEY = 'task-timings.v2'; // gitleaks:allow (storage key name, not a secret)

let store: KvStore | null = null;
let tasks: Task[] | null = null;
let timings: Timings | null = null;

function defaultStore(): KvStore {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const n = require('../../modules/sidekick-native').default;
  return { get: (k) => n.kvGet(k), set: (k, v) => n.kvSet(k, v) };
}

/** Tests: in-memory storage; null again to read the stored list afresh. */
export function setTasksStore(s: KvStore | null) {
  store = s;
  tasks = null;
  timings = null;
}

const read = <T>(key: string, empty: T): T => {
  store ??= defaultStore();
  try {
    const v = JSON.parse(store.get(key) ?? 'null');
    return v && typeof v === 'object' ? (v as T) : empty;
  } catch {
    return empty;
  }
};

/** The tasks, oldest first. At the first read after a start, what was running is "interrupted". */
export function loadTasks(): Task[] {
  if (tasks) return tasks;
  const raw = read<Task[]>(TASKS_KEY, []);
  tasks = Array.isArray(raw) ? raw.map(afterRestart) : [];
  return tasks;
}

export function saveTasks(list: Task[]) {
  tasks = trimTasks(list);
  store ??= defaultStore();
  try {
    store.set(TASKS_KEY, JSON.stringify(tasks));
  } catch {
    // Storage full or missing: the list stays in memory for this run.
  }
}

export function loadTimings(): Timings {
  if (timings) return timings;
  const raw = read<Timings>(TIMINGS_KEY, {});
  timings = Array.isArray(raw) ? {} : raw;
  return timings;
}

export function saveTimings(t: Timings) {
  timings = t;
  store ??= defaultStore();
  try {
    store.set(TIMINGS_KEY, JSON.stringify(t));
  } catch {
    // As above.
  }
}
