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

/** Một ô ở danh sách câu lúc đang làm bài. */
export interface WorkingItem {
  order: number;
  answered: boolean;
  marked: boolean;
  /** Chưa lưu được lên máy chủ. */
  troubled: boolean;
}

interface Look {
  background: string;
  tint: string;
  /** Mỗi trạng thái một icon hoặc chữ; trùng nhiều trạng thái thì hiện đủ. */
  icons?: IconName[];
  mark?: string;
  label: string;
}

/** Số trong ô chỉ phóng tối đa 130% để ô không vỡ. */
const MAX_FONT_SCALE = 1.3;
const STRIP_CELL = 56;

function Cell({
  order,
  look,
  current,
  width,
  onPress,
}: {
  order: number;
  look: Look;
  current: boolean;
  width: number;
  onPress: () => void;
}) {
  const { icons, mark, background, tint, label } = look;
  const foreground = current ? colors.surface : tint;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: current }}
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.cell, { width, backgroundColor: current ? colors.navy : background }]}>
      <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.number, current && styles.currentNumber]}>
        {order}
      </Text>
      {icons?.length ? (
        <View style={styles.icons}>
          {icons.map((icon) => (
            <Icon key={icon} name={icon} size={16} color={foreground} />
          ))}
        </View>
      ) : (
        <Text maxFontSizeMultiplier={MAX_FONT_SCALE} style={[styles.mark, { color: foreground }]}>
          {mark ?? ' '}
        </Text>
      )}
    </Pressable>
  );
}

function useReviewLook() {
  const { t } = useTranslation();
  return ({ order, status }: GridItem): Look => {
    const { icon, mark, background, tint } = looks[status];
    return {
      background,
      tint,
      icons: icon ? [icon] : undefined,
      mark,
      label: t('review.cellLabel', { number: order, status: t(`review.status.${status}`) }),
    };
  };
}

/** 5 cột (3 khi cỡ chữ rất lớn, 8 từ 600). */
function useCellWidth(width: number) {
  const window = useWindowDimensions();
  const columns = window.width >= wideWidth ? 8 : window.fontScale >= 1.6 ? 3 : 5;
  return Math.floor((width - spacing.sm * (columns - 1)) / columns);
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
  const look = useReviewLook();
  const cell = useCellWidth(width);
  const statuses = (Object.keys(looks) as QuestionStatus[]).filter((status) => items.some((item) => item.status === status));
  return (
    <View style={styles.block}>
      <View style={styles.grid}>
        {items.map((item) => (
          <Cell
            key={item.order}
            order={item.order}
            look={look(item)}
            current={false}
            width={cell}
            onPress={() => onSelect(item.order)}
          />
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
  const look = useReviewLook();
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
          order={item.order}
          look={look(item)}
          current={item.order === current}
          width={STRIP_CELL}
          onPress={() => onSelect(item.order)}
        />
      ))}
    </ScrollView>
  );
}

/** Danh sách câu lúc đang làm: đánh dấu xem lại lấy màu trước đã trả lời; icon thì hiện đủ. */
export function WorkingGrid({
  items,
  current,
  width,
  onSelect,
}: {
  items: WorkingItem[];
  current: number;
  width: number;
  onSelect: (order: number) => void;
}) {
  const { t } = useTranslation();
  const cell = useCellWidth(width);
  const look = ({ order, answered, marked, troubled }: WorkingItem): Look => {
    const flags: [boolean, IconName, string][] = [
      [marked, 'flag', t('player.legend.marked')],
      [answered, 'check', t('player.legend.answered')],
      [troubled, 'alert', t('player.legend.troubled')],
    ];
    const shown = flags.filter(([on]) => on);
    const states = [answered ? null : t('player.legend.blank'), ...shown.map(([, , text]) => text)].filter(Boolean);
    return {
      background: marked ? colors.warningSoft : answered ? colors.successSoft : colors.surface,
      tint: marked ? colors.markedText : answered ? colors.successStrong : colors.muted,
      icons: shown.map(([, icon]) => icon),
      label: t('review.cellLabel', { number: order, status: states.join(', ').toLocaleLowerCase('vi') }),
    };
  };
  const legend: [IconName | null, string, string][] = [
    ['check', colors.successStrong, t('player.legend.answered')],
    ['flag', colors.markedText, t('player.legend.marked')],
    [null, colors.muted, t('player.legend.blank')],
    ['alert', colors.dangerStrong, t('player.legend.troubled')],
  ];
  return (
    <View style={styles.block}>
      <View style={styles.grid}>
        {items.map((item) => (
          <Cell
            key={item.order}
            order={item.order}
            look={look(item)}
            current={item.order === current}
            width={cell}
            onPress={() => onSelect(item.order)}
          />
        ))}
      </View>
      <View style={styles.legend}>
        {legend.map(([icon, tint, text]) => (
          <View key={text} style={styles.legendItem}>
            {icon ? <Icon name={icon} size={16} color={tint} /> : <View style={styles.blankSwatch} />}
            <Text style={styles.legendText}>{text}</Text>
          </View>
        ))}
      </View>
    </View>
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
  icons: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  mark: { ...typography.caption, fontWeight: '700' },
  blankSwatch: { width: 16, height: 16, borderRadius: 4, borderWidth: 1, borderColor: colors.borderStrong },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  legendText: { ...typography.label, color: colors.muted },
  // flexShrink: 0: ScrollView mặc định co được, màn thiếu chỗ thì ô số bị cắt mép dưới
  strip: { flexGrow: 0, flexShrink: 0, backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border },
  stripContent: { gap: spacing.sm, padding: spacing.sm },
});
