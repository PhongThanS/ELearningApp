import { QueryClientProvider } from '@tanstack/react-query';
import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { I18nextProvider } from 'react-i18next';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { StateView } from '@/components/state-view';
import { openAttemptId } from '@/features/attempts/attempt-session';
import { canUseMainScreens, isInApp, useSession } from '@/features/auth/session-store';
import { ApiError } from '@/lib/api/client';
import { env } from '@/lib/env';
import { i18n } from '@/lib/i18n';
import { useScreenOrientation } from '@/lib/orientation';
import { queryClient } from '@/lib/query-client';
import { colors } from '@/lib/theme';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <I18nextProvider i18n={i18n}>
        <QueryClientProvider client={queryClient}>
          <StatusBar style="dark" />
          <RootNavigator />
        </QueryClientProvider>
      </I18nextProvider>
    </SafeAreaProvider>
  );
}

function RootNavigator() {
  const status = useSession((s) => s.status);
  const signedIn = useSession(isInApp);
  const mainScreens = useSession(canUseMainScreens);
  const restore = useSession((s) => s.restore);
  const unreachableCode = useSession((s) => s.unreachableCode);
  const orientation = useScreenOrientation();
  // Không dùng `router` toàn cục: lúc này nó chưa sẵn sàng, hoặc còn trỏ về giao diện cũ sắp bị gỡ
  const router = useRouter();

  useEffect(() => {
    void restore();
    // Android dựng lại giao diện (đổi cỡ chữ, cỡ hiển thị…) thì điều hướng về trang đầu: đưa học sinh trở lại bài đang làm
    const attemptId = openAttemptId();
    if (attemptId) {
      router.navigate({ pathname: '/attempts/[attemptId]', params: { attemptId } });
    }
  }, [restore, router]);

  if (!env.apiBaseUrl) {
    return <StateView error={new ApiError(0, 'API_URL_MISSING', 'EXPO_PUBLIC_API_URL')} />;
  }
  if (status === 'loading') {
    return <StateView loading />;
  }
  if (status === 'unreachable') {
    return <StateView error={new ApiError(0, unreachableCode, unreachableCode)} onRetry={() => void restore()} />;
  }

  return (
    <Stack screenOptions={{ orientation, contentStyle: { backgroundColor: colors.background } }}>
      <Stack.Protected guard={mainScreens}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="exams/[examId]" options={{ title: i18n.t('exam.detail') }} />
        {/* Màn làm bài tự vẽ thanh trên; không vuốt để thoát, quay lại thì màn hỏi trước */}
        <Stack.Screen name="attempts/[attemptId]" options={{ headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="classes/index" options={{ title: i18n.t('classes.title') }} />
        <Stack.Screen name="classes/[classId]" options={{ title: i18n.t('classes.detail') }} />
        <Stack.Screen name="category-scores" options={{ title: i18n.t('categoryScores.title') }} />
        <Stack.Screen name="results/[attemptId]/index" options={{ title: i18n.t('result.title') }} />
        <Stack.Screen name="results/[attemptId]/review" options={{ title: i18n.t('review.title') }} />
      </Stack.Protected>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="change-password" options={{ title: i18n.t('auth.changePassword') }} />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="login" options={{ headerShown: false }} />
      </Stack.Protected>
    </Stack>
  );
}
