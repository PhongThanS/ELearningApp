import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text } from 'react-native';

import { Icon } from '@/components/icon';
import type { MyClassroom } from '@/lib/api/types';
import { colors, radius, spacing, touchSize, typography } from '@/lib/theme';
import { PickerDialog } from './picker-dialog';

interface ClassSelectorProps {
  classes: MyClassroom[];
  selected: MyClassroom;
  onSelect: (classId: string) => void;
}

/** Học nhiều lớp thì chọn được; một lớp chỉ hiện chữ. */
export function ClassSelector({ classes, selected, onSelect }: ClassSelectorProps) {
  const { t } = useTranslation();
  const [picking, setPicking] = useState(false);
  const label = t('info.classLabel', { name: selected.code });

  if (classes.length === 1) {
    return <Text style={styles.text}>{label}</Text>;
  }
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityHint={t('info.chooseClass')}
        onPress={() => setPicking(true)}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
        <Text style={[styles.text, styles.grow]}>{label}</Text>
        <Icon name="expand" />
      </Pressable>
      <PickerDialog
        visible={picking}
        title={t('info.chooseClass')}
        options={classes.map((item) => ({ value: item.id, label: item.code, detail: item.name }))}
        value={selected.id}
        onSelect={onSelect}
        onClose={() => setPicking(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: touchSize,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius,
    backgroundColor: colors.surface,
  },
  pressed: { opacity: 0.7 },
  text: { ...typography.body, color: colors.text },
  grow: { flex: 1 },
});
