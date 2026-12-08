import { Album, Asset, getPermissionsAsync, requestPermissionsAsync } from 'expo-media-library';

import { errorLabel } from '@/engine/log';
import { whileAsking } from '@/engine/permission-guard';
import { onIphone } from '@/engine/platform-text';
import { getSettings } from '@/engine/settings';

const uri = (p: string) => (p.includes('://') ? p : `file://${p}`);

/**
 * Copies a photo or video into the phone's gallery: Android into the album (a folder under
 * Pictures or Movies, "Sidekick" or "Sidekick/Cars"), or the main gallery if the phone refuses
 * the folder; the iPhone into Photos. 'denied': the user didn't allow adding to their photos.
 * Used by Save on a found moment (MomentPlayer) and by "Also save photos I take to the phone's
 * gallery".
 */
export async function saveToGallery(
  file: string,
  kind: 'photo' | 'video',
  album = 'Sidekick',
): Promise<'saved' | 'denied'> {
  const have = await getPermissionsAsync(true, [kind]);
  const p = have.granted ? have : await whileAsking(() => requestPermissionsAsync(true, [kind]));
  if (!p.granted) return 'denied';
  if (onIphone()) {
    await Asset.create(uri(file));
    return 'saved';
  }
  try {
    await Album.create(album, [uri(file)], false);
  } catch {
    // The phone's media store refused the folder: save to the main gallery instead.
    await Asset.create(uri(file));
  }
  return 'saved';
}

/**
 * A photo was just taken with Sidekick's camera: with "Also save photos I take to the phone's
 * gallery" on (and not Off the record) a copy goes to the gallery. Returns a line to show when it
 * could not be saved; null otherwise (saved, or the setting is off).
 */
export async function alsoSaveTakenPhoto(file: string, offRecord: boolean): Promise<string | null> {
  if (offRecord || !getSettings().savePhotosToGallery) return null;
  try {
    return (await saveToGallery(file, 'photo')) === 'denied'
      ? 'The photo was not saved to the gallery: Sidekick is not allowed to add photos.'
      : null;
  } catch (e) {
    console.log(`[photo] gallery save failed: ${errorLabel(e)}`);
    return "Couldn't save the photo to the gallery.";
  }
}
