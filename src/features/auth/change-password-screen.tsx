import { useMutation } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, ScrollView, StyleSheet, Text } from 'react-native';

import { Button } from '@/components/button';
import { SignOutButton } from '@/components/sign-out-button';
import { TextField } from '@/components/text-field';
import { errorMessage } from '@/lib/i18n';
import { colors, maxWidth, spacing, typography } from '@/lib/theme';
import { useSession } from './session-store';

export function ChangePasswordScreen() {
  const { t } = useTranslation();
  const forced = useSession((s) => s.user?.mustChangePassword ?? false);
  const changePassword = useSession((s) => s.changePassword);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [invalid, setInvalid] = useState<'required' | 'mismatch' | null>(null);

  const change = useMutation({
    mutationFn: () => changePassword(current, next),
    onSuccess: () => {
      Alert.alert(t('auth.changed'));
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace('/');
      }
    },
  });

  const submit = () => {
    const problem = !current || !next ? 'required' : next !== confirm ? 'mismatch' : null;
    setInvalid(problem);
    if (!problem && !change.isPending) {
      change.mutate();
    }
  };

  const error = invalid === 'required' ? t('auth.required') : change.error ? errorMessage(change.error) : null;

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      {forced ? <Text style={styles.notice}>{t('auth.mustChange')}</Text> : null}
      <TextField label={t('auth.currentPassword')} value={current} onChangeText={setCurrent} secureTextEntry />
      <TextField label={t('auth.newPassword')} value={next} onChangeText={setNext} secureTextEntry />
      <TextField
        label={t('auth.confirmPassword')}
        value={confirm}
        onChangeText={setConfirm}
        secureTextEntry
        error={invalid === 'mismatch' ? t('auth.confirmMismatch') : null}
      />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Button title={t('auth.changePassword')} onPress={submit} loading={change.isPending} />
      {forced ? <SignOutButton variant="outline" /> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: maxWidth.form, alignSelf: 'center', padding: spacing.xl, gap: spacing.lg },
  notice: { ...typography.body, color: colors.text },
  error: { ...typography.label, color: colors.dangerStrong },
});
