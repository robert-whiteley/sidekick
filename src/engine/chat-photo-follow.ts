/**
 * A reply to an exchange about a picture ("Is there a red one, and if not, what colours are
 * they?" after "How many coats are there here?") is about that picture: it is looked at again,
 * and neither the camera's timeline nor memory is searched for it. Build 32 searched, pasted an
 * old market photo three times and answered from it. The model says whether the request replies
 * to the chat's last exchange (continuesChat); this only says what such a reply is then about.
 * Pure; tested in __tests__/chat-photo-follow-test.ts.
 */
export function followsChatPhoto(o: {
  /** The model said the request replies to the chat's last exchange. */
  continuesChat: boolean;
  /** That exchange was about a picture. */
  usedPicture: boolean;
  /** The picture is still kept for another look. */
  pictureKept: boolean;
  /** A photo is sent with this request (it is the subject, nothing to carry over). */
  photoNow: boolean;
  /** The live camera is on: its view is a fresh source the model may choose. */
  liveCamera: boolean;
  /** A routine's or a split part's request has no chat behind it. */
  isolated: boolean;
  /** The request asks to see what was seen (asksToSee): it searches the kept frames again. */
  asksToSee?: boolean;
}): boolean {
  return (
    !o.asksToSee &&
    o.continuesChat &&
    o.usedPicture &&
    o.pictureKept &&
    !o.photoNow &&
    !o.liveCamera &&
    !o.isolated
  );
}

/** The tools that read the camera: its view now, its frames over time, the last photo taken. */
const CAMERA_TOOLS = new Set(['look_now', 'look', 'last_photo']);

/**
 * A camera tool picked for a reply to an exchange about a picture ([followsChatPhoto]): the reply
 * is about that picture, so the pick is answered from it and no camera tool runs. The sorter
 * read a question about a detail of the photo just sent as a look at the camera (expect bench,
 * 15 to 20 Dec: look_now for such follow-ups). Settled by the chat's state, never the request's
 * words.
 */
export function cameraPickAnswersChatPhoto(
  tool: string | null,
  o: Parameters<typeof followsChatPhoto>[0],
): boolean {
  return !!tool && CAMERA_TOOLS.has(tool) && followsChatPhoto(o);
}

/**
 * An attachment that is only pictures (one photo, or a set of photos) stops being what the chat is
 * about once a newer photo is sent: a follow-up ("Is there a red one?") is about the newest photo,
 * not the set before it (emulator, two photos then a photo of coats: the colours question was
 * answered about the earlier house). A file, document, recording, video or page stays attached
 * until it is closed, whatever else is sent.
 */
export function supersededByPhoto(
  att: { kind: string; at: number; photos?: string[]; sections?: unknown[] } | null,
  photoSentAt: number,
): boolean {
  if (!att || photoSentAt <= att.at) return false;
  if (att.kind === 'image') return true;
  return att.kind === 'set' && !!att.photos?.length && att.photos.length === att.sections?.length;
}

/**
 * Whether a message sent right after an answer about a picture asks to be shown that picture. It was
 * looked for again among all the kept ones, by the words of the question before, and an almost black
 * one came up; or the model said it cannot show pictures (Pixel 5, 27 Dec). The picture is state, so
 * the app shows that very one. One letter, in any language; bench: bench/llm/showpicture.ts.
 */
const showCase = (question: string) => `Message: "${question}"\nLetter:`;

// The worked cases are made up; none is a bench case or a request from a phone run.
export const SHOW_SYSTEM =
  'You do not answer messages. A phone assistant has just answered a question about a picture, and ' +
  'the person sends a message. Say with one letter what it asks for. It may be in any language.\n' +
  'A: to be shown that picture itself, on the screen\n' +
  'B: anything else: a question about the picture or what the camera sees, another picture, something to do\n\n' +
  [
    ['Show me the photo you mean', 'A'],
    ['What is that thing on the left?', 'B'],
    ['Ich möchte das Bild sehen', 'A'],
    ['Is it open?', 'B'],
    ['Can you make it out?', 'B'],
    ['Déjame ver la imagen', 'A'],
    ['Show me what you saw yesterday', 'B'],
    ['Montre voir', 'A'],
    ['What do you see now?', 'B'],
    ['Read out the label', 'B'],
    ['Let me have a look at it', 'A'],
    ['Send it to Ana', 'B'],
  ]
    .map(([q, x]) => `${showCase(q)} ${x}`)
    .join('\n\n');

export const SHOW_TOKENS = 2;

export const showPrompt = (question: string) =>
  showCase(question.length > 200 ? `${question.slice(0, 200)}…` : question);

/**
 * The same beside the question before, asked only after a yes: two questions about the picture of 20
 * were read as requests to see it by the first reading alone (showpicture bench, 27 Dec).
 */
export const showAfterPrompt = (question: string, before: string) =>
  `Message: "${question.slice(0, 200)}" (said right after "${before.slice(0, 120)}")\nLetter:`;

/** True only for a clear A. */
export const parseShow = (reply: string): boolean => /^\W*A\b/.test(reply.normalize('NFKC'));

/** The picks such a request strays to: the camera's tools, and a search of the phone. */
export const SHOW_PICKS: ReadonlySet<string> = new Set([...CAMERA_TOOLS, 'find_on_phone']);
