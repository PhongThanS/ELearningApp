import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, TextInput, type TextInputProps, View } from 'react-native';

import { colors, radius, spacing, touchSize, typography } from '@/lib/theme';
import { Icon } from './icon';

type TextFieldProps = TextInputProps & { label: string; error?: string | null };

/** Ô nhập có nhãn; ô mật khẩu có nút hiện / ẩn. */
export function TextField({ label, error, secureTextEntry, ...props }: TextFieldProps) {
  const { t } = useTranslation();
  const [revealed, setRevealed] = useState(false);
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={[styles.box, !!error && styles.invalid]}>
        <TextInput
          accessibilityLabel={label}
          autoCapitalize="none"
          autoCorrect={false}
          style={styles.input}
          secureTextEntry={secureTextEntry && !revealed}
          {...props}
        />
        {secureTextEntry ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t(revealed ? 'auth.hidePassword' : 'auth.showPassword', { field: label })}
            onPress={() => setRevealed(!revealed)}
            style={styles.toggle}>
            <Icon name={revealed ? 'hidden' : 'visible'} size={24} />
          </Pressable>
        ) : null}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.sm },
  label: { ...typography.label, color: colors.text, fontWeight: '600' },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radius,
    backgroundColor: colors.surface,
  },
  invalid: { borderColor: colors.dangerStrong },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: touchSize,
    color: colors.text,
    paddingHorizontal: spacing.md,
    fontSize: typography.body.fontSize,
  },
  toggle: { width: touchSize, height: touchSize, alignItems: 'center', justifyContent: 'center' },
  error: { ...typography.label, color: colors.dangerStrong },
});
