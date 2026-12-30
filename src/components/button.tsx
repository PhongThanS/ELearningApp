import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';

import { colors, radius, spacing, touchSize, typography } from '@/lib/theme';
import { Icon, type IconName } from './icon';

/** Nền đặc hay chỉ viền, và màu của nút; chữ trên nền đặc luôn trắng. */
const variants = {
  primary: { filled: true, tint: colors.primary },
  outline: { filled: false, tint: colors.primary },
  danger: { filled: false, tint: colors.dangerStrong },
  success: { filled: true, tint: colors.successStrong },
  navy: { filled: true, tint: colors.navy },
};

interface ButtonProps {
  title: string;
  onPress?: () => void;
  variant?: keyof typeof variants;
  icon?: IconName;
  loading?: boolean;
  disabled?: boolean;
  /** Khi chữ trên nút không đủ nghĩa (dấu + −). */
  accessibilityLabel?: string;
}

export function Button(props: ButtonProps) {
  const { title, onPress, variant = 'primary', icon, loading = false, disabled = false, accessibilityLabel } = props;
  const { filled, tint } = variants[variant];
  const background = disabled ? colors.neutralSoft : filled ? tint : 'transparent';
  const border = disabled ? colors.border : tint;
  const foreground = disabled ? colors.neutralStrong : filled ? colors.surface : tint;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ busy: loading, disabled: disabled || loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { borderColor: border, backgroundColor: background, opacity: pressed || loading ? 0.7 : 1 },
      ]}>
      {loading ? (
        <ActivityIndicator color={foreground} />
      ) : (
        <>
          {icon ? <Icon name={icon} color={foreground} /> : null}
          <Text style={[styles.text, { color: foreground }]}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: touchSize,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  text: { ...typography.body, fontWeight: '600', textAlign: 'center', flexShrink: 1 },
});
