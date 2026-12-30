import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';

import { colors, maxWidth, radiusSheet, spacing, typography } from '@/lib/theme';
import { Button } from './button';

interface ConfirmDialogProps {
  visible: boolean;
  title: string;
  message?: string;
  /** Lỗi của lần xác nhận vừa rồi, hiện ngay trong hộp. */
  error?: string | null;
  confirmLabel: string;
  cancelLabel: string;
  destructive?: boolean;
  /** Nút nên bấm là nút hủy (ví dụ "Ở lại"): đổi độ nhấn của hai nút. */
  preferCancel?: boolean;
  /** Đang gọi API: khóa cả hai nút và không cho đóng. */
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog(props: ConfirmDialogProps) {
  const { visible, title, message, error, confirmLabel, cancelLabel, destructive, loading, onConfirm, onCancel } = props;
  const { preferCancel = false } = props;
  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={loading ? () => {} : onCancel}>
      <View style={styles.backdrop}>
        <View accessibilityViewIsModal style={styles.dialog}>
          <ScrollView contentContainerStyle={styles.content}>
            <Text accessibilityRole="header" style={styles.title}>
              {title}
            </Text>
            {message ? <Text style={styles.message}>{message}</Text> : null}
            {error ? <Text style={styles.error}>{error}</Text> : null}
            <View style={styles.actions}>
              <View style={styles.action}>
                <Button title={cancelLabel} variant={preferCancel ? 'primary' : 'outline'} disabled={loading} onPress={onCancel} />
              </View>
              <View style={styles.action}>
                <Button
                  title={confirmLabel}
                  variant={destructive ? 'danger' : preferCancel ? 'outline' : 'primary'}
                  loading={loading}
                  onPress={onConfirm}
                />
              </View>
            </View>
          </ScrollView>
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
  dialog: { width: '100%', maxWidth: maxWidth.form, maxHeight: '100%', borderRadius: radiusSheet, backgroundColor: colors.surface },
  content: { padding: spacing.xl, gap: spacing.lg },
  title: { ...typography.title, color: colors.text },
  message: { ...typography.body, color: colors.text },
  error: { ...typography.label, color: colors.dangerStrong },
  // Cỡ chữ lớn: hai nút tự xuống hai dòng
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  action: { flexGrow: 1, flexBasis: 120 },
});
