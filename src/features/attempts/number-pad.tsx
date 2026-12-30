import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/icon';
import { colors, radius, spacing, touchSize, typography } from '@/lib/theme';
import type { PadKey } from './player-view';

const ROWS: PadKey[][] = [
  ['1', '2', '3', 'delete'],
  ['4', '5', '6', '-'],
  ['7', '8', '9', ','],
];

/** Bàn phím số riêng: chỉ cần 0-9, "−", ",", giống nhau trên mọi máy và không che câu hỏi. */
export function NumberPad({ onKey, onDone }: { onKey: (key: PadKey) => void; onDone: () => void }) {
  const { t } = useTranslation();
  const labels: Partial<Record<PadKey, string>> = {
    delete: t('player.pad.delete'),
    '-': t('player.pad.minus'),
    ',': t('player.pad.comma'),
  };
  const key = (value: PadKey) => (
    <Pressable
      key={value}
      accessibilityRole="button"
      accessibilityLabel={labels[value] ?? value}
      onPress={() => onKey(value)}
      style={({ pressed }) => [styles.key, pressed && styles.pressed]}>
      {value === 'delete' ? (
        <Icon name="backspace" size={24} color={colors.text} />
      ) : (
        <Text maxFontSizeMultiplier={1.3} style={styles.text}>
          {value === '-' ? '−' : value}
        </Text>
      )}
    </Pressable>
  );
  return (
    <View style={styles.pad}>
      {ROWS.map((row) => (
        <View key={row[0]} style={styles.row}>
          {row.map(key)}
        </View>
      ))}
      <View style={styles.row}>
        {key('0')}
        <Pressable
          accessibilityRole="button"
          onPress={onDone}
          style={({ pressed }) => [styles.key, styles.done, pressed && styles.pressed]}>
          <Text maxFontSizeMultiplier={1.3} style={[styles.text, styles.doneText]}>
            {t('player.pad.done')}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { gap: spacing.xs, padding: spacing.sm, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border },
  row: { flexDirection: 'row', gap: spacing.xs },
  key: {
    flex: 1,
    minHeight: touchSize,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  pressed: { backgroundColor: colors.neutralSoft },
  text: { ...typography.title, color: colors.text },
  done: { borderColor: colors.primary },
  doneText: { color: colors.primaryStrong },
});
