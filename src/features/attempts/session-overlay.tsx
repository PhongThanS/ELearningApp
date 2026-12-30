import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { PasswordForm } from '@/components/password-form';
import { TextField } from '@/components/text-field';
import { useSession } from '@/features/auth/session-store';
import { errorMessage } from '@/lib/i18n';
import { colors, maxWidth, spacing, touchSize, typography } from '@/lib/theme';

interface SessionOverlayProps {
  /** login: hết phiên; password: server buộc đổi mật khẩu. */
  mode: 'login' | 'password';
  /** Số câu chưa được server xác nhận. */
  notSaved: number;
  onLeave: () => void;
}

/**
 * Che kín đề khi phiên đăng nhập bị gián đoạn giữa bài (G5, G6). Bài vẫn nằm trong bộ nhớ; xong thì về đúng câu và các câu
 * chờ tự gửi. Không điều hướng đi đâu.
 */
export function SessionOverlay({ mode, notSaved, onLeave }: SessionOverlayProps) {
  const { t } = useTranslation();
  const userName = useSession((s) => s.user?.userName ?? '');
  const signIn = useSession((s) => s.signIn);
  const changePassword = useSession((s) => s.changePassword);
  const [password, setPassword] = useState('');
  const [missing, setMissing] = useState(false);
  const login = useMutation({ mutationFn: () => signIn(userName, password) });

  const submit = () => {
    setMissing(!password);
    if (password && !login.isPending) {
      login.mutate();
    }
  };
  const error = missing ? t('auth.required') : login.error ? errorMessage(login.error) : null;

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView style={styles.screen} behavior="padding">
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text accessibilityRole="header" style={styles.title}>
            {t(mode === 'login' ? 'player.overlay.expiredTitle' : 'player.overlay.passwordTitle')}
          </Text>
          <Text style={styles.text}>
            {t(mode === 'login' ? 'player.overlay.expiredMessage' : 'player.overlay.passwordMessage')}
          </Text>
          {notSaved > 0 ? <Text style={styles.warning}>{t('player.overlay.keepOpen', { count: notSaved })}</Text> : null}
          {mode === 'login' ? (
            <>
              {/* Chỉ chính người đang làm bài mới làm tiếp được: người khác phải rời bài trước */}
              <TextField label={t('player.overlay.userName')} value={userName} editable={false} />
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
            </>
          ) : (
            <PasswordForm onSubmit={changePassword} />
          )}
          <Pressable accessibilityRole="button" onPress={onLeave} style={styles.leave}>
            <Text style={styles.leaveText}>{t('player.leave')}</Text>
          </Pressable>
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
  title: { ...typography.heading, color: colors.text },
  text: { ...typography.body, color: colors.text },
  warning: { ...typography.body, color: colors.warningStrong, fontWeight: '600' },
  error: { ...typography.label, color: colors.dangerStrong },
  leave: { minHeight: touchSize, alignItems: 'center', justifyContent: 'center' },
  leaveText: { ...typography.body, color: colors.dangerStrong, fontWeight: '600' },
});
