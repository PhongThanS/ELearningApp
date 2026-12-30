const raw = (process.env.EXPO_PUBLIC_API_URL ?? '').trim().replace(/\/+$/, '');

/** Bản phát hành bắt buộc HTTPS: mật khẩu và cookie phiên không được đi qua HTTP. */
const isValid = __DEV__ ? /^https?:\/\/.+/.test(raw) : /^https:\/\/.+/.test(raw);

export const env = {
  apiBaseUrl: isValid ? `${raw}/api` : null,
  /** Gốc để ghép các link ảnh tương đối (`/api/media/…`) mà server trả. */
  origin: isValid ? raw : null,
};
