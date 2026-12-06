/**
 * The timeline contract: the types every part of live video memory shares (capture, frame
 * understanding, recall, link videos, answer cards). Tables are in db.ts (TIMELINE_SCHEMA), the
 * functions that read and write them in timeline.ts. One clock for everything: epoch ms, the
 * `at` of a moment; frames, speech and notes are rows on it.
 */

/** Where a frame came from. */
export type FrameSrc = 'phone' | 'usb' | 'ios' | 'link' | 'file';

/** Why a video's words are what they are: its own captions, the platform's, none, or heard by Sidekick. */
export type VideoCaptions = 'official' | 'auto' | 'none' | 'speech';

export type VideoKind = 'youtube' | 'web' | 'file';

export type VideoState = 'new' | 'captions' | 'frames' | 'done' | 'failed' | 'cancelled';

/** A frame the capture side hands over: becomes a moment (kind 'frame') plus a frame_meta row. */
export type FrameInput = {
  at: number;
  /** The kept picture: the full-resolution still when text was seen, else the 640 px keyframe. */
  path: string | null;
  /** The 320 px thumbnail (kept longest). */
  thumb?: string | null;
  src: FrameSrc;
  lens?: string | null;
  w?: number | null;
  h?: number | null;
  sharp?: number | null;
  dark?: number | null;
  motion?: number | null;
  /** Normalised text read from the frame; '' = read, none; undefined = not read yet. */
  ocrText?: string | null;
  /** JSON of [[x, y, w, h, text], …]. */
  ocrBoxes?: string | null;
  /** JSON of [{cls, score, box, track}]. */
  objects?: string | null;
  caption?: string | null;
  /** Frames of a link or file video: which video and the second (in ms) they are from. */
  videoSource?: number | null;
  videoMs?: number | null;
  lat?: number | null;
  lon?: number | null;
  place?: string | null;
  /** The EmbeddingGemma vector (photos_vec), when it already exists. */
  vector?: number[] | null;
  /** The fast model's vector (frames_vec2), when it exists. */
  vec2?: number[] | null;
};

export type FrameRef = {
  momentId: number;
  at: number;
  path: string | null;
  thumb: string | null;
  sim?: number;
  ocrText?: string;
  caption?: string;
  source: 'live' | 'video';
  videoMs?: number;
};

export type SpeechLine = { at: number; speaker: string | null; text: string };

/** Everything known about a stretch of time: what was seen, what was heard, where. */
export type EpisodeBundle = {
  window: { from: number; to: number };
  frames: FrameRef[];
  lines: SpeechLine[];
  place: string | null;
  hasVideo: boolean;
  clip?: { from: number; to: number };
};

/** What an answer attaches: a photo, a clip or a strip of frames. */
export type AnswerMedia = {
  kind: 'photo' | 'clip' | 'strip';
  at: number;
  endAt?: number;
  frames: FrameRef[];
  sourceUrl?: string;
  tSec?: number;
};

export type SceneRow = {
  id: number;
  startAt: number;
  endAt: number;
  place: string | null;
  lat: number | null;
  lon: number | null;
  keyMomentId: number | null;
  nFrames: number;
  caption: string | null;
  kind: 'live' | 'video';
};

export type VideoSourceRow = {
  id: number;
  kind: VideoKind;
  url: string | null;
  title: string | null;
  channel: string | null;
  durationMs: number | null;
  ingestedAt: number;
  captions: VideoCaptions;
  state: VideoState;
  framesDone: number;
  error: string | null;
};

/** A caption or speech chunk of a video, with its place in the video. */
export type VideoSegmentInput = {
  sourceId: number;
  tStartMs: number;
  tEndMs: number;
  text: string;
  /** When it was read (moments.at); defaults to now. */
  at?: number;
};
