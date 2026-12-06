import { latestOnly } from '@/features/ask/latest';

describe('latestOnly', () => {
  it('a second share that opens first is kept over the first', async () => {
    const turn = latestOnly();
    const kept: string[] = [];
    const open = (name: string, ms: number) => {
      const latest = turn.begin();
      return new Promise<void>((r) => setTimeout(r, ms)).then(() => {
        if (latest()) kept.push(name);
      });
    };
    await Promise.all([open('slow first', 20), open('quick second', 1)]);
    expect(kept).toEqual(['quick second']);
  });

  it('a start switched off before it is back undoes itself', async () => {
    const turn = latestOnly();
    let micOn = false;
    const start = async () => {
      const latest = turn.begin();
      await new Promise((r) => setTimeout(r, 5)); // the permission prompt
      micOn = true;
      if (!latest()) micOn = false;
    };
    const starting = start();
    turn.cancel(); // pressed again: off
    await starting;
    expect(micOn).toBe(false);
  });

  it('stays the latest while nothing else starts', () => {
    const turn = latestOnly();
    const a = turn.begin();
    expect(a()).toBe(true);
    const b = turn.begin();
    expect(a()).toBe(false);
    expect(b()).toBe(true);
  });
});
