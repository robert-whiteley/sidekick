/**
 * The state of each media feature that needs a download, in one shape (pure): ready, needs a
 * download (with its size), downloading (with progress), failed (with the reason) or not
 * available on this phone. The resolvers per feature are media-features.ts. Tested in
 * __tests__/media-features-test.ts.
 */

export type FeatureState = {
  /** A stable name: 'picture', 'photo-background', 'photo-erase', 'photo-upscale', 'video'. */
  id: string;
  /** What it is called to the user. */
  label: string;
  state: 'ready' | 'needs-download' | 'downloading' | 'failed' | 'unavailable';
  /** Download size, when it needs one. */
  sizeMb?: number;
  /** 0 to 1 while downloading. */
  fraction?: number;
  /** Why it failed or is unavailable, in words the user can read. */
  reason?: string;
  /** Where the user agrees to and starts the download, when it is not automatic. */
  settingsHref?: string;
};

/** The state from plain facts (pure). */
export function featureState(
  base: Pick<FeatureState, 'id' | 'label' | 'sizeMb' | 'settingsHref'>,
  facts: {
    ready: boolean;
    available?: boolean;
    unavailableReason?: string;
    busy?: boolean;
    fraction?: number;
    error?: string;
  },
): FeatureState {
  if (facts.available === false)
    return { ...base, state: 'unavailable', reason: facts.unavailableReason };
  if (facts.ready) return { id: base.id, label: base.label, state: 'ready' };
  if (facts.busy) return { ...base, state: 'downloading', fraction: facts.fraction ?? 0 };
  if (facts.error) return { ...base, state: 'failed', reason: facts.error };
  return { ...base, state: 'needs-download' };
}
