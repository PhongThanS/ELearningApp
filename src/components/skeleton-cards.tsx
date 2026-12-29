import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { colors, spacing } from '@/lib/theme';
import { cardStyle } from './card';

/** Khung xám đúng hình thẻ cho lần tải đầu; không có chuyển động. */
export function SkeletonCards({ count = 3 }: { count?: number }) {
  const { t } = useTranslation();
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={t('common.loading')} style={styles.list}>
      {Array.from({ length: count }, (_, index) => (
        <View key={index} style={styles.card}>
          <View style={[styles.line, styles.short]} />
          <View style={styles.line} />
          <View style={[styles.line, styles.medium]} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.md },
  card: { ...cardStyle, gap: spacing.md },
  line: { height: 16, borderRadius: spacing.xs, backgroundColor: colors.neutralSoft },
  short: { width: '35%' },
  medium: { width: '65%' },
});
