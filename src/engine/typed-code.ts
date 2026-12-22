/**
 * A product code typed in a request (Open Food Facts by barcode, reference-logic.ts): looked up,
 * not scanned or answered from memory. Pure; tested in __tests__/phone-1220-sources-test.ts.
 */
import type { Decision } from './decide-logic';
import { productCodeIn } from '@/web/reference-logic';

/**
 * The tools that read a picture or the camera: a product code typed in the request needs none of
 * them (the code itself is looked up).
 */
const PICTURE_TOOLS = new Set(['scan', 'look_now', 'look', 'last_photo', 'lens_search', 'camera']);

/**
 * A valid product code typed in the request, with no photo sent: a product lookup (Open Food Facts
 * by barcode, reference-logic.ts), whatever the sorter made of it, unless it chose an action that
 * takes the number itself or said the request can't be done. The sorter read a typed code as a
 * scan, a look at the camera or a plain answer, and the answer then asked for a picture of the
 * barcode (Pixel 5, 15 and 20 Dec). The code is checked by its check digit, never by words.
 */
export function typedProductCode(sorted: Decision, question: string, photo = false): Decision {
  const d = numberUnwarned(sorted, question);
  if (photo || !productCodeIn(question)) return d;
  if (d.kind === 'lookup') return d.news ? d : { ...d, product: true };
  if (d.kind === 'answer')
    return d.cannot || d.memory || d.care ? d : { kind: 'lookup', product: true };
  if (d.kind === 'do' && (PICTURE_TOOLS.has(d.tool) || codeAlone(question)))
    return { kind: 'lookup', product: true };
  return d;
}

/**
 * [d] without a care note when the request is a number alone (no letter in any script): it tells
 * of no message, call, danger or problem, but the second look read one into a barcode and the
 * answer said it was very likely a scam (Pixel 5, 22 Dec). A person at risk (support) and a
 * refusal (unsafe) stand: a bare number can be the reply to a question about that.
 */
export function numberUnwarned(d: Decision, question: string): Decision {
  if (!('care' in d) || !d.care || d.care === 'support' || d.care === 'unsafe') return d;
  if (!/\p{N}/u.test(question) || /\p{L}/u.test(question)) return d;
  const { care: _care, ...rest } = d;
  return rest as Decision;
}

/**
 * The request is the product code and nothing else (no letter in any script beside it): it asks
 * for no action, so no tool can be meant. A bare code went to the contacts tool as a name and
 * an Allow card came up (Pixel 5, 21 Dec).
 */
export function codeAlone(question: string): boolean {
  const code = productCodeIn(question);
  return !!code && !/\p{L}/u.test(question.replace(code, ''));
}

/**
 * A product lookup for a code typed in the request: the code is the subject, so nothing from the
 * owner's memory goes with it (notes, saved facts). A saved fact that held a phone number came
 * with the lookup's sources, and the answer said the code was the electrician's number (Pixel 5,
 * 21 Dec). The check digit decides, never the words.
 */
export function codeLookup(d: Decision, question: string, photo = false): boolean {
  return !photo && d.kind === 'lookup' && !!d.product && !!productCodeIn(question);
}
