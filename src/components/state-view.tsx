import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { errorMessage } from '@/lib/i18n';
import { colors, spacing } from '@/lib/theme';
import { Button } from './button';

/** Trạng thái đang tải / lỗi / rỗng dùng chung. */
export function StateView({ loading, error, onRetry }: { loading?: boolean; error?: unknown; onRetry?: () => void }) {
  const { t } = useTranslation();
  return (
    <View style={styles.container}>
      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} accessibilityLabel={t('common.loading')} />
      ) : (
        <Text style={styles.text}>{error ? errorMessage(error) : t('common.empty')}</Text>
      )}
      {!loading && onRetry ? <Button title={t('common.retry')} onPress={onRetry} variant="outline" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg, padding: spacing.xl },
  text: { color: colors.muted, textAlign: 'center', fontSize: 15 },
});
