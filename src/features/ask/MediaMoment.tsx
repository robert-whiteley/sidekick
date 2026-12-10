import { MomentPlayer } from '@/features/media/MomentPlayer';

import { ClipStrip } from './ClipStrip';
import type { ChatMedia } from './chat-logic';
import { SeenCard } from './SeenCard';
import { VideoSourceCard } from './VideoSourceCard';

/**
 * A stored moment inside the chat, drawn by what it is: a link video's passage, a strip of
 * pictures, a speech clip, or a picture or clip of the camera with its time and place.
 */
export function MediaMoment({
  media,
  topic,
  plain,
  onStopVideo,
  onForgetVideo,
}: {
  media: ChatMedia;
  topic?: string;
  /** A picture the user sent: shown as it is, with no time or place label. */
  plain?: boolean;
  onStopVideo?: (m: ChatMedia) => void;
  onForgetVideo?: (m: ChatMedia) => void;
}) {
  if (media.kind === 'link')
    return (
      <VideoSourceCard
        media={media}
        onStop={onStopVideo ? () => onStopVideo(media) : undefined}
        onForget={onForgetVideo ? () => onForgetVideo(media) : undefined}
      />
    );
  if (media.kind === 'strip') return <ClipStrip media={media} topic={topic} />;
  if (media.kind === 'audio')
    return <MomentPlayer momentAt={media.momentAt} kind="audio" path={media.path} topic={topic} />;
  // A picture with no time of its own (momentAt 0: one Sidekick drew) has nothing to label.
  if (plain || !media.momentAt)
    return (
      <MomentPlayer
        momentAt={media.momentAt}
        kind="photo"
        path={media.path}
        topic={topic}
        actions={!plain}
      />
    );
  return <SeenCard media={media} topic={topic} />;
}
