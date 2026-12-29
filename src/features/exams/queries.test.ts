import { fakeServer, ok } from '@/test/fake-server';

import { loadAssignedExams } from './queries';

jest.mock('@/lib/env', () => ({ env: { apiBaseUrl: 'http://test.local/api' } }));

const page = (n: number, total: number) =>
  ok({ items: [{ examId: `e${n}`, assignedAt: `2026-12-0${n}T00:00:00Z` }], page: n, pageSize: 100, totalCount: total, totalPages: total });

it('tải đủ mọi trang đề được giao, đề giao sau nằm trên', async () => {
  fakeServer.use((config) => page(config.params.page, 3));
  const { items, truncated } = await loadAssignedExams();
  expect(items.map((e) => e.examId)).toEqual(['e3', 'e2', 'e1']);
  expect(truncated).toBe(false);
  expect(fakeServer.last('/student/exams')?.params).toEqual({ assigned: true, page: 3, pageSize: 100 });
});

it('một trang lỗi thì báo lỗi cả danh sách, không trả danh sách thiếu', async () => {
  fakeServer.use((config) => (config.params.page === 2 ? 'network' : page(config.params.page, 3)));
  await expect(loadAssignedExams()).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
});
