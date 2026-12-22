/**
 * Ways into Sidekick from outside the app. Android: the phone's assistant gesture ("ask about my
 * screen"), the Quick Settings tile, the home-screen widget and the app icon's shortcuts. iPhone:
 * the home-screen and lock-screen widgets (targets/widgets). Native code opens
 * `sidekick://?entry=<kind>&t=<time>`; Expo Router hands the query to the home screen.
 *
 * The screenshot itself never travels in the link (any app can open a link): the assistant
 * session stores it under ASSIST_KEY in the app's own settings, and we read it from there.
 */

/**
 * listen: ask by voice; capture: Remember this; camera: live camera; listenmode: Listen on;
 * interpret: the interpreter (the app icon's shortcut); look: "What am I looking at?" (iPhone
 * App Intents and widgets). From iPhone App Intents only (app-intents.ts, never from a link):
 * ask: a typed or spoken question; note: "Add a note" (text saved as a note in Sidekick);
 * remember: "Remember this" (text saved as a fact).
 */
export type EntryKind =
  | 'listen'
  | 'capture'
  | 'screen'
  | 'camera'
  | 'listenmode'
  | 'interpret'
  | 'ask'
  | 'look'
  | 'note'
  | 'remember';

export type EntryRequest = {
  kind: EntryKind;
  nonce: string;
  text?: string;
  /**
   * An ask from the Shortcuts action "Ask Sidekick and get the answer": the token its answer is
   * handed back under (app-intents-logic.ts answerKey), so the Shortcut can use the text.
   */
  reply?: string;
};

export type ScreenGrab = {
  /** JPEG in the app's cache, or null when the screenshot was blocked (secure app, setting off). */
  shot: string | null;
  /** Text read from the screen's views (may be empty). */
  text: string;
  at: number;
  /** A picture shared into Sidekick from another app (share sheet), not a screenshot. */
  shared?: boolean;
  /** The user picked a part of the screenshot: [shot] is that part, and [text] is left empty. */
  cropped?: boolean;
  /** Read by the screen-text service on a spoken ask (not attached to the question yet). */
  fromService?: boolean;
  /**
   * The screen under the assist key was Sidekick's own (its chat): not attached to the question.
   * A question said over the chat went out as "about your screen" with a picture of the chat
   * (Pixel 5, 21 Dec).
   */
  own?: boolean;
};

/** Native key (SharedPreferences "sidekick") with the latest screen grab as JSON. */
export const ASSIST_KEY = 'assist.last';

export const SCREEN_QUESTION = "What's on my screen?";

/** Asked when a shared picture is sent with an empty composer. */
export const SHARED_QUESTION = "What's in this picture?";

/**
 * A grab older than this is stale (e.g. left over from an earlier launch). It lives as long as
 * the kept view (recent-view-logic VIEW_LIFE_MS, 2 hours): a screenshot is something to come
 * back to ("what was on that screenshot"), not only something to ask about within minutes.
 */
export const SCREEN_MAX_AGE_MS = 2 * 3_600_000;

/**
 * Whether the screenshot asked about stays attached after its request: only when that request did
 * not get an answer (it failed, or was stopped before one), so Try again still has it. An
 * answered screen is spent: left attached, every later request re-read it (the screen's text, ~5-7 s
 * on a Pixel 5) and was sorted as a question about the screen, and the chat's history was read
 * in again (~26-30 s, Pixel 5, 15 Dec). A reply about it later finds the picture through the
 * chat's last picture and the kept view (chat-photo-follow.ts, recent-view.ts), as a photo does.
 */
export const screenStaysAfter = (o: { answered: boolean; failed: boolean }): boolean =>
  !o.answered || o.failed;

/** Kinds a link may ask for. A question never travels in a link (any app can open one). */
const KINDS: readonly EntryKind[] = [
  'listen',
  'capture',
  'screen',
  'camera',
  'listenmode',
  'interpret',
  'look',
];

type Params = Record<string, string | string[] | undefined>;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** The entry request in a route's search params, or null. */
export function parseEntry(params: Params): EntryRequest | null {
  const kind = first(params.entry);
  if (!kind || !(KINDS as readonly string[]).includes(kind)) return null;
  return { kind: kind as EntryKind, nonce: first(params.t) ?? kind };
}

/** Only screenshots the assistant session wrote into our own cache are accepted. */
export function isAssistShot(path: string): boolean {
  return /\/cache\/assist\/shot-\d+\.jpg$/.test(path) && !path.includes('..');
}

/** Parses the stored screen grab; null if missing, malformed or stale. */
export function parseScreenGrab(json: string | null, now = Date.now()): ScreenGrab | null {
  if (!json) return null;
  let v: unknown;
  try {
    v = JSON.parse(json);
  } catch {
    return null;
  }
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const at = typeof o.at === 'number' ? o.at : NaN;
  if (!Number.isFinite(at) || now - at > SCREEN_MAX_AGE_MS || at - now > 60_000) return null;
  const shot = typeof o.shot === 'string' && isAssistShot(o.shot) ? o.shot : null;
  const text = typeof o.text === 'string' ? o.text : '';
  if (!shot && !text.trim()) return null;
  return { shot, text, at, ...(o.own === true ? { own: true } : {}) };
}

/** Short note stored with a saved screenshot so it can be found by searching memory. */
export function screenNote(text: string, max = 400): string | null {
  const t = text.replace(/\s+/g, ' ').trim();
  if (!t) return null;
  return `Screen: ${t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t}`;
}

/**
 * The question sent with a screenshot. When there is no screenshot, the screen's text stands in
 * for it (capped, since every prompt token delays the first word).
 */
export function screenQuestion(question: string, grab: ScreenGrab, maxText = 1500): string {
  const q = question.trim() || SCREEN_QUESTION;
  if (grab.shot) return q;
  const t = grab.text.replace(/\s+/g, ' ').trim().slice(0, maxText).trimEnd();
  return `${q}\n\nText on my screen: ${t}`;
}

/**
 * Whether the home screen can act on an entry yet: at once, but for a capture, which needs the
 * camera up. None waits for the model: the microphone, the camera and Listen don't use it, and
 * a question asked while it loads (or while another is answered) waits its turn in the chat
 * (send-queue.ts). Before, a tile or widget "ask by voice" on a cold start opened the app and
 * the microphone came on only once the model had loaded.
 */
export function entryReady(
  kind: EntryKind,
  s: { cameraOn: boolean; cameraReady: boolean },
): boolean {
  if (kind === 'capture') return !s.cameraOn || s.cameraReady;
  return true;
}

/** Hands-free listening (tile, widget, assistant) stops by itself after this long. */
export const HANDS_FREE_MAX_MS = 12_000;
