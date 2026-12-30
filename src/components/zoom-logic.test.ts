import { initialView, MAX_SCALE, moveView, zoomBy } from './zoom-logic';

const size = { width: 400, height: 600 };

it('nút +/−: không nhỏ hơn cỡ vừa khung, không lớn quá mức', () => {
  expect(zoomBy(initialView, -1, size)).toEqual(initialView);
  expect(zoomBy(initialView, 100, size).scale).toBe(MAX_SCALE);
});

it('thu về cỡ vừa khung thì ảnh về giữa', () => {
  expect(zoomBy({ scale: 2, x: 200, y: -300 }, -1, size)).toEqual(initialView);
});

it('một ngón: kéo được khi đã phóng to, không kéo ra khỏi khung', () => {
  const drag = (scale: number, dx: number) =>
    moveView({ scale, x: 0, y: 0 }, [{ x: 0, y: 0 }], [{ x: dx, y: 0 }], size);
  expect(drag(2, 50).x).toBe(50);
  expect(drag(2, 1000).x).toBe(200);
  expect(drag(1, 50).x).toBe(0);
});

it('hai ngón: phóng theo khoảng cách', () => {
  const view = moveView(
    initialView,
    [{ x: 100, y: 300 }, { x: 200, y: 300 }],
    [{ x: 50, y: 300 }, { x: 250, y: 300 }],
    size,
  );
  expect(view).toEqual({ scale: 2, x: 0, y: 0 });
});

it('đổi số ngón giữa chừng thì không nhảy', () => {
  const view = { scale: 2, x: 10, y: 10 };
  expect(moveView(view, [{ x: 0, y: 0 }], [{ x: 0, y: 0 }, { x: 90, y: 90 }], size)).toBe(view);
  expect(moveView(view, [{ x: 0, y: 0 }], [], size)).toBe(view);
});
