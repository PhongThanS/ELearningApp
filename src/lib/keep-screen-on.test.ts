import { keepScreenOn } from './keep-screen-on';

/** Như ExpoKeepAwakeManager.kt: cờ nằm ở cửa sổ (Activity) đang mở, chỉ gắn khi chưa có thẻ nào. */
const mockNative = {
  tags: new Set<string>(),
  flag: false,
  activate: async (tag: string) => {
    if (mockNative.tags.size === 0) mockNative.flag = true;
    mockNative.tags.add(tag);
  },
  deactivate: async (tag: string) => {
    if (mockNative.tags.size === 1 && mockNative.tags.has(tag)) mockNative.flag = false;
    mockNative.tags.delete(tag);
  },
};

jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: (tag: string) => mockNative.activate(tag),
  deactivateKeepAwake: (tag: string) => mockNative.deactivate(tag),
}));

it('giữ sáng khi đang làm bài, rời màn thì thôi (G4-14)', () => {
  const release = keepScreenOn();
  expect(mockNative.flag).toBe(true);
  release();
  expect(mockNative.flag).toBe(false);
});

it('Android dựng lại giao diện: cửa sổ mới vẫn giữ sáng dù màn cũ bị gỡ sau (BUG-01)', () => {
  const releaseOld = keepScreenOn();
  // Cửa sổ mới chưa có cờ
  mockNative.flag = false;
  const releaseNew = keepScreenOn();
  expect(mockNative.flag).toBe(true);
  releaseOld();
  expect(mockNative.flag).toBe(true);
  releaseNew();
  expect(mockNative.flag).toBe(false);
});
