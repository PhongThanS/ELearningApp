import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/button';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { startPractice } from '@/features/attempts/attempt-session';
import { errorMessage } from '@/lib/i18n';
import { openAttemptScreen } from '@/lib/open-attempt';

/**
 * Nút bắt đầu (hoặc làm lại) đề luyện, hỏi trước. Nơi duy nhất trong app gọi lệnh bắt đầu; chỉ dùng cho đề luyện, vì
 * server tạo lượt thi ngay khi nhận lệnh.
 */
export function StartButton({ examId, again }: { examId: string; again: boolean }) {
  const { t } = useTranslation();
  const [asking, setAsking] = useState(false);
  const start = useMutation({
    mutationFn: () => startPractice(examId),
    onSuccess: (session) => {
      setAsking(false);
      openAttemptScreen(session.attemptId);
    },
  });

  return (
    <>
      <Button title={t(again ? 'exam.again' : 'exam.start')} onPress={() => setAsking(true)} />
      <ConfirmDialog
        visible={asking}
        title={t('exam.startTitle')}
        message={t('exam.startMessage')}
        error={start.error ? errorMessage(start.error) : null}
        confirmLabel={t('exam.start')}
        cancelLabel={t('common.cancel')}
        loading={start.isPending}
        onConfirm={() => start.mutate()}
        onCancel={() => {
          setAsking(false);
          start.reset();
        }}
      />
    </>
  );
}
