/** Phép tính phóng to và kéo ảnh, tách khỏi component để test được. */

export const MIN_SCALE = 1;
export const MAX_SCALE = 5;
/** Mỗi lần bấm nút + hoặc −. */
export const SCALE_STEP = 0.75;

export interface ZoomView {
  scale: number;
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

export const initialView: ZoomView = { scale: MIN_SCALE, x: 0, y: 0 };

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Giữ độ phóng trong khoảng cho phép và không kéo ảnh ra khỏi khung. */
export function clampView({ scale, x, y }: ZoomView, size: Size): ZoomView {
  const next = clamp(scale, MIN_SCALE, MAX_SCALE);
  const maxX = ((next - 1) * size.width) / 2;
  const maxY = ((next - 1) * size.height) / 2;
  return { scale: next, x: clamp(x, -maxX, maxX) || 0, y: clamp(y, -maxY, maxY) || 0 };
}

export function zoomBy(view: ZoomView, delta: number, size: Size): ZoomView {
  return clampView({ ...view, scale: view.scale + delta }, size);
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const middle = (points: Point[]) => ({
  x: points.reduce((sum, p) => sum + p.x, 0) / points.length,
  y: points.reduce((sum, p) => sum + p.y, 0) / points.length,
});

/**
 * Một bước của cử chỉ: hai ngón thì phóng theo khoảng cách, một ngón thì kéo. Đổi số ngón giữa chừng thì bỏ bước đó,
 * để ảnh không nhảy.
 */
export function moveView(view: ZoomView, previous: Point[], current: Point[], size: Size): ZoomView {
  if (previous.length !== current.length || current.length === 0) return view;
  const from = middle(previous);
  const to = middle(current);
  let { scale } = view;
  if (current.length > 1) {
    const before = distance(previous[0], previous[1]);
    if (before > 0) scale *= distance(current[0], current[1]) / before;
  }
  return clampView({ scale, x: view.x + to.x - from.x, y: view.y + to.y - from.y }, size);
}
