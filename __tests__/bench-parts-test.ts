// A model bench asked in parts (PART=k/n, bench/llm/replay.ts): every case is in exactly one
// part, a part asks only its own cases and writes no score, and the parts' replies together are
// scored exactly as a run that asked everything itself.
import { heldOut, inPart, Replay } from '../bench/llm/replay';

const fs = jest.requireActual<{
  mkdtempSync: (p: string) => string;
  writeFileSync: (p: string, s: string) => void;
  readFileSync: (p: string, e: string) => string;
  existsSync: (p: string) => boolean;
}>('fs');
const os = jest.requireActual<{ tmpdir: () => string }>('os');

const IDS = Array.from({ length: 400 }, (_, i) => `case-${i}`).concat(['fu-yes', 'k-boil~after']);
const dir = () => fs.mkdtempSync(`${os.tmpdir()}/parts-`);

/** A made-up bench: each case asks once, and again when the first reply was "again". */
async function bench(rp: Replay, folder: string) {
  const got: Record<string, string> = {};
  for (const id of IDS) {
    rp.reset(id);
    const ask = rp.ask(id);
    let r = await ask(`Q ${id}`, 'system', 5);
    if (r === 'again') r = await ask(`Q ${id}, once more`, 'system', 5);
    got[id] = r;
  }
  const complete = rp.finish(
    () => ({
      line: `made-up: ${Object.values(got).filter((r) => r === 'yes').length}`,
      result: got,
    }),
    folder,
  );
  return { complete, pending: rp.pending };
}

/** Rounds of bench ⇄ a stand-in model, as run.sh does; returns the folder. */
async function run(part?: string): Promise<string> {
  const folder = dir();
  for (let round = 0; round < 5; round++) {
    const { pending } = await bench(new Replay(folder, part), folder);
    if (!pending.length) return folder;
    const file = `${folder}/replies.json`;
    const replies = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
    for (const p of pending)
      replies[p.id] = p.prompt.endsWith('once more') ? 'yes' : p.id.length % 3 ? 'yes' : 'again';
    fs.writeFileSync(file, JSON.stringify(replies));
  }
  throw new Error('still pending');
}
const read = (folder: string, name: string) => fs.readFileSync(`${folder}/${name}`, 'utf8');

describe('bench parts', () => {
  it('every case is in exactly one part, about evenly, and no part means every case', () => {
    for (const n of [1, 2, 3, 4, 6]) {
      const counts = Array.from({ length: n }, () => 0);
      for (const id of IDS) {
        const mine = counts.map((_, k) => inPart(id, `${k + 1}/${n}`));
        expect(mine.filter(Boolean)).toHaveLength(1);
        counts[mine.indexOf(true)]++;
      }
      for (const c of counts) expect(c).toBeGreaterThan((IDS.length / n) * 0.7);
    }
    expect(IDS.every((id) => inPart(id))).toBe(true);
    expect(IDS.every((id) => inPart(id, ''))).toBe(true);
    // Not the held-out split over again: a part holds held-out and tuning cases alike.
    const part1 = IDS.filter((id) => inPart(id, '1/5'));
    expect(part1.some(heldOut)).toBe(true);
    expect(part1.some((id) => !heldOut(id))).toBe(true);
    expect(() => new Replay(dir(), '0/3')).toThrow('k/n');
    expect(() => new Replay(dir(), 'half')).toThrow('k/n');
  });

  it('a part asks only its cases and writes no score; the parts together score as one run', async () => {
    const whole = await run();
    const parts = [await run('1/3'), await run('2/3'), await run('3/3')];
    const merged: Record<string, string> = {};
    for (const [k, folder] of parts.entries()) {
      expect(fs.existsSync(`${folder}/score.txt`)).toBe(false);
      const replies: Record<string, string> = JSON.parse(read(folder, 'replies.json'));
      for (const key of Object.keys(replies)) {
        expect(inPart(key.replace(/#\d+$/, ''), `${k + 1}/3`)).toBe(true);
        expect(merged[key]).toBeUndefined();
        merged[key] = replies[key];
      }
    }
    expect(merged).toEqual(JSON.parse(read(whole, 'replies.json')));
    // Scored without a model, as the workflow's score job does.
    const folder = dir();
    fs.writeFileSync(`${folder}/replies.json`, JSON.stringify(merged));
    const { complete, pending } = await bench(new Replay(folder, undefined), folder);
    expect(complete).toBe(true);
    expect(pending).toEqual([]);
    expect(read(folder, 'score.txt')).toBe(read(whole, 'score.txt'));
    expect(read(folder, 'result.json')).toBe(read(whole, 'result.json'));
    // A part left out leaves prompts without a reply: nothing is scored.
    const short = dir();
    const some = Object.fromEntries(
      Object.entries(merged).filter(([key]) => !inPart(key.replace(/#\d+$/, ''), '2/3')),
    );
    fs.writeFileSync(`${short}/replies.json`, JSON.stringify(some));
    const missing = await bench(new Replay(short, undefined), short);
    expect(missing.complete).toBe(false);
    expect(fs.existsSync(`${short}/score.txt`)).toBe(false);
  });
});
