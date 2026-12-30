import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { colors, radius, spacing, typography } from '@/lib/theme';
import { Button } from './button';

/** Khung xám báo ảnh lỗi, kèm nút tải lại để lấy link mới. */
export function BrokenImage({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <View accessibilityRole="alert" style={styles.box}>
      <Text style={styles.text}>{t('images.broken')}</Text>
      <Button title={t('images.reload')} variant="outline" onPress={onRetry} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.sm, alignItems: 'center', padding: spacing.md, borderRadius: radius, backgroundColor: colors.neutralSoft },
  text: { ...typography.label, color: colors.neutralStrong, textAlign: 'center' },
});
