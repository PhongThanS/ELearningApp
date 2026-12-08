import { Tabs } from 'expo-router/js-tabs';
import { useTranslation } from 'react-i18next';

import { colors } from '@/lib/theme';

export default function TabsLayout() {
  const { t } = useTranslation();
  // Chưa cài bộ icon: thanh tab chỉ có chữ
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        tabBarIconStyle: { display: 'none' },
        tabBarLabelStyle: { fontSize: 14, fontWeight: '600' },
        tabBarLabelPosition: 'beside-icon',
      }}>
      <Tabs.Screen name="index" options={{ title: t('tabs.exams') }} />
      <Tabs.Screen name="history" options={{ title: t('tabs.history') }} />
      <Tabs.Screen name="profile" options={{ title: t('tabs.profile') }} />
    </Tabs>
  );
}
