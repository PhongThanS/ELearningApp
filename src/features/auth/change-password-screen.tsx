import { useMutation } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, ScrollView, StyleSheet, Text } from 'react-native';

import { Button } from '@/components/button';
import { TextField } from '@/components/text-field';
import { errorMessage } from '@/lib/i18n';
import { colors, spacing } from '@/lib/theme';
import { useSession } from './session-store';

export function ChangePasswordScreen() {
  const { t } = useTranslation();
  const forced = useSession((s) => s.user?.mustChangePassword ?? false);
  const changePassword = useSession((s) => s.changePassword);
  const signOut = useSession((s) => s.signOut);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [invalid, setInvalid] = useState<string | null>(null);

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
  const leave = useMutation({ mutationFn: signOut });

  const submit = () => {
    const problem = !current || !next ? t('auth.required') : next !== confirm ? t('auth.confirmMismatch') : null;
    setInvalid(problem);
    if (!problem && !change.isPending) {
      change.mutate();
    }
  };

  const failure = change.error ?? leave.error;
  const error = invalid ?? (failure ? errorMessage(failure) : null);

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      {forced ? <Text style={styles.notice}>{t('auth.mustChange')}</Text> : null}
      <TextField label={t('auth.currentPassword')} value={current} onChangeText={setCurrent} secureTextEntry />
      <TextField label={t('auth.newPassword')} value={next} onChangeText={setNext} secureTextEntry />
      <TextField label={t('auth.confirmPassword')} value={confirm} onChangeText={setConfirm} secureTextEntry />
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Button title={t('auth.changePassword')} onPress={submit} loading={change.isPending} />
      {forced ? (
        <Button title={t('auth.signOut')} variant="outline" onPress={() => leave.mutate()} loading={leave.isPending} />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.xl, gap: spacing.lg },
  notice: { color: colors.text },
  error: { color: colors.danger },
});
