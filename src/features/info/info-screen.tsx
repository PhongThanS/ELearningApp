import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { StateView } from '@/components/state-view';
import { useLayout } from '@/components/use-layout';
import { useMyClassrooms } from '@/features/classes/queries';
import type { MyClassroom } from '@/lib/api/types';
import { colors, maxWidth, spacing, typography } from '@/lib/theme';
import { ClassSelector } from './class-selector';
import { LinkRow } from './link-row';
import { MonthSelector } from './month-selector';
import { MonthSummaryView } from './month-summary-view';
import { recentMonths, selectClassroom, vnMonth } from './portal-logic';
import { useAttendanceHistory, useMonthHistory, useMonthSummary } from './queries';
import { QueryBlock } from './query-block';
import { ScoreTable } from './score-table';
import { StudyDiary } from './study-diary';

/** Tab Thông tin: điểm tháng, điểm danh, điểm theo đề. Mỗi khối tải và báo lỗi riêng. */
export function InfoScreen() {
  const { t } = useTranslation();
  const { gutter } = useLayout();
  const months = recentMonths(vnMonth());
  const [month, setMonth] = useState(months[0]);
  const [pickedClass, setPickedClass] = useState<string | null>(null);

  const classes = useMyClassrooms();
  const selected = classes.data ? selectClassroom(classes.data, pickedClass) : undefined;
  const classId = selected?.id ?? '';
  const summary = useMonthSummary(classId, month);
  const attendance = useAttendanceHistory(classId, month);
  const history = useMonthHistory(month);

  // refetch() chạy cả truy vấn đang tắt, nên chỉ gọi khối theo lớp khi đã có lớp
  const refresh = () => {
    void classes.refetch();
    void history.refetch();
    if (classId) {
      void summary.refetch();
      void attendance.refetch();
    }
  };
  const refreshing =
    classes.isRefetching || history.isRefetching || summary.isRefetching || attendance.isRefetching;

  const openClasses = (items: MyClassroom[]) =>
    // Một lớp thì vào thẳng chi tiết
    items.length === 1
      ? router.push({ pathname: '/classes/[classId]', params: { classId: items[0].id } })
      : router.push('/classes');

  const heading = (title: string) => (
    <Text accessibilityRole="header" style={styles.heading}>
      {title}
    </Text>
  );

  return (
    <ScrollView
      contentContainerStyle={[styles.content, { padding: gutter }]}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}>
      <MonthSelector months={months} value={month} onChange={setMonth} />

      <QueryBlock query={classes}>
        {(items) =>
          !selected ? (
            <View>
              <StateView message={t('info.noClass')} />
            </View>
          ) : (
            <>
              <ClassSelector classes={items} selected={selected} onSelect={setPickedClass} />
              <QueryBlock query={summary}>{(data) => <MonthSummaryView summary={data} />}</QueryBlock>
              {heading(t('info.diary'))}
              <QueryBlock query={attendance} skeleton={2}>
                {/* Đổi lớp hoặc tháng thì nhật ký thu gọn lại */}
                {(data) => <StudyDiary key={`${classId}-${month}`} items={data.items} />}
              </QueryBlock>
            </>
          )
        }
      </QueryBlock>

      {heading(t('info.scoreTable'))}
      <QueryBlock query={history} skeleton={2}>
        {(items) => <ScoreTable items={items} month={month} />}
      </QueryBlock>

      <LinkRow title={t('categoryScores.title')} onPress={() => router.push('/category-scores')} />
      {classes.data && selected ? (
        <LinkRow
          title={t('classes.title')}
          detail={classes.data.length === 1 ? selected.code : t('info.classCount', { count: classes.data.length })}
          onPress={() => openClasses(classes.data)}
        />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: maxWidth.reading, alignSelf: 'center', gap: spacing.md },
  heading: { ...typography.title, color: colors.text },
});
