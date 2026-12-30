import { fakeServer, ok } from '@/test/fake-server';

import { loadMonthHistory } from './queries';

jest.mock('@/lib/env', () => ({ env: { apiBaseUrl: 'http://test.local/api' } }));

const page = (n: number, total: number) =>
  ok({ items: [{ attemptId: `a${n}` }], page: n, pageSize: 100, totalCount: total, totalPages: total });

it('lịch sử của tháng: tải đủ mọi trang, không lọc theo loại đề', async () => {
  fakeServer.use((config) => page(config.params.page, 12));
  const items = await loadMonthHistory('2026-12');
  expect(items).toHaveLength(12);
  expect(fakeServer.last('/student/history')?.params).toEqual({ month: '2026-12', page: 12, pageSize: 100 });
});

it('một trang lỗi thì báo lỗi, không trả bảng điểm thiếu', async () => {
  fakeServer.use((config) => (config.params.page === 2 ? 'network' : page(config.params.page, 3)));
  await expect(loadMonthHistory('2026-12')).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
});
