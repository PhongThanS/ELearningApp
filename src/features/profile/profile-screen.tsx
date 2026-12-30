import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet } from 'react-native';

import { Button } from '@/components/button';
import { Card, Meta } from '@/components/card';
import { SignOutButton } from '@/components/sign-out-button';
import { useLayout } from '@/components/use-layout';
import { useSession } from '@/features/auth/session-store';
import { maxWidth, spacing } from '@/lib/theme';

export function ProfileScreen() {
  const { t } = useTranslation();
  const { gutter } = useLayout();
  const user = useSession((s) => s.user);
  const signOut = useSession((s) => s.signOut);

  return (
    <ScrollView contentContainerStyle={[styles.content, { padding: gutter }]}>
      <Card title={user?.fullName ?? ''}>
        <Meta>{user?.userName}</Meta>
        {user?.email ? <Meta>{user.email}</Meta> : null}
      </Card>

      <Button title={t('auth.changePassword')} variant="outline" onPress={() => router.push('/change-password')} />
      <SignOutButton variant="danger" onSignOut={signOut} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: maxWidth.form, alignSelf: 'center', gap: spacing.md },
});
