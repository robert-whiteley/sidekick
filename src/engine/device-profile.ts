import { Paths } from 'expo-file-system';
import { Platform } from 'react-native';

import SidekickNative from '../../modules/sidekick-native';
import { getSettings, type ImageDetail, type Settings } from './settings';
import { platformText } from './platform-text';
import {
  AUDIO_KEEP_OPTIONS,
  FPS_OPTIONS,
  FRAME_WINDOW_OPTIONS,
  RESERVE_OPTIONS,
  VIDEO_KEEP_OPTIONS,
} from './setting-options';

/** What Sidekick knows about this phone, read instantly (no test needed). */
export type DeviceProfile = {
  platform: 'android' | 'ios' | 'other';
  /** Android API level or iOS major version. */
  osVersion: number;
  manufacturer: string;
  model: string;
  soc: string;
  ramMb: number;
  totalStorageBytes: number;
  freeStorageBytes: number;
  /** Phone can read a USB camera (Android USB host; never on iPhone). */
  usbHost: boolean;
  /** Phone reports its temperature status (Android 10+, iOS). */
  thermalApi: boolean;
  /** Measured silently in the background; null until measured. */
  measuredTokPerSec: number | null;
  measuredVoiceFirstSoundMs: number | null;
};

export type SpeedTier = 'low' | 'mid' | 'high';
export type ModelTier = 'small' | 'standard' | 'large';

/** Recommended values for this phone. Every adjustable setting falls back to one of these. */
export type Recommended = {
  tier: SpeedTier;
  fps: number;
  frameWindow: number;
  imageDetail: ImageDetail;
  videoKeepHours: number;
  audioKeepDays: number;
  voice: 'pocket' | 'system';
  modelTier: ModelTier;
  storageReserveGB: number;
};

const GB = 1024 ** 3;

// Chips fast enough for 2 fps frames and the larger models (GPU/NPU class, 2023+ flagships).
const HIGH_SOC =
  /SM8[5-9]\d0|8 ?Elite|8 Gen [2-9]|Tensor G[3-9]|zuma|laguna|malibu|Dimensity 9[2-9]00|MT699[0-9]|Exynos 2[4-9]00|Apple A1[7-9]|Apple A[2-9]\d|Apple M\d/i;
// Recent upper-mid chips.
const MID_SOC =
  /SM8[34]\d0|SM8475|8 Gen 1|SM7[4-9]\d0|7s? Gen [2-9]|7\+ Gen|Tensor( G[12])?$|Tensor G[12]|gs101|gs201|Dimensity [78][0-9]00|MT6[89][0-9]{2}|Exynos 2[12]00|Exynos 1[4-9]80|Apple A1[56]/i;

/** Speed class: measured speed wins; otherwise the chip, capped by RAM. */
export function speedTier(p: DeviceProfile): SpeedTier {
  if (p.measuredTokPerSec != null) {
    if (p.measuredTokPerSec >= 15) return 'high';
    if (p.measuredTokPerSec >= 8) return 'mid';
    return 'low';
  }
  if (p.ramMb > 0 && p.ramMb < 5500) return 'low';
  if (HIGH_SOC.test(p.soc)) return 'high';
  if (MID_SOC.test(p.soc)) return 'mid';
  return 'low';
}

/** Rounds down to the nearest allowed option (or the smallest one). */
function floorTo(options: number[], v: number): number {
  let best = options[0];
  for (const o of options) if (o <= v) best = o;
  return best;
}

export {
  AUDIO_KEEP_OPTIONS,
  FPS_OPTIONS,
  FRAME_WINDOW_OPTIONS,
  RESERVE_OPTIONS,
  VIDEO_KEEP_OPTIONS,
};

/** Video ≈ 0.5 GB per recorded hour; assume the camera records ~8 h per day. */
const VIDEO_GB_PER_KEPT_HOUR = (0.5 * 8) / 24;
/** Speech audio ≈ 20 MB per day (~3 h of speech at Opus 16 kbps). */
const AUDIO_GB_PER_DAY = 0.02;

/**
 * The Recommended reserve: 5% of the phone's storage, kept between 2 and 4 GB. Android itself
 * only warns under about 500 MB; a share of 10% (11 GB on a 109 GB phone) refused a 656 MB
 * language download with 12 GB free.
 */
export function reserveGB(p: DeviceProfile): number {
  const share = (p.totalStorageBytes * 0.05) / GB;
  return Math.min(4, Math.max(2, Math.ceil(share)));
}

/** Pure: the Recommended values for a phone (tested). */
export function recommend(p: DeviceProfile): Recommended {
  const tier = speedTier(p);
  const reserve = reserveGB(p);
  const spare = Math.max(0, p.freeStorageBytes / GB - reserve);
  // Video gets up to half the spare space, 1–3 days by default (owner decision).
  const videoKeepHours = floorTo(
    VIDEO_KEEP_OPTIONS.filter((h) => h <= 72),
    (spare * 0.5) / VIDEO_GB_PER_KEPT_HOUR,
  );
  // Audio gets up to a quarter, at most ~3 months by default.
  const audioKeepDays = floorTo(
    AUDIO_KEEP_OPTIONS.filter((d) => d > 0 && d <= 90),
    (spare * 0.25) / AUDIO_GB_PER_DAY,
  );
  const voiceFast =
    p.measuredVoiceFirstSoundMs != null ? p.measuredVoiceFirstSoundMs <= 1000 : p.ramMb >= 5500;
  return {
    tier,
    fps: tier === 'high' ? 2 : tier === 'mid' ? 1 : 0.5,
    frameWindow: tier === 'low' ? 2 : 3,
    imageDetail: tier === 'high' ? 'high' : tier === 'mid' ? 'medium' : 'low',
    videoKeepHours,
    audioKeepDays,
    voice: voiceFast ? 'pocket' : 'system',
    modelTier:
      p.ramMb > 0 && p.ramMb < 5500
        ? 'small'
        : tier === 'high' && p.ramMb >= 11500
          ? 'large'
          : 'standard',
    storageReserveGB: reserve,
  };
}

/** The values features should use: the user's override, else the Recommended one. */
export type Tuning = {
  fps: number;
  frameWindow: number;
  imageDetail: ImageDetail;
  videoKeepHours: number;
  audioKeepDays: number;
  voice: 'pocket' | 'system';
  storageReserveGB: number;
};

export function resolveTuning(s: Settings, r: Recommended): Tuning {
  return {
    fps: s.fps ?? r.fps,
    frameWindow: s.frameWindow ?? r.frameWindow,
    imageDetail: s.imageDetail ?? r.imageDetail,
    videoKeepHours: s.videoKeepHours ?? r.videoKeepHours,
    audioKeepDays: s.audioKeepDays ?? r.audioKeepDays,
    voice: s.voiceChoice === 'auto' ? r.voice : s.voiceChoice,
    storageReserveGB: s.storageReserveGB ?? r.storageReserveGB,
  };
}

export type PhoneFeature = {
  id: string;
  name: string;
  available: boolean;
  /** Why it isn't available (or a caveat), in plain words. */
  why?: string;
};

/**
 * Android ways in and hardware that an iPhone has no equivalent of: not listed there at all
 * ("Quick Settings tile: not possible" means nothing to an iPhone user).
 */
const NOT_LISTED_ON_IPHONE = new Set(['usbCamera', 'heat', 'assistant', 'tile', 'splitAudio']);

/** Pure: every feature, with whether this phone can do it and why not (tested). */
export function phoneFeatures(p: DeviceProfile): PhoneFeature[] {
  const all = allPhoneFeatures(p);
  return p.platform === 'ios' ? all.filter((f) => !NOT_LISTED_ON_IPHONE.has(f.id)) : all;
}

function allPhoneFeatures(p: DeviceProfile): PhoneFeature[] {
  const android = p.platform === 'android';
  const ios = p.platform === 'ios';
  const notIphone = (what: string) => (ios ? `Not possible on iPhone: ${what}` : 'Android only');
  const tier = speedTier(p);
  const notOnPlay = 'Not possible: Google Play doesn’t allow apps to do this';
  return [
    { id: 'chat', name: 'Ask by typing or voice', available: true },
    {
      id: 'listen',
      name: platformText('listenFeature', {}, ios ? 'ios' : 'android'),
      available: !ios,
      why: notIphone('apps can’t keep the microphone on in the background; hold the mic to ask'),
    },
    {
      id: 'camera',
      name: ios ? 'Live camera (while Sidekick is open)' : 'Live camera memory',
      available: true,
      why: ios
        ? 'iPhone apps can’t film in the background: nothing is recorded or kept'
        : undefined,
    },
    {
      id: 'usbCamera',
      name: 'USB camera (e.g. a worn camera)',
      available: android && p.usbHost,
      why: android ? 'This phone has no USB host support' : notIphone('no USB camera support'),
    },
    {
      id: 'fastChip',
      name: 'Fast answers (AI chip)',
      available: tier !== 'low',
      why: 'Runs on the main processor here, so answers are slower',
    },
    {
      id: 'pocketVoice',
      name: 'Natural voice',
      available: !ios && (p.ramMb === 0 || p.ramMb >= 3500),
      why: ios
        ? 'Not built for iPhone yet; the iPhone’s own voice reads answers'
        : 'Not enough memory on this phone; the system voice is used',
    },
    {
      id: 'heat',
      name: 'Heat protection (slows the camera when hot)',
      available: p.thermalApi,
      why: 'This phone doesn’t report its temperature',
    },
    {
      id: 'readNotifications',
      name: 'Read notifications from other apps',
      available: android,
      why: notIphone('Apple doesn’t let apps read notifications'),
    },
    {
      id: 'replyNotifications',
      name: 'Reply to messages from their notification',
      available: android,
      why: notIphone('Apple doesn’t let apps reply for other apps'),
    },
    {
      id: 'directSms',
      name: 'Send texts directly',
      available: false,
      why: android ? notOnPlay : notIphone('Apple doesn’t let apps send texts'),
    },
    {
      id: 'accessibility',
      name: 'Tap buttons in other apps for you',
      available: false,
      why: android ? notOnPlay : notIphone('Apple doesn’t allow it'),
    },
    {
      id: 'assistant',
      name: 'Open by holding the home button',
      available: android,
      why: notIphone('only Siri can be the assistant'),
    },
    {
      id: 'tile',
      name: 'Quick Settings tile',
      available: android,
      why: notIphone('no Quick Settings tiles'),
    },
    {
      id: 'widget',
      name: ios
        ? 'Widgets for the Home Screen and Lock Screen, and Control Centre buttons'
        : 'Home-screen widget',
      available: true,
    },
    {
      id: 'splitAudio',
      name: 'Headphone mic for commands, camera mic for conversation',
      available: android && p.osVersion >= 29,
      why: android ? 'Needs Android 10 or newer' : notIphone('one microphone at a time'),
    },
    {
      id: 'answerCalls',
      name: 'Answer or decline a call by voice (driving and walking mode)',
      available: android && p.osVersion >= 28,
      why: android
        ? 'Needs Android 9 or newer'
        : notIphone('only the Phone app and Siri can answer a call'),
    },
    {
      id: 'voiceKeyboard',
      name: 'Voice typing keyboard for any app',
      available: android,
      why: notIphone('a keyboard made by an app may not use the microphone'),
    },
    {
      id: 'openApps',
      name: 'Open apps by name',
      available: android,
      why: notIphone('apps can’t open other apps by name'),
    },
    {
      id: 'torch',
      name: 'Torch on and off',
      available: android,
      why: notIphone('only Siri and Control Centre can'),
    },
    {
      id: 'volume',
      name: 'Volume up, down and mute',
      available: android,
      why: notIphone('apps can’t change the volume'),
    },
    {
      id: 'dnd',
      name: 'Do Not Disturb on and off (after you allow it)',
      available: android,
      why: notIphone('only Focus can'),
    },
    {
      id: 'brightness',
      name: 'Screen brightness (after you allow it)',
      available: android,
      why: notIphone('apps can only dim their own screen'),
    },
    {
      id: 'radios',
      name: 'Switch Wi-Fi, Bluetooth, mobile data, airplane mode',
      available: false,
      why: android
        ? 'Not possible: Android 10 and later don’t let apps switch these; Sidekick opens the switch for you'
        : notIphone('apps can’t switch these'),
    },
    {
      id: 'playFromSearch',
      name: android
        ? '“Play X on Spotify” (asks the app to play it)'
        : '“Play X on Spotify” (opens the app at the search; songs in your music library play at once)',
      available: true,
    },
    {
      id: 'quickAnswers',
      name: 'Sums, unit conversions and world time (exact, no AI)',
      available: true,
    },
    {
      id: 'translate',
      name: platformText('translateFeature', {}, ios ? 'ios' : 'android'),
      available: true,
    },
    {
      id: 'screenQuestion',
      name: '“What’s on my screen?”',
      available: android,
      why: notIphone('apps can’t see other apps’ screens'),
    },
    {
      id: 'lockScreen',
      name: 'Safe answers while the phone is locked (sums, timers, torch); unlock for anything personal',
      available: android,
      why: notIphone('only Siri works on the lock screen'),
    },
    {
      id: 'appLock',
      name: platformText('appLockFeature', {}, ios ? 'ios' : 'android'),
      available: true,
    },
    { id: 'offline', name: 'Works fully offline', available: true },
  ];
}

let profile: DeviceProfile | null = null;

function osVersion(): number {
  const v = Platform.Version;
  return typeof v === 'number' ? v : parseInt(String(v), 10) || 0;
}

function diskSpace(): { total: number; free: number } {
  try {
    return { total: Paths.totalDiskSpace, free: Paths.availableDiskSpace };
  } catch {
    return { total: 0, free: 0 };
  }
}

/** Reads the hardware once (instant); free space and measured speeds are re-read each call. */
export function readDeviceProfile(s: Settings = getSettings()): DeviceProfile {
  if (!profile) {
    let info = { manufacturer: '', model: '', soc: '', totalRamMb: 0 };
    try {
      info = SidekickNative.getDeviceInfo();
    } catch {
      // Not available (tests, web): defaults below.
    }
    const platform = Platform.OS === 'android' || Platform.OS === 'ios' ? Platform.OS : 'other';
    const v = osVersion();
    profile = {
      platform,
      osVersion: v,
      manufacturer: info.manufacturer,
      model: info.model,
      soc: info.soc,
      ramMb: info.totalRamMb,
      totalStorageBytes: 0,
      freeStorageBytes: 0,
      usbHost: platform === 'android',
      thermalApi: platform === 'ios' || (platform === 'android' && v >= 29),
      measuredTokPerSec: null,
      measuredVoiceFirstSoundMs: null,
    };
  }
  const disk = diskSpace();
  return {
    ...profile,
    totalStorageBytes: disk.total,
    freeStorageBytes: disk.free,
    measuredTokPerSec: s.measuredTokPerSec,
    measuredVoiceFirstSoundMs: s.measuredVoiceFirstSoundMs,
  };
}

/** Recommended values for this phone right now. */
export function recommended(s: Settings = getSettings()): Recommended {
  return recommend(readDeviceProfile(s));
}

/** The values to use right now (override, else Recommended). Cheap; call when needed. */
export function currentTuning(): Tuning {
  const s = getSettings();
  return resolveTuning(s, recommended(s));
}
