/**
 * Every kind of file save_as can make (src/files/make-file.ts): the bytes are read back with the
 * app's own readers or checked against the format's rules, so a file that would not open fails
 * here.
 */
import { strFromU8, unzipSync } from 'fflate';

import { SAVE_TOOL } from '@/engine/device-tools-logic';
import { validateCall } from '@/engine/tools-logic';
import { memorySource } from '@/files/bytes';
import { docBlocks } from '@/files/doc-blocks';
import { fold, parseWhen, toIcs } from '@/files/ics-write';
import {
  formatList,
  makeFile,
  needsShape,
  NothingToWrite,
  SAVE_FORMATS,
  SAVE_KINDS,
  zipFiles,
} from '@/files/make-file';
import { slidesOf } from '@/files/pptx-write';
import { readFile } from '@/files/read';
import { XDate } from '@/files/sheet';
import { docWorkbook, sheetsMarkdown } from '@/files/tables';
import { wellFormedXml, xmlName } from '@/files/text-write';
import { XFormula, XStyled } from '@/files/xlsx-write';

const text = (b: Uint8Array) => new TextDecoder().decode(b);
const NOW = new Date('2026-12-05T10:00:00Z');

const RECEIPTS = `## Receipts

| Shop | Date | Total | VAT |
|---|---|---|---|
| Corner Café | 2026-11-30 | £12.50 | 20% |
| Büro & Co | 2026-12-01 | £1,204.00 | 20% |
| Sum | | =SUM(C2:C3) | |

## Notes

| Shop | Paid by |
|---|---|
| Corner Café | card |
`;

const PLAN = `# Rome trip

Three days in May.

## Day 1
- Colosseum
  - book ahead
- Forum

## Costs

| Item | Cost |
|---|---|
| Flights | 420 |
| Hotel | 310.50 |
`;

const EVENTS = `| Title | Start | End | Place | Notes |
|---|---|---|---|---|
| Dentist | 2026-12-14 09:30 | 2026-12-14 10:00 | High St 4 | Bring card; ask about X-ray |
| Mum's birthday | 2026-12-20 | | | |
| Call the bank | 2026-12-15 15:00 | | | |
| Someday | soon | | | |
`;

const PEOPLE = `| Name | Phone | Email | Company | Address | Notes |
|---|---|---|---|---|---|
| Ana María López | +34 600 111 222; +34 91 555 0101 | ana@example.com | Acme, S.L. | Calle Mayor 1, Madrid | Met at the fair |
| 山田 太郎 | | taro@example.jp | | | |
`;

describe('the save_as tool', () => {
  it('offers every kind, and the schema checks the choice', () => {
    expect(SAVE_TOOL.args.format.values).toEqual([...SAVE_FORMATS]);
    for (const f of SAVE_FORMATS) {
      expect(SAVE_KINDS[f].ext).toMatch(/^[a-z]+$/);
      expect(validateCall({ tool: 'save_as', args: { format: f, content: 'new' } }).ok).toBe(true);
    }
    expect(validateCall({ tool: 'save_as', args: { format: 'exe' } }).ok).toBe(false);
    // Where the content comes from is required: one that is not one of the three is refused,
    // so the model is asked again.
    // Content text written where its source belongs is new content (h2h F09).
    expect(
      validateCall({
        tool: 'save_as',
        args: { format: 'spreadsheet', content: 'train 23.50, hotel 89' },
      }),
    ).toMatchObject({ ok: true });
    expect(validateCall({ tool: 'save_as', args: { format: 'pdf', content: 'old' } }).ok).toBe(
      false,
    );
  });

  it('a zip names the formats inside it, by word or ending', () => {
    expect(formatList('pdf, word and csv')).toEqual(['pdf', 'word', 'csv']);
    expect(formatList('docx; xlsx, zip, nonsense')).toEqual(['word', 'spreadsheet']);
    expect(formatList('')).toEqual([]);
  });
});

describe('spreadsheets hold real numbers, dates and formulas', () => {
  const book = docWorkbook(docBlocks(RECEIPTS), NOW.getTime());

  it('one sheet for each table, named by the heading above it', () => {
    expect(book.map((s) => s.name)).toEqual(['Receipts', 'Notes']);
  });

  it('cells are typed column by column; the header stays text', () => {
    const [head, cafe, buro, sum] = book[0].rows;
    expect(head).toEqual(['Shop', 'Date', 'Total', 'VAT']);
    expect(cafe[0]).toBe('Corner Café');
    expect(cafe[1]).toBeInstanceOf(XDate);
    expect(cafe[2]).toEqual(new XStyled(12.5, '"£"#,##0.00'));
    expect(buro[2]).toEqual(new XStyled(1204, '"£"#,##0.00'));
    expect(cafe[3]).toEqual(new XStyled(0.2, '0%'));
    // The formula is kept, and its result worked out by the app's own formula engine.
    expect(sum[2]).toEqual(new XFormula('=SUM(C2:C3)', 1216.5));
  });

  it('decimal commas, codes with leading zeros and ambiguous text are read as written', () => {
    const b = docWorkbook(
      docBlocks(
        '| Code | Betrag | Tag |\n|---|---|---|\n| 007 | 12,50 € | 3.1.2026 |\n| 010 | 1.204,00 € | 14.1.2026 |\n',
      ),
    );
    const [, a, c] = b[0].rows;
    expect(a[0]).toBe('007');
    expect(a[1]).toEqual(new XStyled(12.5, '#,##0.00 "€"'));
    expect(c[1]).toEqual(new XStyled(1204, '#,##0.00 "€"'));
    expect(a[2]).toBeInstanceOf(XDate);
  });

  it('the .xlsx reads back with the same values, formulas with their results', async () => {
    const made = makeFile(RECEIPTS, 'spreadsheet', { now: NOW });
    const files = unzipSync(made.bytes);
    const sheet1 = strFromU8(files['xl/worksheets/sheet1.xml']);
    expect(sheet1).toContain('<f>SUM(C2:C3)</f><v>1216.5</v>');
    expect(strFromU8(files['xl/styles.xml'])).toContain('formatCode="&quot;£&quot;#,##0.00"');
    const r = await readFile(memorySource(made.bytes), 'receipts.xlsx');
    expect(r.kind).toBe('sheet');
    if (r.kind !== 'sheet') return;
    expect(r.sheets.map((s) => s.name)).toEqual(['Receipts', 'Notes']);
    expect(r.sheets[0].rows[3][2]).toBe(1216.5);
    expect(r.sheets[0].rows[1][2]).toBe(12.5);
    expect(r.sheets[0].rows[1][1]).toBeInstanceOf(XDate);
  });

  it('a read spreadsheet goes back through the same writers, cell for cell', async () => {
    const r = await readFile(
      memorySource(makeFile(RECEIPTS, 'spreadsheet', { now: NOW }).bytes),
      'r.xlsx',
    );
    if (r.kind !== 'sheet') throw new Error('not a sheet');
    const csv = text(makeFile(sheetsMarkdown(r.sheets), 'csv').bytes);
    expect(csv.split('\r\n')[1]).toBe('Corner Café,2026-11-30,12.5,0.2');
    expect(csv).toContain('Büro & Co,2026-12-01,1204,0.2');
  });
});

describe('text formats', () => {
  it('CSV and TSV: values, not their display; quotes where CSV needs them', () => {
    const csv = text(makeFile(RECEIPTS, 'csv', { now: NOW }).bytes);
    expect(csv.split('\r\n').slice(0, 4)).toEqual([
      'Shop,Date,Total,VAT',
      'Corner Café,2026-11-30,12.5,0.2',
      'Büro & Co,2026-12-01,1204,0.2',
      'Sum,,1216.5,',
    ]);
    expect(text(makeFile('| a | b |\n|---|---|\n| x, "y" | 2 |', 'csv').bytes)).toContain(
      '"x, ""y""",2',
    );
    const tsv = text(makeFile(RECEIPTS, 'tsv', { now: NOW }).bytes);
    expect(tsv.split('\n')[1]).toBe('Corner Café\t2026-11-30\t12.5\t0.2');
  });

  it('Markdown is the text as written; plain text has no marks', () => {
    expect(text(makeFile(PLAN, 'markdown').bytes)).toBe(PLAN);
    expect(text(makeFile(PLAN, 'text').bytes)).toContain('Rome trip\n\nThree days in May.');
  });

  it('a web page: escaped, nested lists closed, a table with header cells', () => {
    const html = text(
      makeFile(`${PLAN}\n<script>alert(1)</script> & co`, 'html', { title: 'A<b' }).bytes,
    );
    expect(html).toContain('<title>A&lt;b</title>');
    expect(html).toContain('<h1>Rome trip</h1>');
    expect(html).toContain(
      '<ul>\n<li>Colosseum</li>\n<ul>\n<li>book ahead</li>\n</ul>\n<li>Forum</li>\n</ul>',
    );
    expect(html).toContain('<tr><th>Item</th><th>Cost</th></tr>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt; &amp; co');
    expect(html.match(/<ul>/g)?.length).toBe(html.match(/<\/ul>/g)?.length);
  });

  it('rich text: balanced groups, any script as \\u escapes', () => {
    const rtf = text(makeFile(`${PLAN}\nCafé {x} \\ 日本`, 'rtf').bytes);
    expect(rtf.startsWith('{\\rtf1')).toBe(true);
    expect(rtf).toContain('Caf\\u233? \\{x\\} \\\\ \\u26085?\\u26412?');
    const unescaped = rtf.replace(/\\[\\{}]/g, '');
    expect(unescaped.match(/{/g)?.length).toBe(unescaped.match(/}/g)?.length);
    expect(rtf).toContain('\\trowd');
    // Only ASCII bytes: every reader takes it whatever code page it assumes.
    expect(/^[\x00-\x7f]*$/.test(rtf)).toBe(true);
  });

  it('JSON: what the model wrote is parsed and written back; tables become records', () => {
    expect(text(makeFile('```json\n{"a":[1,2],"b":"x"}\n```', 'json').bytes)).toBe(
      '{\n  "a": [\n    1,\n    2\n  ],\n  "b": "x"\n}\n',
    );
    const rows = JSON.parse(
      text(
        makeFile('| Item | Cost | When |\n|---|---|---|\n| Hotel | 310.50 | 2026-05-02 |', 'json')
          .bytes,
      ),
    );
    expect(rows).toEqual([{ Item: 'Hotel', Cost: 310.5, When: '2026-05-02' }]);
    const two = JSON.parse(text(makeFile(RECEIPTS, 'json', { now: NOW }).bytes));
    expect(Object.keys(two)).toEqual(['Receipts', 'Notes']);
    // Broken JSON is never saved as it is: the file is written from its blocks instead.
    expect(() => JSON.parse(text(makeFile('{"a": 1,', 'json').bytes))).not.toThrow();
  });

  it('XML: well-formed text is kept, anything else is written from the tables or blocks', () => {
    const given = '<list><item id="1">A &amp; B</item><item/></list>';
    expect(text(makeFile(given, 'xml').bytes)).toBe(
      `<?xml version="1.0" encoding="UTF-8"?>\n${given}\n`,
    );
    expect(wellFormedXml('<a><b></a></b>')).toBe(false);
    expect(wellFormedXml('<a/><b/>')).toBe(false);
    const xml = text(makeFile('| Item name | 2026 cost |\n|---|---|\n| A<B | 3 |', 'xml').bytes);
    expect(xml).toContain(
      '<row>\n    <Item_name>A&lt;B</Item_name>\n    <_2026_cost>3</_2026_cost>\n  </row>',
    );
    expect(wellFormedXml(xml)).toBe(true);
    expect(wellFormedXml(text(makeFile(PLAN, 'xml').bytes))).toBe(true);
    expect(wellFormedXml(text(makeFile('<a><b></a>', 'xml').bytes))).toBe(true);
    expect(xmlName('  ', 'column1')).toBe('column1');
  });
});

describe('calendar and contact files', () => {
  it('reads dates and times, never guesses one', () => {
    expect(parseWhen('2026-12-14')).toEqual({ y: 2026, m: 12, d: 14 });
    expect(parseWhen('2026-12-14 9:05')).toEqual({ y: 2026, m: 12, d: 14, hh: 9, mm: 5 });
    expect(parseWhen('2026-12-14T18:30:00')).toEqual({ y: 2026, m: 12, d: 14, hh: 18, mm: 30 });
    expect(parseWhen('2026-12-14 6:30 pm')?.hh).toBe(18);
    expect(parseWhen('2026-02-30')).toBeNull();
    expect(parseWhen('next Friday')).toBeNull();
    expect(parseWhen('2026-12-14 25:00')).toBeNull();
  });

  it('writes events exactly: clock times as said, whole days, an hour when no end is given', () => {
    const made = makeFile(EVENTS, 'calendar', { now: NOW });
    const ics = text(made.bytes);
    expect(made.note).toBe(' It holds 3 events. 1 row had no date I could read and was left out.');
    expect(ics.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics).toContain('DTSTART:20261214T093000\r\nDTEND:20261214T100000\r\nSUMMARY:Dentist');
    expect(ics).toContain('DESCRIPTION:Bring card\\; ask about X-ray');
    expect(ics).toContain('DTSTART;VALUE=DATE:20261220\r\nDTEND;VALUE=DATE:20261221');
    expect(ics).toContain('DTSTART:20261215T150000\r\nDTEND:20261215T160000');
    expect(ics).toContain('DTSTAMP:20261205T100000Z');
    expect(ics.match(/BEGIN:VEVENT/g)?.length).toBe(3);
    expect(new Set(ics.match(/UID:.*/g)).size).toBe(3);
    for (const line of ics.split('\r\n'))
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
  });

  it('a month end and a year end roll over on the calendar', () => {
    const ics = toIcs(
      [
        { title: 'Eve', start: { y: 2026, m: 12, d: 31 } },
        { title: 'Late', start: { y: 2026, m: 12, d: 31, hh: 23, mm: 30 } },
      ],
      NOW,
    );
    expect(ics).toContain('DTEND;VALUE=DATE:20270101');
    expect(ics).toContain('DTEND:20270101T003000');
  });

  it('long lines fold without cutting a character in two', () => {
    const folded = fold(`SUMMARY:${'é日'.repeat(40)}`);
    for (const l of folded.split('\r\n')) {
      expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
      expect(l).not.toContain('�');
    }
    expect(folded.replace(/\r\n /g, '')).toBe(`SUMMARY:${'é日'.repeat(40)}`);
  });

  it('writes one card for each person, any script', () => {
    const made = makeFile(PEOPLE, 'contact');
    const vcf = text(made.bytes);
    expect(made.note).toBe(' It holds 2 contacts.');
    expect(vcf).toContain(
      'BEGIN:VCARD\r\nVERSION:3.0\r\nN:;Ana María López;;;\r\nFN:Ana María López',
    );
    expect(vcf).toContain('ORG:Acme\\, S.L.');
    expect(vcf).toContain('TEL;TYPE=CELL:+34 600 111 222\r\nTEL;TYPE=CELL:+34 91 555 0101');
    expect(vcf).toContain('EMAIL;TYPE=INTERNET:ana@example.com');
    expect(vcf).toContain('FN:山田 太郎');
    expect(vcf.match(/END:VCARD/g)?.length).toBe(2);
  });

  it('text without the table is first written in that shape by the model; with none, no file', () => {
    expect(needsShape('The dentist is on 14 December at 9:30.', 'calendar')).toBe(true);
    expect(needsShape(EVENTS, 'calendar')).toBe(false);
    expect(needsShape(PEOPLE, 'contact')).toBe(false);
    expect(needsShape(PLAN, 'contact')).toBe(true);
    expect(needsShape(PLAN, 'pdf')).toBe(false);
    expect(() => makeFile(PLAN, 'calendar')).toThrow(NothingToWrite);
    expect(() => makeFile(PLAN, 'contact')).toThrow(NothingToWrite);
  });
});

describe('slides', () => {
  it('a heading starts a slide; long lists and tables carry on, on the next', () => {
    const many = `# Deck\n\nIntro line\n\n## Points\n${Array.from({ length: 11 }, (_, i) => `- point ${i + 1}`).join('\n')}\n\n## Numbers\n\n| A | B |\n|---|---|\n| 1 | 2 |\n`;
    const s = slidesOf(docBlocks(many));
    expect(s.map((x) => [x.title, x.points.length, !!x.table])).toEqual([
      ['Deck', 1, false],
      ['Points', 8, false],
      ['Points', 3, false],
      ['Numbers', 0, true],
    ]);
    expect(slidesOf(docBlocks('Just a line.\n\n- one'))[0]).toEqual({
      title: 'Just a line.',
      points: [{ text: 'one', depth: 0 }],
    });
  });

  it('the .pptx reads back slide by slide', async () => {
    const made = makeFile(PLAN, 'slides');
    const names = Object.keys(unzipSync(made.bytes));
    expect(names).toEqual(
      expect.arrayContaining([
        '[Content_Types].xml',
        'ppt/presentation.xml',
        'ppt/slideMasters/slideMaster1.xml',
        'ppt/slideLayouts/slideLayout1.xml',
        'ppt/theme/theme1.xml',
        'ppt/slides/slide1.xml',
        'ppt/slides/slide3.xml',
      ]),
    );
    const r = await readFile(memorySource(made.bytes), 'plan.pptx');
    expect(r.kind).toBe('text');
    if (r.kind !== 'text') return;
    expect(r.text).toContain('Slide 1:\nRome trip\nThree days in May.');
    expect(r.text).toContain('Slide 2:\nDay 1\nColosseum\nbook ahead\nForum');
    expect(r.text).toContain(
      'Slide 3:\nCosts\n| Item\n| Cost\n| Flights\n| 420\n| Hotel\n| 310.50',
    );
  });
});

describe('the other kinds', () => {
  it('a Word file and a PDF still come from the same blocks', async () => {
    const r = await readFile(memorySource(makeFile(PLAN, 'word').bytes), 'plan.docx');
    expect(r.kind === 'text' && r.text).toContain('Rome trip');
    expect(text(makeFile(PLAN, 'pdf').bytes.slice(0, 8))).toBe('%PDF-1.4');
    expect(makeFile('日本語', 'pdf').note).toContain('3 characters are shown as “?”');
  });

  it('a zip holds each file under its own name', async () => {
    const zip = zipFiles([
      { name: 'Trip.pdf', bytes: makeFile(PLAN, 'pdf').bytes },
      { name: 'Trip.csv', bytes: makeFile(PLAN, 'csv').bytes },
      { name: 'Trip.csv', bytes: new Uint8Array([1]) },
    ]);
    expect(Object.keys(unzipSync(zip))).toEqual(['Trip.pdf', 'Trip.csv', 'Trip (2).csv']);
    const r = await readFile(memorySource(zip), 'trip.zip');
    expect(r.kind !== 'media' && r.text).toContain('Trip.pdf');
  });
});
