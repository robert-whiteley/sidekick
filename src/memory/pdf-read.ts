import { cleanPageText, pageNeedsOcr, pdfPagesToRead, pdfText } from './sources-logic';

/** The phone side of reading one PDF, one page per call (native module in the app, fakes in tests). */
export type PdfPages = {
  /** Page count and the page's embedded text (null when the phone can't read PDF text). */
  pageText(index: number): Promise<{ pages: number; text: string | null }>;
  /** OCR lines of the rendered page; null when OCR isn't available. */
  pageOcr: ((index: number) => Promise<string[]>) | null;
};

export type PdfRead = {
  text: string;
  /** Pages run through OCR. */
  ocrPages: number;
  /** False when a scanned page was left unread because OCR is missing. */
  complete: boolean;
  /** The PDF's real page count (from the PDF reader), and how many of them were read. */
  pages: number;
  pagesRead: number;
};

/**
 * A PDF's text, a page at a time: the embedded text where a page has some, else OCR of the
 * rendered page. First [PDF_LIMITS.maxPages] pages only; with [maxChars], pages stop being read
 * once that much text is in (an attached PDF is answered from what fits one reading: a 60-page
 * report read whole took 157 s to answer, phone vc17). The real page count is returned either way.
 */
export async function readPdfPages(
  pdf: PdfPages,
  opts: { maxChars?: number } = {},
): Promise<PdfRead> {
  const first = await pdf.pageText(0);
  const count = pdfPagesToRead(first.pages);
  const pages: string[] = [];
  let ocrPages = 0;
  let complete = true;
  let chars = 0;
  for (let i = 0; i < count; i++) {
    if (opts.maxChars != null && chars >= opts.maxChars) break;
    const embedded = i === 0 ? first.text : (await pdf.pageText(i)).text;
    let page: string;
    if (!pageNeedsOcr(embedded)) page = embedded ?? '';
    else if (!pdf.pageOcr) {
      complete = false;
      page = embedded ?? '';
    } else {
      ocrPages++;
      const ocr = cleanPageText((await pdf.pageOcr(i)).join('\n'));
      // Keep whichever has more: a page with a few embedded words over a photo of text.
      page = ocr.length >= (embedded?.trim().length ?? 0) ? ocr : (embedded ?? '');
    }
    pages.push(page);
    chars += cleanPageText(page).length + 2;
  }
  let text = pdfText(pages);
  if (opts.maxChars != null && text.length > opts.maxChars) text = text.slice(0, opts.maxChars);
  return {
    text,
    ocrPages,
    complete,
    pages: Math.max(0, first.pages),
    pagesRead: pages.length,
  };
}
