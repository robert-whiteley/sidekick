/**
 * From the in-app browser to the chat: the page the person is looking at, as read in the browser,
 * and the question to ask about it. Kept in memory only, until the chat takes it (the chat is
 * the screen under the browser, so it takes it at once). The chat attaches it as a web page with
 * its text already read, so the answer comes from that text with a link to the page and no
 * second request is made for it (shared-doc.ts, answerAboutPage).
 */
export type PageHandoff = { url: string; title: string; text: string; question: string };

let pending: PageHandoff | null = null;
const listeners = new Set<() => void>();

/** The browser screen hands a page over. */
export function handOffPage(p: PageHandoff): void {
  pending = p;
  for (const l of [...listeners]) l();
}

/** The chat takes what waits (once). */
export function takePageHandoff(): PageHandoff | null {
  const p = pending;
  pending = null;
  return p;
}

/** Calls [onPage] with each page handed over, and with one already waiting. Returns the stop. */
export function watchPageHandoff(onPage: (p: PageHandoff) => void): () => void {
  const check = () => {
    const p = takePageHandoff();
    if (p) onPage(p);
  };
  listeners.add(check);
  check();
  return () => {
    listeners.delete(check);
  };
}
