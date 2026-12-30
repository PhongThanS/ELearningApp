import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Banner, StaleBanner } from '@/components/banner';
import { Button } from '@/components/button';
import { Meta } from '@/components/card';
import { Icon } from '@/components/icon';
import { ImageViewer } from '@/components/image-viewer';
import { QuestionStrip, type QuestionStatus } from '@/components/question-grid';
import { maxCharsFor } from '@/components/rich-content/rich-content';
import { StateView } from '@/components/state-view';
import { StatusBadge, type Tone } from '@/components/status-badge';
import { useLayout } from '@/components/use-layout';
import type { ReviewQuestion, StudentResult } from '@/lib/api/types';
import { formatDuration, formatScore } from '@/lib/format';
import { colors, maxWidth, spacing, typography } from '@/lib/theme';
import { useResult } from './queries';
import { ResultGate } from './result-gate';
import { isSlow, needsLargeView, questionStatus, reviewQuestions } from './result-logic';
import { OPTION_CHROME, QuestionBody } from './review-question';

export function ReviewScreen() {
  const { t } = useTranslation();
  const { attemptId, q } = useLocalSearchParams<{ attemptId: string; q?: string }>();
  const query = useResult(attemptId);

  return (
    <ResultGate query={query}>
      {(result) => {
        const questions = reviewQuestions(result);
        // Mở thẳng địa chỉ khi chưa được phép: không có câu nào để hiện
        if (!questions) {
          return (
            <StateView
              icon="hidden"
              message={t('review.notAllowed')}
              action={{
                label: t('review.backToResult'),
                onPress: () => router.dismissTo({ pathname: '/results/[attemptId]', params: { attemptId } }),
              }}
            />
          );
        }
        return (
          <Pager
            result={result}
            questions={questions}
            startOrder={Number(q)}
            staleError={query.isError && !query.isFetching ? query.error : null}
            refetch={query.refetch}
          />
        );
      }}
    </ResultGate>
  );
}

const tones: Record<QuestionStatus, Tone> = { CORRECT: 'success', WRONG: 'danger', VOIDED: 'neutral', ESSAY: 'purple' };

/** Xem từng câu: dải số ở trên, Trước / Sau ở đáy; mỗi lần chỉ dựng một câu. */
function Pager({
  result,
  questions,
  startOrder,
  staleError,
  refetch,
}: {
  result: StudentResult;
  questions: ReviewQuestion[];
  startOrder: number;
  staleError: unknown;
  refetch: () => Promise<unknown>;
}) {
  const { t } = useTranslation();
  const { gutter } = useLayout();
  const window = useWindowDimensions();
  const [order, setOrder] = useState(startOrder);
  const [reload, setReload] = useState(0);
  const [image, setImage] = useState<string | null>(null);
  const [zoomed, setZoomed] = useState(false);
  const [latexFailed, setLatexFailed] = useState<readonly string[]>([]);

  const index = Math.max(0, questions.findIndex((item) => item.order === order));
  const question = questions[index];
  const width = Math.min(window.width, maxWidth.reading) - gutter * 2;
  // Lớp "Xem lớn" rộng hơn màn hình, cuộn được hai chiều
  const largeWidth = Math.max(window.width * 2.5, 900);

  // Cố định theo câu, để RichContent không dựng lại công thức khi không cần
  const onLatexError = useCallback(
    () => setLatexFailed((ids) => (ids.includes(question.id) ? ids : [...ids, question.id])),
    [question.id],
  );
  const retryImages = useCallback(async () => {
    setImage(null);
    await refetch();
    setReload((value) => value + 1);
  }, [refetch]);
  const onRetryImages = useCallback(() => void retryImages(), [retryImages]);

  const status = questionStatus(question);
  const statusLabel =
    status === 'ESSAY'
      ? question.maxScore === 0
        ? t('review.essayNoScore')
        : t('review.essayScore', { score: formatScore(question.score), max: formatScore(question.maxScore) })
      : status === 'VOIDED'
        ? t('review.voidedNote')
        : t(`review.status.${status}`);

  const body = (available: number) => (
    <QuestionBody
      question={question}
      media={result.media}
      width={available}
      reload={reload}
      onLatexError={onLatexError}
      onImagePress={setImage}
      onRetryImages={onRetryImages}
    />
  );
  const viewer = <ImageViewer url={image} onClose={() => setImage(null)} onRetry={onRetryImages} />;
  const large = needsLargeView(question, {
    content: maxCharsFor(width),
    option: maxCharsFor(width - OPTION_CHROME),
  });

  return (
    <View style={styles.screen}>
      <QuestionStrip
        items={questions.map((item) => ({ order: item.order, status: questionStatus(item) }))}
        current={question.order}
        onSelect={setOrder}
      />

      {/* key: đổi câu thì về đầu câu */}
      <ScrollView key={question.id} contentContainerStyle={[styles.content, { padding: gutter }]}>
        {staleError ? <StaleBanner error={staleError} onRetry={() => void refetch()} /> : null}
        <View style={styles.head}>
          <Text accessibilityRole="header" style={styles.title}>
            {t('review.question', { number: question.order })}
          </Text>
          <StatusBadge tone={tones[status]} label={statusLabel} />
          {status === 'ESSAY' ? null : (
            <Meta>{t('review.score', { score: formatScore(question.score), max: formatScore(question.maxScore) })}</Meta>
          )}
        </View>
        {question.timeSpentSeconds != null ? (
          <View style={styles.time}>
            <Icon name="upcoming" size={16} />
            <Meta>
              {t('review.timeSpent', { time: formatDuration(question.timeSpentSeconds) })}
              {isSlow(question) ? ` · ${t('review.slow')}` : ''}
            </Meta>
          </View>
        ) : null}

        {body(width)}

        {latexFailed.includes(question.id) ? <Banner message={t('review.latexError')} /> : null}
        {large ? <Button title={t('review.viewLarge')} variant="outline" onPress={() => setZoomed(true)} /> : null}
      </ScrollView>

      <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.bar}>
        <View style={styles.barItem}>
          <Button
            title={t('review.previous')}
            variant="outline"
            disabled={index === 0}
            onPress={() => setOrder(questions[index - 1].order)}
          />
        </View>
        <Text maxFontSizeMultiplier={1.3} style={styles.position}>
          {`${index + 1}/${questions.length}`}
        </Text>
        <View style={styles.barItem}>
          <Button
            title={t('review.next')}
            disabled={index >= questions.length - 1}
            onPress={() => setOrder(questions[index + 1].order)}
          />
        </View>
      </SafeAreaView>

      <Modal visible={zoomed} animationType="fade" onRequestClose={() => setZoomed(false)}>
        <SafeAreaView style={styles.screen}>
          {zoomed ? (
            <ScrollView>
              <ScrollView horizontal>
                <View style={[styles.large, { width: largeWidth }]}>{body(largeWidth - spacing.lg * 2)}</View>
              </ScrollView>
            </ScrollView>
          ) : null}
          <View style={styles.close}>
            <Button title={t('images.close')} onPress={() => setZoomed(false)} />
          </View>
          {/* Đang ở lớp phủ thì ảnh mở bên trong nó (iOS không mở được hai Modal ngang hàng) */}
          {zoomed ? viewer : null}
        </SafeAreaView>
      </Modal>
      {zoomed ? null : viewer}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { width: '100%', maxWidth: maxWidth.reading, alignSelf: 'center', gap: spacing.md },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  title: { ...typography.title, color: colors.text },
  time: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  barItem: { flex: 1 },
  position: { ...typography.body, color: colors.text, fontVariant: ['tabular-nums'] },
  large: { padding: spacing.lg },
  close: { padding: spacing.lg },
});
