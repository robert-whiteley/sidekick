import { clearRecord, lastRecord, noteRecord, recordLines, recordOf } from '@/engine/answer-record';
import { handOff } from '@/engine/tasks-logic';

const web = [
  {
    name: 'Wikipedia',
    title: 'Nuremberg',
    url: 'https://en.wikipedia.org/wiki/Nuremberg',
    text: 't',
  },
  { name: 'x', title: 'Visitors', url: 'https://www.stats.gov.uk/a', text: 't' },
];

describe('the last answer record', () => {
  beforeEach(clearRecord);

  it('keeps the searches, the sites and the pages read', () => {
    const rec = recordOf(
      { web, queries: ['christmas markets attendance', 'de: Christkindlesmarkt'], pagesRead: 5 },
      'Top 5 Christmas markets by attendance',
      1,
    )!;
    expect(rec.found).toBe(true);
    expect(rec.sources.map((s) => s.site)).toEqual(['en.wikipedia.org', 'stats.gov.uk']);
    const text = recordLines(rec).join('\n');
    expect(text).toContain('"christmas markets attendance"');
    expect(text).toContain('Pages read in full: 5');
    expect(text).toContain('Source: Visitors (stats.gov.uk)');
  });

  it('says plainly when nothing was found', () => {
    const rec = recordOf({ web: [], webQuery: 'rare guitars sales' }, 'q', 1)!;
    expect(rec.found).toBe(false);
    expect(recordLines(rec).join('\n')).toContain('nothing usable was found');
  });

  it('an answer that searched nothing leaves the earlier record alone', () => {
    noteRecord(recordOf({ web, queries: ['a'] }, 'first', 1));
    noteRecord(recordOf({}, 'what is in this photo', 2));
    expect(lastRecord()?.question).toBe('first');
    clearRecord();
    expect(recordLines(lastRecord()).join(' ')).toMatch(/no answer here has searched/);
  });

  it('questions about the app or the chat are never handed to a task', () => {
    expect(handOff(true, 'help', {})).toBe(false);
    expect(handOff(true, 'lookup', {})).toBe(true);
  });
});
