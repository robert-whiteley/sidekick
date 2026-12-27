import * as Speech from 'expo-speech';
import { Platform } from 'react-native';

import SidekickNative, { type VoiceInfo } from '../../modules/sidekick-native';
import { getSettings, type VoiceChoice } from './settings';

import { forSpeech, takeFirstPart, takeSentences } from './sentences';

/**
 * Speaks a streamed answer sentence by sentence, so the voice starts after the first sentence.
 * On Android the native voice speaks (Pocket TTS, else the system voice) and the microphone
 * keeps listening so the user can talk over it; elsewhere expo-speech with the mic paused.
 */
/** The voice decided for this phone and what speaks now (Android; null elsewhere). */
export function voiceInfo(): VoiceInfo | null {
  return Platform.OS === 'android' ? SidekickNative.voiceInfo() : null;
}

let appliedChoice: VoiceChoice | null = null;
let appliedRate: number | null = null;

/** Speech speed ("speak slower / faster", Settings): handed to the native voice when it changed. */
function applyRate() {
  const r = getSettings().speechRate ?? 1;
  if (r === appliedRate) return;
  try {
    SidekickNative.voiceSetRate?.(r);
    appliedRate = r;
  } catch {
    // Older native module: normal speed.
  }
}

/** Hands Settings' voice choice ("auto" = recommended) to the native voice when it changed. */
export function applyVoiceChoice() {
  if (Platform.OS !== 'android') return;
  applyRate();
  const c = getSettings().voiceChoice ?? 'auto';
  if (c === appliedChoice) return;
  SidekickNative.voiceSetChoice(c);
  appliedChoice = c;
}

export class StreamingSpeaker {
  /** Waiting for the answer before it to be read out: what it would have said so far, in order. */
  private waiting: string[] | null = null;
  private ended = false;
  private releasing = false;
  /** Stopped or dropped before its end: the voice will not say it has finished this one. */
  silenced = false;
  private buffer = '';
  private spokenUpTo = 0;
  /** What has been spoken (or queued) so far; a reply that doesn't continue it starts over. */
  private spoken = '';
  private readonly native = Platform.OS === 'android';
  private answerId: number;
  /** When the first words went to the voice (ms), for the timing log; null before. */
  firstSaidAt: number | null = null;
  /**
   * [after]: the answer still being read out, which this one waits for (Android, where the voice
   * says when it has finished): it is written meanwhile and said once [release] is called. Stop
   * on this one stops both.
   */
  constructor(
    private enabled: boolean,
    private after: StreamingSpeaker | null = null,
  ) {
    if (enabled && this.native) applyVoiceChoice();
    if (!enabled || !this.native) this.after = null;
    if (this.after) this.waiting = [];
    this.answerId = enabled && this.native && !this.after ? SidekickNative.voiceBegin() : 0;
  }

  /** Whether it still waits for the answer before it. */
  get held(): boolean {
    return this.enabled && this.waiting !== null;
  }

  /** The answer before it was read out: this one is said now, what is written next as it comes. */
  release() {
    const said = this.waiting;
    this.waiting = null;
    this.after = null;
    if (!this.enabled || !said) return;
    this.answerId = SidekickNative.voiceBegin();
    this.releasing = true;
    for (const s of said) this.say(s);
    this.releasing = false;
    if (this.ended) SidekickNative.voiceEnd(this.answerId);
  }

  /** Said now, in place of the rest of the answer before it. */
  interrupt() {
    this.after?.stop();
    this.release();
  }

  /** Not to be said after all (the voice was stopped by talking over the answer before it). */
  drop() {
    this.enabled = false;
    this.silenced = true;
    this.waiting = null;
    this.after = null;
  }

  /** Call with the full answer so far each time it grows. */
  update(full: string) {
    if (!this.enabled) return;
    this.restartIfReplaced(full);
    this.buffer = full.slice(this.spokenUpTo);
    // A long first sentence: its first clause goes now, so the voice starts sooner.
    const first = this.spokenUpTo ? null : takeFirstPart(this.buffer);
    if (first) {
      this.say(first.part);
      this.spokenUpTo = full.length - first.rest.length;
      this.spoken = full.slice(0, this.spokenUpTo);
      this.buffer = first.rest;
    }
    const { done, rest } = takeSentences(this.buffer);
    for (const s of done) this.say(s);
    this.spokenUpTo = full.length - rest.length;
    this.spoken = full.slice(0, this.spokenUpTo);
  }

  /** A new reply (e.g. the answer after an online lookup) is spoken from its start. */
  private restartIfReplaced(full: string) {
    if (this.spokenUpTo && !full.startsWith(this.spoken)) {
      this.spokenUpTo = 0;
      this.spoken = '';
    }
  }

  /** Call once the answer is complete to speak the last sentence. */
  finish(full: string) {
    if (!this.enabled) return;
    this.restartIfReplaced(full);
    const tail = full.slice(this.spokenUpTo).trim();
    if (tail) this.say(tail);
    this.spokenUpTo = full.length;
    this.end();
  }

  /** Nothing more comes (also after a failure): the voice says when it has finished. */
  end() {
    if (!this.enabled || this.ended) return;
    this.ended = true;
    if (this.native && !this.waiting) SidekickNative.voiceEnd(this.answerId);
  }

  stop() {
    const was = this.enabled;
    this.waiting = null;
    this.after = null;
    this.enabled = false;
    this.silenced = true;
    this.pending = 0;
    if (this.native) {
      if (was) SidekickNative.voiceStop();
      return;
    }
    void Speech.stop();
    SidekickNative.setMicPaused(false);
  }

  private pending = 0;

  private say(text: string) {
    if (!this.releasing) this.ended = false;
    const t = forSpeech(text);
    if (!t) return;
    if (this.waiting) {
      this.waiting.push(t);
      return;
    }
    this.firstSaidAt ??= Date.now();
    if (this.native) {
      SidekickNative.voiceSay(t, this.answerId);
      return;
    }
    // Without the native voice the microphone ignores audio while Sidekick talks.
    this.pending++;
    SidekickNative.setMicPaused(true);
    const done = () => {
      this.pending = Math.max(0, this.pending - 1);
      if (this.pending === 0) SidekickNative.setMicPaused(false);
    };
    Speech.speak(t, {
      rate: getSettings().speechRate ?? 1,
      onDone: done,
      onStopped: done,
      onError: done,
    });
  }
}
