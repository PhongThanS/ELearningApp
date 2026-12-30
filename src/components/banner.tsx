import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { isNetworkError } from '@/lib/api/client';
import { colors, radius, spacing, touchSize, typography } from '@/lib/theme';
import { Icon, type IconName } from './icon';

const tones = {
  warning: { text: colors.warningStrong, background: colors.warningSoft },
  neutral: { text: colors.neutralStrong, background: colors.neutralSoft },
};

interface BannerProps {
  message: string;
  tone?: keyof typeof tones;
  icon?: IconName;
  action?: { label: string; onPress: () => void };
  /** Có thì thêm nút đóng. */
  onClose?: () => void;
}

/** Dải thông báo trong trang, không che nội dung. */
export function Banner({ message, tone = 'warning', icon = 'alert', action, onClose }: BannerProps) {
  const { t } = useTranslation();
  const { text, background } = tones[tone];
  return (
    <View accessibilityRole="alert" style={[styles.banner, { backgroundColor: background }]}>
      <View style={styles.row}>
        <Icon name={icon} color={text} />
        <Text style={[styles.text, { color: text }]}>{message}</Text>
        {onClose ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t('images.close')} onPress={onClose} style={styles.close}>
            <Icon name="close" color={text} />
          </Pressable>
        ) : null}
      </View>
      {action ? (
        <Pressable accessibilityRole="button" onPress={action.onPress} style={styles.action}>
          <Text style={[styles.actionText, { color: text }]}>{action.label}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Dữ liệu đang hiện vẫn dùng được nhưng lần tải mới nhất lỗi: mất mạng và server báo lỗi nói khác nhau. */
export function StaleBanner({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { t } = useTranslation();
  const offline = isNetworkError(error);
  return (
    <Banner
      icon={offline ? 'offline' : 'alert'}
      message={t(offline ? 'common.stale' : 'common.staleServer')}
      action={{ label: t('common.retry'), onPress: onRetry }}
    />
  );
}

const styles = StyleSheet.create({
  banner: { borderRadius: radius, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, gap: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  text: { ...typography.label, flex: 1 },
  action: { alignSelf: 'flex-end', minHeight: touchSize, minWidth: touchSize, justifyContent: 'center' },
  actionText: { ...typography.body, fontWeight: '700', textDecorationLine: 'underline' },
  close: { width: touchSize, height: touchSize, alignItems: 'center', justifyContent: 'center' },
});
