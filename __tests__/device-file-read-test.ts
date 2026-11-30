/**
 * Reading a file on the phone (src/files/device.ts): read in pieces through a file handle, and
 * read again whole when that throws (a 20,000-row workbook failed on a phone with no reason in
 * the log, 30 Nov). expo-file-system is a stand-in over bytes in memory.
 */
import { strToU8, zipSync } from 'fflate';

import { readDeviceFile } from '@/files/device';

const mockFiles = new Map<string, Uint8Array>();
let mockHandleFails = false;

jest.mock('expo-file-system', () => ({
  FileMode: { ReadOnly: 'r' },
  File: class {
    uri: string;
    constructor(mockUri: string) {
      this.uri = mockUri;
    }
    get size() {
      return mockFiles.get(this.uri)?.length ?? 0;
    }
    async bytes() {
      return mockFiles.get(this.uri)!;
    }
    open() {
      const b = mockFiles.get(this.uri)!;
      return {
        size: b.length,
        offset: 0,
        readBytes(n: number) {
          if (mockHandleFails) throw new Error('handle read failed');
          return b.subarray(this.offset, this.offset + n);
        },
        close() {},
      };
    }
  },
}));
jest.mock('@/engine/region', () => ({ currentRegion: () => ({ country: 'GB' }) }));

const xlsx = zipSync({
  '[Content_Types].xml': strToU8('<Types/>'),
  'xl/workbook.xml': strToU8(
    '<workbook xmlns:r="r"><sheets><sheet name="Sales" sheetId="1" r:id="rId1"/></sheets></workbook>',
  ),
  'xl/_rels/workbook.xml.rels': strToU8(
    '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>',
  ),
  'xl/worksheets/sheet1.xml': strToU8(
    '<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Team</t></is></c>' +
      '<c r="B1" t="inlineStr"><is><t>Amount</t></is></c></row>' +
      '<row r="2"><c r="A2" t="inlineStr"><is><t>Red</t></is></c><c r="B2"><v>12</v></c></row>' +
      '</sheetData></worksheet>',
  ),
});

beforeEach(() => {
  mockFiles.clear();
  mockFiles.set('file:///cache/1.xlsx', xlsx);
  mockHandleFails = false;
});

test('read in pieces', async () => {
  const r = await readDeviceFile('/cache/1.xlsx', 'sales.xlsx');
  expect(r).toMatchObject({ kind: 'sheet', type: 'xlsx' });
});

test('read again whole when reading in pieces throws, and the failure is logged', async () => {
  mockHandleFails = true;
  const log = jest.spyOn(console, 'log').mockImplementation(() => {});
  const r = await readDeviceFile('/cache/1.xlsx', 'sales.xlsx');
  expect(r).toMatchObject({ kind: 'sheet', type: 'xlsx' });
  expect(log).toHaveBeenCalledWith(expect.stringContaining('[files] read whole: sheet'));
  log.mockRestore();
});

test('a broken workbook still says so, by name', async () => {
  mockFiles.set('file:///cache/1.xlsx', xlsx.slice(0, 200));
  const log = jest.spyOn(console, 'log').mockImplementation(() => {});
  const r = await readDeviceFile('/cache/1.xlsx', 'sales.xlsx');
  log.mockRestore();
  expect(r.kind).toBe('none');
  if (r.kind === 'none') expect(r.text).toContain('"sales.xlsx"');
});
