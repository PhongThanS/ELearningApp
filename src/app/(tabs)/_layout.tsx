import { Tabs } from 'expo-router/js-tabs';
import { useTranslation } from 'react-i18next';
import { type ColorValue, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/icon';
import { colors, spacing } from '@/lib/theme';

/** Chữ tab chỉ phóng tối đa 130% để bốn tab không chồng lên nhau. */
const tab = (title: string, icon: IconName, headerTitle = title) => ({
  title,
  headerTitle,
  tabBarIcon: ({ color }: { color: ColorValue }) => <Icon name={icon} size={24} color={color} />,
  tabBarLabel: ({ color }: { color: ColorValue }) => (
    <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.3} style={[styles.label, { color }]}>
      {title}
    </Text>
  ),
});

export default function TabsLayout() {
  const { t } = useTranslation();
  const { bottom } = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelPosition: 'below-icon',
        tabBarStyle: { height: 64 + bottom, paddingTop: spacing.xs },
        sceneStyle: { backgroundColor: colors.background },
      }}>
      <Tabs.Screen name="index" options={tab(t('tabs.exams'), 'exams')} />
      <Tabs.Screen name="history" options={tab(t('tabs.history'), 'history')} />
      <Tabs.Screen name="info" options={tab(t('tabs.info'), 'info', t('info.title'))} />
      <Tabs.Screen name="profile" options={tab(t('tabs.profile'), 'profile')} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 12, fontWeight: '600', textAlign: 'center' },
});
