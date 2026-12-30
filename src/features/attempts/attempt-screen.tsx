import { useQuery } from '@tanstack/react-query';
import { Redirect, router, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Keyboard, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Banner } from '@/components/banner';
import { BrokenImage } from '@/components/broken-image';
import { Button } from '@/components/button';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { Icon } from '@/components/icon';
import { ImageViewer } from '@/components/image-viewer';
import { LargeView } from '@/components/large-view';
import { needsLargeView } from '@/components/large-view-logic';
import { maxCharsFor, RichContent } from '@/components/rich-content/rich-content';
import { StateView } from '@/components/state-view';
import { useBrokenImages } from '@/components/use-broken-images';
import { useLayout } from '@/components/use-layout';
import { useSession } from '@/features/auth/session-store';
import { toApiError } from '@/lib/api/client';
import type { Attempt } from '@/lib/api/types';
import { env } from '@/lib/env';
import { formatScore } from '@/lib/format';
import { keepScreenOn } from '@/lib/keep-screen-on';
import { queryClient } from '@/lib/query-client';
import { contentImageUrls } from '@/lib/question-logic';
import { colors, maxWidth, radius, spacing, touchSize, typography } from '@/lib/theme';
import { attemptApi } from './api';
import {
  type AttemptSession,
  attemptScreenRemoved,
  closeAttempt,
  openAttempt,
  useAttemptSession,
  useAttemptView,
} from './attempt-session';
import { AttemptTopBar } from './attempt-top-bar';
import { HintBox } from './hint-box';
import { NumberPad } from './number-pad';
import { answeredCount, hintState, listOrders, notSavedCount, pressKey, resultNotice } from './player-view';
import { OPTION_CHROME, QuestionAnswer } from './question-answer';
import { QuestionSheet } from './question-sheet';
import { SaveIndicator } from './save-indicator';
import { SessionOverlay } from './session-overlay';
import { SubmitSheet } from './submit-sheet';

const resultPath = '/results/[attemptId]';

/** Về màn trước; mở thẳng bằng địa chỉ thì không có màn trước, về trang đầu. */
function goBack() {
  if (router.canGoBack()) {
    router.back();
  } else {
    router.replace('/');
  }
}

/** Màn làm bài đề luyện. Bài đang mở sống ngoài màn (AttemptSession), chỉ đóng khi học sinh rời bài hoặc bài kết thúc. */
export function AttemptScreen() {
  const { attemptId } = useLocalSearchParams<{ attemptId: string }>();
  const session = useAttemptSession(attemptId);
  const signedIn = useSession((s) => s.status === 'signedIn');

  useEffect(
    () => () => {
      attemptScreenRemoved(attemptId);
      // Trạng thái đề, lượt đang làm ở các danh sách đã đổi
      void queryClient.invalidateQueries({ queryKey: ['/student/exams'] });
      void queryClient.invalidateQueries({ queryKey: ['/student/history'] });
    },
    [attemptId],
  );

  if (session) {
    return <AttemptPlayer key={session.attemptId} session={session} />;
  }
  return signedIn ? <AttemptLoader attemptId={attemptId} /> : <StateView loading />;
}

const isPlayable = (attempt: Attempt) =>
  attempt.kind === 'PRACTICE' && attempt.status === 'IN_PROGRESS' && attempt.questions.length > 0;

/** Chưa có bài trong bộ nhớ: tải lượt thi một lần rồi mở. */
function AttemptLoader({ attemptId }: { attemptId: string }) {
  const { t } = useTranslation();
  const query = useQuery({
    queryKey: ['/student/attempts/open', attemptId],
    queryFn: ({ signal }) => attemptApi.get(attemptId, signal),
    // Đã mở thành AttemptSession thì bản tải này không được dùng hay tải lại nữa
    staleTime: Infinity,
    gcTime: 0,
  });
  const attempt = query.data;

  useEffect(() => {
    if (attempt && isPlayable(attempt)) {
      openAttempt(attempt);
    }
  }, [attempt]);

  const back = { label: t('result.back'), onPress: goBack };
  const body = () => {
    if (query.error && !attempt) {
      return toApiError(query.error).status === 404 ? (
        <StateView message={t('result.notFound')} action={back} />
      ) : (
        <View style={styles.flex}>
          <StateView message={t('player.loadError')} onRetry={() => void query.refetch()} />
          <Button title={t('result.back')} variant="outline" onPress={goBack} />
        </View>
      );
    }
    if (!attempt || isPlayable(attempt)) {
      return (
        <View style={styles.center}>
          <StateView loading />
          <Text style={styles.muted}>{t('player.loading')}</Text>
        </View>
      );
    }
    if (attempt.status === 'CANCELLED') {
      return <StateView icon="cancel" message={t('player.cancelled')} action={back} />;
    }
    if (attempt.status !== 'IN_PROGRESS') {
      return <Redirect href={{ pathname: resultPath, params: { attemptId } }} />;
    }
    return <StateView message={t('player.gradedOnWeb')} action={back} />;
  };

  return <SafeAreaView style={styles.screen}>{body()}</SafeAreaView>;
}

/** Chỉ màn đang trả lời mới giữ màn hình sáng; gỡ ra là máy tự khóa theo cài đặt. */
function KeepScreenOn() {
  useEffect(keepScreenOn, []);
  return null;
}

function AttemptPlayer({ session }: { session: AttemptSession }) {
  const { t } = useTranslation();
  const view = useAttemptView(session);
  const { gutter } = useLayout();
  const window = useWindowDimensions();
  const status = useSession((s) => s.status);
  const mustChangePassword = useSession((s) => s.user?.mustChangePassword ?? false);
  const locked = status === 'reauth' || mustChangePassword;

  // Màn được dựng lại giữa lúc đang nộp thì hộp nộp phải còn đó
  const [sheet, setSheet] = useState<'list' | 'submit' | null>(view.submit === 'idle' ? null : 'submit');
  const [padOpen, setPadOpen] = useState(false);
  /** Đang hỏi "Rời bài làm?"; `go` là việc làm tiếp khi đồng ý. */
  const [leaveAsk, setLeaveAsk] = useState<{ go: () => void } | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [image, setImage] = useState<string | null>(null);
  const [imageReload, setImageReload] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const [reopenedSeen, setReopenedSeen] = useState(false);
  const [latexFailed, setLatexFailed] = useState<readonly string[]>([]);

  const { questions, currentIndex, end } = view;
  const question = questions[currentIndex];
  const draft = view.answers[question.id];
  const media = view.attempt.media;
  const width = Math.min(window.width, maxWidth.reading) - gutter * 2;

  // Quay lại (nút, cử chỉ): đang mở bàn phím số thì đóng nó trước, còn không thì hỏi
  const disablePrevention = usePreventRemove(!leaving && end === null, ({ repeat }) => {
    if (padOpen && !locked) {
      setPadOpen(false);
    } else {
      setLeaveAsk({ go: repeat });
    }
  });

  // Server đã nhận bài hoặc lượt thi đã kết thúc: sang Kết quả, quay lại không về màn làm bài
  useEffect(() => {
    const params = end && resultNotice(end);
    if (params) {
      queryClient.removeQueries({ queryKey: ['/student/attempts/result', session.attemptId] });
      disablePrevention();
      router.replace({ pathname: resultPath, params: { attemptId: session.attemptId, ...params } });
    }
  }, [end, session, disablePrevention]);

  // Cố định theo câu, để RichContent không dựng lại công thức khi chỉ đổi câu trả lời
  const onLatexError = useCallback(
    () => setLatexFailed((ids) => (ids.includes(question.id) ? ids : [...ids, question.id])),
    [question.id],
  );
  const retryImages = useCallback(async () => {
    setImage(null);
    try {
      await session.reload({ media: true });
    } catch {
      // Không tải được link mới thì vẫn vẽ lại, khung "ảnh không hiển thị được" còn đó để thử tiếp
    }
    setImageReload((value) => value + 1);
  }, [session]);
  const onRetryImages = useCallback(() => void retryImages(), [retryImages]);

  const texts = [question.content, ...question.options.map((o) => o.content), question.theoryBasis ?? null];
  const broken = useBrokenImages(contentImageUrls(texts, media, env.origin), imageReload);

  const goTo = (index: number) => {
    Keyboard.dismiss();
    setPadOpen(false);
    setSheet(null);
    session.goto(index);
  };
  const openSheet = (next: 'list' | 'submit') => {
    Keyboard.dismiss();
    setPadOpen(false);
    setSheet(next);
  };
  const closeSubmit = () => {
    // Lệnh nộp đã gửi đi thì phải chờ kết quả
    if (view.submit !== 'submitting') {
      session.cancelSubmit();
      setSheet(null);
    }
  };
  const askLeave = () => {
    Keyboard.dismiss();
    setPadOpen(false);
    setLeaveAsk({
      go: () => {
        disablePrevention();
        goBack();
      },
    });
  };
  const confirmLeave = () => {
    const go = leaveAsk?.go;
    setLeaveAsk(null);
    if (locked) {
      // Đang bị màn đăng nhập / đổi mật khẩu che: đóng bài là guard tự gỡ màn này
      closeAttempt();
    } else {
      session.leave();
      setLeaving(true);
      go?.();
    }
  };

  const notSaved = notSavedCount(view);
  const leaveDialog = (
    <ConfirmDialog
      visible={leaveAsk !== null}
      title={t('player.leaveDialog.title')}
      message={t('player.leaveDialog.message')}
      error={notSaved > 0 ? t('player.leaveDialog.unsaved', { count: notSaved }) : null}
      confirmLabel={t('player.leaveDialog.confirm')}
      cancelLabel={t('player.leaveDialog.stay')}
      preferCancel
      destructive={notSaved > 0}
      onConfirm={confirmLeave}
      onCancel={() => setLeaveAsk(null)}
    />
  );

  if (end?.reason === 'CANCELLED' || end?.reason === 'NOT_FOUND') {
    return (
      <SafeAreaView style={styles.screen}>
        <StateView
          icon="cancel"
          message={t(end.reason === 'CANCELLED' ? 'player.cancelled' : 'result.notFound')}
          action={{ label: t('exam.backToList'), onPress: () => router.dismissTo('/') }}
        />
      </SafeAreaView>
    );
  }

  // Thay hẳn nội dung: đề bị che, mọi hộp và lớp phủ khác cũng biến mất
  if (locked) {
    return (
      <>
        <SessionOverlay mode={status === 'reauth' ? 'login' : 'password'} notSaved={notSaved} onLeave={askLeave} />
        {leaveDialog}
      </>
    );
  }

  const showQuestion = (order: number) => goTo(questions.findIndex((q) => q.order === order));
  const answer = (available: number, readOnly: boolean) => (
    <QuestionAnswer
      question={question}
      draft={draft}
      width={available}
      media={media}
      onImagePress={setImage}
      onLatexError={onLatexError}
      onSelect={(codes) => session.select(question.id, codes)}
      onStatement={(code, value) => session.setStatement(question.id, code, value)}
      onText={(text) => session.setText(question.id, text)}
      padOpen={padOpen}
      onOpenPad={() => setPadOpen(true)}
      readOnly={readOnly}
    />
  );
  const content = (available: number) => (
    <RichContent
      content={question.content}
      format={question.contentFormat}
      media={media}
      origin={env.origin}
      width={available}
      onImagePress={setImage}
      onLatexError={onLatexError}
    />
  );
  const large = needsLargeView(question, { content: maxCharsFor(width), option: maxCharsFor(width - OPTION_CHROME) });
  const viewer = <ImageViewer url={image} onClose={() => setImage(null)} onRetry={onRetryImages} />;
  const isNumber = question.type === 'FILL_IN' && question.answerDataType === 'NUMBER';
  const last = currentIndex === questions.length - 1;
  const marked = draft.isMarkedForReview;

  return (
    <SafeAreaView style={styles.screen}>
      {end ? null : <KeepScreenOn />}
      <AttemptTopBar
        examName={view.attempt.examName}
        onClose={askLeave}
        status={<SaveIndicator view={view} onShowQuestion={showQuestion} />}
        answered={answeredCount(view)}
        total={questions.length}
      />
      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        {/* key: đổi câu thì về đầu câu */}
        <ScrollView
          key={question.id}
          style={styles.flex}
          contentContainerStyle={[styles.content, { padding: gutter }]}
          keyboardShouldPersistTaps="handled">
          {view.reopened && !reopenedSeen ? (
            <Banner
              message={t('player.reopened')}
              action={{
                label: t('player.openList'),
                onPress: () => {
                  setReopenedSeen(true);
                  openSheet('list');
                },
              }}
              onClose={() => setReopenedSeen(true)}
            />
          ) : null}
          {view.notice ? (
            <Banner
              message={t('player.conflict', { orders: listOrders(view.notice.orders) })}
              onClose={() => session.dismissNotice()}
            />
          ) : null}

          <View style={styles.head}>
            <View style={styles.headText}>
              <Text accessibilityRole="header" style={styles.title}>
                {t('player.questionOf', { number: question.order, total: questions.length })}
              </Text>
              {question.score > 0 ? (
                <Text style={styles.muted}>{t('player.score', { score: formatScore(question.score) })}</Text>
              ) : null}
            </View>
            <Pressable
              accessibilityRole="switch"
              accessibilityState={{ checked: marked }}
              onPress={() => session.mark(question.id, !marked)}
              style={[styles.mark, marked && styles.marked]}>
              <Icon name="flag" color={marked ? colors.markedText : colors.muted} />
              <Text style={[styles.markText, marked && styles.markedText]}>{t('player.mark')}</Text>
            </Pressable>
          </View>

          {/* key: thư viện nhớ ảnh đã lỗi theo link, vẽ lại từ đầu mới tải lại */}
          <View key={imageReload} style={styles.body}>
            {content(width)}
            {broken ? <BrokenImage onRetry={onRetryImages} /> : null}
            {answer(width, false)}
            <HintBox
              key={question.id}
              hint={hintState(question, view.attempt)}
              width={width}
              media={media}
              onOpen={() => session.openHint(question.id)}
              onImagePress={setImage}
            />
          </View>
          {latexFailed.includes(question.id) ? <Banner message={t('review.latexError')} /> : null}
          {large ? <Button title={t('review.viewLarge')} variant="outline" onPress={() => setZoomed(true)} /> : null}
        </ScrollView>

        {padOpen && isNumber ? (
          <NumberPad
            onKey={(key) => session.setText(question.id, pressKey(draft.answerText ?? '', key, question.expectedLength))}
            onDone={() => setPadOpen(false)}
          />
        ) : null}

        <View style={styles.bar}>
          <View style={styles.barItem}>
            <Button
              title={t('review.previous')}
              variant="outline"
              disabled={currentIndex === 0}
              onPress={() => goTo(currentIndex - 1)}
            />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('player.listLabel', { current: currentIndex + 1, total: questions.length })}
            onPress={() => openSheet('list')}
            style={styles.position}>
            <Icon name="grid" color={colors.primaryStrong} />
            <Text maxFontSizeMultiplier={1.3} style={styles.positionText}>
              {`${currentIndex + 1}/${questions.length}`}
            </Text>
          </Pressable>
          <View style={styles.barItem}>
            {last ? (
              <Button title={t('player.submit.button')} variant="success" onPress={() => openSheet('submit')} />
            ) : (
              <Button title={t('review.next')} onPress={() => goTo(currentIndex + 1)} />
            )}
          </View>
        </View>
      </KeyboardAvoidingView>

      <QuestionSheet
        visible={sheet === 'list'}
        view={view}
        onSelect={goTo}
        onSubmit={() => openSheet('submit')}
        onClose={() => setSheet(null)}
      />
      <SubmitSheet
        visible={sheet === 'submit' && end === null}
        view={view}
        onSubmit={(mode) => void session.submit(mode)}
        onClose={closeSubmit}
      />
      <LargeView
        visible={zoomed}
        onClose={() => setZoomed(false)}
        header={
          <View style={styles.largeStatus}>
            <SaveIndicator view={view} />
          </View>
        }
        overlay={viewer}>
        {(available) => (
          <View style={styles.body}>
            {content(available)}
            {answer(available, true)}
          </View>
        )}
      </LargeView>
      {zoomed ? null : viewer}
      {leaveDialog}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: spacing.xl },
  content: { width: '100%', maxWidth: maxWidth.reading, alignSelf: 'center', gap: spacing.md },
  body: { gap: spacing.md },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  headText: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: spacing.sm },
  title: { ...typography.title, color: colors.text },
  muted: { ...typography.label, color: colors.muted },
  mark: {
    minHeight: touchSize,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: radius,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  marked: { backgroundColor: colors.warningSoft, borderColor: colors.markedText },
  markText: { ...typography.label, color: colors.muted, fontWeight: '600' },
  markedText: { color: colors.markedText },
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
  position: {
    minHeight: touchSize,
    minWidth: 80,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  positionText: { ...typography.body, color: colors.primaryStrong, fontWeight: '700', fontVariant: ['tabular-nums'] },
  largeStatus: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
});
