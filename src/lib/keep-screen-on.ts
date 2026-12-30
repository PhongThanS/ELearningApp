import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';

const TAG = 'attempt';
let owner = 0;

const ignore = () => undefined;

/**
 * Giữ màn hình sáng, trả về hàm thôi giữ. Không dùng `useKeepAwake`: khi Android dựng lại giao diện, màn mới mở trước khi
 * màn cũ bị gỡ. Thẻ cũ còn đó thì cửa sổ mới không được gắn cờ, và màn cũ gỡ thẻ là màn mới mất theo.
 */
export function keepScreenOn(): () => void {
  const id = ++owner;
  deactivateKeepAwake(TAG).catch(ignore);
  activateKeepAwakeAsync(TAG).catch(ignore);
  return () => {
    if (id === owner) {
      deactivateKeepAwake(TAG).catch(ignore);
    }
  };
}
