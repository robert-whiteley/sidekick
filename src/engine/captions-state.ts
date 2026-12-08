/**
 * Whether the captions screen is hearing now (captions.ts sets it). On its own, with no
 * imports, so the chat can ask without loading the captions engine.
 */
import type { CaptionSource } from './subtitles-logic';

let on = false;

export const captionsOn = () => on;

export function setCaptionsOn(v: boolean) {
  on = v;
}

/**
 * What the captions screen shows next time it starts: the room through the microphone (the
 * default), or what the phone is playing, in a language (subtitles.ts). Set by whoever opens
 * the screen; the screen puts it back to the microphone when it closes.
 */
let source: CaptionSource = { kind: 'mic' };

export const captionSource = () => source;

export function setCaptionSource(s: CaptionSource) {
  source = s;
}

/**
 * What the captions screen heard, for the sorter (assistant.ts): registered by captions.ts when
 * it loads, so the chat never loads the captions engine to ask. None registered: nothing heard.
 */
let heard: () => { text: string; lastAt: number } = () => ({ text: '', lastAt: 0 });

export const captionsHeard = () => heard();

export function setCaptionsHeard(f: () => { text: string; lastAt: number }) {
  heard = f;
}
