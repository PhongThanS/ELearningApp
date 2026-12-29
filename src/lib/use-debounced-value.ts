import { useEffect, useState } from 'react';

/** Giá trị chỉ đổi khi người dùng ngừng gõ, để ô tìm không gọi server theo từng ký tự. */
export function useDebouncedValue<T>(value: T, delayMs = 400): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return settled;
}
