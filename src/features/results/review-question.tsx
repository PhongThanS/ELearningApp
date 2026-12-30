import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { BrokenImage } from '@/components/broken-image';
import { Icon } from '@/components/icon';
import { RichContent } from '@/components/rich-content/rich-content';
import { useBrokenImages } from '@/components/use-broken-images';
import type { ContentFormat, ReviewQuestion } from '@/lib/api/types';
import { env } from '@/lib/env';
import { contentImageUrls, isClassicTrueFalse } from '@/lib/question-logic';
import { colors, radius, spacing, typography } from '@/lib/theme';
import { AnswerImages } from './answer-images';
import { fillInKey, isBlankChoice, questionTexts, statementRows } from './result-logic';

/** Bề rộng viền, lề, chữ A B C và khoảng cách của một lựa chọn: phần còn lại mới là của nội dung. */
export const OPTION_CHROME = 2 * 2 + spacing.md * 2 + 24 + spacing.md;

export interface QuestionBodyProps {
  question: ReviewQuestion;
  media: Record<string, string> | null | undefined;
  /** Bề rộng dành cho nội dung câu (dp). */
  width: number;
  /** Đổi sau mỗi lần "Tải lại ảnh": vẽ lại để thư viện tải ảnh lần nữa. */
  reload: number;
  onLatexError: () => void;
  onImagePress: (url: string) => void;
  onRetryImages: () => void;
}

/** Nội dung câu, bài làm so với đáp án, gợi ý, nhận xét, lời giải. Chỉ đọc. */
export function QuestionBody(props: QuestionBodyProps) {
  const { question, media, width, reload, onLatexError, onImagePress, onRetryImages } = props;
  const { t } = useTranslation();
  const broken = useBrokenImages(contentImageUrls(questionTexts(question), media, env.origin), reload);

  const rich = (content: string, available: number, format: ContentFormat = 'MARKDOWN') => (
    <RichContent
      content={content}
      format={format}
      media={media}
      origin={env.origin}
      width={available}
      onLatexError={onLatexError}
      onImagePress={onImagePress}
    />
  );
  const section = (title: string, children: ReactNode) => (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>
        {title}
      </Text>
      {children}
    </View>
  );
  const trueFalse = (value: boolean | undefined) =>
    value === undefined ? t('review.notChosen') : t(value ? 'review.true' : 'review.false');
  const blank = <Text style={styles.blank}>{t('review.blank')}</Text>;

  const answer = () => {
    if (question.type === 'ESSAY') {
      const text = question.answerText?.trim();
      return (
        <>
          {section(
            t('review.yourAnswer'),
            <>
              {text ? <Text style={styles.text}>{text}</Text> : question.images?.length ? null : blank}
              {question.images?.length ? (
                <AnswerImages images={question.images} onPress={onImagePress} onRetry={onRetryImages} />
              ) : null}
            </>,
          )}
          {question.gradedImages?.length
            ? section(
                t('review.graded'),
                <AnswerImages images={question.gradedImages} onPress={onImagePress} onRetry={onRetryImages} />,
              )
            : null}
        </>
      );
    }
    if (question.type === 'FILL_IN') {
      const text = question.answerText?.trim();
      const key = question.isCorrect ? '' : fillInKey(question);
      return (
        <>
          {section(t('review.yourAnswer'), text ? <Text style={styles.value}>{text}</Text> : blank)}
          {key ? section(t('review.answerKey'), <Text style={styles.value}>{key}</Text>) : null}
        </>
      );
    }
    if (question.type === 'TRUE_FALSE' && isClassicTrueFalse(question.options)) {
      const picked = question.selectedOptions[0]?.toUpperCase();
      const correct = question.correctOptions[0]?.toUpperCase();
      return (
        <>
          {section(
            t('review.yourAnswer'),
            picked ? <Text style={styles.value}>{trueFalse(picked === 'TRUE')}</Text> : blank,
          )}
          {section(t('review.answerKey'), <Text style={styles.value}>{correct ? trueFalse(correct === 'TRUE') : '—'}</Text>)}
        </>
      );
    }
    if (question.type === 'TRUE_FALSE') {
      return statementRows(question).map((row, index) => {
        const right = row.picked === row.answer;
        return (
          <View key={row.code} style={[styles.option, right ? styles.correct : styles.wrong, styles.statement]}>
            <View style={styles.row}>
              <Text style={styles.letter}>{`${String.fromCharCode(97 + index)})`}</Text>
              <View style={styles.flex}>{rich(row.content, width - OPTION_CHROME)}</View>
            </View>
            <View style={styles.tag}>
              <Icon name={right ? 'check' : 'cancel'} size={16} color={right ? colors.successStrong : colors.dangerStrong} />
              <View style={styles.flex}>
                <Text style={styles.text}>{t('review.yourAnswerValue', { value: trueFalse(row.picked) })}</Text>
                <Text style={styles.text}>{t('review.answerKeyValue', { value: trueFalse(row.answer) })}</Text>
              </View>
            </View>
          </View>
        );
      });
    }
    const options = question.options.map((option, index) => {
      const picked = question.selectedOptions.includes(option.code);
      const correct = question.correctOptions.includes(option.code);
      const tag = picked ? (correct ? 'pickedCorrect' : 'picked') : correct ? 'answerKey' : null;
      const tint = picked && !correct ? colors.dangerStrong : colors.successStrong;
      return (
        <View key={option.code} style={[styles.option, picked && !correct && styles.wrong, correct && styles.correct]}>
          <View style={styles.row}>
            <Text style={styles.letter}>{`${String.fromCharCode(65 + index)}.`}</Text>
            <View style={styles.flex}>{rich(option.content, width - OPTION_CHROME)}</View>
          </View>
          {tag ? (
            <View style={styles.tag}>
              <Icon name={picked && !correct ? 'cancel' : 'check'} size={16} color={tint} />
              <Text style={[styles.tagText, { color: tint }]}>{t(`review.${tag}`)}</Text>
            </View>
          ) : null}
        </View>
      );
    });
    return (
      <>
        {options}
        {isBlankChoice(question) ? blank : null}
      </>
    );
  };

  return (
    // key: thư viện nhớ ảnh đã lỗi theo link, vẽ lại từ đầu mới tải lại
    <View key={reload} style={styles.body}>
      {rich(question.content, width, question.contentFormat)}
      {broken ? <BrokenImage onRetry={onRetryImages} /> : null}
      {answer()}
      {question.theoryBasis?.trim()
        ? section(t('review.hint'), rich(question.theoryBasis, width - spacing.md * 2))
        : null}
      {question.manualComment?.trim()
        ? section(t('review.comment'), <Text style={styles.text}>{question.manualComment}</Text>)
        : null}
      {question.explanation?.trim()
        ? section(
            t(question.type === 'ESSAY' ? 'review.modelAnswer' : 'review.explanation'),
            rich(question.explanation, width - spacing.md * 2),
          )
        : null}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.md },
  flex: { flex: 1, minWidth: 0 },
  text: { ...typography.body, color: colors.text },
  value: { ...typography.body, color: colors.text, fontWeight: '700' },
  blank: { ...typography.body, color: colors.muted, fontStyle: 'italic' },
  section: {
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  sectionTitle: { ...typography.label, color: colors.muted, fontWeight: '700' },
  option: {
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radius,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  statement: { gap: spacing.sm },
  correct: { borderColor: colors.success },
  wrong: { borderColor: colors.danger },
  row: { flexDirection: 'row', gap: spacing.md },
  letter: { ...typography.body, color: colors.text, fontWeight: '700', minWidth: 24 },
  tag: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  tagText: { ...typography.label, fontWeight: '700', flexShrink: 1 },
});
