/**
 * Pictures in answers (web/lead-picture-logic.ts, lead-picture.ts): the lead picture of the
 * Wikipedia article an answer used, with its author and licence; only free pictures with a credit
 * that can be read, only with Online and the setting on, only from Wikimedia's file server.
 */
import {
  fileInfoUrl,
  freeLicence,
  isPicture,
  pageImageUrl,
  parseFileInfo,
  parsePageImage,
  pictureArticle,
  pictureCredit,
  pictureFileName,
  plainText,
} from '@/web/lead-picture-logic';

const mockFiles = new Map<string, Uint8Array>();
jest.mock('expo-file-system', () => {
  class File {
    uri: string;
    name: string;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = parts.map((p) => (typeof p === 'string' ? p : p.uri)).join('/');
      this.name = this.uri.split('/').pop()!;
    }
    get exists() {
      return mockFiles.has(this.uri);
    }
    delete() {
      mockFiles.delete(this.uri);
    }
    create() {
      mockFiles.set(this.uri, new Uint8Array());
    }
    write(b: Uint8Array) {
      mockFiles.set(this.uri, b);
    }
  }
  class Directory {
    uri: string;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = parts.map((p) => (typeof p === 'string' ? p : p.uri)).join('/');
    }
    get exists() {
      return true;
    }
    create() {}
    list() {
      return [...mockFiles.keys()]
        .filter((k) => k.startsWith(`${this.uri}/`))
        .map((k) => new File(k));
    }
  }
  return { File, Directory, Paths: { cache: { uri: 'file:///cache' } } };
});
const mockJson = jest.fn();
const mockBytes = jest.fn();
jest.mock('@/web/lookup', () => ({
  fetchJson: (u: string) => mockJson(u),
  fetchBytes: (u: string) => mockBytes(u),
}));
let mockOnline = true;
jest.mock('@/engine/online-access', () => ({ onlineAllowed: () => mockOnline }));
let mockSetting = true;
jest.mock('@/engine/settings', () => ({
  getSettings: () => ({ answerPictures: mockSetting }),
}));

const wiki = {
  name: 'Wikipedia',
  title: 'Lighthouse of Alexandria',
  url: 'https://fr.wikipedia.org/wiki/Phare_d%27Alexandrie',
  text: 'x',
};
const pageJson = {
  query: {
    pages: [
      {
        title: 'Phare d’Alexandrie',
        pageimage: 'Pharos_drawing.jpg',
        thumbnail: {
          source:
            'https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Pharos.jpg/640px-Pharos.jpg',
        },
      },
    ],
  },
};
const infoJson = (
  meta: Record<string, string>,
  page = 'https://commons.wikimedia.org/wiki/File:Pharos_drawing.jpg',
) => ({
  query: {
    pages: [
      {
        imageinfo: [
          {
            descriptionurl: page,
            extmetadata: Object.fromEntries(
              Object.entries(meta).map(([k, v]) => [k, { value: v }]),
            ),
          },
        ],
      },
    ],
  },
});
const JPEG = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 3]);

describe('the picture’s article and its addresses', () => {
  it('is the first Wikipedia source, in its own language', () => {
    expect(
      pictureArticle([
        { name: 'DuckDuckGo', title: 'x', url: 'https://duckduckgo.com/', text: '' },
        wiki,
      ]),
    ).toEqual({ lang: 'fr', title: "Phare d'Alexandrie" });
    expect(pictureArticle([])).toBeNull();
  });
  it('asks the article’s own Wikipedia for a free page image and the file’s credit', () => {
    const u = new URL(pageImageUrl('fr', 'Phare'));
    expect(u.host).toBe('fr.wikipedia.org');
    expect(u.searchParams.get('pilicense')).toBe('free');
    expect(u.searchParams.get('titles')).toBe('Phare');
    const f = new URL(fileInfoUrl('fr', 'A b.jpg'));
    expect(f.searchParams.get('titles')).toBe('File:A b.jpg');
    expect(f.searchParams.get('iiextmetadatafilter')).toMatch(/Artist/);
  });
});

describe('reading the replies', () => {
  it('takes a page image only from Wikimedia’s file server', () => {
    expect(parsePageImage(pageJson)?.file).toBe('Pharos_drawing.jpg');
    const elsewhere = JSON.parse(JSON.stringify(pageJson));
    elsewhere.query.pages[0].thumbnail.source = 'https://example.com/x.jpg';
    expect(parsePageImage(elsewhere)).toBeNull();
    expect(parsePageImage({ query: { pages: [{ title: 'No picture' }] } })).toBeNull();
    expect(parsePageImage(null)).toBeNull();
  });
  it('reads the author and licence as text, and refuses what cannot be credited or is not free', () => {
    expect(
      parseFileInfo(
        infoJson({ Artist: '<a href="//x">Ana &amp; Bo</a>', LicenseShortName: 'CC BY-SA 4.0' }),
      ),
    ).toEqual({
      author: 'Ana & Bo',
      licence: 'CC BY-SA 4.0',
      page: 'https://commons.wikimedia.org/wiki/File:Pharos_drawing.jpg',
    });
    expect(parseFileInfo(infoJson({ LicenseShortName: 'CC BY 2.0' }))).toBeNull();
    expect(parseFileInfo(infoJson({ Artist: 'Ana', LicenseShortName: 'Fair use' }))).toBeNull();
    expect(
      parseFileInfo(infoJson({ Artist: 'Ana', LicenseShortName: 'CC BY 2.0', NonFree: 'true' })),
    ).toBeNull();
    expect(
      parseFileInfo(infoJson({ Artist: 'Ana', LicenseShortName: 'CC0' }, 'https://example.com/f')),
    ).toBeNull();
    expect(freeLicence('Public domain')).toBe(true);
    expect(freeLicence('All rights reserved')).toBe(false);
    expect(plainText(' a <b>b</b>\n c ')).toBe('a b c');
  });
  it('credits the author, the licence and Wikimedia Commons', () => {
    expect(pictureCredit({ author: 'Ana', licence: 'CC0' })).toBe('Ana · CC0 · Wikimedia Commons');
  });
  it('knows a picture by its first bytes and names its cache file', () => {
    expect(isPicture(JPEG)).toBe(true);
    expect(isPicture(new Uint8Array(20))).toBe(false);
    expect(pictureFileName('https://upload.wikimedia.org/a/b.PNG', 5)).toBe('lead-5.png');
    expect(pictureFileName('https://upload.wikimedia.org/a/b.svg.png?x=1', 5)).toBe('lead-5.png');
    expect(pictureFileName('https://upload.wikimedia.org/a/b', 5)).toBe('lead-5.jpg');
  });
});

describe('fetching the picture after an answer', () => {
  // Loaded after the mocks above.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { leadPictureFor } = require('@/web/lead-picture') as typeof import('@/web/lead-picture');
  beforeEach(() => {
    mockFiles.clear();
    mockJson.mockReset();
    mockBytes.mockReset();
    mockOnline = true;
    mockSetting = true;
  });
  const ready = () => {
    mockJson.mockImplementation(async (u: string) =>
      u.includes('pageimages')
        ? pageJson
        : infoJson({ Artist: 'Ana', LicenseShortName: 'CC BY 2.0' }),
    );
    mockBytes.mockResolvedValue(JPEG);
  };
  it('downloads it from the file server and keeps it in the cache with its credit', async () => {
    ready();
    const p = await leadPictureFor([wiki]);
    expect(p).toMatchObject({ title: "Phare d'Alexandrie", author: 'Ana', licence: 'CC BY 2.0' });
    expect(p!.path).toMatch(/^\/cache\/pictures\/lead-\d+\.jpg$/);
    expect(mockBytes.mock.calls[0][0]).toMatch(/^https:\/\/upload\.wikimedia\.org\//);
  });
  it('asks nothing with Online or the setting off, or with no Wikipedia source', async () => {
    ready();
    mockOnline = false;
    expect(await leadPictureFor([wiki])).toBeNull();
    mockOnline = true;
    mockSetting = false;
    expect(await leadPictureFor([wiki])).toBeNull();
    mockSetting = true;
    expect(await leadPictureFor([{ ...wiki, url: 'https://example.com/' }])).toBeNull();
    expect(mockJson).not.toHaveBeenCalled();
    expect(mockBytes).not.toHaveBeenCalled();
  });
  it('shows nothing when the credit is missing or the download is not a picture', async () => {
    mockJson.mockImplementation(async (u: string) =>
      u.includes('pageimages') ? pageJson : infoJson({ LicenseShortName: 'CC BY 2.0' }),
    );
    expect(await leadPictureFor([wiki])).toBeNull();
    expect(mockBytes).not.toHaveBeenCalled();
    ready();
    mockBytes.mockResolvedValue(new Uint8Array(30));
    expect(await leadPictureFor([wiki])).toBeNull();
    mockBytes.mockResolvedValue(null);
    expect(await leadPictureFor([wiki])).toBeNull();
    expect(mockFiles.size).toBe(0);
  });
});
