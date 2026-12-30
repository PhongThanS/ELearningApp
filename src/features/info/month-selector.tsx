import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { colors, radius, spacing, touchSize, typography } from '@/lib/theme';
import { PickerDialog } from './picker-dialog';
import { stepMonth } from './portal-logic';

interface MonthSelectorProps {
  /** Các tháng chọn được, mới nhất trước. */
  months: string[];
  value: string;
  onChange: (month: string) => void;
}

export function MonthSelector({ months, value, onChange }: MonthSelectorProps) {
  const { t } = useTranslation();
  const [picking, setPicking] = useState(false);
  const label = (month: string) => {
    const [year, number] = month.split('-');
    return t('info.month', { month: Number(number), year });
  };

  const arrow = (step: -1 | 1, icon: IconName, name: string) => {
    const target = stepMonth(months, value, step);
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={name}
        accessibilityState={{ disabled: !target }}
        disabled={!target}
        onPress={() => target && onChange(target)}
        style={({ pressed }) => [styles.arrow, !target && styles.disabled, pressed && styles.pressed]}>
        <Icon name={icon} size={24} color={target ? colors.primary : colors.borderStrong} />
      </Pressable>
    );
  };

  return (
    <View style={styles.row}>
      {arrow(-1, 'previous', t('info.previousMonth'))}
      <Pressable
        accessibilityRole="button"
        accessibilityHint={t('info.chooseMonth')}
        onPress={() => setPicking(true)}
        style={({ pressed }) => [styles.current, pressed && styles.pressed]}>
        <Text style={styles.text}>{label(value)}</Text>
        <Icon name="expand" />
      </Pressable>
      {arrow(1, 'next', t('info.nextMonth'))}
      <PickerDialog
        visible={picking}
        title={t('info.chooseMonth')}
        options={months.map((month) => ({ value: month, label: label(month) }))}
        value={value}
        onSelect={onChange}
        onClose={() => setPicking(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  arrow: {
    width: touchSize,
    minHeight: touchSize,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius,
    backgroundColor: colors.surface,
  },
  disabled: { borderColor: colors.border, backgroundColor: colors.neutralSoft },
  pressed: { opacity: 0.7 },
  current: {
    flex: 1,
    minHeight: touchSize,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius,
    backgroundColor: colors.surface,
  },
  text: { ...typography.title, color: colors.text, textAlign: 'center', flexShrink: 1 },
});
