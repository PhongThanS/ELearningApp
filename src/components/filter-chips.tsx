import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';

import { colors, radiusPill, spacing, touchSize, typography } from '@/lib/theme';
import { Icon } from './icon';

interface FilterChipsProps<T extends string> {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}

/** Một hàng bộ lọc, cuộn ngang khi không đủ chỗ. */
export function FilterChips<T extends string>({ options, value, onChange }: FilterChipsProps<T>) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.row}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            aria-pressed={selected}
            onPress={() => onChange(option.value)}
            style={[styles.chip, selected && styles.selected]}>
            {selected ? <Icon name="check" size={16} color={colors.primaryStrong} /> : null}
            <Text style={[styles.text, selected && styles.selectedText]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { gap: spacing.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: touchSize,
    paddingHorizontal: spacing.lg,
    borderRadius: radiusPill,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  selected: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  text: { ...typography.label, color: colors.text },
  selectedText: { color: colors.primaryStrong, fontWeight: '700' },
});
