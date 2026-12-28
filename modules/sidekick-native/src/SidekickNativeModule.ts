import { NativeModule, requireNativeModule } from 'expo';
import { Platform } from 'react-native';

import type {
  CameraConfig,
  CameraLensInfo,
  CameraStatus,
  CameraStorage,
  ClipFile,
  DeviceState,
  FrameRef,
  VideoSlice,
  AudioDevices,
  BackupStep,
  ExportZip,
  FileJobName,
  SavedFile,
  ChatTurn,
  SplitAudioProbe,
  AppStatus,
  DeviceInfo,
  DeviceLocation,
  DownloadStatus,
  GenerateOptions,
  LlmCandidate,
  LlmLoadResult,
  LlmStats,
  LlmTuning,
  SidekickNativeModuleEvents,
  VoiceInfo,
} from './SidekickNative.types';
import { withIosFallbacks } from './ios-fallbacks';

declare class SidekickNativeModule extends NativeModule<SidekickNativeModuleEvents> {
  getDeviceInfo(): DeviceInfo;
  llmLoad(candidates: LlmCandidate[]): Promise<LlmLoadResult>;
  llmGenerate(
    requestId: string,
    prompt: string,
    imagePath: string | null,
    opts?: GenerateOptions,
  ): Promise<LlmStats>;
  /** Speed knobs (bench). Threads/speculative/maxTokens apply on the next load. */
  llmSetTuning(tuning: LlmTuning): void;
  /**
   * Reads the system prompt (and a restarted chat's earlier turns) in ahead of the next question;
   * false if no model is loaded.
   */
  llmPrepare(system: string | null, turns: ChatTurn[] | null): Promise<boolean>;
  /**
   * Reads a side pass's system prompt in on a thread of its own (Android builds after 1.0.3;
   * absent before, and on iPhone).
   */
  llmPrepareAside?(system: string): Promise<boolean>;
  /**
   * Whether a side pass's prompt is kept read in, being read in now, or neither (asked with it
   * now, a question would first read all of it in). Never waits. Android builds after vc17 only.
   */
  llmKeptState?(system: string): 'kept' | 'reading' | 'none';
  /**
   * Keeps [system] (the request sorter's prompt) to read in natively at the next start, right
   * after the model loads there (EarlyLoad), ahead of the JS. True when it changed. Android builds
   * after vc21 only; absent before, and on iPhone.
   */
  llmKeepAtStart?(system: string): boolean;
  /**
   * The prompt last kept with llmKeepAtStart, by this version of the app or the one before
   * (after an update: the old version's sorter prompt); null when none. Android only.
   */
  llmStartPromptBefore?(): string | null;
  /**
   * Whether a side prompt's read-in state is saved in a file on this phone, for the model as
   * loaded: a pass with it loads that file (a second or two) and does not read the prompt.
   * False before the model has loaded and on other backends than the CPU. Android only.
   */
  llmHasSavedState?(system: string): boolean;
  /**
   * Reads a side prompt in and saves its state on disk, keeping nothing in memory (llmPrepareAside
   * keeps it, and pushes a kept prompt out). False when it can't be saved. Android only.
   */
  llmReadToDisk?(system: string): Promise<boolean>;
  /**
   * Names the side prompts whose saved states are kept longest when the phone's room runs short,
   * the first longest; any other state goes before them. Android only.
   */
  llmKeepSavedFirst?(systems: string[]): void;
  /** Deletes one side prompt's saved state; true when there was one. Android only. */
  llmDropSavedState?(system: string): boolean;
  /** What the saved prompt states take on disk, in bytes. Android only. */
  llmSavedStatesBytes?(): number;
  /**
   * How hot the phone is, from the thermal service (not the battery): "warm" from moderate,
   * "hot" from severe. Android builds after vc18 only; absent before, and on iPhone.
   */
  thermalLevel?(): 'cool' | 'warm' | 'hot';
  /**
   * Sidekick's own use of the phone: memory now and the most since it started (bytes, -1 when
   * unreadable), processor time used and time running (ms), and on Android its permissions as
   * JSON [{name, granted}] and the store that installed it. Builds after 1.0.5 only.
   */
  appStatus?(): AppStatus;
  /**
   * iPhone: one part of the phone's state as JSON (memory, battery, connections, sound, display,
   * device), with the keys of Android's reading (integrations native.ts phoneStatus).
   */
  phoneStatus?(part: string): string;
  /** iPhone: the torch. on: 1 / 0 / -1 toggle. Returns 1 on, 0 off, -1 not available. */
  iosTorch?(on: number): number;
  /** iPhone: the screen brightness, 0-100. */
  iosBrightness?(): number;
  iosSetBrightness?(percent: number): boolean;
  /** Android: asks Google Play whether a newer version is there. Builds after 1.0.5 only. */
  storeUpdate?(): Promise<{
    state: 'newer' | 'current' | 'unknown';
    versionCode?: number;
    why?: string;
  }>;
  /** Small persistent settings (not for secrets). */
  /** iPhone: asks for the extra background time iOS gives (about 30 s) while a task runs. */
  taskHoldBegin?(): boolean;
  taskHoldEnd?(): boolean;
  kvGet(key: string): string | null;
  listenWanted(): boolean;
  kvSet(key: string, value: string | null): void;
  downloadStart(url: string, destPath: string, title: string, wifiOnly: boolean): number;
  downloadStatus(id: number): DownloadStatus;
  downloadCancel(id: number): void;
  /** Checks the SHA-256 of the finished download and moves it into place; false if it doesn't match. */
  downloadFinish(destPath: string, sha256: string): Promise<boolean>;
  /** Continues a failed download from its partial file with an HTTP Range request. */
  downloadResume(url: string, destPath: string): Promise<boolean>;
  /** Bytes in the partial file so far. */
  downloadPartBytes(destPath: string): number;
  fileExists(path: string): boolean;
  /** iPhone: keeps a file out of iCloud and computer backups (the database). */
  excludeFromBackup?(path: string): boolean;
  /** iPhone: the bundled offline place-name pack (Android reads it from assets). */
  geoPack?(): Uint8Array | null;
  readText(path: string): string | null;
  copyFile(src: string, dst: string): boolean;
  deleteFile(path: string): boolean;
  /**
   * Android: the name the phone shows for a picked file (content://…, OpenableColumns
   * DISPLAY_NAME), or null. The file picker's own name is the document id ("msf:1000101511").
   */
  displayName?(uri: string): string | null;
  /**
   * Android: wipes all app data (files, databases, settings, models) like an uninstall, then the
   * system closes the app. False if the system refused. iPhone: wipes the same (and the keychain);
   * the app then restarts its JS.
   */
  wipeAllData?(): boolean;
  /** Ends the app at once, with all it holds in memory (after Delete everything only). */
  endProcess?(): void;
  /** Everything in one zip, written straight into [folder]; ".part" is in its name until it is whole. */
  exportZip(o: ExportZip): Promise<SavedFile>;
  /** A finished file of the app into a folder the person picked, the same way. */
  saveFile(path: string, folder: string, name: string): Promise<SavedFile>;
  /** Files into place (a restore), over what is there; false for each that could not be moved. */
  moveFiles(from: string[], to: string[]): Promise<boolean[]>;
  /** How far a long piece of file work is, or null when it is not running. */
  fileJob(job: FileJobName): { done: number; total: number } | null;
  /** Ends it soon: its promise then says { ok: false, code: 'stopped' } and nothing is left behind. */
  fileJobStop(job: FileJobName): void;
  /**
   * The encrypted backup file (src/backup): writes the files at [paths] under [names] into
   * [destPath], sealed with the passphrase. Builds after 1.0.5 only.
   */
  backupWrite?(
    destPath: string,
    passphrase: string,
    names: string[],
    paths: string[],
  ): Promise<BackupStep>;
  /** Opens a backup file into [destDir]; every part is verified before anything is used. */
  backupRead?(srcPath: string, passphrase: string, destDir: string): Promise<BackupStep>;
  readBase64(path: string): string | null;
  /** Unpacks a verified .tar.bz2 into destDir and deletes the archive. */
  extractTarBz2(archive: string, destDir: string): Promise<boolean>;
  /** Wake word (sherpa token line + spoken phrase), whether to keep ambient transcripts, and whether JS answers questions. */
  /** Freshest location ≤ 2 h old, or null (no permission / no fix). Also requests a new fix. */
  lastLocation(): DeviceLocation | null;
  hasLocationPermission(): boolean;
  /** Car kit Bluetooth names (regex source, case-insensitive): disconnect marks "parked". */
  placesSetCarPattern?(pattern: string | null): void;
  /** "12 Park Row, Leeds" via Android's Geocoder (usually online); null when unavailable. */
  reverseGeocode?(lat: number, lon: number): Promise<string | null>;
  /** Auto-pause rules as JSON: { quietStart, quietEnd (minutes or -1), places: PausePlace[] }. */
  listenPauseRules(json: string): void;
  /** Why listening is auto-paused right now, or null. */
  listenPauseReason(): string | null;
  /** Saves each kept speech line's audio (Opus) when on; Off the record turns it off. */
  audioSaveEnabled(on: boolean): void;
  listenConfigure(
    wakeKeywords: string,
    wakePhrase: string,
    recordAmbient: boolean,
    jsAnswers: boolean,
  ): void;
  /**
   * Android: instructions-only mode. Speech is transcribed only right after the wake word, in a
   * spoken follow-up, or for push-to-talk; everything else is dropped untranscribed.
   */
  listenCommandsOnly?(on: boolean): void;
  /**
   * Android: the owner's voiceprint centroid (null if not known yet). Only that voice may
   * interrupt a spoken answer (or anyone saying the wake word); kept natively for the service.
   */
  listenSetOwnerVoice?(centroid: number[] | null): void;
  /** Android: deletes the voiceprint learned passively in voice chat (never sent anywhere). */
  clearLearnedVoice?(): void;
  /** Starts the background listening service. Only call while the app is on screen. */
  listenStart(): void;
  /**
   * Android: the JS has its event listeners in. Listen's mic opens with the app's screen (before
   * the JS runs); what it heard until now (wake word, question) is handed over in order.
   */
  listenJsReady?(): void;
  listenStop(): void;
  listenActive(): boolean;
  /** Android: starts a spoken answer; pass the id to voiceSay/voiceEnd. */
  voiceBegin(): number;
  /** Android: queues one sentence (Pocket TTS, else the system voice); ignored if stopped since. */
  voiceSay(text: string, answer: number): void;
  /** Android: the answer is complete; the follow-up window opens once it has been heard. */
  voiceEnd(answer: number): void;
  /** Android: stops speaking now. */
  voiceStop(): void;
  /**
   * Android: a card waits for a spoken yes or no and nothing is said aloud: the follow-up window
   * opens as after a spoken answer, so the next line is heard as the reply. Optional: older builds.
   */
  listenForReply?(): void;
  /**
   * Android: the captions screen opened or closed. While open, every line heard arrives as
   * `onCaption` and the line being said as `onPartialTranscript` (source "captions"), with
   * Listen on or off; nothing more is kept than Listen keeps. Optional: older builds.
   */
  captionsStart?(): void;
  captionsStop?(): void;
  /**
   * Android 10+: subtitles for what the phone is playing. Start shows Android's own capture
   * prompt (every time) and resolves "started", "denied", "unsupported", "no_mic_permission" or
   * "failed"; lines then come as `onPlaybackLine`. [kind], [dir] and [language] choose the
   * speech-to-text as for the interpreter (interpretHeard). Optional: older builds, iPhone.
   */
  playbackCaptureSupported?(): boolean;
  playbackCaptureStart?(kind: string, dir: string, language: string): Promise<string>;
  playbackCaptureStop?(): void;
  /** Android: which voice is in use: "pocket" or "system". */
  voiceEngine(): 'pocket' | 'system';
  /** Android: the voice decided for this phone, its measured speed and the owner's override. */
  voiceInfo(): VoiceInfo;
  /** Android: the owner's voice setting ("auto" = recommended: decided once by speed). */
  voiceSetChoice(choice: 'auto' | 'pocket' | 'system'): void;
  /** Android: speech speed of spoken answers (1 = normal, 0.5–2). */
  voiceSetRate?(rate: number): void;
  /** Android: QR codes and barcodes in a JPEG (ZXing): JSON array of {format, text}. */
  scanCodes?(path: string): Promise<string>;
  /**
   * A few still pictures from a video, evenly spread, as JPEGs in [outDir] no larger than
   * [maxEdge] px (Android MediaMetadataRetriever, iPhone AVAssetImageGenerator).
   */
  videoFrames?(
    path: string,
    count: number,
    outDir: string,
    maxEdge: number,
  ): Promise<{ durationMs: number; frames: { path: string; atMs: number }[] }>;
  /**
   * Runs JavaScript in a QuickJS with nothing in it (no network, files, timers or console), a
   * time limit and a memory limit. Android only; called only by src/engine/sandbox.ts.
   */
  runJs?(
    code: string,
    timeoutMs: number,
    memoryBytes: number,
  ): Promise<{ ok: boolean; result?: string; error?: string }>;
  /**
   * A web page that needs JavaScript, loaded in a browser view nobody sees and read (Android
   * WebView, iPhone WKWebView): nothing kept, no way into the app, public addresses only, a
   * time limit. Null when it could not be shown. Called only by src/web/render.ts.
   */
  renderPage?(
    url: string,
    userAgent: string,
    timeoutMs: number,
    maxChars: number,
  ): Promise<{ url: string; title: string; html: string; text: string } | null>;
  /**
   * Stills of a video at the given times (ms, at most 64): JPEGs in [outDir] no larger than
   * [maxEdge] px. A time past the end gives no still.
   */
  videoFramesAt?(
    path: string,
    timesMs: number[],
    outDir: string,
    maxEdge: number,
  ): Promise<{ durationMs: number; frames: { path: string; atMs: number }[] }>;
  /**
   * A web page that needs JavaScript, loaded in a browser view nobody sees and read (Android
   * WebView, iPhone WKWebView): nothing kept, no way into the app, public addresses only, a
   * time limit. Null when it could not be shown. Called only by src/web/render.ts.
   */
  renderPage?(
    url: string,
    userAgent: string,
    timeoutMs: number,
    maxChars: number,
  ): Promise<{ url: string; title: string; html: string; text: string } | null>;
  /**
   * A video link read in a player nobody sees (Android WebView, iPhone WKWebView): nothing
   * downloaded or kept, the page can't call the app. [videoPlayerStep] asks the page to run one
   * of a fixed list of steps, [videoPlayerPoll] reads back what it queued as a JSON list. Called
   * only by src/video/player.ts. Start resolves false when the view could not be shown.
   */
  videoPlayerStart?(
    url: string,
    userAgent: string,
    script: string,
    timeoutMs: number,
  ): Promise<boolean>;
  videoPlayerStep?(name: string, argsJson: string): boolean;
  videoPlayerPoll?(): Promise<string>;
  videoPlayerStop?(): void;
  /** Android 11+: the system "Save this network?" sheet for a Wi-Fi QR code; false if not shown. */
  wifiAddNetwork?(ssid: string, password: string | null, security: string): boolean;
  /** Android: long-press app icon shortcuts (Ask, Listen, Camera, Remember this). */
  setAppShortcuts?(): boolean;
  /** Android: language answers are spoken in ("" = the phone's); not English uses the system voice. */
  voiceSetLanguage?(tag: string): void;
  /** Stops processing mic audio (e.g. while Sidekick is speaking). */
  setMicPaused(paused: boolean): void;
  pttStart(): void;
  /**
   * Whether speech-to-text is in memory now (Android; it is let go after a quiet while and loads
   * again with the next listening). Absent on the iPhone and older builds: taken as ready.
   */
  speechAsrReady?(): boolean;
  /** Android: voice chat. The mic stays open (echo cancelled); each line heard is a question, also over the voice. */
  /** Android: the short "listening" cue ('start' | 'stop' | 'turn'); a sound unless silent or Do Not Disturb (then a buzz). Returns what it did. */
  playListenCue?(kind: 'start' | 'stop' | 'turn', soundOn: boolean): string;
  voiceChatStart?(): void;
  voiceChatStop?(): void;
  /** Android: mutes the mic during voice chat (it hears silence; Sidekick's voice goes on). */
  voiceChatMute?(on: boolean): void;
  pttStop(): Promise<{ text: string; voice: number[] | null }>;
  /** Interpreter: push-to-talk for one side ([tag] = that side's language; iPhone hears it). */
  interpretListen?(tag: string): void;
  /**
   * Interpreter: ends the turn and transcribes it. Android: kind "main" (usual speech-to-text),
   * "parakeet" (v3 folder) or "whisper" (folder + language). iPhone: Apple Speech in the tag's
   * language (arguments ignored).
   */
  interpretHeard?(kind: string, dir: string, language: string): Promise<string>;
  /**
   * Android: loads the speech models [interpretHeard] will use (same arguments), on a thread of
   * its own, as the interpreter opens. Returns at once.
   */
  interpretWarm?(kind: string, dir: string, language: string): void;
  /** Android bench: the same on a 16 kHz WAV, with the time it took. */
  interpretHeardWav?(
    wav: string,
    kind: string,
    dir: string,
    language: string,
  ): Promise<{ text: string; ms: number }>;
  /** Android: frees the interpreter's speech model. */
  interpretUnload?(): Promise<void>;
  /** iPhone: Apple's on-device speech hears this language (BCP-47) without the internet. */
  interpretCanHear?(tag: string): boolean;
  /**
   * Android: an offline voice for this language: ready / download / missing, pending (the speech
   * engine isn't bound yet: ask again) or none (no speech engine).
   */
  ttsVoiceStatus?(tag: string): Promise<'ready' | 'download' | 'missing' | 'pending' | 'none'>;
  /**
   * Android: speaks one interpreter sentence in [tag] (BCP-47) after those queued; resolves true
   * once the phone starts saying it, false if it couldn't. Missing on older builds.
   */
  interpretSay?(text: string, tag: string, rate: number): Promise<boolean>;
  /** Android: stops the interpreter's voice now. */
  interpretSpeechStop?(): void;
  /** Android: opens the speech engine's voice downloads. */
  ttsInstallVoices?(): boolean;
  speechWarmUp(): Promise<boolean>;
  /** iPhone: asks for Speech Recognition access (on-device only); true when allowed. */
  speechRequestAccess?(): Promise<boolean>;
  /** Parakeet CPU threads (1-8, default 4); reloads speech-to-text if already loaded. */
  speechSetAsrThreads(threads: number): Promise<boolean>;
  /** Android: speech-to-text build folder (v2 English / v3 multilingual); false if not downloaded. */
  speechSetAsrModel?(dir: string): Promise<boolean>;
  /** Android: the phone's language setting as a BCP-47 tag ("de-AT"). */
  phoneLocale?(): string;
  /** The phone's 24-hour time setting (Android's own switch; on iPhone, from its region). */
  uses24HourClock?(): boolean;
  /** Everything heard since the last call (JSON lines), cleared on read. */
  journalDrain(): string[];
  /**
   * Android: up to 500 lines heard since the last ack, kept on the phone until [journalAck] (a kill
   * while saving hands them out again; replayed > 0: some may be saved already).
   */
  journalTake?(): { lines: string[]; replayed: number };
  /** Android: the last [journalTake] is saved. */
  journalAck?(): void;
  /**
   * Android: sends an answer (status "answer"), or why there is none ("closed", "failed"), back
   * to the watch that asked (onWearAsk gave [node] and [id]).
   */
  wearReply?(node: string, id: string, status: string, text: string): void;
  /** Android: Sidekick holds the phone's assistant role. */
  assistantIsDefault(): boolean;
  /** Android: opens the system "Digital assistant app" settings. */
  openAssistantSettings(): boolean;
  /** Android 13+: asks to add the Ask Quick Settings tile; false if unsupported. */
  requestAddTile(): boolean;
  /** Android: asks the launcher to pin the Ask/Capture widget; false if unsupported. */
  requestAddWidget(): boolean;
  /** Android: the Sidekick voice-typing keyboard is switched on in the phone's keyboard settings. */
  keyboardEnabled?(): boolean;
  /** Android: opens the phone's on-screen keyboard list; false if no such screen opened. */
  openKeyboardSettings?(): boolean;
  /** Two-letter country (SIM, network, then language setting), or null. */
  countryCode(): string | null;
  /** Android: the country of the mobile network the phone is on (no permission, no location), or null. */
  networkCountry?(): string | null;
  /** The words for tomorrow, the parts of the day and the units of time, as JSON. */
  localeWords?(locale: string): string | null;
  /** Every unit of measure's word in a language, as a JSON list. */
  measureWords?(locale: string): string | null;
  /** The currencies' ISO codes, as a JSON list. */
  currencyCodes?(): string | null;
  /** Every country's names in a language, by ISO code, as a JSON object of lists. */
  countryNames?(locale: string): string | null;
  /** Android: the country of the SIM card, or null. */
  simCountry?(): string | null;
  /** Android: the connection in use is unmetered (not mobile data, not a metered hotspot). */
  networkUnmetered?(): boolean;
  /** Developer check: transcribe a 16 kHz WAV and test it for the wake word. */
  debugTranscribe(wavPath: string): Promise<{ text: string; wake: boolean }>;
  /** Developer check: speak text with the system voice into a WAV file. */
  debugSay(text: string, path: string, voice?: number | null): Promise<string>;
  /** Developer check: voiceprint of a WAV file. */
  debugVoiceprint(wavPath: string): Promise<number[] | null>;
  /** Developer check: offline English system voices, in the order debugSay indexes them. */
  debugVoices(): Promise<string[]>;
  /** Developer check: play a sound file through the speaker; resolves when finished. */
  debugPlay(path: string, delayMs?: number | null): Promise<boolean>;
  /** Normalised text embeddings (EmbeddingGemma 2), [dims] long each. */
  embed(modelPath: string, texts: string[], dims: number): Promise<number[][]>;
  /** Normalised photo embeddings in the same space as [embed] (needs the text+vision model). */
  embedImages(modelPath: string, photoPaths: string[], dims: number): Promise<number[][]>;
  /**
   * Android: the unit vector (512 numbers) of a question's 77 CLIP token ids from the fast text
   * model, in the space of the live frames' fast vectors (FastEmbedder.kt).
   */
  embedTextFast(modelPath: string, ids: number[]): Promise<number[]>;
  /**
   * Android: a picture file's fast vector (512 int8 numbers, as frames_vec2 stores) from the fast
   * vision model; null when it can't be read. For a shared video's pictures (shared-doc.ts).
   */
  embedImageFast(modelPath: string, path: string): Promise<number[] | null>;
  embedUnload(): Promise<void>;
  /**
   * Phone search: a small upright JPEG copy of an allowed photo (Android: content:// or file://;
   * iPhone: "ph://<id>" from Photos, never downloaded from iCloud) at most [maxEdge] px, with its
   * EXIF/library date and place. Null when it can't be read (deleted, no access, only in iCloud).
   */
  galleryPrepare?(
    ref: string,
    maxEdge: number,
    outPath: string,
  ): Promise<{
    path: string;
    width: number;
    height: number;
    lat?: number | null;
    lon?: number | null;
    takenAt?: number | null;
  } | null>;
  /** Android: opens a found photo or file in the phone's own app; false if none can. */
  openDocument?(ref: string, mime: string | null): boolean;
  /**
   * The camera behind the Ask screen's preview ([front] side, [lens] main / wide / tele): what it
   * can do (ask-camera-logic.ts CameraAbilities); null when it can't be reached.
   */
  askCameraInfo?(
    front: boolean,
    lens: string,
  ): Promise<{
    lenses: string[];
    minZoom: number;
    maxZoom: number;
    torch: boolean;
    exposure: boolean;
    focus: boolean;
  } | null>;
  /** Sets its zoom (on top of the lens) and brightness ([exposure] of [steps] either way). */
  askCameraApply?(
    front: boolean,
    lens: string,
    zoom: number,
    exposure: number,
    steps: number,
  ): Promise<boolean>;
  /** Focuses and measures the light at a point of the upright preview (0–1 from its top left). */
  askCameraFocus?(front: boolean, lens: string, x: number, y: number): Promise<boolean>;
  /** A photo's size in px as it is seen upright; null if it can't be read. */
  imageSize(path: string): { width: number; height: number } | null;
  /**
   * A part of a photo ([x], [y], [w], [h]: fractions of the upright photo, from the top left)
   * cut from the original's own pixels into a JPEG at [outPath], at most [maxEdge] px: a closer
   * look at something small. width / height: the cut's size; fullWidth / fullHeight: the photo's.
   */
  imageRegion(
    path: string,
    x: number,
    y: number,
    w: number,
    h: number,
    maxEdge: number,
    outPath: string,
  ): Promise<{
    path: string;
    width: number;
    height: number;
    fullWidth: number;
    fullHeight: number;
  } | null>;
  /** Text lines read from a photo (PP-OCRv6 small, Android), top to bottom, with confidences. */
  ocrPhoto(
    detPath: string,
    recPath: string,
    dictPath: string,
    photoPath: string,
  ): Promise<{ lines: string[]; scores: number[]; ms: number }>;
  ocrUnload(): Promise<void>;
  /**
   * Android: a light edit of a photo into a new file (rotate, flip, crop, grayscale, enhance,
   * background with the U²-Netp model at [segModelPath], erase with MI-GAN and upscale with
   * Real-ESRGAN, whose model also comes in [segModelPath]). Undefined on iPhone (not built yet).
   */
  photoEdit?(
    photoPath: string,
    op: string,
    args: Record<string, string | number | number[][]>,
    segModelPath: string | null,
  ): Promise<{ path: string; width: number; height: number; ms: number; segMs: number }>;
  photoEditUnload?(): Promise<void>;
  /**
   * A photo upright, small and grey (one byte a pixel, base64), for finding a page's corners in
   * JS (src/files/doc-edges.ts).
   */
  pageGray?(
    path: string,
    maxEdge: number,
  ): Promise<{ width: number; height: number; pixels: string }>;
  /**
   * The page in a photo pulled straight into a JPEG at [outPath]. [numbers]: its four corners
   * as fractions of the photo (x, y, clockwise from the top left), then the page's width and
   * height in pixels, the brightness that becomes black and the one that becomes white (0–255),
   * and the largest edge to write.
   */
  pageStraighten?(
    path: string,
    numbers: number[],
    outPath: string,
  ): Promise<{ path: string; width: number; height: number }>;
  /**
   * Paints plain shapes (src/files/draw-ops.ts, as JSON) on white into a PNG at [outPath], with
   * the phone's own fonts. What to draw is decided in JS (a chart: src/files/chart.ts).
   */
  drawPicture?(ops: string, width: number, height: number, outPath: string): Promise<string>;
  /**
   * Android 10+: copies the file at [path] into the Downloads folder as [name] with no picker, and
   * returns its content address; null when the phone cannot (the app then asks for a folder).
   */
  saveToDownloads?(path: string, name: string, mime: string): Promise<string | null>;
  /**
   * Android: one request to the user's own mailbox over IMAP and SMTP (mail/Mail.kt), as JSON in
   * and JSON out (src/integrations/mail.ts builds both). Undefined on iPhone.
   */
  mailRun?(request: string): Promise<string>;
  /** Android: whether this phone's CPU can make pictures (64-bit ARM with dot product, FP16). */
  pictureSupported?(): boolean;
  /**
   * Android: one 512x512 picture from [prompt] (SDXS-512 at [modelPath], TAESD decoder), saved as
   * a PNG in the app's files. Progress as onPicture events; rejects with "cancelled" after
   * pictureStop. Undefined on iPhone (not yet).
   */
  pictureMake?(
    modelPath: string,
    taesdPath: string | null,
    prompt: string,
    seed: number,
  ): Promise<{ path: string; width: number; height: number; ms: number }>;
  pictureStop?(): void;
  pictureUnload?(): Promise<boolean>;
  /** Android: whether this phone can read a PDF's embedded text (else every page needs OCR). */
  pdfCanReadText(): boolean;
  /** Android: a PDF's page count and page [index]'s embedded text (null if unreadable here). */
  pdfPageText(uri: string, index: number): Promise<{ pages: number; text: string | null }>;
  /** Android: page [index] rendered at 1600 px and OCR'd (PP-OCRv6), lines top to bottom. */
  pdfPageOcr(
    uri: string,
    index: number,
    detPath: string,
    recPath: string,
    dictPath: string,
  ): Promise<{ lines: string[]; ms: number }>;
  llmCancel(): void;
  /** Drops the last turn sent with `undoable` from the chat; false when there is none. */
  llmUndoLast(): boolean;
  llmIsLoaded(): boolean;
  /**
   * Whether the chat model and the memory-search model can't be in memory together now (small
   * phone, or little memory left). Missing on builds before it (residency.ts uses the RAM rule).
   */
  modelsMustBeAlone?(): boolean;
  llmUnload(): Promise<void>;
  /** Android: whether the user allowed Sidekick's notification listener in system settings. */
  notificationAccessGranted(): boolean;
  /** Android: opens the system screen where notification access is allowed. */
  openNotificationAccessSettings(): void;
  /** Android: keep (true) or ignore (false) new notifications; off by default. */
  notificationsSetCapture(enabled: boolean): void;
  /** Android: notifications kept since the last call (JSON lines), cleared on read. */
  notificationsDrain(): string[];
  /**
   * Android, "Read the screen text" (the opt-in read-only accessibility service). Missing on
   * builds before it. screenServiceBuilt: the service is in this build's manifest (store builds
   * leave it out until Play's declaration is filed). screenServiceState: Android's switch, whether
   * it runs, whether the phone blocks it (Advanced Protection), and the pause time (ms).
   */
  screenServiceBuilt?(): boolean;
  screenServiceState?(): {
    enabled: boolean;
    connected: boolean;
    blocked: boolean;
    pausedUntil: number;
  };
  screenOpenAndroidSettings?(): void;
  /** The user's choices the service obeys: consent, screen memory, pause time (ms), excluded apps (JSON list). */
  screenSetConfig?(
    consent: boolean,
    memory: boolean,
    pausedUntil: number,
    excludedJson: string,
  ): void;
  screenPause?(until: number): void;
  /** One read of the app in front, as JSON: {text, status, pkg, at}. */
  screenRead?(): Promise<string>;
  /** Screen memory: text kept since the last call (JSON lines), cleared on read. */
  screenDrain?(): string[];
  screenClearPending?(): void;
  /** A reply draft the Sidekick keyboard offers (typed only when the user taps Insert). */
  keyboardOfferDraft?(text: string): void;
  /**
   * Android: live camera memory on (needs the camera permission; call while the app is visible).
   * Runs in the listening service; frames are embedded natively and appear in cameraFramesDrain().
   */
  cameraStart(config?: CameraConfig): boolean;
  /** New settings for the running camera (restarts it briefly) or the next start. */
  cameraConfigure(config?: CameraConfig): void;
  cameraStop(): void;
  /** Pause / resume filming without stopping the service (the notification has the same buttons). */
  cameraPause(paused: boolean): void;
  cameraStatus(): CameraStatus;
  /** Hold (true) frame embedding while answering; frames are still saved and embedded after. */
  cameraHold(hold: boolean): void;
  /** Embedded keyframes since the last call (JSON lines, see FrameJournalEntry), cleared on read. */
  cameraFramesDrain(max?: number | null): string[];
  /** The newest [n] frames, oldest first (live while the camera runs, else recent keyframes). */
  cameraLatestFrames(n: number): FrameRef[];
  /** Finished video files overlapping the window, each with where to start and how long. */
  cameraVideoBetween(fromMs: number, toMs: number): Promise<VideoSlice[]>;
  /** Up to [n] keyframes [spacingMs] apart around [atMs], oldest first. */
  cameraFramesAround(atMs: number, n: number, spacingMs: number): Promise<FrameRef[]>;
  /**
   * Android: the wake word was heard (or push-to-talk began) at atMs (null = now). The listening
   * loop calls this itself; it keeps a frame from that moment and holds background work.
   */
  cameraMarkWake(atMs?: number | null): void;
  /**
   * Android: about n frames from around a question's wake time (0 = the last wake), as files,
   * oldest first. From the last 30 s of frames while the camera runs, else the nearest keyframes.
   */
  cameraFramesAt(atMs: number, n: number): FrameRef[];
  /** Android: up to n of the last 30 s of frames between two times, spread, as files, oldest first. */
  cameraRingFrames(fromMs: number, toMs: number, n: number): FrameRef[];
  /**
   * Android: one small picture a second from the last hour between two times (at most n, spread;
   * all when n <= 0), oldest first, each with how much it changed since the one before (0..1).
   */
  cameraGlances(fromMs: number, toMs: number, n: number): (FrameRef & { change: number })[];
  /** The glances between two times most like a fast (TinyCLIP) vector, best first (Android). */
  cameraGlancesNear?(
    q: number[],
    fromMs: number,
    toMs: number,
    k: number,
  ): Promise<(FrameRef & { change: number; sim: number })[]>;
  /**
   * Android: one video file of what happened between two times, from padBeforeMs before it to a
   * couple of seconds after (segments joined without re-encoding); null when no video covers it.
   */
  cameraClipBetween(fromMs: number, toMs: number, padBeforeMs: number): Promise<ClipFile | null>;
  /** Android: the lenses this phone really offers to apps (a lens it keeps to itself is not listed). */
  cameraLenses(): CameraLensInfo[];
  /** Camera storage per kind, plus free / total / reserve bytes. */
  cameraStorageUsage(): Promise<CameraStorage>;
  /** Heat, battery and memory right now. */
  deviceState(): DeviceState;
  /** Android: connected USB (UVC) cameras. */
  usbCameraList(): { name: string; permission: boolean }[];
  /** Android: use the first USB camera (asks permission; needs CAMERA granted). False if none. */
  usbCameraOpen(width: number, height: number, fps: number): boolean;
  /** Android: back to the phone camera, and don't reopen the USB camera on plug-in. */
  usbCameraUsePhone(): void;
  /** Android: the USB camera mode in use, or null. */
  usbCameraMode(): { width: number; height: number; fps: number; mjpeg: boolean } | null;
  /** Android: audio inputs/outputs and which are in use. */
  audioDevices(): AudioDevices;
  /** Android: headphones (wired / Bluetooth / USB headset) are connected. */
  headphonesOn(): boolean;
  // iPhone only: HealthKit, read-only (ios/Health.swift; src/integrations/health.ts). Android
  // reads Health Connect through the integrations module.
  healthStatus?(): string;
  healthAllowed?(kind: string): Promise<boolean>;
  healthRequest?(kind: string): Promise<boolean>;
  healthRead?(kind: string, from: number, to: number): Promise<string>;
  /** iPhone only: the next share left by the Share sheet's Sidekick (ios/ShareInbox.swift): JSON SharedItem. */
  shareTake?(): string | null;
  // iPhone only: Apple Home (ios/HomeKit.swift; src/integrations/homekit.ts).
  homeKitStatus?(): string;
  homeKitList?(): Promise<string>;
  homeKitWrite?(id: string, name: string, value: number): Promise<boolean>;
  homeKitRunScene?(id: string): Promise<boolean>;
  // iPhone only: the Music app (ios/Music.swift; src/integrations/media-apps.ts).
  musicStatus?(): string;
  musicRequest?(): Promise<boolean>;
  musicPlay?(query: string): Promise<string | null>;
  musicCommand?(cmd: string, seconds: number): boolean;
  musicNow?(): string | null;
  // iPhone only: photos and files to other people through Messages, Mail and the share sheet
  // (ios/Share.swift; src/integrations/share.ts). Each answers sent, cancelled, failed or
  // unavailable when its screen closes. Android uses the integrations module (Share.kt).
  shareCapabilities?(): { text: boolean; mail: boolean };
  shareText?(to: string | null, body: string, paths: string[]): Promise<string>;
  shareMail?(to: string, subject: string, body: string, paths: string[]): Promise<string>;
  shareSheet?(paths: string[], text: string): Promise<string>;
  /** iPhone: Google sign-in in Apple's sheet (GoogleSignIn.swift); the redirect address, "" if closed. */
  googleAuthSession?(url: string, scheme: string): Promise<string>;
  /** Android: pin an input/output by key (null = recommended). */
  audioSetOverride(input: string | null, output: string | null): void;
  /** Android: a button-press ask started/ended (allows the Bluetooth headset mic meanwhile). */
  audioSetAsking(on: boolean): void;
  /** Android: can two mics record at once (headset + USB camera)? Run with Listen off. */
  audioProbeSplit(): Promise<SplitAudioProbe>;
  /** Android: receive the headset / Bluetooth button (walk mode). */
  mediaButtonsEnable(on: boolean): void;
  /** The volume keys take a shot (event onVolumeShutter) while on: the camera screen is open. */
  volumeShutterEnable(on: boolean): void;
}

const native = requireNativeModule<SidekickNativeModule>('SidekickNative');

/** On iPhone, Android-only calls answer "not available" instead of throwing (ios-fallbacks.ts). */
export default Platform.OS === 'ios' ? withIosFallbacks(native) : native;
