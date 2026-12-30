import type { TFunction } from 'i18next';

import type { MyClassroom } from '@/lib/api/types';

/** "Mã lớp · Năm học …", bỏ phần lớp không có. */
export function classSummary(item: Pick<MyClassroom, 'code' | 'schoolYear'>, t: TFunction): string {
  return [item.code, item.schoolYear ? t('classes.schoolYear', { year: item.schoolYear }) : null].filter(Boolean).join(' · ');
}
