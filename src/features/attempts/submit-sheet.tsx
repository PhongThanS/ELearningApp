import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/bottom-sheet';
import { Button } from '@/components/button';
import { errorMessage } from '@/lib/i18n';
import { colors, spacing, typography } from '@/lib/theme';
import type { AttemptView } from './attempt-session';
import { listOrders, ordersOf, submitSummary } from './player-view';

interface SubmitSheetProps {
  visible: boolean;
  view: AttemptView;
  /** confirm: lưu nốt rồi nộp; force: "Vẫn nộp". */
  onSubmit: (mode: 'confirm' | 'force') => void;
  /** "Làm tiếp", đóng hộp. */
  onClose: () => void;
}

/** Xác nhận nộp bài. Chỉ rời màn làm bài khi server đã nhận (`view.end`), không phải khi bấm nút. */
export function SubmitSheet({ visible, view, onSubmit, onClose }: SubmitSheetProps) {
  const { t } = useTranslation();
  const summary = submitSummary(view);
  const { submit, online } = view;
  const busy = submit === 'saving' || submit === 'submitting';
  const notSaved = submit === 'notSaved';

  const line = (text: string) => <Text style={styles.text}>{text}</Text>;
  const bullet = (shown: boolean, text: string) => (shown ? <Text style={styles.text}>{`• ${text}`}</Text> : null);

  const body = () => {
    if (notSaved) {
      return line(t('player.submit.notSavedText', { orders: listOrders(ordersOf(view.questions, view.unsavedIds)) }));
    }
    return (
      <>
        {line(
          t(summary.missing > 0 ? 'player.submit.summaryMissing' : 'player.submit.summary', {
            answered: summary.answered,
            total: summary.total,
            missing: summary.missing,
          }),
        )}
        {bullet(summary.marked > 0, t('player.submit.marked', { count: summary.marked }))}
        {bullet(
          summary.unfinishedOrders.length > 0,
          t('player.submit.unfinished', { orders: listOrders(summary.unfinishedOrders) }),
        )}
        {bullet(summary.unsaved > 0, t('player.submit.unsaved', { count: summary.unsaved }))}
        {bullet(
          summary.essayWithoutImageOrders.length > 0,
          t('player.submit.essayMissing', { orders: listOrders(summary.essayWithoutImageOrders) }),
        )}
        {line(t('player.submit.warning'))}
        {summary.hasGradedEssay ? line(t('player.submit.gradedEssay')) : null}
      </>
    );
  };

  const keepWorking = (
    <View style={styles.action}>
      <Button title={t('player.submit.continue')} variant="outline" disabled={busy} onPress={onClose} />
    </View>
  );

  const footer = (
    <>
      {busy ? (
        <View accessibilityLiveRegion="polite" style={styles.busy}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.text}>{t(submit === 'saving' ? 'player.submit.saving' : 'player.submit.submitting')}</Text>
        </View>
      ) : null}
      {!online && !busy ? <Text style={styles.warning}>{t('player.submit.offline')}</Text> : null}
      <View style={styles.actions}>
        {notSaved ? (
          <>
            <View style={styles.action}>
              <Button title={t('common.retry')} onPress={() => onSubmit('confirm')} />
            </View>
            {keepWorking}
            <View style={styles.action}>
              <Button
                title={t('player.submit.anyway')}
                variant="danger"
                disabled={!online}
                onPress={() => onSubmit('force')}
              />
            </View>
          </>
        ) : (
          <>
            {keepWorking}
            <View style={styles.action}>
              <Button
                title={t(submit === 'failed' ? 'common.retry' : 'player.submit.button')}
                variant="success"
                disabled={busy || !online}
                onPress={() => onSubmit('confirm')}
              />
            </View>
          </>
        )}
      </View>
    </>
  );

  return (
    <BottomSheet
      visible={visible}
      title={notSaved ? t('player.submit.notSavedTitle', { count: view.unsavedIds.length }) : t('player.submit.title')}
      onClose={onClose}
      footer={footer}>
      {view.notice ? (
        <Text accessibilityRole="alert" style={styles.warning}>
          {t('player.conflict', { orders: listOrders(view.notice.orders) })}
        </Text>
      ) : null}
      {submit === 'failed' ? (
        <View accessibilityRole="alert">
          <Text style={styles.error}>{t('player.submit.failed')}</Text>
          {view.submitError ? <Text style={styles.error}>{errorMessage(view.submitError)}</Text> : null}
        </View>
      ) : null}
      {body()}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  text: { ...typography.body, color: colors.text },
  warning: { ...typography.label, color: colors.warningStrong, fontWeight: '600' },
  error: { ...typography.body, color: colors.dangerStrong, fontWeight: '600' },
  busy: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  // Cỡ chữ lớn: các nút tự xuống dòng
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  action: { flexGrow: 1, flexBasis: 120 },
});
