/**
 * Wave 2 device tools: acting on a found file, files made from answers, the screen's words, a
 * ringing call answered by voice. Pure logic only (the phone sides need a phone).
 */
import { strFromU8, unzipSync, unzlibSync } from 'fflate';

import {
  callAnnouncement,
  callChoicePrompt,
  callVoiceActive,
  type CallDeps,
  handleRinging,
  parseCallChoice,
  spokenNumber,
} from '@/engine/call-voice-logic';
import { catalogSystem, DECIDE_TOOLS, lockSafe } from '@/engine/decide-logic';
import {
  DEVICE_TOOLS,
  FILE_TOOL,
  SCREEN_TOOL,
  fileCard,
  type FoundItem,
  offeredNow,
  pickFolder,
  renamedTo,
  safeFileName,
} from '@/engine/device-tools-logic';
import { FOUND_TTL_MS, foundItem, rememberFound } from '@/engine/found-item';
import { tidyScreenText, withScreenText } from '@/engine/screen-read';
import { NOT_IN_ROUTINES, validateCall } from '@/engine/tools-logic';
import { boxOf, usableBox } from '@/features/ask/screen-crop-logic';
import { cellValue, docBlocks, docSheets, docText } from '@/files/doc-blocks';
import { toDocx } from '@/files/docx-write';
import { encode, textWidth, toPdf, winAnsi, wrap } from '@/files/pdf-write';

// The screen's words fall back to reading the screenshot (native); not used here.
jest.mock('@/engine/photo-ocr', () => ({ photoTextOrNull: async () => null }));

const ANSWER = `# Trip costs

Here is the **summary** for the week.

- Flights: paid
- Hotel: to pay

| Item | Cost |
|---|---|
| Flights | 420 |
| Hotel | 310.50 |
`;

describe('the tools of an app state', () => {
  it('are in the catalog, never in a routine, never with the phone locked', () => {
    for (const t of DEVICE_TOOLS) {
      expect(DECIDE_TOOLS).toContain(t);
      expect(NOT_IN_ROUTINES.has(t.name)).toBe(true);
      expect(lockSafe(t.name, {})).toBe(false);
    }
  });

  it('each is offered only in its own state', () => {
    const names = (s: Parameters<typeof offeredNow>[1]) =>
      DEVICE_TOOLS.filter((t) => offeredNow(t.name, s)).map((t) => t.name);
    expect(names({})).toEqual(['save_as']);
    expect(names({ found: true })).toEqual(['file_action', 'save_as']);
    // save_as is always offered: with no answer to save it makes a file with new content.
    expect(offeredNow('save_as', {})).toBe(true);
    expect(names({ screen: true })).toEqual(['save_as', 'screen_text']);
    expect(offeredNow('alarm', {})).toBe(true);
  });

  it('the sorter prompt without them is the one the benches measured', () => {
    const base = DECIDE_TOOLS.filter((t) => offeredNow(t.name, {}));
    const system = catalogSystem(base);
    for (const t of [FILE_TOOL, SCREEN_TOOL]) expect(system).not.toContain(`\n${t.name}:`);
  });

  it('their arguments are checked by the schema', () => {
    expect(validateCall({ tool: 'file_action', args: { do: 'Delete' } })).toEqual({
      ok: true,
      args: { do: 'delete' },
    });
    expect(validateCall({ tool: 'file_action', args: { do: 'burn' } }).ok).toBe(false);
    expect(
      validateCall({
        tool: 'save_as',
        args: { format: 'pdf', content: 'last_answer', name: 'Trip costs' },
      }),
    ).toEqual({
      ok: true,
      args: { format: 'pdf', content: 'last_answer', name: 'Trip costs' },
    });
    // Where the content comes from is the model's to say, never guessed.
    expect(validateCall({ tool: 'save_as', args: { format: 'pdf' } }).ok).toBe(false);
    expect(validateCall({ tool: 'save_as', args: { name: 'x' } }).ok).toBe(false);
    expect(validateCall({ tool: 'screen_text', args: { do: 'read_aloud' } }).ok).toBe(true);
  });
});

describe('acting on a found file', () => {
  const item: FoundItem = {
    kind: 'file',
    ref: 'content://docs/tree/a/document/a%2Finvoice.pdf',
    name: 'invoice.pdf',
    library: false,
    at: 1000,
  };

  it('the found item is kept for a while, then forgotten', () => {
    rememberFound(item);
    expect(foundItem(1000 + FOUND_TTL_MS - 1)).toEqual(item);
    expect(foundItem(1000 + FOUND_TTL_MS + 1)).toBeNull();
    expect(foundItem(1001)).toBeNull();
  });

  it('a new name keeps the ending and has no path parts', () => {
    expect(renamedTo('invoice.pdf', 'Acme November')).toBe('Acme November.pdf');
    expect(renamedTo('IMG_1.jpg', 'beach.png')).toBe('beach.png');
    expect(renamedTo('a.txt', '../../etc/passwd')).toBe('etc passwd.txt');
    expect(renamedTo('a.txt', '  ')).toBeNull();
  });

  it('a folder is picked only from the allowed ones, and only when one fits', () => {
    const folders = [
      { uri: 'u1', label: 'Documents/Bills' },
      { uri: 'u2', label: 'Download' },
      { uri: 'u3', label: 'Documents/Tax' },
    ];
    expect(pickFolder(folders, 'bills')?.uri).toBe('u1');
    expect(pickFolder(folders, 'Download')?.uri).toBe('u2');
    expect(pickFolder(folders, 'the Tax folder')?.uri).toBe('u3');
    expect(pickFolder(folders, 'Documents')).toBeNull();
    expect(pickFolder(folders, 'Pictures')).toBeNull();
    expect(pickFolder(folders, '')).toBeNull();
  });

  it('the card says exactly which file and how many', () => {
    expect(fileCard(item, 'delete')).toEqual({
      text: "Delete 1 file from your phone: “invoice.pdf”. This can't be undone here.",
      button: 'Delete',
    });
    expect(fileCard({ ...item, kind: 'photo', name: 'IMG_1.jpg' }, 'move', 'Bills').text).toBe(
      'Move the photo “IMG_1.jpg” to the folder “Bills”.',
    );
  });
});

describe('files made from answers', () => {
  it('the answer becomes headings, paragraphs, items and one table', () => {
    const blocks = docBlocks(ANSWER);
    expect(blocks.map((b) => b.type)).toEqual(['heading', 'paragraph', 'item', 'item', 'table']);
    expect(blocks[1]).toEqual({ type: 'paragraph', text: 'Here is the summary for the week.' });
    expect(blocks[4]).toEqual({
      type: 'table',
      rows: [
        ['Item', 'Cost'],
        ['Flights', '420'],
        ['Hotel', '310.50'],
      ],
    });
  });

  it('a spreadsheet takes the table, with numbers as numbers', () => {
    const [sheet] = docSheets(docBlocks(ANSWER));
    expect(sheet.rows).toEqual([
      ['Item', 'Cost'],
      ['Flights', 420],
      ['Hotel', 310.5],
    ]);
    expect(cellValue('007')).toBe('007');
    // No table: one row per line of the answer.
    expect(docSheets(docBlocks('Milk\n\nEggs'))[0].rows).toEqual([['Milk'], ['Eggs']]);
  });

  it('plain text keeps the words and drops the marks', () => {
    const text = docText(docBlocks(ANSWER));
    expect(text).toContain('Trip costs\n');
    expect(text).toContain('- Flights: paid\n- Hotel: to pay');
    expect(text).toContain('Flights\t420');
    expect(text).not.toMatch(/[#*|]/);
  });

  it('a Word file is a zip with the document part and the text in it', () => {
    const parts = unzipSync(toDocx(docBlocks(`${ANSWER}\nTom & Ann <ok> Привет`)));
    expect(Object.keys(parts).sort()).toEqual([
      '[Content_Types].xml',
      '_rels/.rels',
      'word/document.xml',
    ]);
    const xml = strFromU8(parts['word/document.xml']);
    expect(xml).toContain('Trip costs');
    expect(xml).toContain('<w:tbl>');
    expect(xml).toContain('Tom &amp; Ann &lt;ok&gt; Привет');
  });

  it('a PDF has its header, pages, fonts and a table of where each part starts', () => {
    const pdf = toPdf(docBlocks(ANSWER));
    const raw = Buffer.from(pdf.bytes).toString('latin1');
    expect(raw.startsWith('%PDF-1.4\n')).toBe(true);
    expect(raw.trimEnd().endsWith('%%EOF')).toBe(true);
    expect(pdf.pages).toBe(1);
    expect(pdf.replaced).toBe(0);
    // Every object starts where the cross-reference table says it does.
    const xrefAt = Number(/startxref\n(\d+)/.exec(raw)![1]);
    expect(raw.slice(xrefAt, xrefAt + 4)).toBe('xref');
    const offsets = [...raw.slice(xrefAt).matchAll(/^(\d{10}) 00000 n /gm)].map((m) => +m[1]);
    offsets.forEach((off, i) =>
      expect(raw.slice(off, off + `${i + 1} 0 obj`.length)).toBe(`${i + 1} 0 obj`),
    );
    // The page's text, unpacked, has the heading's letters as hex.
    const m = /\/Length (\d+) \/Filter \/FlateDecode >>\nstream\n/.exec(raw)!;
    const start = m.index + m[0].length;
    const content = strFromU8(unzlibSync(pdf.bytes.slice(start, start + Number(m[1]))));
    const hex = Buffer.from('Trip costs', 'latin1').toString('hex');
    expect(content).toContain(`<${hex}> Tj`);
    expect(content).toContain('/F2 18 Tf');
  });

  it('a long answer runs over pages, and lines stay inside the page', () => {
    const long = Array.from({ length: 120 }, (_, i) => `Line ${i} ${'word '.repeat(30)}`).join(
      '\n\n',
    );
    expect(toPdf(docBlocks(long)).pages).toBeGreaterThan(2);
    const bytes = encode('word '.repeat(60).trim()).bytes;
    for (const line of wrap(bytes, 11, 483)) expect(textWidth(line, 11)).toBeLessThanOrEqual(483);
    // A word longer than the line is cut, not lost.
    const cut = wrap(encode('x'.repeat(300)).bytes, 11, 483);
    expect(cut.length).toBeGreaterThan(1);
    expect(cut.reduce((n, l) => n + l.length, 0)).toBe(300);
  });

  it('letters the built-in fonts lack are counted, not dropped silently', () => {
    expect(winAnsi('é')).toBe(0xe9);
    expect(winAnsi('€')).toBe(0x80);
    expect(winAnsi('я')).toBeNull();
    expect(encode('café “ok” 日本').replaced).toBe(2);
    expect(toPdf(docBlocks('Привет')).replaced).toBe(6);
  });

  it('a file name is safe whatever the model wrote', () => {
    expect(safeFileName('Trip costs', ANSWER, 'pdf')).toBe('Trip costs.pdf');
    expect(safeFileName('../a/b:c*.pdf', ANSWER, 'pdf')).toBe('a b c.pdf');
    expect(safeFileName('', ANSWER, 'docx')).toBe('Trip costs.docx');
    expect(safeFileName('', '\n\n', 'txt')).toBe('Sidekick answer.txt');
    expect(safeFileName('x'.repeat(200), '', 'txt').length).toBeLessThanOrEqual(64);
  });
});

describe('the screen', () => {
  it("the views' text is tidied into lines, and added to a question only up to a limit", () => {
    expect(tidyScreenText(' Inbox \n\nInbox\n  Total:   42 \n')).toBe('Inbox\nTotal: 42');
    expect(withScreenText('How much?', 'Total: 42')).toBe(
      'How much?\n\nText on my screen:\nTotal: 42',
    );
    expect(withScreenText('q', 'x'.repeat(50), 10)).toBe(
      `q\n\nText on my screen:\n${'x'.repeat(10)}…`,
    );
  });

  it('a dragged box is the same whichever way it was dragged, and too small a box is a slip', () => {
    expect(boxOf({ x: 0.8, y: 0.9 }, { x: 0.2, y: 0.1 })).toEqual(
      boxOf({ x: 0.2, y: 0.1 }, { x: 0.8, y: 0.9 }),
    );
    const b = boxOf({ x: 0.2, y: 0.1 }, { x: 1.4, y: 0.5 });
    expect(b.x).toBeCloseTo(0.2);
    expect(b.w).toBeCloseTo(0.8);
    expect(usableBox(b)).toBe(true);
    expect(usableBox(boxOf({ x: 0.5, y: 0.5 }, { x: 0.51, y: 0.9 }))).toBe(false);
    expect(usableBox(null)).toBe(false);
  });
});

describe('a ringing call in hands-free mode', () => {
  const on = {
    android: true,
    setting: true,
    handsFree: true,
    phoneAllowed: true,
  };

  it('is handled only with everything in place', () => {
    expect(callVoiceActive(on)).toBe(true);
    for (const k of Object.keys(on) as (keyof typeof on)[])
      expect(callVoiceActive({ ...on, [k]: false })).toBe(false);
  });

  it('says who is calling: the name, else the number digit by digit, else that someone is', () => {
    expect(callAnnouncement({ name: 'Ana Ruiz', number: '07700 900123' })).toBe(
      'Call from Ana Ruiz. Answer or decline?',
    );
    expect(spokenNumber('07700 900123')).toBe('0 7 7 0 0, 9 0 0 1 2 3');
    expect(callAnnouncement({ name: null, number: null })).toBe(
      'Someone is calling. Answer or decline?',
    );
  });

  it("the model's letter decides; anything else leaves the call alone", () => {
    expect(callChoicePrompt('pick it up')).toContain('"pick it up"');
    expect(parseCallChoice('A')).toBe('answer');
    expect(parseCallChoice(' b.')).toBe('decline');
    expect(parseCallChoice('C')).toBe('none');
    expect(parseCallChoice('Answer')).toBe('none');
    expect(parseCallChoice('')).toBe('none');
  });

  const deps = (heard: string[], choice: 'answer' | 'decline' | 'none', ringing = () => true) => {
    const said: string[] = [];
    const did: string[] = [];
    const d: CallDeps = {
      say: async (t) => void said.push(t),
      listen: async () => heard.shift() ?? '',
      choose: async () => choice,
      answer: () => (did.push('answer'), true),
      decline: () => (did.push('decline'), true),
      stillRinging: ringing,
    };
    return { d, said, did };
  };

  it('answers or declines when the model says so', async () => {
    const a = deps(['yes pick up'], 'answer');
    expect(await handleRinging({ name: 'Ana', number: null }, a.d)).toBe('answer');
    expect(a.did).toEqual(['answer']);
    const b = deps(['not now'], 'decline');
    expect(await handleRinging({ name: null, number: null }, b.d)).toBe('decline');
    expect(b.did).toEqual(['decline']);
  });

  it('asks once more after silence, then leaves the call ringing', async () => {
    const a = deps(['', ''], 'answer');
    expect(await handleRinging({ name: 'Ana', number: null }, a.d)).toBe('none');
    expect(a.said).toEqual(['Call from Ana. Answer or decline?', 'Answer or decline?']);
    expect(a.did).toEqual([]);
  });

  it('does nothing for other words, or once the ringing has stopped', async () => {
    const a = deps(['what time is it', 'hmm'], 'none');
    expect(await handleRinging({ name: null, number: null }, a.d)).toBe('none');
    expect(a.did).toEqual([]);
    let rings = true;
    const b = deps(['answer'], 'answer', () => rings);
    b.d.choose = async () => {
      rings = false;
      return 'answer';
    };
    expect(await handleRinging({ name: null, number: null }, b.d)).toBe('none');
    expect(b.did).toEqual([]);
  });
});
