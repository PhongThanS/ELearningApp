import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';

import { colors, radius, spacing } from '@/lib/theme';

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'outline' | 'danger';
  loading?: boolean;
}

export function Button({ title, onPress, variant = 'primary', loading = false }: ButtonProps) {
  const tint = variant === 'danger' ? colors.danger : colors.primary;
  const filled = variant === 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ busy: loading, disabled: loading }}
      disabled={loading}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { borderColor: tint, backgroundColor: filled ? tint : 'transparent', opacity: pressed || loading ? 0.7 : 1 },
      ]}>
      {loading ? (
        <ActivityIndicator color={filled ? colors.surface : tint} />
      ) : (
        <Text style={[styles.text, { color: filled ? colors.surface : tint }]}>{title}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: radius,
    paddingHorizontal: spacing.lg,
  },
  text: { fontSize: 16, fontWeight: '600' },
});
