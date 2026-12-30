import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { colors, radiusPill, spacing, touchSize, typography } from '@/lib/theme';

interface AttemptTopBarProps {
  examName: string;
  onClose: () => void;
  /** Trạng thái lưu. */
  status: ReactNode;
  answered: number;
  total: number;
}

/** Luôn thấy khi làm bài: nút rời bài, tên đề, trạng thái lưu, số câu đã trả lời và thanh tiến độ. */
export function AttemptTopBar({ examName, onClose, status, answered, total }: AttemptTopBarProps) {
  const { t } = useTranslation();
  return (
    <View style={styles.bar}>
      <View style={styles.title}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('player.leave')} onPress={onClose} style={styles.close}>
          <Icon name="close" size={24} color={colors.text} />
        </Pressable>
        <Text accessibilityRole="header" numberOfLines={1} style={styles.name}>
          {examName}
        </Text>
        {/* Đề luyện không tính giờ */}
        <Text maxFontSizeMultiplier={1.3} style={styles.free}>
          {t('player.free')}
        </Text>
      </View>
      <View style={styles.status}>
        {status}
        <Text maxFontSizeMultiplier={1.6} style={styles.count}>
          {t('player.answeredCount', { answered, total })}
        </Text>
      </View>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.track}>
        <View style={[styles.progress, { width: `${total > 0 ? (answered / total) * 100 : 0}%` }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border },
  title: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingRight: spacing.md },
  close: { width: touchSize, height: touchSize, alignItems: 'center', justifyContent: 'center' },
  name: { ...typography.title, color: colors.text, flex: 1 },
  free: {
    ...typography.label,
    color: colors.primaryStrong,
    backgroundColor: colors.primarySoft,
    borderRadius: radiusPill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    overflow: 'hidden',
  },
  status: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.xs,
  },
  // marginLeft auto: xuống dòng riêng thì vẫn nằm bên phải
  count: { ...typography.caption, color: colors.muted, marginLeft: 'auto' },
  track: { height: 4, backgroundColor: colors.neutralSoft },
  progress: { height: 4, backgroundColor: colors.success },
});
