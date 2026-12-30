/** Giờ Việt Nam (UTC+7, không có giờ mùa hè), dạng dd/MM/yyyy HH:mm như bản web. */
export function formatDateTime(value: string): string {
  const shifted = new Date(new Date(value).getTime() + 7 * 60 * 60 * 1000);
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(shifted.getUTCDate())}/${two(shifted.getUTCMonth() + 1)}/${shifted.getUTCFullYear()} ${two(shifted.getUTCHours())}:${two(shifted.getUTCMinutes())}`;
}

/** Ngày (dd/MM/yyyy) theo giờ Việt Nam của một thời điểm. */
export const formatDate = (value: string) => formatDateTime(value).slice(0, 10);

/** Ngày không có giờ (yyyy-MM-dd) thành dd/MM/yyyy, không đổi múi giờ. */
export function formatDateOnly(value: string): string {
  const [year, month, day] = value.split('-');
  return `${day}/${month}/${year}`;
}

/** Điểm tối đa 2 chữ số thập phân, dấu phẩy. Chỉ để hiển thị, app không tính điểm. */
export function formatScore(value: number | null): string {
  return value == null ? '—' : String(Number(value.toFixed(2))).replace('.', ',');
}

/** Số giây thành mm:ss, từ một giờ trở lên thành h:mm:ss, như bản web. */
export function formatDuration(totalSeconds: number): string {
  const two = (n: number) => String(n).padStart(2, '0');
  const hours = Math.floor(totalSeconds / 3600);
  const rest = `${two(Math.floor((totalSeconds % 3600) / 60))}:${two(Math.floor(totalSeconds % 60))}`;
  return hours > 0 ? `${hours}:${rest}` : rest;
}
