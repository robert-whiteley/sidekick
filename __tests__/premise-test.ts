import { parsePremise, PREMISE_SYSTEM, premiseNote, premisePrompt } from '@/engine/premise-logic';

describe('parsePremise', () => {
  it('reads a check with its answer on the same line or the next', () => {
    expect(parsePremise('Is Lima the capital of Chile? No, Santiago is.')).toEqual({
      checks: [{ check: 'Is Lima the capital of Chile?', answer: 'No, Santiago is', holds: false }],
      verdict: 'false',
    });
    expect(parsePremise('Is Lima the capital of Peru?\nYes')).toEqual({
      checks: [{ check: 'Is Lima the capital of Peru?', answer: 'Yes', holds: true }],
      verdict: 'true',
    });
  });

  it('takes at most two checks, and any No makes the premise not so', () => {
    const p = parsePremise(
      'Did the bridge open in 1900? Yes.\nIs it in Rome? No, in Turin.\nX? No',
    );
    expect(p?.checks).toHaveLength(2);
    expect(p?.verdict).toBe('false');
  });

  it('reads "not sure", also after a No, as unsure', () => {
    expect(parsePremise('Did it rain on Mars? Not sure.')?.verdict).toBe('unsure');
    expect(parsePremise('Is the river longer than 500 km? No; not sure.')?.verdict).toBe('unsure');
  });

  it('is null for NONE or a reply with no check in it', () => {
    expect(parsePremise('NONE')).toBeNull();
    expect(parsePremise('')).toBeNull();
    expect(parsePremise('The question is about rivers.')).toBeNull();
    expect(parsePremise('Is it raining?')).toBeNull();
  });
});

describe('premiseNote', () => {
  const no = parsePremise('Is Lima the capital of Chile? No, Santiago is.');
  const yes = parsePremise('Is Lima the capital of Peru? Yes.');
  const unsure = parsePremise('Is the lake the deepest in Peru? Not sure.');

  it('names a premise found not so, with the check, and nothing for one that holds', () => {
    const n = premiseNote(no, false);
    expect(n).toContain('“Is Lima the capital of Chile?” – “No, Santiago is”');
    expect(n).toMatch(/first sentence says plainly what is not so/);
    expect(premiseNote(yes, false)).toBe('');
    expect(premiseNote(yes, true)).toBe('');
    expect(premiseNote(null, true)).toBe('');
  });

  it('with sources or readings, names what is not known to hold, to check against them', () => {
    expect(premiseNote(unsure, false)).toBe('');
    expect(premiseNote(unsure, true)).toMatch(/Check that against the sources or readings above/);
    expect(premiseNote(no, true)).toContain('Is Lima the capital of Chile?');
  });
});

describe('the pass prompt', () => {
  it('asks for checks in English and holds the question', () => {
    expect(PREMISE_SYSTEM).toMatch(/one yes-or-no question in English/);
    expect(premisePrompt(' Why is it so? ')).toBe('Question: Why is it so?\nReply:');
  });
});
