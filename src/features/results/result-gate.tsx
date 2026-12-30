import type { UseQueryResult } from '@tanstack/react-query';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { StateView } from '@/components/state-view';
import { toApiError } from '@/lib/api/client';
import type { StudentResult } from '@/lib/api/types';
import { resultErrorState } from './result-logic';

/** Về màn trước; mở thẳng bằng địa chỉ thì không có màn trước, về trang đầu. */
function goBack() {
  if (router.canGoBack()) {
    router.back();
  } else {
    router.replace('/');
  }
}

/** Trạng thái chung của màn Kết quả và Xem lại: đang tải, không có lượt, chưa nộp, lỗi. */
export function ResultGate({
  query,
  children,
}: {
  query: UseQueryResult<StudentResult>;
  children: (result: StudentResult) => ReactNode;
}) {
  const { t } = useTranslation();
  const back = { label: t('result.back'), onPress: goBack };
  // Lượt của người khác hoặc không còn, hoặc chưa nộp: bỏ cả dữ liệu đã tải trước đó
  const state = query.error ? resultErrorState(toApiError(query.error)) : null;
  if (state === 'NOT_FOUND') {
    return <StateView message={t('result.notFound')} action={back} />;
  }
  if (state === 'IN_PROGRESS') {
    return <StateView icon="doing" message={t('result.inProgress')} action={back} />;
  }
  if (query.isPending) {
    return <StateView loading />;
  }
  if (!query.data) {
    return <StateView error={query.error} onRetry={() => void query.refetch()} />;
  }
  return children(query.data);
}
