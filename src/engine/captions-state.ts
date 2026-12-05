/**
 * Whether the captions screen is hearing now (captions.ts sets it). On its own, with no
 * imports, so the chat can ask without loading the captions engine.
 */
let on = false;

export const captionsOn = () => on;

export function setCaptionsOn(v: boolean) {
  on = v;
}
