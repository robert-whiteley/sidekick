import { useState } from 'react';
import {
  FlatList,
  Image,
  Modal,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';

import { t } from '@/i18n';
import {
  AppText,
  DARK_COLORS,
  IconButton,
  radius,
  space,
  Tappable,
  useInsets,
  useOnScreen,
} from '@/ui';

import type { ChatMedia } from '@/features/media/answer-media';

const THUMB = 112;
const uri = (p: string) => (p.includes('://') ? p : `file://${p}`);

/** The pictures of one message that can be shown as a group: photos with a file. */
export const groupablePhotos = (media: readonly ChatMedia[] | undefined): ChatMedia[] =>
  (media ?? []).filter((m) => m.kind === 'photo' && !!m.path);

/**
 * Two or more pictures of one message as ONE element: a row of square thumbnails (cropped to
 * fill, so a portrait photo with black bars shows its picture, not the bars) that scrolls
 * sideways. Tapping one opens a full-screen viewer that swipes between them. (One picture is
 * shown large by the usual player.)
 */
export function PhotoGroup({ photos }: { photos: ChatMedia[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const { width, height } = useWindowDimensions();
  const inset = useInsets();
  useOnScreen('modal:photos', open !== null && "Full-screen viewer of a message's photos is open");
  return (
    <View
      onLayout={(e) => console.log(`[blank] group h=${Math.round(e.nativeEvent.layout.height)}`)}
    >
      <ScrollView
        onLayout={(e) => console.log(`[blank] strip h=${Math.round(e.nativeEvent.layout.height)}`)}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        accessibilityLabel={t('{n} photos', { n: photos.length })}
      >
        {photos.map((p, i) => (
          <Tappable
            key={`${p.path}${i}`}
            feedback="dim"
            onPress={() => setOpen(i)}
            accessibilityRole="imagebutton"
            accessibilityLabel={t('Photo {n} of {total}', { n: i + 1, total: photos.length })}
            accessibilityHint={t('Opens the photos full screen')}
          >
            <Image
              source={{ uri: uri(p.path!) }}
              style={styles.thumb}
              resizeMode="cover"
              resizeMethod="resize"
            />
          </Tappable>
        ))}
      </ScrollView>
      <Modal visible={open !== null} animationType="fade" onRequestClose={() => setOpen(null)}>
        <View style={[styles.full, { paddingBottom: inset.bottom }]}>
          {open !== null ? (
            <FlatList
              data={photos}
              horizontal
              pagingEnabled
              initialScrollIndex={open}
              getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
              keyExtractor={(p, i) => `${p.path}${i}`}
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={(e) =>
                setOpen(Math.round(e.nativeEvent.contentOffset.x / width))
              }
              renderItem={({ item }) => (
                <View style={{ width, height }}>
                  <Image
                    source={{ uri: uri(item.path!) }}
                    style={styles.fill}
                    resizeMode="contain"
                  />
                </View>
              )}
            />
          ) : null}
          {open !== null ? (
            <AppText variant="label" style={[styles.count, { top: inset.top + space.md }]}>
              {`${open + 1}/${photos.length}`}
            </AppText>
          ) : null}
          <IconButton
            name="close"
            color={DARK_COLORS.onMedia}
            style={[styles.close, { top: inset.top + space.sm, right: inset.right + space.lg }]}
            onPress={() => setOpen(null)}
            accessibilityLabel={t('Close')}
          />
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { gap: space.xs },
  thumb: { width: THUMB, height: THUMB, borderRadius: radius.md },
  full: { flex: 1, backgroundColor: DARK_COLORS.media },
  fill: { flex: 1 },
  close: { position: 'absolute' },
  count: { position: 'absolute', left: space.lg, color: DARK_COLORS.onMedia },
});
