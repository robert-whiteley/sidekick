import { Image, ScrollView, Share, StyleSheet, View } from 'react-native';

import { currentLanguage, t } from '@/i18n';
import { type Attachment } from '@/engine/shared-doc-logic';
import {
  AppText,
  Button,
  DARK_COLORS,
  ButtonRow,
  Icon,
  IconButton,
  makeStyles,
  ProgressBar,
  radius,
  RowActions,
  space,
  useColors,
  useCopied,
} from '@/ui';

import { durationLabel } from '@/engine/video-attach-logic';
import { attachmentTitle, type ComposerChip, stillReading } from './composer-attachments';
import { copyText } from './copy';

/**
 * What the next questions are about, once a file attached in the composer has been sent with a
 * question (a shared or attached file, recording, video, web page or selected text), with
 * suggested questions to tap; typing anything else works too. A spreadsheet
 * with a new column can be saved. Closing it goes back to the chat.
 */
export function AttachmentBar(props: {
  attachment: Attachment;
  busy: boolean;
  onClose: () => void;
  onSave: () => void;
}) {
  const s = useStyles();
  const a = props.attachment;
  const pct = Math.round((a.progress ?? 0) * 100);
  const reading = stillReading(a);
  return (
    <View style={s.bar}>
      <View style={styles.row}>
        {a.kind === 'video' && a.thumbPath && !a.error ? (
          <Image
            source={{ uri: `file://${a.thumbPath}` }}
            style={s.barThumb}
            resizeMethod="resize"
            accessibilityLabel={t('Video still')}
          />
        ) : null}
        <AppText variant="bodySmall" style={styles.text} numberOfLines={2}>
          {attachmentTitle(a)}
          {a.kind === 'video' && a.durationMs ? ` · ${durationLabel(a.durationMs)}` : ''}
        </AppText>
        <IconButton
          name="close"
          size={20}
          onPress={props.onClose}
          accessibilityLabel={t('Stop asking about this')}
        />
      </View>
      {a.error ? (
        <AppText variant="bodySmall" tone="muted">
          {a.error}
        </AppText>
      ) : reading ? (
        <View style={styles.progress}>
          <AppText variant="bodySmall" tone="muted">
            {a.kind === 'video'
              ? t(
                  'Turning its speech into text on this phone… {pct}%. You can leave the app; it carries on.',
                  { pct },
                )
              : t(
                  'Turning it into text on this phone… {pct}%. You can leave the app; it carries on.',
                  { pct },
                )}
          </AppText>
          <ProgressBar
            fraction={a.progress ?? 0}
            label={a.kind === 'video' ? 'Reading the video' : 'Reading the recording'}
          />
        </View>
      ) : a.changed ? (
        // Only what is essential stays: saving a sheet that was changed. Everything else is
        // asked by typing or saying it in the chat (no floating suggestion chips).
        <ButtonRow start>
          <Button
            title={t('Save sheet')}
            variant="tonal"
            disabled={props.busy}
            onPress={props.onSave}
          />
        </ButtonRow>
      ) : null}
    </View>
  );
}

/**
 * What waits in the composer until Send (composer-attachments.ts): a photo's thumbnail or a
 * file's name, each with a remove ×. Nothing is looked at before Send.
 */
export function ComposerAttachments(props: {
  chips: readonly ComposerChip[];
  onRemove: (key: string) => void;
}) {
  const s = useStyles();
  const colors = useColors();
  if (!props.chips.length) return null;
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.chips}
      keyboardShouldPersistTaps="handled"
    >
      {props.chips.map((c) =>
        c.kind === 'video' && c.path ? (
          <View key={c.key} style={styles.thumbBox}>
            <Image
              source={{ uri: `file://${c.path}` }}
              style={s.videoThumb}
              resizeMethod="resize"
              accessibilityLabel={t(c.label)}
            />
            <View style={styles.videoPlay} pointerEvents="none">
              <Icon name="play" size={22} color={DARK_COLORS.onMedia} />
            </View>
            {c.duration ? (
              <AppText variant="caption" style={styles.videoDuration}>
                {c.duration}
              </AppText>
            ) : null}
            {c.detail ? (
              <AppText variant="caption" tone="muted" numberOfLines={1} style={styles.videoDetail}>
                {c.detail}
              </AppText>
            ) : null}
            <IconButton
              name="close"
              size={16}
              style={s.remove}
              onPress={() => props.onRemove(c.key)}
              accessibilityLabel={t('Remove {label}', { label: t(c.label) })}
            />
          </View>
        ) : c.kind === 'photo' && c.path ? (
          <View key={c.key} style={styles.thumbBox}>
            <Image
              source={{ uri: `file://${c.path}` }}
              style={s.thumb}
              // Decoded at thumbnail size: a full photo kept as a bitmap is re-uploaded on redraws.
              resizeMethod="resize"
              accessibilityLabel={t('{label} attached', { label: t(c.label) })}
            />
            <IconButton
              name="close"
              size={16}
              style={s.remove}
              onPress={() => props.onRemove(c.key)}
              accessibilityLabel={t('Remove {label}', {
                label: currentLanguage() === 'en' ? t(c.label).toLowerCase() : t(c.label),
              })}
            />
          </View>
        ) : (
          <View key={c.key} style={s.fileChip}>
            <Icon name="attach" size={18} color={colors.icon} />
            <View style={styles.fileText}>
              <AppText variant="bodySmall" numberOfLines={1}>
                {t(c.label)}
              </AppText>
              {c.detail ? (
                <AppText variant="bodySmall" tone="muted" numberOfLines={1}>
                  {c.detail}
                </AppText>
              ) : null}
            </View>
            <IconButton
              name="close"
              size={16}
              onPress={() => props.onRemove(c.key)}
              accessibilityLabel={t('Remove {label}', { label: t(c.label) })}
            />
          </View>
        ),
      )}
    </ScrollView>
  );
}

/** Under an answer about selected text: put it back into the app, or copy / share it. */
export function TextResultActions(props: {
  text: string;
  canReplace: boolean;
  onReplace: () => void;
}) {
  const { copied, copy } = useCopied(copyText);
  return (
    <ButtonRow start>
      {props.canReplace ? (
        <Button title={t('Replace in the app')} variant="tonal" onPress={props.onReplace} />
      ) : null}
      <RowActions
        actions={[
          { title: copied ? 'Copied' : 'Copy', icon: 'copy', onPress: () => copy(props.text) },
          {
            title: t('Share'),
            icon: 'share',
            onPress: () => void Share.share({ message: props.text }),
          },
        ]}
      />
    </ButtonRow>
  );
}

const useStyles = makeStyles((c) => ({
  bar: {
    gap: space.sm,
    marginHorizontal: space.lg,
    marginTop: space.sm,
    padding: space.sm,
    borderRadius: radius.md,
    backgroundColor: c.surface,
  },
  thumb: { width: 64, height: 64, borderRadius: radius.md, backgroundColor: c.surfaceHigh },
  barThumb: { width: 56, height: 40, borderRadius: radius.sm, backgroundColor: c.surfaceHigh },
  videoThumb: { width: 96, height: 64, borderRadius: radius.md, backgroundColor: c.surfaceHigh },
  remove: {
    position: 'absolute',
    top: -space.xs,
    end: -space.xs,
    backgroundColor: c.surface,
    borderRadius: radius.full,
  },
  fileChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    maxWidth: 280,
    paddingStart: space.sm,
    paddingVertical: space.xs,
    borderRadius: radius.md,
    backgroundColor: c.surface,
  },
}));

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  text: { flex: 1 },
  progress: { gap: space.xs },
  chips: { gap: space.sm, paddingHorizontal: space.lg, paddingTop: space.sm },
  thumbBox: { paddingTop: space.xs, paddingEnd: space.xs },
  fileText: { flexShrink: 1 },
  videoPlay: {
    position: 'absolute',
    top: space.xs,
    start: 0,
    width: 96,
    height: 64,
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoDuration: {
    position: 'absolute',
    end: space.sm,
    bottom: space.xs + space.xs,
    color: DARK_COLORS.onMedia,
    backgroundColor: DARK_COLORS.mediaScrim,
    paddingHorizontal: space.xs,
    borderRadius: radius.sm,
  },
  videoDetail: { width: 96 },
});
