import { orientationFor } from './orientation';

it('điện thoại khóa dọc, tablet xoay tự do, không phụ thuộc máy đang cầm dọc hay ngang', () => {
  expect(orientationFor({ width: 360, height: 800 })).toBe('portrait');
  expect(orientationFor({ width: 932, height: 430 })).toBe('portrait');
  expect(orientationFor({ width: 600, height: 960 })).toBe('default');
  expect(orientationFor({ width: 1280, height: 800 })).toBe('default');
});
