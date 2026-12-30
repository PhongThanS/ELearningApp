import { useTranslation } from 'react-i18next';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { colors, maxWidth, radius, radiusSheet, spacing, touchSize, typography } from '@/lib/theme';

interface PickerDialogProps {
  visible: boolean;
  title: string;
  options: { value: string; label: string; detail?: string }[];
  value: string;
  onSelect: (value: string) => void;
  onClose: () => void;
}

/** Hộp chọn một giá trị từ danh sách; nút quay lại của Android đóng hộp. */
export function PickerDialog({ visible, title, options, value, onSelect, onClose }: PickerDialogProps) {
  const { t } = useTranslation();
  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View accessibilityViewIsModal style={styles.dialog}>
          <Text accessibilityRole="header" style={styles.title}>
            {title}
          </Text>
          <ScrollView accessibilityRole="radiogroup" style={styles.list}>
            {options.map((option) => {
              const selected = option.value === value;
              return (
                <Pressable
                  key={option.value}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  aria-checked={selected}
                  onPress={() => {
                    onSelect(option.value);
                    onClose();
                  }}
                  style={[styles.option, selected && styles.selected]}>
                  <View style={styles.text}>
                    <Text style={[styles.label, selected && styles.selectedLabel]}>{option.label}</Text>
                    {option.detail ? <Text style={styles.detail}>{option.detail}</Text> : null}
                  </View>
                  {selected ? <Icon name="check" color={colors.primaryStrong} /> : null}
                </Pressable>
              );
            })}
          </ScrollView>
          <Button title={t('common.cancel')} variant="outline" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    backgroundColor: 'rgba(15, 30, 61, 0.5)',
  },
  dialog: {
    width: '100%',
    maxWidth: maxWidth.form,
    maxHeight: '100%',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radiusSheet,
    backgroundColor: colors.surface,
  },
  title: { ...typography.title, color: colors.text },
  list: { flexGrow: 0, flexShrink: 1 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: touchSize,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderWidth: 2,
    borderColor: 'transparent',
    borderRadius: radius,
  },
  selected: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  text: { flex: 1 },
  label: { ...typography.body, color: colors.text },
  selectedLabel: { color: colors.primaryStrong, fontWeight: '700' },
  detail: { ...typography.label, color: colors.muted },
});
