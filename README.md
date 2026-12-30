# ELearning App

App di động cho học sinh của hệ thống ELearning. Cấu trúc thư mục tham khảo [obytes/react-native-template-obytes](https://github.com/obytes/react-native-template-obytes), chỉ giữ bộ thư viện tối thiểu.

## Đã có

Đăng nhập, đổi mật khẩu (kể cả bắt buộc đổi); bốn tab: Đề thi (được giao, đề luyện, lọc và tìm), Lịch sử thi, Thông tin (điểm tháng, top 3, điểm danh, điểm theo đề), Tài khoản; chi tiết đề và các lượt đã làm; Lớp của tôi, chi tiết lớp, điểm theo chuyên đề.
Chưa có: làm bài thi, kết quả và xem lại bài, video, phòng luyện.

## Chạy thử trên điện thoại

Cần Node 24 và app **Expo Go** (bản hỗ trợ SDK 58). Điện thoại và máy tính chung một mạng Wi-Fi.

1. Chạy backend (trong `ELearning/backend`), mở cho mạng nội bộ:

   ```powershell
   dotnet run --project src/ELearning.Api --launch-profile http -- --urls http://0.0.0.0:5136
   ```

2. Tạo file cấu hình rồi sửa IP thành IP LAN của máy tính (xem bằng `ipconfig`):

   ```powershell
   Copy-Item .env.example .env
   ```

3. Cài và chạy app, rồi quét mã QR:

   ```powershell
   npm ci
   ```

   ```powershell
   npm start
   ```

Nếu điện thoại không kết nối được, kiểm tra Windows Firewall cho cổng 5136.
Bản phát hành (không phải dev) chỉ chấp nhận `EXPO_PUBLIC_API_URL` bắt đầu bằng `https://`.

## Kiểm tra

```powershell
npm run lint; npm run typecheck; npm test; npx expo-doctor
```

Test (`*.test.ts`) đặt cạnh file được kiểm, chạy bằng `jest-expo`; server giả nằm ở `src/test/fake-server.ts`.

## Đóng gói APK cho Android

Build trên EAS của Expo (cần tài khoản tại expo.dev). Cấu hình ở `eas.json`, bản `preview` gọi `https://sclass.vn`.

```powershell
npx eas-cli@latest login
```

```powershell
npx eas-cli@latest build --platform android --profile preview
```

Lần đầu EAS hỏi tạo project và khóa ký (keystore): chọn đồng ý và để EAS giữ khóa. Xong sẽ có link và mã QR tải APK.

## Cấu trúc

```text
src/
  app/          route (Expo Router), chỉ gọi lại màn hình trong features
  features/     auth, classes, exams, history, info, profile
  components/   UI dùng chung
  lib/          api, i18n, định dạng, màu
  test/         công cụ dùng trong test
  translations/ vi.json
```

## Đăng nhập

Dùng nguyên API của web, không sửa backend: access token giữ trong bộ nhớ, refresh token là cookie HttpOnly do hệ điều hành giữ. Đăng xuất cần có mạng, vì chỉ server thu hồi được cookie. Tài khoản không có vai trò `STUDENT` không vào được app.

**Cần kiểm tra trên thiết bị thật:** tắt hẳn app rồi mở lại phải vẫn còn đăng nhập (cả Android và iOS).
