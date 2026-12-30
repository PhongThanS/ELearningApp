import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, StyleSheet, View } from 'react-native';

import { BrokenImage } from '@/components/broken-image';
import type { AnswerImage } from '@/lib/api/types';
import { env } from '@/lib/env';
import { absoluteUrl } from '@/lib/question-logic';
import { colors, radius, spacing } from '@/lib/theme';

interface AnswerImagesProps {
  images: AnswerImage[];
  onPress: (url: string) => void;
  onRetry: () => void;
}

/** Ảnh bài làm hoặc ảnh đã chữa, xếp theo trang; chạm để phóng to. */
export function AnswerImages({ images, onPress, onRetry }: AnswerImagesProps) {
  return (
    <View style={styles.list}>
      {[...images]
        .sort((a, b) => a.order - b.order)
        .map((image) => (
          <Thumbnail
            key={image.url}
            url={absoluteUrl(image.url, env.origin)}
            page={image.order}
            onPress={onPress}
            onRetry={onRetry}
          />
        ))}
    </View>
  );
}

function Thumbnail({
  url,
  page,
  onPress,
  onRetry,
}: {
  url: string;
  page: number;
  onPress: (url: string) => void;
  onRetry: () => void;
}) {
  const { t } = useTranslation();
  const [failed, setFailed] = useState(false);
  if (failed) {
    return <BrokenImage onRetry={onRetry} />;
  }
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t('images.open', { page })} onPress={() => onPress(url)}>
      <Image source={{ uri: url }} resizeMode="contain" onError={() => setFailed(true)} style={styles.image} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm },
  image: {
    width: '100%',
    height: 220,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
});
