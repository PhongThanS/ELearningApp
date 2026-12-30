import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon, type IconName } from '@/components/icon';
import { colors, radius, spacing, touchSize, typography } from '@/lib/theme';
import type { AttemptView, SaveState } from './attempt-session';
import { listOrders, onlyUnfinished, saveStatus } from './player-view';

/** Số gõ dở chờ chừng này mới báo, để không nháy khi đang gõ dấu phẩy. */
const UNFINISHED_DELAY_MS = 1000;

/** `strip`: mất kết nối thì thành dải đủ bề ngang. */
const looks: Record<SaveState, { icon: IconName; color: string; strip?: string }> = {
  saved: { icon: 'saved', color: colors.successStrong },
  saving: { icon: 'saving', color: colors.muted },
  unsaved: { icon: 'offline', color: colors.warningStrong },
  offlineUnsaved: { icon: 'offline', color: colors.warningStrong, strip: colors.warningSoft },
  offlineSaved: { icon: 'offline', color: colors.neutralStrong, strip: colors.neutralSoft },
  rejected: { icon: 'alert', color: colors.dangerStrong },
  refused: { icon: 'alert', color: colors.dangerStrong },
};

function useSettled(waiting: boolean): boolean {
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setSettled(true), UNFINISHED_DELAY_MS);
    return () => {
      clearTimeout(timer);
      setSettled(false);
    };
  }, [waiting]);
  return settled;
}

/** Trạng thái lưu câu trả lời (thiết kế mục 3.4). `onShowQuestion`: tới câu đầu tiên chưa lưu được. */
export function SaveIndicator({ view, onShowQuestion }: { view: AttemptView; onShowQuestion?: (order: number) => void }) {
  const { t } = useTranslation();
  const { state, orders } = saveStatus(view, useSettled(onlyUnfinished(view)));
  const { icon, color, strip } = looks[state];
  const message = t(`player.save.${state}`, { orders: listOrders(orders) });
  // Chỉ đọc khi có chuyện: không đọc "Đã lưu" sau mỗi lần chọn
  const announce = state === 'saved' || state === 'saving' ? null : message;
  useEffect(() => {
    if (announce) AccessibilityInfo.announceForAccessibility(announce);
  }, [announce]);

  return (
    <View style={[styles.row, strip !== undefined && [styles.strip, { backgroundColor: strip }]]}>
      <Icon name={icon} size={16} color={color} />
      <Text maxFontSizeMultiplier={1.6} style={[styles.text, { color }]}>
        {message}
      </Text>
      {orders.length > 0 && onShowQuestion ? (
        <Pressable accessibilityRole="button" onPress={() => onShowQuestion(orders[0])} style={styles.action}>
          <Text maxFontSizeMultiplier={1.6} style={[styles.actionText, { color }]}>
            {t('player.showQuestion')}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs, flexShrink: 1 },
  strip: { width: '100%', borderRadius: radius, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
  text: { ...typography.caption, fontWeight: '600', flexShrink: 1 },
  action: { minHeight: touchSize, minWidth: touchSize, justifyContent: 'center', paddingHorizontal: spacing.sm },
  actionText: { ...typography.caption, fontWeight: '700', textDecorationLine: 'underline' },
});
