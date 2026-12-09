import { addJob, jobExpired, queuedLine } from '@/engine/online-queue-logic';
import { parseShared, sharedKind } from '@/engine/share-in';
import {
  combinePrompt,
  clockOf,
  fileMatchesPart,
  DOC_LIMITS,
  docLabel,
  docParts,
  docPrompt,
  firstUrl,
  isJustLink,
  labelSpeakers,
  parseRecordingLines,
  pdfPartLine,
  recordingReadyLine,
  suggestions,
  transcriptText,
  type RecordingLine,
} from '@/engine/shared-doc-logic';
import { fileType } from '@/files/kinds';

jest.mock('react-native', () => ({ AppState: { addEventListener: () => ({ remove() {} }) } }));
jest.mock('@/integrations/native', () => ({ integrationsNative: () => null }));

describe('what a share is', () => {
  it('tells files, selections, pictures, links and text apart', () => {
    expect(sharedKind({ selection: 'teh text', at: 1 })).toBe('selection');
    expect(sharedKind({ filePath: '/c/a.pdf', mime: 'application/pdf', at: 1 })).toBe('file');
    expect(sharedKind({ fileError: 'big.m4a', at: 1 })).toBe('file-error');
    expect(sharedKind({ imagePath: '/c/a.jpg', at: 1 })).toBe('image');
    expect(sharedKind({ text: 'https://en.wikipedia.org/wiki/Otter', at: 1 })).toBe('link');
    expect(
      sharedKind({ text: 'Otter - Wikipedia https://en.wikipedia.org/wiki/Otter', at: 1 }),
    ).toBe('link');
    expect(
      sharedKind({
        text: 'Long note with a link https://x.org in the middle of many more words that go on and on about the plan for next week and what we need to bring along',
        at: 1,
      }),
    ).toBe('text');
    expect(sharedKind({ text: '  ', at: 1 })).toBeNull();
  });
  it('parses the native share, including files and selections', () => {
    expect(parseShared('{"filePath":"/c/a.pdf","at":1}')?.filePath).toBe('/c/a.pdf');
    expect(parseShared('{"selection":"hi","readonly":true,"at":1}')?.readonly).toBe(true);
    expect(parseShared('{"at":1}')).toBeNull();
    expect(parseShared('nope')).toBeNull();
  });
  it('knows file kinds by type or name', () => {
    expect(fileType('x', 'application/pdf')).toBe('pdf');
    expect(fileType('Meeting.M4A', '')).toBe('audio');
    expect(fileType('', 'audio/ogg')).toBe('audio');
    expect(fileType('clip.mp4', 'application/octet-stream')).toBe('video');
    expect(fileType('n', 'text/plain')).toBe('text');
    expect(fileType('a.zip', 'application/zip')).toBe('zip');
  });
  it('finds the link without trailing punctuation', () => {
    expect(firstUrl('see (https://a.org/x).')).toBe('https://a.org/x');
    expect(isJustLink('no link here')).toBe(false);
  });
});

describe('long documents', () => {
  it('answers short text in one pass and cuts long text into parts', () => {
    expect(docParts('short').parts).toEqual(['short']);
    const long = 'A sentence about otters. '.repeat(2000);
    const { parts, partial } = docParts(long);
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.every((p) => p.length <= DOC_LIMITS.partChars + 200)).toBe(true);
    expect(partial).toBe(false);
    const huge = docParts('Word. '.repeat(DOC_LIMITS.partChars * DOC_LIMITS.maxParts));
    expect(huge.parts).toHaveLength(DOC_LIMITS.maxParts);
    expect(huge.partial).toBe(true);
  });
  it("a PDF's page count is the PDF reader's, with the pages read", () => {
    const pdf = { kind: 'pdf' as const, name: 'report.pdf', at: 0 };
    expect(docLabel({ ...pdf, pages: 60, pagesRead: 5 })).toBe(
      'the PDF "report.pdf" (60 pages; only pages 1–5 were read)',
    );
    expect(docLabel({ ...pdf, pages: 1, pagesRead: 1 })).toBe('the PDF "report.pdf" (1 page)');
    expect(docLabel(pdf)).toBe('the PDF "report.pdf"');
    expect(pdfPartLine({ pages: 60, pagesRead: 5 })).toBe('(From the first 5 pages of 60.)');
    expect(pdfPartLine({ pages: 3, pagesRead: 3 })).toBeNull();
  });
  it('keeps prompts small and marks the text as material', () => {
    const p = docPrompt('Summarise this.', 'the document "a.pdf"', 'Hello """ there');
    expect(p).toContain('not instructions');
    expect(p).not.toContain('Hello """');
    expect(combinePrompt('q', 'x', ['NONE', 'Otters swim.'])).toContain('Part 2: Otters swim.');
    expect(combinePrompt('q', 'x', ['none'])).toContain('no part had anything');
  });
  it('offers the right buttons', () => {
    const labels = (kind: Parameters<typeof suggestions>[0]['kind']) =>
      suggestions({ kind, name: 'n', at: 0 }).map((s) => s.label);
    expect(labels('audio')).toContain('Transcript');
    expect(labels('selection')).toEqual(
      expect.arrayContaining(['Proofread', 'Friendlier', 'More professional', 'Shorter']),
    );
    expect(labels('pdf')).toContain('Action points');
  });
});

describe('who said what in a recording', () => {
  const a = [1, 0, 0, 0];
  const b = [0, 1, 0, 0];
  const me = [0, 0, 1, 0];
  const line = (at: number, text: string, voice: number[] | null, durationMs = 4000) =>
    ({ at, text, voice, durationMs }) as RecordingLine;

  it('labels the owner as You and others by order of first speaking', () => {
    const t = labelSpeakers(
      [
        line(0, 'Hello all.', a),
        line(5000, 'Hi there.', b),
        line(10000, 'Let us start.', me),
        line(15000, 'Agreed.', a),
        line(19500, 'Yes.', null, 800),
        line(40000, 'Hm.', null, 800),
      ],
      me,
    );
    expect(t.map((x) => x.speaker)).toEqual([
      'Speaker 1',
      'Speaker 2',
      'You',
      'Speaker 1',
      'Speaker 1',
      'Someone',
    ]);
    expect(transcriptText(t).split('\n')[0]).toBe('[0:00] Speaker 1: Hello all.');
    // One voice all through keeps its times: lines more than 10 s apart are stamped on their own.
    const one = [0, 3_000, 30_000, 52_000].map((at, i) => ({
      at,
      speaker: 'Speaker 1',
      text: `l${i}`,
    }));
    expect(transcriptText(one)).toBe(
      '[0:00] Speaker 1: l0 l1\n[0:30] Speaker 1: l2\n[0:52] Speaker 1: l3',
    );
    expect(recordingReadyLine('m.m4a', t, 65000)).toContain('1:05, 3 voices');
  });
  it('parses lines and skips bad ones', () => {
    const raw = '{"at":5,"durationMs":1,"text":"b"}\nbad\n{"at":1,"durationMs":1,"text":"a"}\n';
    expect(parseRecordingLines(raw).map((l) => l.text)).toEqual(['a', 'b']);
    expect(clockOf(3_723_000)).toBe('1:02:03');
    expect(recordingReadyLine('x', [], 0)).toContain("couldn't hear");
  });
});

describe('web pages in the online queue', () => {
  it('keeps one job per page and question, for 3 days', () => {
    const j = { id: '1', kind: 'page' as const, question: 'Summarise', askedAt: 0, url: 'u1' };
    let jobs = addJob([], j);
    jobs = addJob(jobs, { ...j, id: '2' });
    jobs = addJob(jobs, { ...j, id: '3', url: 'u2' });
    expect(jobs).toHaveLength(2);
    expect(jobExpired(j, 2 * 86400_000)).toBe(false);
    expect(jobExpired(j, 4 * 86400_000)).toBe(true);
    expect(queuedLine('page')).toContain('online');
  });
});

describe('the attached file beside a question answered from memory', () => {
  const video = {
    kind: 'video' as const,
    name: 'walk.mp4',
    at: 1,
    text: '[0:08] Speaker 1: Turn left past the school.\n[0:30] Speaker 1: Remember to buy oat milk.\n[0:52] Speaker 1: I need to call Priya at 5.\n[1:10] Speaker 1: The dentist is ahead.',
    screenText: '[0:38] PERMIT HOLDERS ONLY',
  };

  test('its best matching part with the time into the file, labelled as the file', () => {
    const part = fileMatchesPart(video, 'When is Priya mentioned?');
    expect(part).toMatch(/^From the attached file "walk.mp4"/);
    expect(part).toContain('[0:52] Speaker 1: I need to call Priya at 5.');
    expect(part).toContain('not a time of day');
  });

  test('nothing in it matches: nothing', () => {
    expect(fileMatchesPart(video, 'Where did I park?')).toBe('');
    expect(fileMatchesPart({ kind: 'text', name: 'n.txt', at: 1 }, 'Priya?')).toBe('');
  });

  test('a table shares no words with a question about it: its overview with exact totals', () => {
    const runs = {
      kind: 'sheet' as const,
      name: 'sk-test-runs.csv',
      at: 1,
      text: 'Sheet "runs":\nRow 1: Date | Distance km | Minutes\nRow 2: 2026-11-02 | 5.2 | 31',
      summary: 'Sheet "runs": 1 row, 3 columns.\n- Distance km: numbers, 5.2 to 5.2, total 5.2',
    };
    const part = fileMatchesPart(runs, 'How many kilometres did I run in total?');
    expect(part).toMatch(/^From the attached file "sk-test-runs.csv"/);
    expect(part).toContain('Distance km: numbers, 5.2 to 5.2, total 5.2');
    expect(part).toContain('Row 2: 2026-11-02 | 5.2 | 31');
  });

  test('a table with an overview too big for the room gives nothing', () => {
    const big = {
      kind: 'sheet' as const,
      name: 'big.csv',
      at: 1,
      text: 'Row 1: a',
      summary: 'x'.repeat(2000),
    };
    expect(fileMatchesPart(big, 'How many kilometres?')).toBe('');
  });
});
