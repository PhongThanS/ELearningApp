import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { TextField } from '@/components/text-field';
import { errorMessage } from '@/lib/i18n';
import { colors, spacing } from '@/lib/theme';
import { useSession } from './session-store';

export function LoginScreen() {
  const { t } = useTranslation();
  const signIn = useSession((s) => s.signIn);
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
          <Text style={styles.title}>{t('auth.title')}</Text>
          <TextField label={t('auth.userName')} value={userName} onChangeText={setUserName} autoComplete="username" />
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
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1, justifyContent: 'center', padding: spacing.xl, gap: spacing.lg },
  title: { fontSize: 28, fontWeight: '700', color: colors.text },
  error: { color: colors.danger },
});
