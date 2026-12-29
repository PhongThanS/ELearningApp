import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/button';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { errorMessage } from '@/lib/i18n';
import { useSession } from './session-store';

/** Nút đăng xuất có hỏi lại. Server chưa thu hồi được phiên thì báo lỗi ngay trong hộp. */
export function SignOutButton({ variant }: { variant: 'danger' | 'outline' }) {
  const { t } = useTranslation();
  const signOut = useSession((s) => s.signOut);
  const [asking, setAsking] = useState(false);
  const leave = useMutation({ mutationFn: signOut });

  const close = () => {
    setAsking(false);
    leave.reset();
  };

  return (
    <>
      <Button title={t('auth.signOut')} variant={variant} onPress={() => setAsking(true)} />
      <ConfirmDialog
        visible={asking}
        title={t('auth.signOutTitle')}
        message={t('auth.signOutMessage')}
        error={leave.error ? errorMessage(leave.error) : null}
        confirmLabel={t('auth.signOut')}
        cancelLabel={t('common.cancel')}
        destructive
        loading={leave.isPending}
        onConfirm={() => leave.mutate()}
        onCancel={close}
      />
    </>
  );
}
