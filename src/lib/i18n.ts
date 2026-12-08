import { createInstance } from 'i18next';
import { initReactI18next } from 'react-i18next';

import { toApiError } from '@/lib/api/client';
import vi from '@/translations/vi.json';

export const i18n = createInstance();

void i18n.use(initReactI18next).init({
  lng: 'vi',
  resources: { vi: { translation: vi } },
  interpolation: { escapeValue: false },
});

/** Dịch theo mã lỗi; mã chưa có bản dịch thì hiện message của server. */
export function errorMessage(error: unknown): string {
  const apiError = toApiError(error);
  const fallback = apiError.status > 0 ? apiError.message : i18n.t('errors.UNKNOWN');
  return i18n.t(`errors.${apiError.code}`, { defaultValue: fallback });
}
