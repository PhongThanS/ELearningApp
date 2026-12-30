import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text } from 'react-native';

import { errorMessage } from '@/lib/i18n';
import { colors, typography } from '@/lib/theme';
import { Button } from './button';
import { TextField } from './text-field';

interface PasswordFormProps {
  onSubmit: (currentPassword: string, newPassword: string) => Promise<void>;
  onChanged?: () => void;
}

/** Ba ô đổi mật khẩu và nút gửi; dùng ở màn Đổi mật khẩu và ở lớp phủ giữa bài làm. */
export function PasswordForm({ onSubmit, onChanged }: PasswordFormProps) {
  const { t } = useTranslation();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [invalid, setInvalid] = useState<'required' | 'mismatch' | null>(null);
  const change = useMutation({ mutationFn: () => onSubmit(current, next), onSuccess: onChanged });

  const submit = () => {
    const problem = !current || !next ? 'required' : next !== confirm ? 'mismatch' : null;
    setInvalid(problem);
    if (!problem && !change.isPending) {
      change.mutate();
    }
  };

  const error = invalid === 'required' ? t('auth.required') : change.error ? errorMessage(change.error) : null;

  return (
    <>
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
    </>
  );
}

const styles = StyleSheet.create({
  error: { ...typography.label, color: colors.dangerStrong },
});
