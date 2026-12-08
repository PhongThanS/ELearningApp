# CLAUDE.md — ELearning App

App di động cho học sinh (Expo SDK 58, React Native, TypeScript). Backend và tài liệu nghiệp vụ nằm ở repo ELearning (`../ELearning`, đọc `docs/05-api.md`, `docs/07-bao-mat.md`).
Trả lời người dùng bằng **tiếng Việt**. Code dùng **tiếng Anh**.

@AGENTS.md

## Quy tắc không được vi phạm

1. Không tin điểm, giờ, quyền hay trạng thái do client tính; app chỉ hiển thị những gì server trả.
2. DTO khai báo tường minh trong `src/lib/api/types.ts`; điểm chỉ hiện khi `scoreVisible`.
3. Access token chỉ giữ trong bộ nhớ. Không lưu mật khẩu hay token vào bộ nhớ thiết bị.
4. Bản phát hành chỉ gọi API qua HTTPS.
5. Danh sách luôn phân trang (`pageSize` tối đa 100).

## Quy ước

- `src/app/` chỉ chứa route, mỗi file gọi lại màn hình trong `src/features/`.
- Component dùng ở từ 2 tính năng trở lên đặt ở `src/components/`.
- Một instance Axios (`src/lib/api/client.ts`); TanStack Query cho dữ liệu server; Zustand chỉ cho phiên đăng nhập.
- Chuỗi hiển thị đặt trong `src/translations/vi.json`.
- File đặt tên kebab-case; import bằng `@/…`; `strict`, không dùng `any`.
- Không thêm thư viện khi chưa thật sự cần (tham khảo cấu trúc obytes, không bê nguyên bộ thư viện).

## Kiểm tra trước khi xong việc

```bash
npm run lint
npm run typecheck
npx expo-doctor
```
