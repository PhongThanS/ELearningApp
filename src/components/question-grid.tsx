import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, type ScrollViewInstance, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { colors, radius, spacing, touchSize, typography, wideWidth } from '@/lib/theme';
import { Icon, type IconName } from './icon';

export type QuestionStatus = 'CORRECT' | 'WRONG' | 'VOIDED' | 'ESSAY';

export interface GridItem {
  order: number;
  status: QuestionStatus;
}

/** Trạng thái phân biệt bằng icon hoặc chữ, không chỉ màu. */
const looks: Record<QuestionStatus, { icon?: IconName; mark?: string; background: string; tint: string }> = {
  CORRECT: { icon: 'check', background: colors.successSoft, tint: colors.successStrong },
  WRONG: { icon: 'cancel', background: colors.dangerSoft, tint: colors.dangerStrong },
  VOIDED: { mark: '–', background: colors.neutralSoft, tint: colors.neutralStrong },
  ESSAY: { mark: 'TL', background: colors.purpleSoft, tint: colors.purpleStrong },
};

/** Số trong ô chỉ phóng tối đa 130% để ô không vỡ. */
const MAX_FONT_SCALE = 1.3;
const STRIP_CELL = 56;

function Cell({
  item,
  current,
  width,
  onPress,
}: {
  item: GridItem;
  current: boolean;
  width: number;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const { icon, mark, background, tint } = looks[item.status];
  const foreground = current ? colors.surface : tint;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: current }}
      accessibilityLabel={t('review.cellLabel', { number: item.order, status: t(`review.status.${item.status}`) })}
      onPress={onPress}
      style={[styles.cell, { width, backgroundColor: current ? colors.navy : background }]}>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.number, current && styles.currentNumber]}>
        {item.order}
      </Text>
      {icon ? (
        <Icon name={icon} size={16} color={foreground} />
      ) : (
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.mark, { color: foreground }]}>
          {mark}
        </Text>
      )}
    </Pressable>
  );
}

/** Bảng số câu ở màn Kết quả: 5 cột (3 khi cỡ chữ rất lớn, 8 từ 600), `width` là bề rộng có thể dùng. */
export function QuestionGrid({
  items,
  width,
  onSelect,
}: {
  items: GridItem[];
  width: number;
  onSelect: (order: number) => void;
}) {
  const { t } = useTranslation();
  const window = useWindowDimensions();
  const columns = window.width >= wideWidth ? 8 : window.fontScale >= 1.6 ? 3 : 5;
  const cell = Math.floor((width - spacing.sm * (columns - 1)) / columns);
  const statuses = (Object.keys(looks) as QuestionStatus[]).filter((status) => items.some((item) => item.status === status));
  return (
    <View style={styles.block}>
      <View style={styles.grid}>
        {items.map((item) => (
          <Cell key={item.order} item={item} current={false} width={cell} onPress={() => onSelect(item.order)} />
        ))}
      </View>
      <View style={styles.legend}>
        {statuses.map((status) => {
          const { icon, mark, tint } = looks[status];
          return (
            <View key={status} style={styles.legendItem}>
              {icon ? <Icon name={icon} size={16} color={tint} /> : <Text style={[styles.mark, { color: tint }]}>{mark}</Text>}
              <Text style={styles.legendText}>{t(`review.status.${status}`)}</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

/** Dải số câu cuộn ngang ở màn Xem lại, tự cuộn tới câu đang xem. */
export function QuestionStrip({
  items,
  current,
  onSelect,
}: {
  items: GridItem[];
  current: number;
  onSelect: (order: number) => void;
}) {
  const scroll = useRef<ScrollViewInstance>(null);
  const index = items.findIndex((item) => item.order === current);
  // Câu đang xem nằm cách mép trái hai ô
  const offset = Math.max(0, index - 2) * (STRIP_CELL + spacing.sm);
  useEffect(() => {
    scroll.current?.scrollTo({ x: offset, animated: false });
  }, [offset]);
  return (
    <ScrollView
      ref={scroll}
      horizontal
      showsHorizontalScrollIndicator={false}
      // Lần dựng đầu chưa đo xong nội dung: cuộn lại khi đã có bề rộng
      onContentSizeChange={() => scroll.current?.scrollTo({ x: offset, animated: false })}
      style={styles.strip}
      contentContainerStyle={styles.stripContent}>
      {items.map((item) => (
        <Cell
          key={item.order}
          item={item}
          current={item.order === current}
          width={STRIP_CELL}
          onPress={() => onSelect(item.order)}
        />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  cell: {
    minHeight: touchSize,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xs,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
  },
  number: { ...typography.body, color: colors.text, fontWeight: '700', fontVariant: ['tabular-nums'] },
  currentNumber: { color: colors.surface },
  mark: { ...typography.caption, fontWeight: '700' },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  legendText: { ...typography.label, color: colors.muted },
  // flexShrink: 0: ScrollView mặc định co được, màn thiếu chỗ thì ô số bị cắt mép dưới
  strip: { flexGrow: 0, flexShrink: 0, backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border },
  stripContent: { gap: spacing.sm, padding: spacing.sm },
});
