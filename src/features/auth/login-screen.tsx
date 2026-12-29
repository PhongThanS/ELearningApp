import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Banner } from '@/components/banner';
import { Button } from '@/components/button';
import { TextField } from '@/components/text-field';
import { errorMessage } from '@/lib/i18n';
import { colors, maxWidth, spacing, typography } from '@/lib/theme';
import { useSession } from './session-store';

export function LoginScreen() {
  const { t } = useTranslation();
  const signIn = useSession((s) => s.signIn);
  const expired = useSession((s) => s.expired);
  const [userName, setUserName] = useState('');
  const [password, setPassword] = useState('');
  const [missing, setMissing] = useState(false);
  const login = useMutation({ mutationFn: () => signIn(userName.trim(), password) });

  const submit = () => {
    const incomplete = !userName.trim() || !password;
    setMissing(incomplete);
    if (!incomplete && !login.isPending) {
      login.mutate();
    }
  };

  const error = missing ? t('auth.required') : login.error ? errorMessage(login.error) : null;

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView style={styles.screen} behavior="padding">
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={styles.brand}>{t('auth.brand')}</Text>
          <Text accessibilityRole="header" style={styles.title}>
            {t('auth.title')}
          </Text>
          {expired ? <Banner message={t('auth.expired')} /> : null}
          <TextField
            label={t('auth.userNameOrEmail')}
            value={userName}
            onChangeText={setUserName}
            autoComplete="username"
          />
          <TextField
            label={t('auth.password')}
            value={password}
            onChangeText={setPassword}
            autoComplete="current-password"
            secureTextEntry
            onSubmitEditing={submit}
          />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Button title={t('auth.submit')} onPress={submit} loading={login.isPending} />
          <Text style={styles.hint}>{t('auth.forgot')}</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    width: '100%',
    maxWidth: maxWidth.form,
    alignSelf: 'center',
    padding: spacing.xl,
    gap: spacing.lg,
  },
  brand: { fontSize: 32, fontWeight: '800', color: colors.primaryStrong },
  title: { ...typography.heading, color: colors.text },
  error: { ...typography.label, color: colors.dangerStrong },
  hint: { ...typography.label, color: colors.muted, textAlign: 'center' },
});
