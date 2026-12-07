import { runAfterFirstFrame } from '@/engine/after-first-frame';

/** A scheduler the test drives by hand. */
function fake() {
  const later: { run: () => void; ms: number; live: boolean }[] = [];
  let first: (() => void) | null = null;
  let firstCancelled = false;
  return {
    scheduler: {
      afterInteractions: (run: () => void) => {
        first = run;
        return {
          cancel: () => {
            firstCancelled = true;
          },
        };
      },
      later: (run: () => void, ms: number) => {
        const e = { run, ms, live: true };
        later.push(e);
        return () => {
          e.live = false;
        };
      },
    },
    start: () => first?.(),
    tick: () => {
      const e = later.find((x) => x.live);
      if (e) {
        e.live = false;
        e.run();
      }
    },
    firstCancelled: () => firstCancelled,
  };
}

describe('work after the first frame', () => {
  it('runs nothing until the app is idle, then one step per turn, then says it is done', () => {
    const f = fake();
    const ran: string[] = [];
    const done = jest.fn();
    runAfterFirstFrame(
      [() => void ran.push('a'), () => void ran.push('b'), () => void ran.push('c')],
      done,
      40,
      f.scheduler,
    );
    expect(ran).toEqual([]);
    f.start();
    expect(ran).toEqual(['a']);
    f.tick();
    expect(ran).toEqual(['a', 'b']);
    f.tick();
    f.tick();
    expect(ran).toEqual(['a', 'b', 'c']);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('keeps going when a step fails, and stops what ran when cancelled', () => {
    const f = fake();
    const stopA = jest.fn();
    const log = jest.spyOn(console, 'log').mockImplementation(() => {});
    const ranC = jest.fn();
    const cancel = runAfterFirstFrame(
      [
        () => stopA,
        () => {
          throw new Error('boom');
        },
        ranC,
      ],
      undefined,
      40,
      f.scheduler,
    );
    f.start();
    f.tick();
    f.tick();
    expect(ranC).toHaveBeenCalled();
    cancel();
    expect(stopA).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it('cancelled before the app is idle, runs nothing', () => {
    const f = fake();
    const ran = jest.fn();
    const cancel = runAfterFirstFrame([ran], undefined, 40, f.scheduler);
    cancel();
    f.start();
    expect(ran).not.toHaveBeenCalled();
    expect(f.firstCancelled()).toBe(true);
  });
});

describe('when idle', () => {
  it('uses the idle callback when there is one, and a timer when there is not', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { whenIdle } = require('@/engine/after-first-frame');
    const g = globalThis as Record<string, unknown>;
    const had = g.requestIdleCallback;
    const cb = jest.fn((run: () => void) => (run(), 7));
    g.requestIdleCallback = cb;
    const run = jest.fn();
    whenIdle(run, 500);
    expect(run).toHaveBeenCalledTimes(1);
    expect(cb).toHaveBeenCalledWith(run, { timeout: 500 });
    g.requestIdleCallback = undefined;
    jest.useFakeTimers();
    const run2 = jest.fn();
    whenIdle(run2);
    jest.runAllTimers();
    expect(run2).toHaveBeenCalledTimes(1);
    jest.useRealTimers();
    g.requestIdleCallback = had;
  });
});
