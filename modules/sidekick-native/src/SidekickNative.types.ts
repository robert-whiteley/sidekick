export type LlmBackend = 'tensor' | 'npu' | 'gpu' | 'cpu';

export type LlmCandidate = { modelPath: string; backend: LlmBackend };

export type LlmLoadResult = {
  modelPath: string;
  backend: LlmBackend;
  initMs: number;
  /** Backends tried before the one that worked, with the reason each failed. */
  failures: string[];
};

/** One earlier turn of a chat, as the model holds it: the user's message or the model's answer. */
export type ChatTurn = { role: 'user' | 'model'; text: string };

export type GenerateOptions = {
  /** Stop after this many tokens. */
  maxTokens?: number;
  /** Continue the previous conversation instead of starting fresh. */
  keepHistory?: boolean;
  /** System instruction for a fresh conversation. */
  system?: string;
  /**
   * Run in a separate throwaway conversation: the current chat (and its history) is left as it
   * is. For short side tasks such as writing search words.
   */
  scratch?: boolean;
  /** Keep a copy of the chat from before this turn, so `llmUndoLast()` can drop the turn. */
  undoable?: boolean;
  /**
   * Use the separate "Off the record" chat (keepHistory continues it). The main chat is left as it
   * is; the next main-chat turn closes the off-the-record one.
   */
  offRecord?: boolean;
  /**
   * Gemma's thinking mode for this turn: omitted leaves the default (off), 0 turns it off, a
   * positive number turns it on with at most that many thinking tokens. Thoughts are never
   * streamed or kept in the chat history. Android only for now.
   */
  thinkingBudget?: number;
  /** With scratch: keep the system prompt read in for next time (the request sorter). Android. */
  cacheSystem?: boolean;
  /**
   * For a chat that starts again (no keepHistory): its earlier turns, oldest first, as whole
   * exchanges (user, model, user, model…). The new chat holds them as real turns after the
   * system prompt, as if they had been said in it.
   */
  turns?: ChatTurn[];
  /** More photos for the same message, after the first (several photos, one question). */
  images?: string[];
  /**
   * Which step of a request this pass is: only labels its log line (Android). The short checks
   * before a route: reply (does it reply to the last exchange), look (the second look before a
   * plain answer), asked (was the tool asked for), told, card, delete, trouble, crisis (after the
   * sorter's support), claim (whether an answer says it did something), deceit (who a message that reads as a scam is for), need (what an
   * answer with the practical note needs), kept (after the sorter's memory: a kept thing asked
   * for, or a habit told), premise (what a question takes for granted, checked
   * before its answer);
   * after an answer: offer (the web offer's check), source (which note the answer drew from),
   * summary (the chat's older turns folded into its running summary). A pass with none is "side"
   * (a scratch pass) or "answer".
   */
  pass?:
    | 'sorter'
    | 'arguments'
    | 'answer'
    | 'reply'
    | 'look'
    | 'asked'
    | 'told'
    | 'card'
    | 'delete'
    | 'trouble'
    | 'crisis'
    | 'deceit'
    | 'claim'
    | 'need'
    | 'kept'
    | 'premise'
    | 'offer'
    | 'source'
    | 'summary';
  /**
   * With scratch: the system prompt is fixed but one of many (a tool's argument prompt): its
   * read-in state is kept on disk only, loaded for each pass, never kept in memory (Android).
   */
  diskSystem?: boolean;
};

/** The one voice this phone uses (see Voice.kt). */
export type VoiceInfo = {
  /** Decided once from the timing run; null until Pocket has been downloaded and timed. */
  choice: 'pocket' | 'system' | null;
  /** Pocket's first-sound time on a short sentence, ms (null: not measured or failed). */
  measuredMs: number | null;
  /** The owner's setting. */
  override: 'auto' | 'pocket' | 'system';
  /** What speaks now. */
  active: 'pocket' | 'system';
};

/** Speed knobs a bench can try; omitted = library default. */
export type LlmTuning = {
  /** CPU worker threads (applies on next load). */
  threads?: number;
  /** Speculative decoding / multi-token prediction (applies on next load). */
  speculative?: 'off' | 'on' | 'adaptive';
  /** Image tokens per photo, e.g. 70, 140, 280, 560, 1120; fewer reads faster. */
  visualTokenBudget?: number;
  /** Context size in tokens (applies on next load). */
  maxTokens?: number;
  /** Longest photo edge handed to the model, px (default 768). */
  maxImageEdge?: number;
};

export type LlmStats = {
  ttftMs: number;
  prefillTokens: number;
  prefillTokensPerSec: number;
  decodeTokens: number;
  decodeTokensPerSec: number;
  totalMs: number;
  /** From the request to the first answer text (thoughts excluded), ms (Android; 0 if unknown). */
  firstTextMs?: number;
  /** Waited for the model before this pass began (set by llm.ts askLlm), ms. */
  queuedMs?: number;
  /** Characters of thinking written before the answer (Android; 0 with thinking off). */
  thoughtChars?: number;
  /**
   * Tokens the chat's conversation holds after this answer (its KV cache: prompt and answer, as
   * LiteRT-LM counts them); absent or -1 if the runtime could not say.
   */
  contextTokens?: number;
};

export type AppStatus = {
  rssBytes: number;
  peakRssBytes: number;
  cpuMs: number;
  upMs: number;
  permissions: string;
  installer: string;
};

export type DeviceInfo = {
  manufacturer: string;
  model: string;
  soc: string;
  totalRamMb: number;
  filesDir: string;
  externalFilesDir: string | null;
};

export type CaptionEvent = {
  at: number;
  durationMs: number;
  text: string;
  voice: number[] | null;
  question: boolean;
  kept: boolean;
};

export type SidekickNativeModuleEvents = {
  /** Live camera: started/stopped, slowed down (heat/battery/memory), storage short, camera lost. */
  onCamera: (event: CameraEvent) => void;
  /** Android said memory is short: big models were freed natively (they reload on demand). */
  onMemoryPressure: (event: { level: 'low' | 'critical'; freed: string[] }) => void;
  /** A picture being made: stage name from stable-diffusion.cpp, steps done of total. */
  onPicture: (event: { stage: string; done: number; total: number }) => void;
  onLlmText: (event: { requestId: string; text: string }) => void;
  onWake: (event: Record<string, never>) => void;
  onTranscript: (event: { kind: 'speech' | 'question'; text: string; at: number }) => void;
  /** Words said so far while the user is still talking (replaced by the final text). */
  onPartialTranscript: (event: {
    text: string;
    /** captions: the line being said while the captions screen is open ([at]: when it began). */
    source: 'ptt' | 'question' | 'captions';
    at?: number;
  }) => void;
  /**
   * Android, while the captions screen is open: every line heard, with its voiceprint (to tell
   * speakers apart on screen), whether it was a question to Sidekick and whether Listen kept it.
   */
  onCaption: (event: CaptionEvent) => void;
  /**
   * Android, subtitles for what the phone is playing (PlaybackCapture.kt): one line of it as
   * text, in the language it was spoken in; [at] is when the line began.
   */
  onPlaybackLine: (event: { at: number; text: string }) => void;
  /** The capture of what is playing began or ended ([reason]: why it ended, for the log). */
  onPlaybackState: (event: { on: boolean; reason: string }) => void;
  /** followUp: said during or right after an answer (no wake word), so the chat continues. */
  /**
   * [heard]: the whole line as heard; [called]: it named Sidekick (the wake word); [voice]: whose
   * voice it was in (owner, unknown: no owner's voice saved, unsure: let through below the floor).
   */
  onQuestion: (event: {
    text: string;
    followUp?: boolean;
    heard?: string;
    called?: boolean;
    voice?: 'owner' | 'unknown' | 'unsure';
  }) => void;
  /** The user talked over Sidekick: the voice and the running answer were stopped natively. */
  onBargeIn: (event: Record<string, never>) => void;
  /** The mic's smoothed level (0..1, about 12 a second) while the user is being listened to. */
  onMicLevel: (event: { level: number }) => void;
  /** Sidekick finished (or stopped) speaking; the ~8 s follow-up window is open. */
  onVoiceIdle: (event: { stopped?: boolean }) => void;
  onListenError: (event: { message: string }) => void;
  /** Auto-pause began (reason, e.g. "quiet hours", "at Work") or ended (null). */
  onListenPause: (event: { reason: string | null }) => void;
  /** A USB camera was plugged in / unplugged, or its permission answered. */
  onUsbCamera: (event: UsbCameraEvent) => void;
  /** Audio inputs or outputs changed (headphones, Bluetooth, USB mic). */
  onAudioDevices: (event: AudioDevices) => void;
  /** A question from the Sidekick watch app (WearRelay.kt): answer it with wearReply. */
  onWearAsk: (event: { id: string; node: string; text: string }) => void;
  /** Headset / Bluetooth button while media buttons are on. */
  onMediaButton: (event: { action: 'ask' | 'next' | 'previous' }) => void;
  /** A volume key pressed while the camera screen has them as the shutter. */
  onVolumeShutter: () => void;
};

export type UsbCameraEvent = {
  kind: 'usbCamera';
  attached: boolean;
  name: string;
  /** true once allowed, false if refused, null when unknown (e.g. unplugged). */
  permission: boolean | null;
};

export type AudioPortInfo = {
  id: number;
  /** Stable across reconnects ("usb:Arducam"); what a saved choice uses. */
  key: string;
  kind: 'usb' | 'wired' | 'bluetooth' | 'phone';
  name: string;
};

export type AudioDevices = {
  inputs: AudioPortInfo[];
  outputs: AudioPortInfo[];
  /** Keys in use now (null: system default). */
  input: string | null;
  output: string | null;
  recommendedInput: string | null;
  recommendedOutput: string | null;
};

export type SplitAudioProbe = {
  possible: boolean;
  tested: boolean;
  reason: string;
  inputs?: string[];
};

/** One line of the native journal (see Journal in MicLoop.kt). */
/** Where the phone was, when known (location permission granted and a fix ≤ 2 h old). */
export type JournalPlace = { lat?: number; lon?: number };

export type JournalEntry = JournalPlace &
  (
    | {
        kind: 'speech' | 'question';
        at: number;
        durationMs: number;
        text: string;
        owner: boolean;
        voice: number[] | null;
        /**
         * The barge-in check found the owner's voice in the line (talking over Sidekick): it is
         * theirs though the voiceprint, which holds some of Sidekick's voice, scores lower.
         */
        ownerVoice?: boolean;
        /** The line's saved audio (Opus/Ogg), absent when not saved (e.g. Off the record). */
        audioPath?: string;
      }
    | { kind: 'answer'; at: number; text: string; question: string }
    | {
        /** A position while listening (Places.kt); 'parked' when the car's Bluetooth went. */
        kind: 'location';
        at: number;
        lat: number;
        lon: number;
        accM?: number;
        speedMs?: number;
        source: 'fix' | 'parked';
      }
  );

export type DeviceLocation = { lat: number; lon: number; accuracyM: number; at: number };

export type DownloadStatus = {
  status: 'pending' | 'running' | 'paused' | 'done' | 'failed';
  bytes: number;
  total: number;
  reason: number;
};

/** Live camera memory settings (all optional; defaults are the Recommended values). */
export type CameraConfig = {
  /** 'auto' (USB camera when one is open, else the phone's), 'usb' or 'phone'. */
  source?: 'auto' | 'usb' | 'phone';
  /** The side, or a lens on the back (one the phone lacks films with the main one). */
  lens?: 'back' | 'front' | 'wide' | 'tele';
  /** Zoom on top of the lens (default 1). */
  zoom?: number;
  /** Frames looked at per second (default 2). */
  sampleFps?: number;
  recordVideo?: boolean;
  /** Video frame rate (default 10) and height (default 720). */
  videoFps?: number;
  videoHeight?: number;
  /** Length of each closed video file (default 3 s). */
  segmentSec?: number;
  videoBitrate?: number;
  codec?: 'avc' | 'hevc';
  /** Video kept this long (default 48 h), then deleted oldest first. */
  keepVideoHours?: number;
  /** 0 = no cap besides the free-space reserve. */
  maxVideoMb?: number;
  /** 0 = keep stills as long as their memories. */
  keepStillsDays?: number;
  /** 0 = Recommended: 5 % of storage, between 2 and 4 GB. */
  reserveMb?: number;
  /** 0..1 frame difference below which a frame counts as a repeat (default 0.04). */
  dedupeThreshold?: number;
  keyframeMaxGapSec?: number;
  keyframeEdge?: number;
  /** Recent frames kept for live questions (default 4). */
  liveFrames?: number;
  embedModelPath?: string | null;
  dims?: number;
  ocrDetPath?: string | null;
  ocrRecPath?: string | null;
  ocrDictPath?: string | null;
  ocrEveryMs?: number;
  /** Keep filming with the screen off / locked (default true). */
  whileLocked?: boolean;
  /** iPhone: keep new keyframes as memories (default true; off the record keeps none). */
  keepFrames?: boolean;
  /** Low-power profile: a smaller analysis picture and longer sampler windows (default false). */
  lowPower?: boolean;
};

export type CameraStatus = {
  running: boolean;
  source: string;
  activeSource: 'usb' | 'phone' | null;
  paused: boolean;
  sampleFps: number;
  videoFps: number;
  recording: boolean;
  /** Why rates are lowered right now, if they are. */
  reason: 'heat' | 'battery' | 'memory' | null;
  videoBlockedForSpace: boolean;
  framesSeen: number;
  framesKept: number;
  pendingEmbeds: number;
  startedAt: number | null;
  /** Paused from the notification or by voice. */
  userPaused: boolean;
  /** Paused because the phone is locked and filming while locked is off. */
  lockPaused: boolean;
};

export type CameraEvent =
  | {
      kind: 'status';
      running: boolean;
      userPaused?: boolean;
      /** Android: the first frame since the start came (the camera is really on). */
      seeing?: boolean;
    }
  | {
      kind: 'throttle';
      from: number;
      to: number;
      /** 0 = no video. */
      videoFrom: number;
      videoTo: number;
      paused: boolean;
      /** null: back to normal. */
      reason: 'heat' | 'battery' | 'memory' | null;
      tempC: number | null;
      batteryPct: number;
    }
  /** reserve: under the reserve (video paused, stills cleared); full: no frames stored at all. */
  | { kind: 'storage'; reason: 'reserve' | 'full' | 'ok'; shortBytes: number; video: boolean }
  | { kind: 'lost'; reason: string; fallback?: 'phone' };

/** A finished video file overlapping the asked window: play [path] from offsetMs for durationMs. */
export type VideoSlice = {
  path: string;
  startMs: number;
  endMs: number;
  offsetMs: number;
  durationMs: number;
};

/** [sig]: iPhone, the frame's brightness grid (16 × 12, 0..1), so a frame that did not change can be told. */
/** [sharp], [dark]: the live camera's newest frames on Android, measured as in FrameEvent below. */
export type FrameRef = {
  at: number;
  path: string;
  sig?: number[];
  sharp?: number;
  dark?: number;
};

/** A lens the phone hands to apps (cameraLenses): the choices for the live camera's lens. */
export type CameraLensInfo = {
  name: 'back' | 'front' | 'wide' | 'tele';
  id: string;
  /** Focal length as on a 35 mm camera (0 = unknown). */
  equivMm: number;
  facing: 'back' | 'front';
};

/** A clip made from video segments (cameraClipBetween): play [path] from offsetMs for playMs. */
export type ClipFile = {
  path: string;
  /** Wall-clock time of the file's start. */
  fileStartMs: number;
  offsetMs: number;
  playMs: number;
  /** The part of the wanted time the video really has. */
  coveredFromMs: number;
  coveredToMs: number;
  /** Less than asked (video deleted by the keep period, or the camera was off). */
  partial: boolean;
};

export type CameraStorage = {
  videoBytes: number;
  stillsBytes: number;
  framesBytes: number;
  /** 320 px pictures, kept longer than the 640 px keyframes. */
  thumbsBytes?: number;
  pendingBytes: number;
  /** Length of the video on disk (closed segments): with videoBytes, this phone's bytes per hour of filming. */
  videoRecordedMs?: number;
  /** This phone can record HEVC (about half the size of AVC). */
  hevcEncoder?: boolean;
  freeBytes: number;
  totalBytes: number;
  reserveBytes: number;
  oldestVideoAt: number | null;
};

/** thermalStatus: Android PowerManager.THERMAL_STATUS_* (0 none … 6 shutdown). */
export type DeviceState = {
  thermalStatus: number;
  batteryPct: number;
  charging: boolean;
  lowMemory: boolean;
  tempC: number | null;
};

/** One line of cameraFramesDrain() (JSON): an embedded keyframe for memory. */
export type FrameJournalEntry = JournalPlace & {
  kind: 'frame';
  at: number;
  /** Keyframe JPEG (~640 px). */
  path: string;
  /** EmbeddingGemma 2 vector (same space as photos and text), null without a model. */
  vector: number[] | null;
  /** Text or a number plate was in view: run OCR on stillPath. */
  ocrNeeded: boolean;
  stillPath: string | null;
  source: 'usb' | 'phone' | string;
  /**
   * Version 2 lines (live camera, Android) also carry: the 320 px picture, how sharp, dark and
   * moving the frame was (0..1 except sharp, which only compares frames of one camera), which
   * phone lens or USB camera, whether the wake word was heard then. Absent on version 1 lines.
   */
  v?: 1 | 2;
  /** The fast model's vector: 512 int8 numbers (x127), null/absent when it was not made. */
  vec2?: number[] | null;
  thumb?: string;
  sharp?: number;
  dark?: number;
  motion?: number;
  src?: 'phone' | 'usb' | 'ios';
  lens?: string;
  wake?: boolean;
};

/** not-a-backup, newer, wrong-passphrase, damaged, or io (the phone could not read or write). */
/** `detail` (Android, code "io"): the kind of error the phone threw, for the log only. */
/** Long file work that can be watched and stopped (`save` counts in MB, the others in files). */
export type FileJobName = 'export' | 'save' | 'backup' | 'restore';

export type ExportZip = {
  /** The address of the picked folder, or `file://…`. */
  folder: string;
  name: string;
  /** Single files: their names in the zip and where they are. */
  names: string[];
  paths: string[];
  /** Whole folders, the same way; one that is not there is skipped. */
  dirNames: string[];
  dirs: string[];
};

/** `missing`: files that were there and could not be read. `code`: 'stopped', 'no-space' or 'io'. */
export type SavedFile =
  | { ok: true; name: string; files?: number; missing?: number }
  | { ok: false; code: string; detail?: string };

export type BackupStep = { ok: true; files: number } | { ok: false; code: string; detail?: string };
