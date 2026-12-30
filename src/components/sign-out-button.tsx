import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { errorMessage } from '@/lib/i18n';
import { Button } from './button';
import { ConfirmDialog } from './confirm-dialog';

/** Nút đăng xuất có hỏi lại. Server chưa thu hồi được phiên thì báo lỗi ngay trong hộp. */
export function SignOutButton({ variant, onSignOut }: { variant: 'danger' | 'outline'; onSignOut: () => Promise<void> }) {
  const { t } = useTranslation();
  const [asking, setAsking] = useState(false);
  const leave = useMutation({ mutationFn: onSignOut });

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
