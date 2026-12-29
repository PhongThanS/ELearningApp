import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { colors, radius, spacing, typography } from '@/lib/theme';

export function Card({ title, children }: { title?: string; children?: ReactNode }) {
  return (
    <View style={styles.card}>
      {title ? (
        <Text accessibilityRole="header" style={styles.title}>
          {title}
        </Text>
      ) : null}
      {children}
    </View>
  );
}

const tones = {
  muted: colors.muted,
  text: colors.text,
  primary: colors.primaryStrong,
  success: colors.successStrong,
  warning: colors.warningStrong,
  danger: colors.dangerStrong,
};

export function Meta({ children, tone = 'muted' }: { children: ReactNode; tone?: keyof typeof tones }) {
  return <Text style={[styles.meta, { color: tones[tone] }]}>{children}</Text>;
}

export const cardStyle = {
  backgroundColor: colors.surface,
  borderWidth: 1,
  borderColor: colors.border,
  borderRadius: radius,
  padding: spacing.lg,
  gap: spacing.sm,
} as const;

const styles = StyleSheet.create({
  card: cardStyle,
  title: { ...typography.title, color: colors.text },
  meta: typography.label,
});
