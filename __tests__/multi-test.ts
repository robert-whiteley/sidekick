import { catalogSystem, parseClassify, saysSeveral } from '@/engine/decide-logic';
import {
  parseSplit,
  SPLIT_EXAMPLES,
  SPLIT_SYSTEM,
  splitPrompt,
  splitReply,
} from '@/engine/multi-logic';
import { partFailedText, partsText, runParts, skippedText } from '@/engine/multi-run';

describe('the sorter saying a request holds several things', () => {
  it('reads the comma after its first word, also when the reply was cut short', () => {
    for (const reply of ['alarm, message', 'phone_setting,', ' answer , timer', 'alarm,mess'])
      expect(saysSeveral(reply)).toBe(true);
    for (const reply of ['alarm', 'answer', '', 'alarm\nRequest: x, y', 'memory.'])
      expect(saysSeveral(reply)).toBe(false);
  });

  it('is asked for in the sorter prompt, with examples of both kinds', () => {
    const system = catalogSystem();
    expect(system).toMatch(/one word for each, in order, separated by commas/);
    expect(system).toContain('Request: Turn on the torch and call Mum\nphone_setting, call');
    expect(system).toContain('Request: Email Jo that Max and I will come on Sunday\nemail');
    // The first word is still the decision.
    expect(parseClassify('alarm, message')).toEqual({ kind: 'do', tool: 'alarm' });
  });
});

describe('the split pass', () => {
  const q = "Set an alarm for 7 and text Sam I'm running late";

  it('reads "1" (or nothing, or one line) as one request: the request itself', () => {
    for (const reply of ['1', ' 1.\n', '', 'Set an alarm for 7', '**1**'])
      expect(parseSplit(reply, q)).toEqual([q]);
  });

  it('reads two or more lines as the parts, in order, without list marks', () => {
    expect(parseSplit("2\nSet an alarm for 7\nText Sam I'm running late", q)).toEqual([
      'Set an alarm for 7',
      "Text Sam I'm running late",
    ]);
    expect(parseSplit('2\nSet an alarm for 7', q)).toEqual([q]);
    expect(parseSplit("Set an alarm for 7\nText Sam I'm running late", q)).toEqual([
      'Set an alarm for 7',
      "Text Sam I'm running late",
    ]);
    expect(parseSplit('1. Turn on the torch\n2) Call Mum\n\n- Play jazz', q)).toEqual([
      'Turn on the torch',
      'Call Mum',
      'Play jazz',
    ]);
    expect(parseSplit('Request: Turn on the torch\nRequest: Call Mum', q)).toEqual([
      'Turn on the torch',
      'Call Mum',
    ]);
  });

  it('drops a heading line the model may put first', () => {
    expect(parseSplit('Several things:\nCall Mum\nOpen Spotify', q)).toEqual([
      'Call Mum',
      'Open Spotify',
    ]);
    expect(parseSplit('Several things:\nCall Mum', q)).toEqual([q]);
  });

  it('keeps a part that starts with a number', () => {
    expect(parseSplit('7時にアラームをセットして\n10分のタイマーをかけて', q)).toEqual([
      '7時にアラームをセットして',
      '10分のタイマーをかけて',
    ]);
  });

  it('asks with the request alone, after examples of both kinds', () => {
    expect(splitPrompt(q)).toBe(`Request: ${q}`);
    expect(SPLIT_EXAMPLES.some(([, parts]) => parts.length === 0)).toBe(true);
    expect(SPLIT_EXAMPLES.some(([, parts]) => parts.length === 3)).toBe(true);
    for (const [example, parts] of SPLIT_EXAMPLES)
      expect(SPLIT_SYSTEM).toContain(`Request: ${example}\n${splitReply(parts)}`);
    expect(splitReply(['Call Mum', 'Open Spotify'])).toBe('2\nCall Mum\nOpen Spotify');
  });
});

describe('running the parts', () => {
  type R = { text: string };
  const base = { stopped: () => false, failed: (q: string): R => ({ text: partFailedText(q) }) };

  it('runs each in order, the later ones after the part before and its result', async () => {
    const seen: [string, { q: string; a: string } | undefined][] = [];
    const out = await runParts<R>(['set an alarm for 7', 'text Sam', 'tell me a joke'], {
      ...base,
      run: async (q, _i, previous) => {
        seen.push([q, previous]);
        return { text: `did: ${q}` };
      },
    });
    expect(seen).toEqual([
      ['set an alarm for 7', undefined],
      ['text Sam', { q: 'set an alarm for 7', a: 'did: set an alarm for 7' }],
      ['tell me a joke', { q: 'text Sam', a: 'did: text Sam' }],
    ]);
    expect(out.map((o) => o.state)).toEqual(['done', 'done', 'done']);
    expect(partsText(out)).toBe('did: set an alarm for 7\ndid: text Sam\ndid: tell me a joke');
  });

  it('a part that fails is said, and the others still run', async () => {
    const begun: string[] = [];
    const ended: string[] = [];
    const out = await runParts<R>(['call Mum', 'open Spotify'], {
      ...base,
      run: async (q) => {
        if (q === 'call Mum') throw new Error('no dialler');
        return { text: 'Opening Spotify.' };
      },
      begin: (i, of, q) => begun.push(`${i + 1}/${of} ${q}`),
      end: (_i, o) => ended.push(o.state),
    });
    expect(out.map((o) => o.state)).toEqual(['failed', 'done']);
    expect(begun).toEqual(['1/2 call Mum', '2/2 open Spotify']);
    expect(ended).toEqual(['failed', 'done']);
    expect(partsText(out)).toBe("I couldn't do this part: “call Mum”.\nOpening Spotify.");
  });

  it('a part that asked for a card waits, and the next one runs without it as its context', async () => {
    let cards = 0;
    const previous: unknown[] = [];
    const out = await runParts<R>(["what's on tomorrow", 'set a timer for 5 minutes'], {
      ...base,
      cards: () => cards,
      run: async (q, _i, prev) => {
        previous.push(prev);
        if (q.startsWith('what')) cards++;
        return { text: q.startsWith('what') ? 'Sidekick needs your calendar.' : 'Timer set.' };
      },
    });
    expect(out.map((o) => o.state)).toEqual(['waiting', 'done']);
    expect(previous[1]).toEqual({ q: "what's on tomorrow", a: 'Sidekick needs your calendar.' });
    expect(skippedText(out)).toBe('');
  });

  it('Stop cancels the rest, and the reply says which', async () => {
    let stopped = false;
    const ran: string[] = [];
    const out = await runParts<R>(['tell me a story', 'text Sam', 'set an alarm'], {
      ...base,
      stopped: () => stopped,
      run: async (q) => {
        ran.push(q);
        stopped = true;
        return { text: 'Once upon a' };
      },
    });
    expect(ran).toEqual(['tell me a story']);
    expect(out.map((o) => o.state)).toEqual(['stopped', 'stopped', 'stopped']);
    expect(partsText(out)).toBe('Once upon a\nStopped before: “text Sam”, “set an alarm”.');
  });
});
