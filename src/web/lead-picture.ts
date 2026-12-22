/**
 * Pictures in answers (lead-picture-logic.ts): after an answer drawn from a Wikipedia article,
 * that article's own lead picture is fetched, with its author and licence, and kept in the app's
 * cache for the chat to show under the answer. Only with Online lookup on and the "Pictures in
 * answers" setting on (off saves data); nothing runs when the answer used no Wikipedia article.
 * Requests go through lookup.ts (fetchJson, fetchBytes): the one wrapper, Wikimedia's rate limit.
 */
import { Directory, File, Paths } from 'expo-file-system';

import { errorLabel } from '@/engine/log';
import { onlineAllowed } from '@/engine/online-access';
import { getSettings } from '@/engine/settings';
import { fetchBytes, fetchJson } from './lookup';
import type { WebSource } from './lookup-logic';
import {
  fileInfoUrl,
  isPicture,
  type LeadPicture,
  pageImageUrl,
  parseFileInfo,
  parsePageImage,
  pictureArticle,
  pictureFileName,
  PICTURE_MAX_BYTES,
  PICTURES_KEPT,
} from './lead-picture-logic';

export type { LeadPicture };

/** Whether pictures may be fetched now: Online lookup and the setting both on. */
export const picturesWanted = (): boolean =>
  onlineAllowed() && getSettings().answerPictures !== false;

const pictureDir = () => {
  const dir = new Directory(Paths.cache, 'pictures');
  if (!dir.exists) dir.create({ intermediates: true });
  return dir;
};

/** Older pictures go once more than [PICTURES_KEPT] are kept. */
function prune(dir: Directory) {
  const files = dir
    .list()
    .filter((f): f is File => f instanceof File)
    .sort((a, b) => a.name.localeCompare(b.name));
  for (const f of files.slice(0, Math.max(0, files.length - PICTURES_KEPT))) {
    try {
      f.delete();
    } catch {}
  }
}

/**
 * The lead picture of the first Wikipedia article in [web], downloaded, or null (no article, no
 * free picture, no author or licence to credit, Online or the setting off, or any failure).
 */
export async function leadPictureFor(web: readonly WebSource[]): Promise<LeadPicture | null> {
  const article = pictureArticle(web);
  if (!article || !picturesWanted()) return null;
  const t0 = Date.now();
  try {
    const image = parsePageImage(await fetchJson(pageImageUrl(article.lang, article.title)));
    if (!image) return null;
    const info = parseFileInfo(await fetchJson(fileInfoUrl(article.lang, image.file)));
    if (!info) return null;
    const bytes = await fetchBytes(
      image.src,
      PICTURE_MAX_BYTES,
      'image/jpeg, image/png, image/webp, image/gif',
    );
    if (!bytes || !isPicture(bytes)) return null;
    const dir = pictureDir();
    const file = new File(dir, pictureFileName(image.src, Date.now()));
    if (file.exists) file.delete();
    file.create();
    await file.write(bytes);
    prune(dir);
    console.log(`[picture] lead picture ${bytes.length} bytes in ${Date.now() - t0} ms`);
    return {
      path: file.uri.replace(/^file:\/\//, ''),
      title: article.title,
      ...info,
    };
  } catch (e) {
    console.log(`[picture] not shown: ${errorLabel(e)}`);
    return null;
  }
}
