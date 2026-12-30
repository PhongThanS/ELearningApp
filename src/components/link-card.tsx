import type { ReactNode } from 'react';
import { Pressable, StyleSheet, type StyleProp, View, type ViewStyle } from 'react-native';

import { spacing } from '@/lib/theme';
import { cardStyle } from './card';
import { Icon } from './icon';

interface LinkCardProps {
  /** Bỏ trống thì là thẻ thường, không bấm được và không có mũi tên. */
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

/** Thẻ mà bấm cả thẻ thì mở màn khác. */
export function LinkCard({ onPress, style, children }: LinkCardProps) {
  if (!onPress) {
    return <View style={[cardStyle, style]}>{children}</View>;
  }
  return (
    <Pressable
      accessibilityRole="link"
      onPress={onPress}
      style={({ pressed }) => [cardStyle, styles.row, style, pressed && styles.pressed]}>
      <View style={styles.content}>{children}</View>
      <Icon name="next" size={24} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  content: { flex: 1, minWidth: 0, gap: spacing.sm },
  pressed: { opacity: 0.7 },
});
