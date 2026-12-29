import { useWindowDimensions } from 'react-native';

import { spacing, wideWidth } from '@/lib/theme';

/** Bố cục theo bề rộng cửa sổ (đúng cả khi chia đôi màn hình), không theo loại máy. */
export function useLayout() {
  const { width } = useWindowDimensions();
  const wide = width >= wideWidth;
  return { wide, columns: wide ? 2 : 1, gutter: wide ? spacing.xl : spacing.lg };
}
