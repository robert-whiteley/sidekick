/**
 * A PDF of page pictures (pdf-write.ts imagesPdf): each JPEG a page, the words read on it lying
 * over it unseen so the PDF can be searched.
 */
import { writeFileSync } from 'fs';

import { imagesPdf, jpegInfo } from '@/files/pdf-write';

// Made with Pillow: 40×56 in colour, 64×32 in grey.
const RGB =
  '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABQODxIPDRQSEBIXFRQYHjIhHhwcHj0sLiQySUBMS0dARkVQWnNiUFVtVkVGZIhlbXd7gYKBTmCNl4x9lnN+gXz/2wBDARUXFx4aHjshITt8U0ZTfHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHz/wAARCAA4ACgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDqLq5njuobe2hjleRHcmSUoAFKjsp/vfpTfN1P/n0tP/Apv/jdMu0aTVbZEleJjbTYdACR88XqCP0p/wBiuP8AoKXf/fMX/wARQAebqf8Az6Wn/gU3/wAbo83U/wDn0tP/AAKb/wCN0fYrj/oKXf8A3zF/8RR9iuP+gpd/98xf/EUAOtbmeS6mt7mGOJ40RwY5S4IYsO6j+7+tFR26ldWuFLFyLWEFmxk/NLyccUUAOl/5DVr/ANe03/oUVXapS/8AIatf+vab/wBCiq7QAUUUUAUov+Q1df8AXtD/AOhS0URf8hq6/wCvaH/0KWigAl/5DVr/ANe03/oUVXapS/8AIatf+vab/wBCiq7QAUUUUAUov+Q1df8AXtD/AOhS0URf8hq6/wCvaH/0KWigB11bTyXUNxbTRxPGjoRJEXBDFT2Yf3f1pvlan/z92n/gK3/xyiigA8rU/wDn7tP/AAFb/wCOUeVqf/P3af8AgK3/AMcoooAda208d1NcXM0cryIiARxFAApY92P979KKKKAP/9k=';
const GREY =
  '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABQODxIPDRQSEBIXFRQYHjIhHhwcHj0sLiQySUBMS0dARkVQWnNiUFVtVkVGZIhlbXd7gYKBTmCNl4x9lnN+gXz/wAALCAAgAEABAREA/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/9oACAEBAAA/AOourmeO6ht7aGOV5EdyZJSgAUqOyn+9+lN83U/+fS0/8Cm/+N0ebqf/AD6Wn/gU3/xujzdT/wCfS0/8Cm/+N0ebqf8Az6Wn/gU3/wAbo83U/wDn0tP/AAKb/wCN0ebqf/Ppaf8AgU3/AMbp1rczyXU1vcwxxPGiODHKXBDFh3Uf3f1qK7RpNVtkSV4mNtNh0AJHzxeoI/Sn/Yrj/oKXf/fMX/xFH2K4/wCgpd/98xf/ABFH2K4/6Cl3/wB8xf8AxFH2K4/6Cl3/AN8xf/EUfYrj/oKXf/fMX/xFH2K4/wCgpd/98xf/ABFNt1K6tcKWLkWsILNjJ+aXk44p0v8AyGrX/r2m/wDQoqu0UUUUVSi/5DV1/wBe0P8A6FLTrq2nkuobi2mjieNHQiSIuCGKnsw/u/rTfK1P/n7tP/AVv/jlHlan/wA/dp/4Ct/8co8rU/8An7tP/AVv/jlHlan/AM/dp/4Ct/8AHKPK1P8A5+7T/wABW/8AjlHlan/z92n/AICt/wDHKda208d1NcXM0cryIiARxFAApY92P979K//Z';
const bytes = (b64: string) => new Uint8Array(Buffer.from(b64, 'base64'));
const latin1 = (b: Uint8Array) => Buffer.from(b).toString('latin1');

describe('what a JPEG says of itself', () => {
  it('size and colour parts; anything else is not a JPEG', () => {
    expect(jpegInfo(bytes(RGB))).toEqual({ width: 40, height: 56, parts: 3 });
    expect(jpegInfo(bytes(GREY))).toEqual({ width: 64, height: 32, parts: 1 });
    expect(jpegInfo(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBeNull();
    expect(jpegInfo(bytes(RGB).slice(0, 30))).toBeNull();
  });
});

describe('a PDF of pages', () => {
  it('a page for each picture, in its shape, the JPEG put in as it is', () => {
    const made = imagesPdf([
      { jpeg: bytes(RGB), lines: ['Invoice 2231', 'Total due: 48,20 €'] },
      { jpeg: bytes(GREY) },
      { jpeg: new Uint8Array([1, 2, 3]) },
    ]);
    expect(made).toMatchObject({ pages: 2, unwritten: 0, skipped: 1 });
    const text = latin1(made.bytes);
    expect(text.startsWith('%PDF-1.4')).toBe(true);
    expect(text).toContain('/Count 2');
    expect(text).toContain('/MediaBox [0 0 595 833]');
    expect(text).toContain('/MediaBox [0 0 595 298]');
    expect(text).toContain('/Width 40 /Height 56 /ColorSpace /DeviceRGB');
    expect(text).toContain('/Width 64 /Height 32 /ColorSpace /DeviceGray');
    expect(text).toContain(latin1(bytes(RGB)));
    if (process.env.SCAN_OUT) writeFileSync(process.env.SCAN_OUT, made.bytes);
  });

  it('words in a script the built-in font lacks are counted and left out of the search text', () => {
    const made = imagesPdf([{ jpeg: bytes(RGB), lines: ['請求書', 'No. 7'] }]);
    expect(made.unwritten).toBe(3);
    expect(made.pages).toBe(1);
  });

  it('no pictures: a PDF with no pages is not written as if it had some', () => {
    expect(imagesPdf([]).pages).toBe(0);
  });
});
