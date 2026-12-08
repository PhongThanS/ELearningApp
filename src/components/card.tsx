import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, radius, spacing } from '@/lib/theme';

export function Card({ title, children, onPress }: { title: string; children?: ReactNode; onPress?: () => void }) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
      <Text style={styles.title}>{title}</Text>
      <View style={styles.body}>{children}</View>
    </Pressable>
  );
}

export function Meta({ children, tone = 'muted' }: { children: ReactNode; tone?: 'muted' | 'success' | 'primary' }) {
  return <Text style={{ color: colors[tone], fontSize: 14 }}>{children}</Text>;
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  pressed: { opacity: 0.7 },
  title: { color: colors.text, fontSize: 16, fontWeight: '600' },
  body: { gap: 4 },
});
