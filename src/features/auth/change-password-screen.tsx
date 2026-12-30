import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Alert, ScrollView, StyleSheet, Text } from 'react-native';

import { PasswordForm } from '@/components/password-form';
import { SignOutButton } from '@/components/sign-out-button';
import { colors, maxWidth, spacing, typography } from '@/lib/theme';
import { useSession } from './session-store';

export function ChangePasswordScreen() {
  const { t } = useTranslation();
  const forced = useSession((s) => s.user?.mustChangePassword ?? false);
  const changePassword = useSession((s) => s.changePassword);
  const signOut = useSession((s) => s.signOut);

  const done = () => {
    Alert.alert(t('auth.changed'));
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      {forced ? <Text style={styles.notice}>{t('auth.mustChange')}</Text> : null}
      <PasswordForm onSubmit={changePassword} onChanged={done} />
      {forced ? <SignOutButton variant="outline" onSignOut={signOut} /> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: maxWidth.form, alignSelf: 'center', padding: spacing.xl, gap: spacing.lg },
  notice: { ...typography.body, color: colors.text },
});
