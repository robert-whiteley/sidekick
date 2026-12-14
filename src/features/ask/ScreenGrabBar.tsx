import { Image, StyleSheet, View } from 'react-native';

import { t } from '@/i18n';
import type { ScreenGrab } from '@/engine/entry-points';
import { AppText, IconButton, makeStyles, radius, RowActions, space } from '@/ui';

/**
 * The screenshot attached by "ask about my screen", with Read aloud (the screen's words,
 * spoken), Pick a part (drag a box, then ask about that part), Save and remove.
 */
export function ScreenGrabBar(props: {
  grab: ScreenGrab;
  onSave: () => void;
  onClose: () => void;
  /** Reads the screen's words out; left out for a shared picture. */
  onRead?: () => void;
  /** Opens the box picker; left out when there is no screenshot or it can't be cut here. */
  onCrop?: () => void;
}) {
  const s = useStyles();
  return (
    <View style={s.bar}>
      {props.grab.shot ? (
        // Decoded at thumbnail size: a full-screen PNG kept as a bitmap is re-uploaded on redraws.
        <Image
          source={{ uri: `file://${props.grab.shot}` }}
          style={s.thumb}
          resizeMethod="resize"
        />
      ) : null}
      <View style={styles.text}>
        <AppText variant="bodySmall" numberOfLines={2}>
          {props.grab.shared
            ? t('Asking about the shared picture')
            : props.grab.cropped
              ? t('Asking about the part you picked')
              : props.grab.shot
                ? t('Asking about your screen')
                : t('Asking about your screen (text only)')}
        </AppText>
        <View style={styles.actions}>
          <RowActions
            actions={[
              { title: t('Save'), onPress: props.onSave },
              {
                title: t('Read aloud'),
                icon: 'readAloud',
                hidden: !props.onRead,
                onPress: () => props.onRead?.(),
              },
              {
                title: t('Pick a part'),
                icon: 'expand',
                hidden: !props.onCrop,
                onPress: () => props.onCrop?.(),
              },
            ]}
          />
        </View>
      </View>
      <IconButton
        name="close"
        size={20}
        onPress={props.onClose}
        accessibilityLabel={t('Remove screenshot')}
      />
    </View>
  );
}

const useStyles = makeStyles((c) => ({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    marginHorizontal: space.lg,
    marginTop: space.sm,
    padding: space.sm,
    borderRadius: radius.md,
    backgroundColor: c.surface,
  },
  thumb: { width: 36, height: 64, borderRadius: space.xs, backgroundColor: c.surfaceHigh },
}));

const styles = StyleSheet.create({
  text: { flex: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', columnGap: space.md },
});
