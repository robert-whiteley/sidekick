import { Platform } from 'react-native';

import { t } from '@/i18n';
import SidekickNative from '../../modules/sidekick-native';
import { askCameraState, changeAskCamera, takeShot } from './ask-camera';
import { setLastAnswer, takeCutAnswer } from './last-answer';
import { planCameraChange } from './camera-settings-logic';
import { postCodeCards, scanCodes } from './codes';
import { describeCode } from './codes-logic';
import { listInputs, setCamera } from './devices';
import { PHONE_CAMERA } from './devices-logic';
import { currentTuning, FPS_OPTIONS, recommended } from './device-profile';
import { addWatch, currentWatches, removeWatches } from './focus-watch';
import { listWatches, looksLikeName, matchWatches } from './focus-logic';
import { isListening, startListening, stopListening } from './listen';
import { liveCameraOn, pauseLiveCamera, startLiveCamera, stopLiveCamera } from './live-camera';
import { IPHONE, onIphone, platformText } from './platform-text';
import { embedderEvictsChat } from './residency';
import { getSettings, updateSettings } from './settings';
import { asSidekick } from './activity';
import { nextRate, rateReply, type VoiceCommand } from './quick-commands-logic';
import { latestFramePaths } from '@/memory/frames';

/**
 * Runs the short commands of quick-commands-logic.ts (no model): speech speed, repeat,
 * listening and camera on/off, camera watches and "scan this". The reply is
 * shown and, when the question was spoken, said like any answer.
 */

let lastAnswer = '';
const listeningListeners = new Set<(on: boolean) => void>();

/** Wraps an answer's onText so "repeat that" has the last answer. */
export function trackAnswer(onText: (full: string) => void): (full: string) => void {
  return (full) => {
    if (full.trim()) lastAnswer = full;
    setLastAnswer(full);
    onText(full);
  };
}

/** Delete everything: "repeat that" has nothing to repeat. */
export function forgetSaid() {
  lastAnswer = '';
}

/** Listening turned on or off by voice (the Ask screen follows it). */
export function onListeningByVoice(l: (on: boolean) => void): () => void {
  listeningListeners.add(l);
  return () => listeningListeners.delete(l);
}

/** Hands the saved speech speed to the native voice (call at start-up and on change). */
export function applySpeechRate() {
  if (Platform.OS !== 'android') return;
  try {
    SidekickNative.voiceSetRate?.(getSettings().speechRate ?? 1);
  } catch {
    // Older native module: normal speed.
  }
}

/** Runs an already-parsed command (the tool router picks these too). */
export const runParsedCommand = (cmd: VoiceCommand, question: string, photoNow: string | null) =>
  execute(cmd, question, photoNow);

async function execute(
  cmd: VoiceCommand,
  question: string,
  photoNow: string | null,
): Promise<string | null> {
  switch (cmd.type) {
    case 'speed': {
      const rate = nextRate(getSettings().speechRate ?? 1, cmd.rate);
      asSidekick(() => updateSettings({ speechRate: rate === 1 ? null : rate }));
      applySpeechRate();
      return rateReply(rate);
    }
    case 'repeat':
      return takeCutAnswer(lastAnswer) || "I haven't said anything yet.";
    case 'listening': {
      if (Platform.OS !== 'android') return IPHONE.listen;
      if (!cmd.on) {
        if (!isListening()) return "I'm not listening.";
        stopListening();
        listeningListeners.forEach((l) => l(false));
        return 'OK, I\'ve stopped listening. Say "start listening" or tap Listen to turn it back on.';
      }
      if (isListening()) return "I'm already listening.";
      const err = await startListening();
      if (err) return err;
      listeningListeners.forEach((l) => l(true));
      return `Listening for "${getSettings().wakePhrase}".`;
    }
    case 'camera': {
      // Pause / resume keep the service, so they also work with the phone locked.
      if (cmd.pause && liveCameraOn()) {
        pauseLiveCamera(!cmd.on);
        return cmd.on ? 'Camera on again.' : 'Camera paused. Say "resume the camera" to carry on.';
      }
      if (!cmd.on) {
        if (!liveCameraOn()) return 'The camera is already off.';
        stopLiveCamera();
        return 'Camera off.';
      }
      if (liveCameraOn()) {
        pauseLiveCamera(false); // in case it was paused
        return 'The camera is on.';
      }
      if (startLiveCamera()) return onIphone() ? IPHONE.liveCameraOn : 'Camera on.';
      return t('Switch Seeing on in Context (top right) to turn the camera on.');
    }
    case 'shot': {
      // Sidekick's own camera on the chat screen takes it (the screen opens the camera if needed).
      if (!takeShot(cmd.ask)) return 'Open the chat first: the camera is there.';
      const what = cmd.ask.kind === 'video' ? 'a video' : 'a photo';
      const wait = cmd.ask.timer ?? askCameraState().setup.timer;
      return wait > 0 ? `Taking ${what} in ${Math.round(wait)} seconds.` : `Taking ${what}.`;
    }
    case 'cameraSetting': {
      // The lens, zoom, flash, brightness and self-timer: Sidekick's own camera, on every phone
      // (the side, lens and zoom are saved, so the live camera films through them too).
      const { lens: side, ...rates } = cmd.change;
      const ask = { ...cmd.ask, lens: cmd.ask?.lens ?? side };
      const said: string[] = [];
      const camera = changeAskCamera(ask);
      if (camera) said.push(camera);
      // A lens is a phone camera: leave a USB camera for the phone's own one.
      if (camera && ask.lens && Platform.OS === 'android' && safe(usbActive)) {
        setCamera(PHONE_CAMERA);
        said.push('Switched from the USB camera to the phone camera.');
      }
      // Frame rate and image detail: the live camera, Android only.
      if (rates.fps !== undefined || rates.frames || rates.detail) {
        if (Platform.OS !== 'android') said.push(IPHONE.cameraSettings);
        else {
          const t = currentTuning();
          const r = recommended();
          const plan = planCameraChange(
            { fps: t.fps, imageDetail: t.imageDetail, lens: 'back' },
            { fps: r.fps, imageDetail: r.imageDetail },
            rates,
            FPS_OPTIONS,
          );
          if (plan) {
            // Saved settings reach the running camera by themselves (live-camera.ts follows them).
            asSidekick(() => updateSettings(plan.patch));
            said.push(plan.reply);
          }
        }
      }
      return said.length ? said.join(' ') : null;
    }
    case 'watch': {
      // A small iPhone holds one model at a time: reading each frame would push the chat model out.
      if (onIphone() && embedderEvictsChat()) return t(IPHONE.watchNeedsMemory);
      const original = originalWords(question, cmd.what);
      if (looksLikeName(original))
        return `I can't recognise people by their face, so I can't watch for ${original}. I can watch for things like "a red car" or "the number 12 bus".`;
      const reply = await addWatch(cmd.what, cmd.every);
      if (liveCameraOn()) return onIphone() ? `${reply} ${IPHONE.watchWhileOpen}` : reply;
      return `${reply} ${t('Switch Seeing on in Context (top right) so I can see.')}`;
    }
    case 'unwatch': {
      const found = matchWatches(currentWatches(), cmd.what);
      if (!found.length)
        return cmd.what ? `I wasn't watching for ${cmd.what}.` : "I'm not watching for anything.";
      removeWatches(found.map((w) => w.id));
      return `OK, stopped watching for ${found.map((w) => w.what).join(' and ')}.`;
    }
    case 'watchList':
      return listWatches(currentWatches());
    case 'scan': {
      const path = photoNow ?? latestFramePaths(1)[0] ?? null;
      if (!path) return platformText('scanNeedsPhoto');
      const codes = await scanCodes(path);
      if (!codes.length) return "I can't find a QR code or barcode. Hold it closer and steadier.";
      postCodeCards(codes);
      return codes.map((c) => describeCode(c).text).join(' ');
    }
  }
}

function safe(f: () => boolean): boolean {
  try {
    return f();
  } catch {
    return false;
  }
}

/** The watched words with their original capitals ("Sam", not "sam"). */
function originalWords(question: string, what: string): string {
  const i = question.toLowerCase().lastIndexOf(what);
  return i >= 0 ? question.slice(i, i + what.length) : what;
}

function usbActive(): boolean {
  return listInputs().cameras.some((c) => c.active && c.key.startsWith('usb:'));
}
