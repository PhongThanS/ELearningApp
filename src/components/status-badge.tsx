import { StyleSheet, Text, View } from 'react-native';

import { colors, radiusPill, spacing, typography } from '@/lib/theme';
import { Icon, type IconName } from './icon';

const tones = {
  primary: { text: colors.primaryStrong, background: colors.primarySoft },
  success: { text: colors.successStrong, background: colors.successSoft },
  warning: { text: colors.warningStrong, background: colors.warningSoft },
  danger: { text: colors.dangerStrong, background: colors.dangerSoft },
  neutral: { text: colors.neutralStrong, background: colors.neutralSoft },
  purple: { text: colors.purpleStrong, background: colors.purpleSoft },
};

export type Tone = keyof typeof tones;

/** Nhãn trạng thái: luôn có chữ (và icon khi cần), không chỉ phân biệt bằng màu. */
export function StatusBadge({ label, tone, icon }: { label: string; tone: Tone; icon?: IconName }) {
  const { text, background } = tones[tone];
  return (
    <View style={[styles.badge, { backgroundColor: background }]}>
      {icon ? <Icon name={icon} size={16} color={text} /> : null}
      <Text style={[styles.text, { color: text }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    flexShrink: 1,
    gap: spacing.xs,
    borderRadius: radiusPill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  text: { ...typography.label, fontWeight: '600', flexShrink: 1 },
});
