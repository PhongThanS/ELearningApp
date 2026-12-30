/** Màu và khoảng cách lấy theo theme.scss của bản web. */
export const colors = {
  primary: '#2563eb',
  /** Chữ trên `primarySoft`. */
  primaryStrong: '#1d4ed8',
  primarySoft: '#dbeafe',
  /** `danger`, `success` chỉ làm nền nút và icon; chữ dùng bản `Strong` để đủ tương phản. */
  danger: '#e11d48',
  dangerStrong: '#be123c',
  dangerSoft: '#ffe4e6',
  success: '#16a34a',
  successStrong: '#15803d',
  successSoft: '#dcfce7',
  warningStrong: '#c2410c',
  warningSoft: '#fef3c7',
  /** Chữ trên câu đánh dấu xem lại. */
  markedText: '#92400e',
  purpleStrong: '#7c3aed',
  purpleSoft: '#ede9fe',
  neutralStrong: '#475569',
  neutralSoft: '#f1f5f9',
  navy: '#0f1e3d',
  background: '#f3f7fc',
  surface: '#ffffff',
  border: '#dbe3ef',
  /** Viền ô nhập. */
  borderStrong: '#7c8aa0',
  text: '#1f2937',
  muted: '#5b6475',
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };

export const radius = 10;
/** Hộp thoại và sheet. */
export const radiusSheet = 16;
/** Nhãn và chip. */
export const radiusPill = 999;

export const typography = {
  /** Điểm. */
  display: { fontSize: 40, lineHeight: 48, fontWeight: '700' },
  heading: { fontSize: 22, lineHeight: 28, fontWeight: '700' },
  title: { fontSize: 18, lineHeight: 24, fontWeight: '600' },
  body: { fontSize: 16, lineHeight: 24 },
  label: { fontSize: 14, lineHeight: 20 },
  caption: { fontSize: 13, lineHeight: 18 },
} as const;

/** Vùng chạm tối thiểu (dp). */
export const touchSize = 48;

/** Bề rộng cửa sổ từ mức này trở lên thì xếp thẻ 2 cột. */
export const wideWidth = 600;

/** Bề rộng nội dung tối đa: danh sách, chữ đọc, form. */
export const maxWidth = { list: 1040, reading: 720, form: 480 };
