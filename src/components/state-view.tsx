import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { errorMessage } from '@/lib/i18n';
import { colors, spacing, typography } from '@/lib/theme';
import { Button } from './button';
import { Icon, type IconName } from './icon';

interface StateViewProps {
  loading?: boolean;
  error?: unknown;
  /** Câu của trạng thái rỗng, hoặc câu thay cho câu lỗi mặc định. */
  message?: string;
  icon?: IconName;
  onRetry?: () => void;
  action?: { label: string; onPress: () => void };
}

/** Trạng thái đang tải / lỗi / rỗng dùng chung. */
export function StateView({ loading, error, message, icon, onRetry, action }: StateViewProps) {
  const { t } = useTranslation();
  const button = action ?? (onRetry ? { label: t('common.retry'), onPress: onRetry } : null);
  return (
    <View style={styles.container}>
      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} accessibilityLabel={t('common.loading')} />
      ) : (
        <>
          {icon ? <Icon name={icon} size={32} /> : null}
          <Text style={styles.text}>{message ?? (error ? errorMessage(error) : t('common.empty'))}</Text>
        </>
      )}
      {!loading && button ? <Button title={button.label} onPress={button.onPress} variant="outline" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg, padding: spacing.xl },
  text: { ...typography.body, color: colors.muted, textAlign: 'center' },
});
