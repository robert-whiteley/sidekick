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
}): boolean {
  return (
    o.continuesChat && o.usedPicture && o.pictureKept && !o.photoNow && !o.liveCamera && !o.isolated
  );
}
