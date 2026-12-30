import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { type AssignedState, assignedState, type CardAction, cardActions, dueDisplay, isUntimed } from '@/lib/exam-logic';
import type { StudentExamItem } from '@/lib/api/types';
import { formatDateTime, formatScore } from '@/lib/format';
import { openAttemptScreen } from '@/lib/open-attempt';
import { openResult } from '@/lib/open-result';
import { colors, spacing, touchSize, typography } from '@/lib/theme';
import { Button } from './button';
import { cardStyle, Meta } from './card';
import { Icon, type IconName } from './icon';
import { StatusBadge, type Tone } from './status-badge';

const badges: Record<AssignedState, { icon: IconName; tone: Tone }> = {
  DOING: { icon: 'doing', tone: 'warning' },
  TODO: { icon: 'todo', tone: 'primary' },
  UPCOMING: { icon: 'upcoming', tone: 'neutral' },
  OVERDUE: { icon: 'alert', tone: 'danger' },
  DONE: { icon: 'check', tone: 'success' },
};

/** Thẻ đề ở danh sách. Đề luyện vào làm được; đề tính điểm chỉ xem đề hoặc kết quả. */
export function ExamCard({ exam, onOpen }: { exam: StudentExamItem; onOpen: (examId: string) => void }) {
  const { t } = useTranslation();
  const state = assignedState(exam);
  const overdue = state === 'OVERDUE';
  const open = () => onOpen(exam.examId);
  const button = (action: CardAction) => {
    switch (action.kind) {
      case 'EXPIRED':
        return <Button key={action.kind} title={t('exam.expired')} disabled />;
      case 'CONTINUE':
        return (
          <Button key={action.kind} title={t('exam.continue')} onPress={() => openAttemptScreen(action.attemptId)} />
        );
      case 'RESULT':
        return (
          <Button key={action.kind} title={t('result.view')} variant="outline" onPress={() => openResult(action.attemptId)} />
        );
      case 'TAKE':
        return <Button key={action.kind} title={t('exam.take')} onPress={open} />;
      case 'AGAIN':
        return <Button key={action.kind} title={t('exam.again')} onPress={open} />;
      case 'VIEW':
        return (
          <Button
            key={action.kind}
            title={t('exam.view')}
            variant={state === 'DOING' || state === 'TODO' ? 'primary' : 'outline'}
            onPress={open}
          />
        );
    }
  };

  const due = dueDisplay(exam);
  const dueValue =
    due.kind === 'DATE' && exam.endAt
      ? formatDateTime(exam.endAt)
      : t(due.kind === 'CLOSED' ? 'exam.dueClosed' : 'exam.unlimited');
  const dueColor = due.tone === 'over' ? colors.dangerStrong : due.tone === 'warn' ? colors.warningStrong : colors.muted;

  const facts = [
    isUntimed(exam) ? t('exam.untimed') : t('exam.duration', { count: exam.durationMinutes }),
    t('exam.questions', { count: exam.questionCount }),
    exam.categoryName,
  ].filter(Boolean);

  return (
    <View style={styles.card}>
      <View style={styles.top}>
        <StatusBadge label={t(`examState.${state}`)} {...badges[state]} />
        <Meta>{t(`examKind.${exam.kind}`)}</Meta>
      </View>

      {/* Đề quá hạn không mở được: không bấm được và không có mũi tên */}
      <Pressable
        accessibilityRole={overdue ? undefined : 'link'}
        disabled={overdue}
        onPress={open}
        style={({ pressed }) => [styles.titleRow, pressed && styles.pressed]}>
        <Text style={styles.title}>{exam.name}</Text>
        {overdue ? null : <Icon name="next" size={24} />}
      </Pressable>

      <View style={styles.due}>
        <Icon name={due.tone === 'over' ? 'alert' : 'calendar'} size={16} color={dueColor} />
        <Text style={[styles.dueText, { color: dueColor }, due.tone && styles.strong]}>
          {t('exam.due', { value: dueValue })}
        </Text>
      </View>
      {state === 'UPCOMING' && exam.startAt ? <Meta>{t('exam.openFrom', { time: formatDateTime(exam.startAt) })}</Meta> : null}
      <Meta>{facts.join(' · ')}</Meta>
      {exam.assignedByName && exam.assignedAt ? (
        <Meta>{t('exam.assignedBy', { name: exam.assignedByName, time: formatDateTime(exam.assignedAt) })}</Meta>
      ) : null}
      {/* Server chỉ trả điểm khi học sinh được xem */}
      {exam.officialScore != null ? (
        <Meta tone="success">
          {exam.officialMaxScore != null
            ? t('exam.score', { score: formatScore(exam.officialScore), max: formatScore(exam.officialMaxScore) })
            : t('exam.scoreOnly', { score: formatScore(exam.officialScore) })}
        </Meta>
      ) : null}

      <View style={styles.actions}>
        {cardActions(exam).map((action) => (
          <View key={action.kind} style={styles.action}>
            {button(action)}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // flexGrow: hai thẻ cùng hàng cao bằng nhau
  card: { ...cardStyle, flexGrow: 1 },
  top: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  titleRow: { minHeight: touchSize, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  pressed: { opacity: 0.7 },
  title: { ...typography.title, color: colors.text, flex: 1 },
  due: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  dueText: { ...typography.label, flexShrink: 1 },
  strong: { fontWeight: '700' },
  // Cỡ chữ lớn: hai nút tự xuống hai dòng
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  action: { flexGrow: 1, flexBasis: 140 },
});
