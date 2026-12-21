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
