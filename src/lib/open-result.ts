import { router } from 'expo-router';

/** Mở màn Kết quả của một lượt, từ mọi lối vào. */
export function openResult(attemptId: string) {
  router.push({ pathname: '/results/[attemptId]', params: { attemptId } });
}
