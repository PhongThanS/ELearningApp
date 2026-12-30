import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, useWindowDimensions } from 'react-native';

import { BottomSheet } from '@/components/bottom-sheet';
import { Button } from '@/components/button';
import { WorkingGrid } from '@/components/question-grid';
import { colors, maxWidth, spacing, typography, wideWidth } from '@/lib/theme';
import type { AttemptView } from './attempt-session';
import { answeredCount, gridStates } from './player-view';

interface QuestionSheetProps {
  visible: boolean;
  view: AttemptView;
  onSelect: (index: number) => void;
  onSubmit: () => void;
  onClose: () => void;
}

/** Danh sách câu: trạng thái từng câu, chạm để tới câu đó, và nút Nộp bài. */
export function QuestionSheet({ visible, view, onSelect, onSubmit, onClose }: QuestionSheetProps) {
  const { t } = useTranslation();
  const window = useWindowDimensions();
  // Trùng với bề rộng của BottomSheet: đủ màn trên điện thoại, hộp giữa màn trên tablet
  const sheetWidth = window.width >= wideWidth ? Math.min(window.width - spacing.xl * 2, maxWidth.form) : window.width;
  const items = gridStates(view);

  return (
    <BottomSheet
      visible={visible}
      title={t('player.list')}
      onClose={onClose}
      footer={<Button title={t('player.submit.button')} variant="success" onPress={onSubmit} />}>
      <Text style={styles.count}>
        {t('player.answeredCount', { answered: answeredCount(view), total: view.questions.length })}
      </Text>
      <WorkingGrid
        items={items}
        current={view.questions[view.currentIndex].order}
        width={sheetWidth - spacing.lg * 2}
        onSelect={(order) => onSelect(items.findIndex((item) => item.order === order))}
      />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  count: { ...typography.body, color: colors.text },
});
