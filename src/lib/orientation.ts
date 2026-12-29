import { Dimensions, useWindowDimensions } from 'react-native';

/** Cạnh ngắn của màn hình từ mức này trở lên là tablet (mốc sw600dp của Android). */
const TABLET_MIN_SIDE = 600;

export function orientationFor(screen: { width: number; height: number }): 'portrait' | 'default' {
  return Math.min(screen.width, screen.height) >= TABLET_MIN_SIDE ? 'default' : 'portrait';
}

/**
 * Điện thoại giữ dọc, tablet xoay theo máy. Xét cả màn hình chứ không xét cửa sổ, để chia đôi màn hình trên tablet
 * không bị khóa dọc. Android 16 bỏ qua khóa hướng trên màn từ 600dp, nên bố cục vẫn phải theo bề rộng cửa sổ.
 */
export function useScreenOrientation() {
  useWindowDimensions(); // vẽ lại khi gập / mở máy
  return orientationFor(Dimensions.get('screen'));
}
