/**
 * Live subtitles for what the phone is playing (a video, a podcast), translated into the
 * owner's language: the captions screen with another source. Android 10+ only.
 *
 * Android's playback capture hands over the sound of other apps after the user says yes on
 * Android's own prompt, each time (PlaybackCapture.kt). The interpreter's speech-to-text turns
 * each line into text in its language, and the interpreter's translation turn (turnPrompt, the
 * wording its bench measured) puts it into the owner's. Sound in the owner's language needs no
 * model pass at all.
 *
 * The model is asked only while the screen is in front, one line at a time: lines that wait
 * too long are let go (LineQueue), and while the phone is hot lines are shown untranslated
 * (background-budget.ts thermalLevel). Nothing is saved unless the user taps Keep.
 *
 * What it can't do, said on the screen and in the reply: calls (Android gives call sound to no
 * app), apps that block capture, and anything on an iPhone.
 */
import { router } from 'expo-router';
import { Platform } from 'react-native';

import SidekickNative from '../../modules/sidekick-native';
import { thermalLevel } from './background-budget';
import { captions } from './captions';
import { captionSource, setCaptionsOn, setCaptionSource } from './captions-state';
import { isDownloaded } from './downloads';
import { sttFilesFor } from './interpreter';
import { heardNotTheirs } from './interpreter-heard';
import {
  CONTEXT_TURNS,
  interpretLanguage,
  type InterpretLanguage,
  type InterpretTurn,
  interpretSystem,
  namesLanguage,
  parseTurnReply,
  partialTranslation,
  sttEngine,
  theirLanguage,
  TURN_MAX_TOKENS,
  turnPrompt,
} from './interpreter-logic';
import { askLlm, ensureLlm } from './llm';
import { errorLabel } from './log';
import { ensureMicrophone } from './permission-guard';
import { pendingQuestions } from './pending-question';
import {
  LineQueue,
  NO_PLAYBACK_DISABLED,
  NO_PLAYBACK_IOS,
  NO_PLAYBACK_OLD_ANDROID,
  PHONE_AUDIO_SUBTITLES,
  startProblem,
  subtitlesTitle,
} from './subtitles-logic';

const mine = interpretLanguage('en')!;

type Line = { at: number; text: string };

let subs: { remove: () => void }[] = [];
let on = false;
let run = 0;
let startedAt = 0;
let shownLines = 0;
let hotNoted = false;
const queue = new LineQueue<Line>();
let recent: InterpretTurn[] = [];
let translating = false;
const stateListeners = new Set<() => void>();
/** When "Which language is it in?" was asked (its reply is taken as the spoken language). */
let askedAt = 0;
const ASKED_WINDOW_MS = 2 * 60_000;

/** Whether the capture runs now, for the screen (it can end from Android's side). */
export const subtitlesOn = () => on;
export function onSubtitlesChange(l: () => void): () => void {
  stateListeners.add(l);
  return () => stateListeners.delete(l);
}

/** Whether this phone can subtitle what it plays at all. */
export const canSubtitlePlaying = () =>
  PHONE_AUDIO_SUBTITLES &&
  Platform.OS === 'android' &&
  (SidekickNative.playbackCaptureSupported?.() ?? false);

/**
 * The translate tool with `playing` (tools.ts): the model named the language of what is
 * playing (and maybe the owner's). Opens the screen, where Android asks; returns what is said.
 */
export function openSubtitles(languageName: string): string {
  if (Platform.OS === 'ios') return NO_PLAYBACK_IOS;
  if (!PHONE_AUDIO_SUBTITLES) return NO_PLAYBACK_DISABLED;
  if (!canSubtitlePlaying()) return NO_PLAYBACK_OLD_ANDROID;
  const l = theirLanguage(languageName, mine.code);
  if (!l && languageName.trim()) return `I can't subtitle ${languageName} offline yet.`;
  // Only the owner's language named ("subtitle this in English"): what it is spoken in is not
  // known yet, and speech-to-text must be told. Asked once; the reply comes back to this tool,
  // and may well be the owner's language (plain captions of what plays).
  const answered = Date.now() - askedAt < ASKED_WINDOW_MS;
  askedAt = 0;
  if (!l || (l.code === mine.code && !answered)) {
    askedAt = Date.now();
    pendingQuestions.ask({
      tool: 'translate',
      args: { playing: true },
      arg: 'to',
      answers: (reply) => namesLanguage(reply, ''),
    });
    return 'Which language is it in?';
  }
  setCaptionSource({ kind: 'playing', language: l });
  router.push('/captions');
  return (
    `${subtitlesTitle(l, mine)}, for what the phone plays. Android asks before it starts, each ` +
    'time. Calls and apps that block capture stay silent.'
  );
}

/**
 * Starts the capture for the screen's source. Null when it started; otherwise why not, in plain
 * words. Shows Android's prompt, so only ever from the user's own tap or request.
 */
export async function startSubtitles(): Promise<string | null> {
  const src = captionSource();
  if (src.kind !== 'playing') return 'Nothing to subtitle.';
  if (on) return null;
  if (!PHONE_AUDIO_SUBTITLES) return NO_PLAYBACK_DISABLED;
  if (!canSubtitlePlaying())
    return Platform.OS === 'ios' ? NO_PLAYBACK_IOS : NO_PLAYBACK_OLD_ANDROID;
  const language = src.language;
  const translate = language.code !== mine.code;
  if (translate && sttFilesFor(language).some((f) => !isDownloaded(f)))
    return `The ${language.name} speech model isn’t on this phone yet. Open the interpreter for ${language.name} once to download it, then come back.`;
  if ((await ensureMicrophone()) !== 'granted') return startProblem('no_mic_permission');
  const { kind, dir } = translate ? sttEngine(language) : { kind: 'main', dir: '' };
  const mineRun = ++run;
  const result = await SidekickNative.playbackCaptureStart!(kind, dir, language.code).catch((e) => {
    console.log(`[subtitles] did not start: ${errorLabel(e)}`);
    return 'failed';
  });
  if (mineRun !== run) {
    // The screen was left while Android asked: nothing is read for a screen that is gone.
    if (result === 'started') SidekickNative.playbackCaptureStop?.();
    return null;
  }
  const problem = startProblem(result);
  if (problem) {
    console.log(`[subtitles] not started: ${result}`);
    return problem;
  }
  captions.reset();
  queue.clear();
  queue.dropped = 0;
  recent = [];
  shownLines = 0;
  hotNoted = false;
  subs = [
    SidekickNative.addListener('onPlaybackLine', (e) => heard(e, language, mineRun)),
    // Ended from Android's side (its own stop chip, another capture, the service killed).
    SidekickNative.addListener('onPlaybackState', (e) => {
      if (!e.on && on) stopSubtitles(e.reason || 'ended by Android');
    }),
  ];
  on = true;
  setCaptionsOn(true);
  startedAt = Date.now();
  stateListeners.forEach((l) => l());
  if (translate) void ensureLlm().catch(() => {});
  console.log(`[subtitles] on (${language.code}${translate ? ` to ${mine.code}` : ''})`);
  return null;
}

function show(line: Line, text: string) {
  shownLines++;
  // (1 ms long: the line replaces the words shown for it while it was being translated.)
  captions.add({ at: line.at, durationMs: 1, text, voice: null });
}

function heard(e: Line, language: InterpretLanguage, mineRun: number) {
  if (!on || mineRun !== run || !e.text.trim()) return;
  const line = { at: e.at, text: e.text.trim() };
  if (language.code === mine.code) return show(line, line.text);
  // Hot: no model passes until it cools; the lines are still shown, as heard.
  if (thermalLevel() === 'hot') {
    if (!hotNoted) console.log('[subtitles] phone is hot: lines shown untranslated');
    hotNoted = true;
    return show(line, line.text);
  }
  hotNoted = false;
  queue.push(line);
  void pump(language, mineRun);
}

/** One line at a time through the interpreter's translation turn. */
async function pump(language: InterpretLanguage, mineRun: number) {
  if (translating) return;
  translating = true;
  try {
    for (let line = queue.next(); line && on && mineRun === run; line = queue.next()) {
      const l = line;
      captions.partial(l.text, l.at);
      let reply = '';
      try {
        reply = (
          await askLlm(
            turnPrompt(mine, language, 'them', l.text, recent),
            null,
            (full) => {
              const live = partialTranslation(full);
              if (live && on && mineRun === run) captions.partial(live, l.at);
            },
            { system: interpretSystem(mine, language), maxTokens: TURN_MAX_TOKENS, scratch: true },
          )
        ).text;
      } catch (e) {
        console.log(`[subtitles] translation failed: ${errorLabel(e)}`);
      }
      if (!on || mineRun !== run) return;
      // Speech-to-text wrote something that isn't the language (music, noise): not shown as a
      // translation of words nobody said (interpreter-heard.ts).
      const said = reply && !heardNotTheirs(reply) ? parseTurnReply(reply, l.text) : null;
      if (!said) {
        captions.partial('', l.at);
        continue;
      }
      show(l, said);
      recent = [...recent, { side: 'them' as const, heard: l.text, said, at: l.at }].slice(
        -CONTEXT_TURNS,
      );
    }
  } finally {
    translating = false;
  }
}

/** Stops the capture. What was shown stays until the next start. */
export function stopSubtitles(reason = 'stopped') {
  if (!on) {
    run++;
    return;
  }
  on = false;
  run++;
  setCaptionsOn(false);
  subs.forEach((s) => s.remove());
  subs = [];
  queue.clear();
  SidekickNative.playbackCaptureStop?.();
  stateListeners.forEach((l) => l());
  console.log(
    `[subtitles] off (${reason}) after ${Math.round((Date.now() - startedAt) / 1000)} s: ${shownLines} line(s) shown, ${queue.dropped} let go`,
  );
}
