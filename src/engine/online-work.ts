/**
 * What is running that needs the internet (research, a download, an online task), so going
 * offline can ask first instead of silently cutting it off. Each piece of work says when it
 * starts ([beginOnlineWork]) and gives the way to stop it; [stopOnlineWork] stops them all.
 * Pure bookkeeping; tested in __tests__/chat-fixes-1210-test.tsx.
 */
export type OnlineKind = 'research' | 'download';

type Job = { kind: OnlineKind; stop: () => void };
const jobs = new Set<Job>();

/** Work that needs the internet has started: call the returned function when it ends. */
export function beginOnlineWork(kind: OnlineKind, stop: () => void = () => {}): () => void {
  const job: Job = { kind, stop };
  jobs.add(job);
  return () => void jobs.delete(job);
}

/** Whether research or a download is running now. */
export const onlineWorkRunning = (): { research: boolean; download: boolean } => ({
  research: [...jobs].some((j) => j.kind === 'research'),
  download: [...jobs].some((j) => j.kind === 'download'),
});

/** Stops all of it (research ends after its step, a download is cancelled). */
export function stopOnlineWork() {
  for (const j of [...jobs]) j.stop();
}

/** Tests only. */
export const resetOnlineWorkForTest = () => jobs.clear();
