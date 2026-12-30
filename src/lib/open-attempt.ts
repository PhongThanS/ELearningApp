import { router } from 'expo-router';

/** Mở màn làm bài của một lượt đang làm, từ mọi lối vào. */
export function openAttemptScreen(attemptId: string) {
  router.push({ pathname: '/attempts/[attemptId]', params: { attemptId } });
}
