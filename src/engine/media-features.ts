/**
 * The state of each media feature that needs a download, in one shape, so the chat, the app guide
 * and Settings can say the same thing: ready, needs a download (with its size), downloading (with
 * progress), failed (with the reason) or not available on this phone. A resolver per feature;
 * the shape is `FeatureState` (media-features-logic.ts, tested in __tests__/media-features-test.ts).
 *
 * When a request needs a feature that is not ready, the chat offers the download and, once it is
 * there, asks the request again (pendingRequests, pending-request.ts): it is never just dropped.
 */
import { featureState, type FeatureState } from './media-features-logic';
import { isDownloaded } from './downloads';
import { ERASE_FILE, PHOTO_SEG_FILE, PICTURE_FILES, UPSCALE_FILE, type ModelFile } from './models';
import { pictureAvailability, pictureDownload, pictureFilesReady } from './picture';

const mb = (...f: ModelFile[]) => Math.round(f.reduce((n, x) => n + x.bytes, 0) / 1e6);

/** Drawing pictures: the 0.7 GB model, agreed to under Settings → Make pictures. */
export function pictureFeature(): FeatureState {
  const offer = pictureAvailability();
  const d = pictureDownload();
  return featureState(
    {
      id: 'picture',
      label: 'making pictures',
      sizeMb: mb(PICTURE_FILES.model, PICTURE_FILES.decoder),
      settingsHref: '/settings/pictures',
    },
    {
      ready: pictureFilesReady(),
      available: offer.offer,
      unavailableReason: offer.note,
      busy: d.busy,
      fraction: d.fraction,
      error: d.error,
    },
  );
}

const EDIT_FILES = {
  'photo-background': { file: PHOTO_SEG_FILE, label: 'the background tool' },
  'photo-erase': { file: ERASE_FILE, label: 'the erase tool' },
  'photo-upscale': { file: UPSCALE_FILE, label: 'the upscale tool' },
} as const;

/** A photo-edit model: small, fetched by itself the first time an edit needs it. */
export function editModelFeature(id: keyof typeof EDIT_FILES): FeatureState {
  const { file, label } = EDIT_FILES[id];
  return featureState({ id, label, sizeMb: mb(file) }, { ready: isDownloaded(file), busy: false });
}

/**
 * Video understanding needs nothing downloaded for pictures and sound on the phone: it uses the
 * chat model and the speech model, which are part of the app's setup. Always ready.
 */
export const videoFeature = (): FeatureState => ({
  id: 'video',
  label: 'understanding videos',
  state: 'ready',
});

/** Every media feature's state, for the app guide and Settings. */
export function mediaFeatures(): FeatureState[] {
  return [
    pictureFeature(),
    editModelFeature('photo-background'),
    editModelFeature('photo-erase'),
    editModelFeature('photo-upscale'),
    videoFeature(),
  ];
}
