import { useMutation, useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text } from 'react-native';

import { Button } from '@/components/button';
import { Card, Meta } from '@/components/card';
import { useSession } from '@/features/auth/session-store';
import { request } from '@/lib/api/client';
import type { MyClassroom } from '@/lib/api/types';
import { errorMessage } from '@/lib/i18n';
import { colors, spacing } from '@/lib/theme';

export function ProfileScreen() {
  const { t } = useTranslation();
  const user = useSession((s) => s.user);
  const signOut = useSession((s) => s.signOut);
  const leave = useMutation({ mutationFn: signOut });
  const classes = useQuery({
    queryKey: ['/student/classes'],
    queryFn: ({ signal }) => request<MyClassroom[]>({ url: '/student/classes', signal }),
  });

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Card title={user?.fullName ?? ''}>
        <Meta>{user?.userName}</Meta>
        <Meta>{user?.email}</Meta>
      </Card>

      <Card title={t('profile.classes')}>
        {classes.isPending ? <Meta>{t('common.loading')}</Meta> : null}
        {classes.isError ? <Meta>{errorMessage(classes.error)}</Meta> : null}
        {classes.data?.length === 0 ? <Meta>{t('profile.noClass')}</Meta> : null}
        {classes.data?.map((item) => (
          <Meta key={item.id}>
            {item.name}
            {item.schoolYear ? ` · ${item.schoolYear}` : ''}
          </Meta>
        ))}
      </Card>

      <Button title={t('auth.changePassword')} variant="outline" onPress={() => router.push('/change-password')} />
      {leave.error ? <Text style={styles.error}>{errorMessage(leave.error)}</Text> : null}
      <Button title={t('auth.signOut')} variant="danger" onPress={() => leave.mutate()} loading={leave.isPending} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.md },
  error: { color: colors.danger },
});
