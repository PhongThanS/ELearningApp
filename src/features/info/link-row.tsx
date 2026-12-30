import { Pressable, StyleSheet, Text, View } from 'react-native';

import { cardStyle, Meta } from '@/components/card';
import { Icon } from '@/components/icon';
import { colors, spacing, touchSize, typography } from '@/lib/theme';

/** Dòng dẫn sang màn riêng. */
export function LinkRow({ title, detail, onPress }: { title: string; detail?: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="link" onPress={onPress} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <View style={styles.text}>
        <Text style={styles.title}>{title}</Text>
        {detail ? <Meta>{detail}</Meta> : null}
      </View>
      <Icon name="next" size={24} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { ...cardStyle, minHeight: touchSize, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  pressed: { opacity: 0.7 },
  text: { flex: 1 },
  title: { ...typography.body, color: colors.text, fontWeight: '600' },
});
