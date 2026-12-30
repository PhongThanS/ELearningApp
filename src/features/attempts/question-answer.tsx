import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, type PressableProps, StyleSheet, Text, TextInput, View } from 'react-native';

import { RichContent } from '@/components/rich-content/rich-content';
import type { AttemptQuestion } from '@/lib/api/types';
import { env } from '@/lib/env';
import { isClassicTrueFalse, readStatements } from '@/lib/question-logic';
import { colors, radius, spacing, touchSize, typography } from '@/lib/theme';
import { type AnswerDraft, isValidNumberAnswer } from './player-state';
import { numberCells } from './player-view';

/** Bề rộng viền, lề, dấu chọn và khoảng cách của một lựa chọn: phần còn lại mới là của nội dung. */
export const OPTION_CHROME = 2 * 2 + spacing.md * 2 + 28 + spacing.md;
const MAX_TEXT = 1000;
const SHOW_COUNT_FROM = 900;
/** Android bắt đầu cuộn ngang khi ngón tay đi chừng này (dp); chưa tới thì vẫn là chạm. */
const TOUCH_SLOP = 8;

export interface QuestionAnswerProps {
  question: AttemptQuestion;
  draft: AnswerDraft;
  /** Bề rộng dành cho nội dung câu (dp). */
  width: number;
  media: Record<string, string>;
  onImagePress: (url: string) => void;
  onLatexError: () => void;
  /** Mọi mã đang chọn; rỗng = bỏ chọn. */
  onSelect: (codes: string[]) => void;
  onStatement: (code: string, value: boolean) => void;
  onText: (text: string) => void;
  /** Bàn phím số riêng đang mở. */
  padOpen: boolean;
  onOpenPad: () => void;
  /** "Xem lớn": chỉ để đọc. */
  readOnly?: boolean;
}

/** Phần trả lời của một câu: sáu loại câu của đề luyện (thiết kế mục 3.5). Không đọc đáp án, đúng / sai nào. */
export function QuestionAnswer(props: QuestionAnswerProps) {
  const { question, draft, width, media, onImagePress, onLatexError, readOnly = false } = props;
  const { t } = useTranslation();
  const rich = (content: string, available: number) => (
    <RichContent
      content={content}
      media={media}
      origin={env.origin}
      width={available}
      onImagePress={onImagePress}
      onLatexError={onLatexError}
    />
  );
  const clear = (shown: boolean) =>
    shown && !readOnly ? (
      <Pressable accessibilityRole="button" onPress={() => props.onSelect([])} style={styles.clear}>
        <Text style={styles.clearText}>{t('player.clear')}</Text>
      </Pressable>
    ) : null;

  if (question.type === 'ESSAY') {
    return (
      <View style={styles.essay}>
        <Text style={styles.text}>{t('player.essay')}</Text>
        {question.images?.length ? (
          <Text style={styles.strong}>{t('player.essayImages', { count: question.images.length })}</Text>
        ) : null}
      </View>
    );
  }

  if (question.type === 'FILL_IN') {
    // Đáp án đã hiện ở phần đọc thì không cần lặp lại ở "Xem lớn"
    if (readOnly) return null;
    const value = draft.answerText ?? '';
    if (question.answerDataType !== 'NUMBER') {
      return (
        <View style={styles.block}>
          <TextInput
            accessibilityLabel={t('player.fillText')}
            placeholder={t('player.fillText')}
            placeholderTextColor={colors.muted}
            multiline
            maxLength={MAX_TEXT}
            value={value}
            onChangeText={props.onText}
            style={styles.input}
          />
          {value.length > SHOW_COUNT_FROM ? <Text style={styles.muted}>{`${value.length}/${MAX_TEXT}`}</Text> : null}
        </View>
      );
    }
    const cells = numberCells(value, question.expectedLength);
    const active = props.padOpen ? Math.min(value.length, cells.length - 1) : -1;
    return (
      <View style={styles.block}>
        <Text style={styles.muted}>{t('player.fillNumber')}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={value ? t('player.numberValue', { value }) : t('player.numberEmpty')}
          onPress={props.onOpenPad}
          style={styles.cells}>
          {cells.map((char, index) => (
            <View key={index} style={[styles.cell, index === active && styles.activeCell]}>
              <Text maxFontSizeMultiplier={1.3} style={styles.digit}>
                {char === '-' ? '−' : char}
              </Text>
            </View>
          ))}
        </Pressable>
        {isValidNumberAnswer(value) ? null : <Text style={styles.warning}>{t('player.unfinished')}</Text>}
      </View>
    );
  }

  if (question.type === 'TRUE_FALSE' && !isClassicTrueFalse(question.options)) {
    const chosen = readStatements(draft);
    return (
      <View style={styles.block}>
        <Text style={styles.muted}>
          {t('player.statementsChosen', { count: chosen.size, total: question.options.length })}
        </Text>
        {question.options.map((option, index) => {
          const picked = chosen.get(option.code.toUpperCase());
          return (
            <View key={option.code} style={styles.statement}>
              <View style={styles.row}>
                <Text style={styles.strong}>{`${String.fromCharCode(97 + index)})`}</Text>
                <View style={styles.flex}>{rich(option.content, width - spacing.xl)}</View>
              </View>
              <Pair
                picked={picked}
                disabled={readOnly}
                label={`${String.fromCharCode(97 + index)})`}
                onPick={(value) => props.onStatement(option.code, value)}
              />
              {picked === undefined ? <Text style={styles.muted}>{t('review.notChosen')}</Text> : null}
            </View>
          );
        })}
        {clear(question.options.length === 1 && chosen.size > 0)}
      </View>
    );
  }

  if (question.type === 'TRUE_FALSE') {
    const code = draft.selectedOptions[0]?.toUpperCase();
    return (
      <View style={styles.block}>
        <Pair
          picked={code === undefined ? undefined : code === 'TRUE'}
          disabled={readOnly}
          onPick={(value) => props.onSelect([value ? 'TRUE' : 'FALSE'])}
        />
        {clear(code !== undefined)}
      </View>
    );
  }

  const multiple = question.type === 'MULTIPLE_CHOICE';
  return (
    <View style={styles.block}>
      {multiple ? <Text style={styles.muted}>{t('player.multiple')}</Text> : null}
      {question.options.map((option, index) => {
        const selected = draft.selectedOptions.includes(option.code);
        const pick = () => {
          if (!multiple) {
            props.onSelect([option.code]);
          } else {
            const rest = draft.selectedOptions.filter((c) => c !== option.code);
            props.onSelect(selected ? rest : [...rest, option.code]);
          }
        };
        return (
          <Option
            key={option.code}
            accessibilityRole={multiple ? 'checkbox' : 'radio'}
            accessibilityState={{ checked: selected, disabled: readOnly }}
            disabled={readOnly}
            onPress={pick}
            style={[styles.option, selected && styles.selected]}>
            <View style={[styles.mark, !multiple && styles.round, selected && styles.markSelected]}>
              <Text maxFontSizeMultiplier={1.3} style={[styles.markText, selected && styles.markTextSelected]}>
                {String.fromCharCode(65 + index)}
              </Text>
            </View>
            <View style={styles.flex}>{rich(option.content, width - OPTION_CHROME)}</View>
          </Option>
        );
      })}
      {clear(!multiple && draft.selectedOptions.length > 0)}
    </View>
  );
}

/**
 * Ô lựa chọn chạm được. Công thức, bảng rộng bên trong cuộn ngang, nhưng thư viện không báo cho React Native biết cú chạm
 * đã thành cú cuộn, nên nhấc ngón tay vẫn bị tính là chạm và đổi câu trả lời.
 */
function Option({ onPress, ...props }: PressableProps & { onPress: () => void }) {
  const startX = useRef(0);
  const swiped = useRef(false);
  return (
    <Pressable
      {...props}
      onTouchStart={({ nativeEvent }) => {
        startX.current = nativeEvent.pageX;
        swiped.current = false;
      }}
      onTouchMove={({ nativeEvent }) => {
        // Giữ nguyên cả khi ngón tay quay về chỗ cũ
        swiped.current ||= Math.abs(nativeEvent.pageX - startX.current) > TOUCH_SLOP;
      }}
      onPress={({ nativeEvent }) => {
        // Trình đọc màn hình bấm mà không chạm: cú vuốt trước đó không được chặn
        if (!nativeEvent.changedTouches || !swiped.current) {
          onPress();
        }
      }}
    />
  );
}

/** Hai nút Đúng / Sai; chưa chọn thì cả hai viền trắng. */
function Pair({
  picked,
  disabled,
  label,
  onPick,
}: {
  picked: boolean | undefined;
  disabled: boolean;
  /** Ý nào, để trình đọc màn hình phân biệt. */
  label?: string;
  onPick: (value: boolean) => void;
}) {
  const { t } = useTranslation();
  return (
    <View style={styles.pair}>
      {[true, false].map((value) => {
        const selected = picked === value;
        const text = t(value ? 'review.true' : 'review.false');
        return (
          <Pressable
            key={String(value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected, disabled }}
            accessibilityLabel={label ? `${label} ${text}` : text}
            disabled={disabled}
            onPress={() => onPick(value)}
            style={[styles.choice, selected && styles.choiceSelected]}>
            <Text style={[styles.choiceText, selected && styles.choiceTextSelected]}>{selected ? `✓ ${text}` : text}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing.md },
  flex: { flex: 1, minWidth: 0 },
  row: { flexDirection: 'row', gap: spacing.sm },
  text: { ...typography.body, color: colors.text },
  strong: { ...typography.body, color: colors.text, fontWeight: '700' },
  muted: { ...typography.label, color: colors.muted },
  warning: { ...typography.label, color: colors.warningStrong, fontWeight: '600' },
  essay: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  option: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderWidth: 2,
    borderColor: colors.border,
    borderRadius: radius,
    backgroundColor: colors.surface,
  },
  selected: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  mark: {
    width: 28,
    height: 28,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  round: { borderRadius: 14 },
  markSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  markText: { ...typography.caption, color: colors.text, fontWeight: '700' },
  markTextSelected: { color: colors.surface },
  clear: { minHeight: touchSize, alignSelf: 'flex-start', justifyContent: 'center' },
  clearText: { ...typography.body, color: colors.primaryStrong, fontWeight: '600' },
  statement: { gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.md },
  // Cỡ chữ lớn: hai nút xếp dọc
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  choice: {
    flexGrow: 1,
    flexBasis: 140,
    minHeight: touchSize,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius,
    backgroundColor: colors.surface,
  },
  choiceSelected: { backgroundColor: colors.navy, borderColor: colors.navy },
  choiceText: { ...typography.body, color: colors.text },
  choiceTextSelected: { color: colors.surface, fontWeight: '700' },
  input: {
    ...typography.body,
    minHeight: touchSize,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    color: colors.text,
    backgroundColor: colors.surface,
    textAlignVertical: 'top',
  },
  cells: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: spacing.sm, minHeight: touchSize },
  cell: {
    width: 48,
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius,
    backgroundColor: colors.surface,
  },
  activeCell: { borderWidth: 2, borderColor: colors.primary },
  digit: { ...typography.heading, color: colors.text },
});
