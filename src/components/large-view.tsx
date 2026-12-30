import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, spacing } from '@/lib/theme';
import { Button } from './button';

interface LargeViewProps {
  visible: boolean;
  onClose: () => void;
  /** Vẫn thấy trong lúc xem (trạng thái lưu ở màn làm bài). */
  header?: ReactNode;
  /** Vẽ nội dung với bề rộng được cấp (dp). */
  children: (width: number) => ReactNode;
  /** Lớp phủ mở từ trong màn này (xem ảnh): iOS không mở được hai Modal ngang hàng. */
  overlay?: ReactNode;
}

/** "Xem lớn": rộng hơn màn hình, cuộn được hai chiều, chỉ để đọc. */
export function LargeView({ visible, onClose, header, children, overlay }: LargeViewProps) {
  const { t } = useTranslation();
  const window = useWindowDimensions();
  const width = Math.max(window.width * 2.5, 900);
  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onClose}>
      <SafeAreaView style={styles.screen}>
        {header}
        {visible ? (
          <ScrollView>
            <ScrollView horizontal>
              <View style={[styles.content, { width }]}>{children(width - spacing.lg * 2)}</View>
            </ScrollView>
          </ScrollView>
        ) : null}
        <View style={styles.close}>
          <Button title={t('images.close')} onPress={onClose} />
        </View>
        {visible ? overlay : null}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg },
  close: { padding: spacing.lg },
});
