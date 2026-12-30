import { InfiniteQueryObserver, QueryClient } from '@tanstack/react-query';

import { fakeServer, ok } from '@/test/fake-server';

import { loadAllPages, pagedErrors, pagedFooter, pagedQueryOptions } from './paging';
import type { Paged } from './types';

jest.mock('@/lib/env', () => ({ env: { apiBaseUrl: 'http://test.local/api' } }));

const paged = (items: string[], page: number, totalPages: number): Paged<string> => ({
  items,
  page,
  pageSize: 2,
  totalCount: 99,
  totalPages,
});

describe('loadAllPages', () => {
  it('tải tới trang cuối và bỏ dòng trùng', async () => {
    const pages = [['a', 'b'], ['b', 'c'], ['d']];
    const load = jest.fn(async (page: number) => paged(pages[page - 1], page, 3));
    expect(await loadAllPages(load, (x) => x, 10)).toEqual({ items: ['a', 'b', 'c', 'd'], truncated: false });
    expect(load).toHaveBeenCalledTimes(3);
  });

  it('dừng ở số trang tối đa và báo còn thiếu', async () => {
    const load = async (page: number) => paged([`${page}`], page, 11);
    const result = await loadAllPages(load, (x) => x, 10);
    expect(result.items).toHaveLength(10);
    expect(result.truncated).toBe(true);
  });

  it('một trang lỗi thì cả lần tải lỗi', async () => {
    const load = async (page: number) => {
      if (page === 2) throw new Error('mất mạng');
      return paged(['a'], page, 3);
    };
    await expect(loadAllPages(load, (x) => x, 10)).rejects.toThrow('mất mạng');
  });
});

describe('pagedQueryOptions', () => {
  // gcTime vô hạn: không để lại timer dọn cache sau khi test xong
  const newClient = () => new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  const observe = (client: QueryClient, filters?: Parameters<typeof pagedQueryOptions>[1]) =>
    new InfiniteQueryObserver(client, { ...pagedQueryOptions<string>('/student/history', filters), retry: false });

  it('khóa cache theo tham số; giá trị rỗng không tạo khóa riêng và không gửi đi', async () => {
    const key = (filters?: Parameters<typeof pagedQueryOptions>[1]) => pagedQueryOptions('/x', filters).queryKey;
    expect(key({ kind: 'GRADED' })).not.toEqual(key({ kind: 'PRACTICE' }));
    expect(key({ kind: 'PRACTICE', keyword: '' })).toEqual(key({ kind: 'PRACTICE', keyword: undefined }));

    fakeServer.use(() => ok(paged([], 1, 0)));
    await observe(newClient(), { kind: 'PRACTICE', keyword: '' }).refetch();
    expect(fakeServer.last('/student/history')?.params).toEqual({ kind: 'PRACTICE', page: 1, pageSize: 20 });
  });

  it('đổi bộ lọc không lẫn dữ liệu', async () => {
    const client = newClient();
    fakeServer.use((config) => ok(paged([String(config.params.kind)], 1, 1)));
    await observe(client, { kind: 'GRADED' }).refetch();
    const practice = observe(client, { kind: 'PRACTICE' });
    expect(practice.getCurrentResult().data).toBeUndefined();
    expect((await practice.refetch()).data?.pages.flatMap((p) => p.items)).toEqual(['PRACTICE']);
  });

  it('mất mạng ở trang sau: giữ các dòng đã tải, thử lại thì tải tiếp đúng trang đó', async () => {
    let online = true;
    fakeServer.use((config) =>
      online ? ok(paged([`dòng ${config.params.page}`], config.params.page, 2)) : 'network',
    );
    const list = observe(newClient());
    await list.refetch();
    online = false;
    const failed = await list.fetchNextPage();
    expect(failed.isFetchNextPageError).toBe(true);
    expect(failed.data?.pages.flatMap((p) => p.items)).toEqual(['dòng 1']);

    online = true;
    const recovered = await list.fetchNextPage();
    expect(recovered.isError).toBe(false);
    expect(recovered.data?.pages.flatMap((p) => p.items)).toEqual(['dòng 1', 'dòng 2']);
  });

  it('làm mới lỗi khi còn trang sau: báo cả ở đầu và cuối danh sách', async () => {
    let online = true;
    fakeServer.use((config) => (online ? ok(paged(['a'], config.params.page, 2)) : 'network'));
    const list = observe(newClient());
    await list.refetch();
    online = false;
    await list.refetch();
    const failed = list.getCurrentResult();
    expect(failed.hasNextPage).toBe(true);
    const { refreshError, moreError } = pagedErrors(failed);
    expect(refreshError).toBeTruthy();
    expect(moreError).toBeTruthy();
  });

  it('đã hết trang thì làm mới lỗi chỉ báo ở đầu; chưa có dữ liệu thì không báo ở đây', async () => {
    let online = true;
    fakeServer.use(() => (online ? ok(paged(['a'], 1, 1)) : 'network'));
    const list = observe(newClient());
    await list.refetch();
    online = false;
    await list.refetch();
    expect(pagedErrors(list.getCurrentResult())).toMatchObject({ refreshError: expect.anything(), moreError: null });

    const first = observe(newClient());
    await first.refetch();
    expect(pagedErrors(first.getCurrentResult())).toEqual({ refreshError: null, moreError: null });
  });

  it('BUG-02: còn trang sau mà không đang tải thì cuối danh sách có nút "Tải thêm"', async () => {
    let online = true;
    fakeServer.use((config) => (online ? ok(paged(['a'], config.params.page, 2)) : 'network'));
    const list = observe(newClient());
    const footer = () => pagedFooter(list.getCurrentResult());
    // Có người đăng ký như màn hình thì kết quả mới đổi trong lúc đang tải
    const unsubscribe = list.subscribe(() => {});
    await list.refetch();
    expect(footer()).toBe('more');

    // Làm mới lỗi rồi "Thử lại": chỉ tải lại trang 1, FlatList không gọi lại onEndReached
    online = false;
    await list.refetch();
    expect(footer()).toBe('error');
    online = true;
    const retrying = list.refetch();
    expect(footer()).toBeNull();
    await retrying;
    expect(footer()).toBe('more');

    const loading = list.fetchNextPage();
    expect(footer()).toBe('loading');
    await loading;
    expect(footer()).toBeNull();
    unsubscribe();
  });
});
