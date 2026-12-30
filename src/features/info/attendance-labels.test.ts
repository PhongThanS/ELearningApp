import { i18n } from '@/lib/i18n';

import { attendanceBadges, homeworkKey } from './attendance-labels';

jest.mock('@/lib/env', () => ({ env: { apiBaseUrl: 'http://test.local/api' } }));

it('nhãn điểm danh và BTVN đúng chữ của web', () => {
  expect(Object.keys(attendanceBadges).map((status) => i18n.t(`attendanceStatus.${status}`))).toEqual([
    'Có mặt',
    'Đi muộn',
    'Online',
    'Vắng có phép',
    'Vắng không phép',
  ]);
  expect(['EXCELLENT', 'DONE', 'PARTIAL', 'MISSING', 'NONE'].map((key) => i18n.t(`homeworkStatus.${key}`))).toEqual([
    'Xuất sắc',
    'Đạt',
    'Làm thiếu',
    'Không làm',
    'Chưa chấm',
  ]);
});

it('chưa chấm mà đã có điểm thì không ghi "Chưa chấm"', () => {
  expect(homeworkKey({ homeworkStatus: 'DONE', homeworkScore: null })).toBe('homeworkStatus.DONE');
  expect(homeworkKey({ homeworkStatus: null, homeworkScore: null })).toBe('homeworkStatus.NONE');
  expect(homeworkKey({ homeworkStatus: null, homeworkScore: 0 })).toBeNull();
});
