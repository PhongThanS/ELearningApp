import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/button';
import { Card, Meta } from '@/components/card';
import { StateView } from '@/components/state-view';
import { StatusBadge } from '@/components/status-badge';
import type { AttendanceHistoryItem } from '@/lib/api/types';
import { formatDateOnly, formatScore } from '@/lib/format';
import { colors, spacing, typography } from '@/lib/theme';
import { attendanceBadges, homeworkKey } from './attendance-labels';
import { DIARY_PREVIEW, sortSessions, weekdayOf } from './portal-logic';

/** Nhật ký học tập và điểm danh: mỗi buổi một thẻ, mới nhất trước, mặc định vài buổi. */
export function StudyDiary({ items }: { items: AttendanceHistoryItem[] }) {
  const { t } = useTranslation();
  const [showAll, setShowAll] = useState(false);
  const sessions = sortSessions(items);

  if (sessions.length === 0) {
    return (
      <View>
        <StateView message={t('info.noSessions')} />
      </View>
    );
  }
  return (
    <>
      {(showAll ? sessions : sessions.slice(0, DIARY_PREVIEW)).map((session) => (
        <SessionCard key={session.sessionDate} session={session} />
      ))}
      {sessions.length > DIARY_PREVIEW ? (
        <Button
          variant="outline"
          title={showAll ? t('info.collapse') : t('info.viewAllSessions', { count: sessions.length })}
          onPress={() => setShowAll((value) => !value)}
        />
      ) : null}
    </>
  );
}

function SessionCard({ session }: { session: AttendanceHistoryItem }) {
  const { t } = useTranslation();
  const homework = homeworkKey(session);
  return (
    <Card>
      <View style={styles.row}>
        <Text style={styles.day}>
          {t(`weekday.${weekdayOf(session.sessionDate)}`)}, {formatDateOnly(session.sessionDate)}
        </Text>
        {/* Chưa điểm danh thì để trống */}
        {session.status ? (
          <StatusBadge label={t(`attendanceStatus.${session.status}`)} {...attendanceBadges[session.status]} />
        ) : null}
      </View>
      <Text style={styles.topic}>{session.topic || '—'}</Text>
      <View style={styles.row}>
        <Meta tone="text">
          {t('info.assessment')}: {formatScore(session.assessmentScore)}
        </Meta>
        <Meta tone="text">
          {t('info.homeworkScore')}: {formatScore(session.homeworkScore)}
        </Meta>
      </View>
      {homework ? <Meta tone="text">{t('info.homeworkStatus', { value: t(homework) })}</Meta> : null}
      {session.note ? <Text style={styles.note}>{t('info.note', { value: session.note })}</Text> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  day: { ...typography.body, color: colors.text, fontWeight: '700', flexShrink: 1 },
  topic: { ...typography.body, color: colors.text },
  note: { ...typography.label, color: colors.text },
});
