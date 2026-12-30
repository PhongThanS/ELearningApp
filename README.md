# ELearning App

App di động cho học sinh của hệ thống ELearning. Cấu trúc thư mục tham khảo [obytes/react-native-template-obytes](https://github.com/obytes/react-native-template-obytes), chỉ giữ bộ thư viện tối thiểu.

## Đã có

Đăng nhập, đổi mật khẩu (kể cả bắt buộc đổi); bốn tab: Đề thi (được giao, đề luyện, lọc và tìm), Lịch sử thi, Thông tin (điểm tháng, top 3, điểm danh, điểm theo đề), Tài khoản; chi tiết đề và các lượt đã làm; Lớp của tôi, chi tiết lớp, điểm theo chuyên đề; kết quả một lượt thi và xem lại từng câu (khi server cho phép).
Chưa có: làm bài thi, video, phòng luyện.

## Chạy thử trên điện thoại

Cần Node 24 và **bản thử (development build)** của app đã cài trên máy Android (xem mục "Bản thử"). Không dùng được Expo Go, vì thư viện hiển thị đề `react-native-enriched-markdown` có mã native. Điện thoại và máy tính chung một mạng Wi-Fi.

1. Chạy backend (trong `ELearning/backend`), mở cho mạng nội bộ:

   ```powershell
   dotnet run --project src/ELearning.Api --launch-profile http -- --urls http://0.0.0.0:5136
   ```

2. Tạo file cấu hình rồi sửa IP thành IP LAN của máy tính (xem bằng `ipconfig`):

   ```powershell
   Copy-Item .env.example .env
   ```

3. Cài gói và chạy Metro, rồi mở bản thử và quét mã QR (máy ảo Android: gõ `a` trong cửa sổ Metro):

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

## Bản thử (development build)

APK nội bộ, nạp mã JavaScript từ Metro trên máy tính: sửa mã không phải build lại, chỉ build lại khi thêm hoặc đổi thư viện native. Profile `development` không đặt `EXPO_PUBLIC_API_URL`; địa chỉ lấy từ `.env` của máy chạy Metro, được phép là HTTP trong mạng nội bộ.

```powershell
npx eas-cli@latest build --platform android --profile development
```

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
  features/     auth, classes, exams, history, info, profile, results
  components/   UI dùng chung; rich-content/ vẽ nội dung đề (Markdown, công thức, bảng, ảnh)
  lib/          api, i18n, định dạng, màu, quy tắc trạng thái đề và lượt thi
  test/         công cụ dùng trong test
  translations/ vi.json
```

## Đăng nhập

Dùng nguyên API của web, không sửa backend: access token giữ trong bộ nhớ, refresh token là cookie HttpOnly do hệ điều hành giữ. Đăng xuất cần có mạng, vì chỉ server thu hồi được cookie. Tài khoản không có vai trò `STUDENT` không vào được app.

**Cần kiểm tra trên thiết bị thật:** tắt hẳn app rồi mở lại phải vẫn còn đăng nhập (cả Android và iOS).
