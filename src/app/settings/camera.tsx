import { captionMode } from '@/memory/photo-text';
import {
  AUDIO_KEEP_OPTIONS,
  FPS_OPTIONS,
  FRAME_WINDOW_OPTIONS,
  VIDEO_KEEP_OPTIONS,
} from '@/engine/device-profile';
import { IPHONE, onIphone } from '@/engine/platform-text';
import { keepEstimates } from '@/engine/storage-monitor';
import type { ImageDetail } from '@/engine/settings';
import { daysLabel, hoursLabel } from '@/features/settings/choice-logic';
import { DevicesSection } from '@/features/settings/DevicesSection';
import { ListeningSection } from '@/features/settings/ListeningSection';
import { Page } from '@/features/settings/Page';
import { st } from '@/features/settings/registry-text';
import { ChoiceRow, Row, Section } from '@/features/settings/ui';
import { useSettings } from '@/features/settings/useSettings';
import { t } from '@/i18n';
import { AppText } from '@/ui';

export default function CameraAudioSettings() {
  const { s, rec, set } = useSettings();
  if (onIphone())
    return (
      <Page title="Camera & audio">
        <Section title="Camera memory">
          <AppText>{t(IPHONE.liveCameraSettings)}</AppText>
        </Section>
        <ListeningSection part="listening" />
      </Page>
    );
  // What each choice would use and whether it fits (storage.ts), from this phone's own use.
  const videoLines = keepEstimates('video', VIDEO_KEEP_OPTIONS);
  const audioLines = keepEstimates('audio', AUDIO_KEEP_OPTIONS);
  return (
    <Page title="Camera & audio">
      <DevicesSection />
      <Section title="Camera memory">
        <ChoiceRow<'back' | 'front'>
          {...st('camera_lens')}
          options={[
            { value: 'back', label: 'Back' },
            { value: 'front', label: 'Front' },
          ]}
          value={s.cameraLens === 'front' ? 'front' : null}
          recommended="back"
          onChange={(v) => set({ cameraLens: v ?? 'back' })}
        />
        <ChoiceRow
          {...st('frames_per_second')}
          options={FPS_OPTIONS.map((v) => ({ value: v, label: `${v}` }))}
          value={s.fps}
          recommended={rec.fps}
          onChange={(v) => set({ fps: v })}
        />
        <ChoiceRow
          {...st('frames_per_question')}
          options={FRAME_WINDOW_OPTIONS.map((v) => ({ value: v, label: `${v}` }))}
          value={s.frameWindow}
          recommended={rec.frameWindow}
          onChange={(v) => set({ frameWindow: v })}
        />
        <ChoiceRow<ImageDetail>
          {...st('image_detail')}
          options={[
            { value: 'low', label: 'Low' },
            { value: 'medium', label: 'Medium' },
            { value: 'high', label: 'High' },
          ]}
          value={s.imageDetail}
          recommended={rec.imageDetail}
          onChange={(v) => set({ imageDetail: v })}
        />
        <Row
          {...st('film_when_locked')}
          value={s.cameraWhileLocked !== false}
          onChange={(v) => set({ cameraWhileLocked: v })}
        />
        <Row
          {...st('camera_low_power')}
          value={s.cameraLowPower === true}
          onChange={(v) => set({ cameraLowPower: v })}
        />
        <ChoiceRow
          {...st('describe_camera_frames')}
          options={[
            { value: 'off', label: 'Off' },
            { value: 'charging', label: 'While charging' },
            { value: 'always', label: 'On battery too' },
          ]}
          value={captionMode(s.captionFrames)}
          recommended="charging"
          onChange={(v) => set({ captionFrames: v ?? 'charging' })}
        />
      </Section>
      <Section title="Keep">
        <ChoiceRow
          {...st('keep_video')}
          options={VIDEO_KEEP_OPTIONS.map((h) => ({
            value: h,
            label: hoursLabel(h),
            supporting: videoLines[h],
          }))}
          value={s.videoKeepHours}
          recommended={rec.videoKeepHours}
          onChange={(v) => set({ videoKeepHours: v })}
        />
        <ChoiceRow
          {...st('keep_audio')}
          options={AUDIO_KEEP_OPTIONS.map((d) => ({
            value: d,
            label: daysLabel(d),
            supporting: audioLines[d],
          }))}
          value={s.audioKeepDays}
          recommended={rec.audioKeepDays}
          onChange={(v) => set({ audioKeepDays: v })}
        />
      </Section>
      <ListeningSection part="listening" />
    </Page>
  );
}
