import { memo, useState } from 'react';
import { Image, Linking, StyleSheet, View } from 'react-native';

import { t } from '@/i18n';
import { AppText, radius, space, Tappable } from '@/ui';
import { pictureCredit, type LeadPicture } from '@/web/lead-picture-logic';

import type { ChatTheme } from './theme';

/** Before the picture's own size is known: a landscape box, so the bubble does not jump much. */
const FIRST_RATIO = 4 / 3;

/**
 * The lead picture of the Wikipedia article an answer used (web/lead-picture.ts), drawn under the
 * answer with its credit: author, licence and Wikimedia Commons, a link to the picture's own
 * page. A screen reader hears one element for the picture ("Picture: Eiffel Tower") and the
 * credit as a link; the picture never stands for words the answer does not say.
 */
export const LeadPictureView = memo(function LeadPictureView({
  picture,
  theme,
}: {
  picture: LeadPicture;
  theme: ChatTheme;
}) {
  const [ratio, setRatio] = useState(FIRST_RATIO);
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  const credit = pictureCredit(picture);
  return (
    <View style={styles.wrap}>
      <Image
        source={{ uri: `file://${picture.path}` }}
        style={[styles.image, { aspectRatio: ratio, backgroundColor: theme.card }]}
        resizeMode="cover"
        resizeMethod="resize"
        accessible
        accessibilityRole="image"
        accessibilityLabel={t('Picture: {title}', { title: picture.title })}
        onLoad={(e) => {
          const { width, height } = e.nativeEvent.source;
          if (width > 0 && height > 0) setRatio(Math.min(2, Math.max(0.75, width / height)));
        }}
        onError={() => setFailed(true)}
      />
      <Tappable
        feedback="dim"
        target
        onPress={() => void Linking.openURL(picture.page).catch(() => {})}
        accessibilityRole="link"
        accessibilityLabel={t('Picture credit: {credit}. Opens its page', { credit })}
      >
        <AppText variant="caption" numberOfLines={2} style={{ color: theme.muted }}>
          {credit}
        </AppText>
      </Tappable>
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { width: '85%', maxWidth: 360, gap: space.xs },
  image: { width: '100%', borderRadius: radius.md },
});
