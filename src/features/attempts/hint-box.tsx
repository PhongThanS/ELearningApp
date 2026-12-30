import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { RichContent } from '@/components/rich-content/rich-content';
import { env } from '@/lib/env';
import { errorMessage } from '@/lib/i18n';
import { colors, radius, spacing, typography } from '@/lib/theme';
import type { HintState } from './player-view';

interface HintBoxProps {
  hint: HintState;
  width: number;
  media: Record<string, string>;
  /** Lỗi thì ném ra, hộp hiện dưới nút và bấm lại được. */
  onOpen: () => Promise<void>;
  onImagePress: (url: string) => void;
}

/** Gợi ý của đề luyện: mở từng câu, có thể giới hạn số câu được mở. Đặt `key` theo câu để lỗi không sang câu khác. */
export function HintBox({ hint, width, media, onOpen, onImagePress }: HintBoxProps) {
  const { t } = useTranslation();
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const open = async () => {
    setOpening(true);
    setError(null);
    try {
      await onOpen();
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setOpening(false);
    }
  };

  switch (hint.kind) {
    case 'NONE':
      return null;
    case 'OPENED':
      return (
        <View style={styles.box}>
          <Text accessibilityRole="header" style={styles.title}>
            {t('player.hint.title')}
          </Text>
          <RichContent
            content={hint.content}
            media={media}
            origin={env.origin}
            width={width - spacing.md * 2}
            onImagePress={onImagePress}
          />
        </View>
      );
    case 'EXHAUSTED':
      return <Button title={t('player.hint.exhausted')} disabled />;
    case 'AVAILABLE':
      return (
        <View style={styles.closed}>
          <Button title={t('player.hint.open')} variant="outline" loading={opening} onPress={() => void open()} />
          {hint.left !== null ? (
            <Text style={styles.muted}>{t('player.hint.left', { left: hint.left, limit: hint.limit })}</Text>
          ) : null}
          {error ? <Text style={styles.error}>{error}</Text> : null}
        </View>
      );
  }
}

const styles = StyleSheet.create({
  box: { gap: spacing.xs, padding: spacing.md, borderRadius: radius, backgroundColor: colors.warningSoft },
  title: { ...typography.label, color: colors.markedText, fontWeight: '700' },
  closed: { gap: spacing.xs },
  muted: { ...typography.label, color: colors.muted, textAlign: 'center' },
  error: { ...typography.label, color: colors.dangerStrong, textAlign: 'center' },
});
