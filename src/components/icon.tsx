import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { type ColorValue, Platform, useWindowDimensions, View } from 'react-native';

import { colors } from '@/lib/theme';

/** iOS dùng SF Symbols; Android và web dùng Material Symbols, thiếu tên riêng thì không hiện. */
const symbols = {
  exams: { ios: 'doc.text', android: 'description', web: 'description' },
  history: { ios: 'clock.arrow.circlepath', android: 'history', web: 'history' },
  info: { ios: 'chart.bar', android: 'bar_chart', web: 'bar_chart' },
  profile: { ios: 'person', android: 'person', web: 'person' },
  doing: { ios: 'pencil', android: 'edit', web: 'edit' },
  todo: { ios: 'circle', android: 'radio_button_unchecked', web: 'radio_button_unchecked' },
  upcoming: { ios: 'clock', android: 'schedule', web: 'schedule' },
  alert: { ios: 'exclamationmark.circle', android: 'error', web: 'error' },
  check: { ios: 'checkmark.circle', android: 'check_circle', web: 'check_circle' },
  cancel: { ios: 'xmark.circle', android: 'cancel', web: 'cancel' },
  grading: { ios: 'hourglass', android: 'hourglass_empty', web: 'hourglass_empty' },
  hidden: { ios: 'eye.slash', android: 'visibility_off', web: 'visibility_off' },
  visible: { ios: 'eye', android: 'visibility', web: 'visibility' },
  calendar: { ios: 'calendar', android: 'calendar_today', web: 'calendar_today' },
  search: { ios: 'magnifyingglass', android: 'search', web: 'search' },
  next: { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' },
  previous: { ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' },
  expand: { ios: 'chevron.down', android: 'keyboard_arrow_down', web: 'keyboard_arrow_down' },
  people: { ios: 'person.2', android: 'group', web: 'group' },
  online: { ios: 'laptopcomputer', android: 'computer', web: 'computer' },
  excused: { ios: 'envelope', android: 'mail', web: 'mail' },
  offline: { ios: 'wifi.slash', android: 'cloud_off', web: 'cloud_off' },
  close: { ios: 'xmark', android: 'close', web: 'close' },
  saved: { ios: 'checkmark.icloud', android: 'cloud_done', web: 'cloud_done' },
  saving: { ios: 'arrow.triangle.2.circlepath', android: 'sync', web: 'sync' },
  flag: { ios: 'flag', android: 'flag', web: 'flag' },
  grid: { ios: 'square.grid.3x3', android: 'grid_view', web: 'grid_view' },
  backspace: { ios: 'delete.left', android: 'backspace', web: 'backspace' },
} satisfies Record<string, SymbolViewProps['name']>;

export type IconName = keyof typeof symbols;

/**
 * Android vẽ icon bằng chữ nên chữ phóng theo cỡ chữ hệ thống còn khung giữ nguyên, icon bị cắt: chia trước cho
 * `fontScale`. iOS vẽ SF Symbols đúng kích thước.
 */
export function symbolSize(size: number, fontScale: number, os: string): number {
  return os === 'android' ? size / fontScale : size;
}

/** Icon trang trí: luôn đi kèm chữ (hoặc nhãn đọc ở nút bọc ngoài) nên ẩn với trình đọc màn hình. */
export function Icon({ name, size = 20, color = colors.muted }: { name: IconName; size?: number; color?: ColorValue }) {
  const { fontScale } = useWindowDimensions();
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <SymbolView
        name={symbols[name]}
        size={symbolSize(size, fontScale, Platform.OS)}
        style={{ width: size, height: size }}
        tintColor={color}
      />
    </View>
  );
}
