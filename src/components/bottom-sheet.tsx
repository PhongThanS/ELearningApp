import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, maxWidth, radiusSheet, spacing, touchSize, typography } from '@/lib/theme';
import { Icon } from './icon';
import { useLayout } from './use-layout';

interface BottomSheetProps {
  visible: boolean;
  title: string;
  /** Nút đóng, chạm ra ngoài và nút quay lại của máy đều gọi hàm này. */
  onClose: () => void;
  children: ReactNode;
  /** Nút luôn thấy, không cuộn theo nội dung. */
  footer?: ReactNode;
}

/** Tấm trượt từ đáy trên điện thoại, hộp giữa màn trên tablet. */
export function BottomSheet({ visible, title, onClose, children, footer }: BottomSheetProps) {
  const { t } = useTranslation();
  const { wide } = useLayout();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <SafeAreaView edges={['top']} style={[styles.backdrop, wide && styles.center]}>
        <Pressable accessibilityElementsHidden importantForAccessibility="no" style={StyleSheet.absoluteFill} onPress={onClose} />
        <View accessibilityViewIsModal style={[styles.sheet, wide && styles.dialog]}>
          <View style={styles.header}>
            <Text accessibilityRole="header" style={styles.title}>
              {title}
            </Text>
            <Pressable accessibilityRole="button" accessibilityLabel={t('images.close')} onPress={onClose} style={styles.close}>
              <Icon name="close" size={24} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.content}>{children}</ScrollView>
          <SafeAreaView edges={wide ? [] : ['bottom']}>
            {footer ? <View style={styles.footer}>{footer}</View> : null}
          </SafeAreaView>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(15, 30, 61, 0.5)' },
  center: { justifyContent: 'center', alignItems: 'center', padding: spacing.xl },
  sheet: {
    maxHeight: '90%',
    backgroundColor: colors.surface,
    borderTopLeftRadius: radiusSheet,
    borderTopRightRadius: radiusSheet,
  },
  dialog: { width: '100%', maxWidth: maxWidth.form, borderRadius: radiusSheet },
  header: { flexDirection: 'row', alignItems: 'center', paddingLeft: spacing.lg, paddingTop: spacing.sm },
  title: { ...typography.title, color: colors.text, flex: 1 },
  close: { width: touchSize, height: touchSize, alignItems: 'center', justifyContent: 'center' },
  content: { padding: spacing.lg, gap: spacing.md },
  footer: { padding: spacing.lg, gap: spacing.md, borderTopWidth: 1, borderTopColor: colors.border },
});
