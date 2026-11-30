import {
  netCounts,
  noteWaiting,
  onServerReachedAgain,
  trackedFetch,
} from '../src/web/reachability';

const ok = (async () => ({ ok: true }) as Response) as unknown as typeof fetch;
const down = (async () => {
  throw new Error('offline');
}) as unknown as typeof fetch;

test('a request that gets through after one that could not wakes what waits (F5)', async () => {
  const wake = jest.fn();
  const off = onServerReachedAgain(wake);
  await expect(trackedFetch(down, 'https://api.met.no/x')).rejects.toThrow('offline');
  expect(wake).not.toHaveBeenCalled();
  // Any request, not only the one that failed (the weather failed, a lookup worked).
  await trackedFetch(ok, 'https://en.wikipedia.org/x');
  expect(wake).toHaveBeenCalledTimes(1);
  await trackedFetch(ok, 'https://en.wikipedia.org/y');
  expect(wake).toHaveBeenCalledTimes(1);
  off();
});

test('work queued for the internet is woken by the next request that reaches a server', async () => {
  const wake = jest.fn();
  const off = onServerReachedAgain(wake);
  noteWaiting();
  await trackedFetch(ok, 'https://en.wikipedia.org/z');
  expect(wake).toHaveBeenCalledTimes(1);
  off();
});

test('counts what reached a server and what did not', async () => {
  const before = netCounts();
  await trackedFetch(ok, 'https://a.example/');
  await trackedFetch(down, 'https://a.example/').catch(() => null);
  const after = netCounts();
  expect(after.reached - before.reached).toBe(1);
  expect(after.failed - before.failed).toBe(1);
});
