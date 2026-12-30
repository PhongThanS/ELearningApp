import { useEffect, useState } from 'react';
import { Image } from 'react-native';

/**
 * Ảnh nằm trong nội dung do thư viện vẽ, thư viện không báo lỗi tải ra ngoài: tự tải thử từng link để biết có ảnh nào
 * lỗi. `reload` đổi thì kiểm lại (link ký có thể vẫn như cũ).
 */
export function useBrokenImages(urls: string[], reload: number): boolean {
  const [failed, setFailed] = useState<string | null>(null);
  const key = `${reload} ${urls.join(' ')}`;
  useEffect(() => {
    let active = true;
    for (const url of key.split(' ').slice(1).filter(Boolean)) {
      Image.getSize(
        url,
        () => {},
        () => {
          if (active) setFailed(key);
        },
      );
    }
    return () => {
      active = false;
    };
  }, [key]);
  // Kết quả của lần kiểm cũ không tính
  return failed === key;
}
