import { symbolSize } from './icon';

it('BUG-01: ở cỡ chữ 200% icon Android vẫn vừa khung', () => {
  // Chữ được hệ thống phóng tối đa fontScale lần (Android 14 phóng ít hơn với cỡ lớn)
  for (const fontScale of [0.85, 1, 1.3, 2]) {
    expect(symbolSize(20, fontScale, 'android') * fontScale).toBeCloseTo(20);
  }
  expect(symbolSize(20, 2, 'ios')).toBe(20);
});
