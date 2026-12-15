import {
  ACK_SYSTEM,
  ackPrompt,
  BARE_REPLY_CHARS,
  claimsSave,
  figuresOf,
  fixArithmetic,
  neverBlank,
  NO_ANSWER,
  numbersFromRequest,
  parseAnswered,
  resultLines,
  statesResult,
} from '@/engine/answer-check';
import { readDate } from '@/integrations/date-words';
import { calculateTool } from '@/integrations/compute';

describe('fixArithmetic', () => {
  it('puts a wrong sum right and the same wrong number after it', () => {
    const t = '1. 3 × 8.99 = 26.98\n2. 50 - 26.98 - 2.50 = 20.52\nAnswer: 20.52 left';
    const f = fixArithmetic(t);
    expect(f).toContain('3 × 8.99 = 26.97');
    expect(f).toContain('50 - 26.97 - 2.50 = 20.53');
  });
  it('leaves right sums and rounded divisions alone', () => {
    const t = '60*3=180\n10/3=3.33\n(30+4)/2=17';
    expect(fixArithmetic(t)).toBe(t);
  });
  it('fixes the answer line that repeats a wrong result', () => {
    expect(fixArithmetic('60*3 = 190. Answer: 190')).toBe('60*3 = 180. Answer: 180');
  });
  it('ignores text with no sum', () => {
    expect(fixArithmetic('The owl is second.')).toBe('The owl is second.');
  });
});

describe('the clock line as a date', () => {
  it('reads a copied "Mon Dec 07 2026 19:21"', () => {
    const r = readDate('Mon Dec 07 2026 19:21', new Date(2026, 11, 7, 19, 21));
    expect(r && r.kind === 'date' && r.date.getMonth()).toBe(11);
  });
  it('still reads weekday phrases', () => {
    expect(readDate('next monday', new Date(2026, 11, 7))?.kind).toBe('date');
    expect(readDate('friday after next', new Date(2026, 11, 7))?.kind).toBe('date');
  });
});

describe('calculateTool', () => {
  it('is null for a word problem, so the request goes on to be answered', () => {
    expect(calculateTool('the ball costs five cents')).toBeNull();
  });
});

describe('numbersFromRequest', () => {
  it('accepts a sum made of the request numbers', () => {
    expect(numbersFromRequest('15%*240', "What's 15% of 240?")).toBe(true);
  });
  it('refuses a number the request never gave', () => {
    expect(numbersFromRequest('240+1', 'Add that to 240')).toBe(false);
    expect(numbersFromRequest('90+7*1.5*12', 'A tree costs $90, 7 lemons at $1.50')).toBe(false);
  });
  it('accepts spelled-out requests', () => {
    expect(numbersFromRequest('5*7', 'five times seven')).toBe(true);
  });
});

describe('claimsSave', () => {
  it('catches a written claim to have kept something', () => {
    expect(claimsSave('I have updated your parking location to level 5, bay 12.')).toBe(true);
    expect(claimsSave("Got it, I'll remember that.")).toBe(true);
    expect(claimsSave('Understood. I will keep this in mind.')).toBe(true);
    expect(claimsSave('I have forgotten your bike lock code.')).toBe(true);
    expect(claimsSave('Level 5 is the fifth floor.')).toBe(false);
    expect(claimsSave('You saved it yesterday.')).toBe(false);
  });
});

describe('dates written as numbers', () => {
  const now = new Date(2026, 11, 8);
  const iso = (t: string, monthFirst = false) => {
    const r = readDate(t, now, 'future', monthFirst);
    return r?.kind === 'date' ? r.date.toDateString() : (r?.kind ?? null);
  };
  it('reads 1 January 2027 written out in the usual ways', () => {
    for (const t of ['1 January 2027', 'Jan 1st 2027', '1st of January 2027', 'January 1, 2027'])
      expect(iso(t)).toBe('Fri Jan 01 2027');
  });
  it('takes day first, month first by region, and a number above 12 as the day', () => {
    expect(iso('1/1/2027')).toBe('Fri Jan 01 2027');
    expect(iso('3/4/2027')).toBe('Sat Apr 03 2027');
    expect(iso('3/4/2027', true)).toBe('Thu Mar 04 2027');
    expect(iso('13/2/2027', true)).toBe('Sat Feb 13 2027');
    expect(iso('2/13/2027')).toBe('Sat Feb 13 2027');
    expect(iso('13.2.27')).toBe('Sat Feb 13 2027');
  });
  it('says a number date that does not exist', () => {
    expect(iso('31/2/2027')).toBe('invalid');
  });
});

describe('a value a tool read is in the reply', () => {
  const battery = 'Battery: 54%\nCharging: no\nSaver: off';
  test('figures are read as values, whatever the writing', () => {
    expect([...figuresOf('07:30 and 1,200 steps, 3.5 km')].sort()).toEqual([
      '1200',
      '3.5',
      '30',
      '7',
    ]);
    expect(figuresOf('no digits here').size).toBe(0);
  });
  test('a short reply with none of the data is an acknowledgement', () => {
    expect(statesResult('Done.', battery)).toBe(false);
    expect(statesResult('I checked that for you.', battery)).toBe(false);
  });
  test('the value in the reply, any wording, states it', () => {
    expect(statesResult('You have 54 percent left.', battery)).toBe(true);
    expect(statesResult('Tomorrow at 7:30.', 'Next alarm: 07:30 tomorrow')).toBe(true);
  });
  test('data with no figures, or a reply that says more, is left to the model', () => {
    expect(statesResult('Yes.', 'Wi-Fi: on\nBluetooth: off')).toBe(true);
    const long =
      'It is a little over half full, so it will last you well into the evening if you go easy.';
    expect(long.length).toBeGreaterThan(BARE_REPLY_CHARS);
    expect(statesResult(long, battery)).toBe(true);
  });
  test('the lines shown under a reply that left them out hold figures only, and are few', () => {
    expect(resultLines(battery)).toBe('Battery: 54%');
    const many = Array.from({ length: 12 }, (_, i) => `Row ${i}: ${i}`).join('\n');
    expect(resultLines(many).split('\n')).toHaveLength(6);
    expect(resultLines('x'.repeat(400) + ' 5')).toHaveLength(160);
  });
  test('the model says whether a short reply answers: a letter, never a word', () => {
    expect(parseAnswered('B')).toBe(false);
    expect(parseAnswered('A.')).toBe(true);
    expect(parseAnswered('Yes')).toBeNull();
    expect(ackPrompt('How much is left?', 'Done.')).toContain('Reply: "Done."');
    expect(ACK_SYSTEM).toContain(
      ackPrompt('How many steps did I take today?', 'I checked that for you.'),
    );
  });
});

describe('neverBlank', () => {
  it('says plainly when nothing was written, on any path', () => {
    expect(neverBlank('', false)).toBe(NO_ANSWER);
    expect(neverBlank('  \n', false)).toBe(NO_ANSWER);
  });
  it('keeps a written answer, and a blank one the person stopped', () => {
    expect(neverBlank('It is 5.', false)).toBe('It is 5.');
    expect(neverBlank('', true)).toBe('');
  });
});
