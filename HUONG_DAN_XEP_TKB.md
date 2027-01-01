# TKB Thanh Hà: xếp (admin) và xem (công khai) trên một web

## Cấu trúc
- `/` : trang **Xem TKB** (công khai). Đọc `tkb-data.json`.
- `/xep/` : công cụ **Xếp TKB** (chỉ admin, đăng nhập bằng mật khẩu).
- `/api/login` : kiểm tra mật khẩu admin, cấp phiên 12 giờ.
- `/api/publish` : admin đẩy một tuần đã xếp vào `tkb-data.json` trên GitHub. Vercel tự triển khai lại, trang Xem TKB cập nhật sau khoảng 1 phút.

## Cài đặt một lần trên Vercel
1. Vercel > Project của `tkbthanhha` (đã kết nối repo GitHub `Tkbthanhha`).
2. Settings > Environment Variables, thêm:
   - `ADMIN_PASSWORD`: mật khẩu admin.
   - `TOKEN_SECRET`: chuỗi ngẫu nhiên dài, ví dụ chạy trong PowerShell:
     ```powershell
     [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')
     ```
   - `GITHUB_TOKEN`: GitHub > Settings > Developer settings > Fine-grained token, chỉ chọn repo `Tkbthanhha`, quyền **Contents: Read and write**.
   - `GITHUB_REPO`: `chủ-tài-khoản/Tkbthanhha`.
   - `GITHUB_BRANCH`: `main` (hoặc nhánh đang triển khai).
3. Deployments > Redeploy để các biến có hiệu lực.

Không ghi các giá trị này vào repo.

## Đưa mã mới lên
GitHub Desktop: kiểm tra các mục mới gồm `xep/`, `api/`, `HUONG_DAN_XEP_TKB.md`, rồi Commit và Push. Không commit file Excel hay file sao lưu.

## Xếp tuần 19 trở đi
1. Mở `https://<tên-miền>/xep/`, đăng nhập.
2. Tab **Dữ liệu** > **Tải mẫu Excel đã điền** > chọn `TKB_T.Ha_Nhap_HK2_T19.xlsx` (đã đổi Lịch sử học kỳ II: khối 12 = 1 tiết, khối 10 và 11 = 2 tiết).
3. Sửa phân công (tab **Phân công**), khung tiết (tab **Khung tiết**) và ràng buộc (tab **Ràng buộc**) theo thực tế.
4. Tab **Xếp TKB**: nhập tuần (ví dụ 19) và ngày Thứ 2, bấm **Xếp TKB**.
   - Nếu không xếp được, app hiện nội dung **"Cần xem lại ràng buộc và điều chỉnh"** kèm danh sách lớp/giáo viên bị lệch. Sửa rồi xếp lại.
5. Khi ổn, bấm **Đẩy lên Xem TKB**.

## Lưu ý
- Dữ liệu làm việc nằm trong trình duyệt của admin. Nên bấm **Sao lưu (.json)** sau mỗi lần sửa.
- Đẩy lên chỉ ghi đè các mục trùng tuần hoặc trùng khoảng ngày. Các tuần trước giữ nguyên.
- Mật khẩu chỉ chặn việc đẩy dữ liệu và việc dùng công cụ trên giao diện. Mã nguồn trang `/xep/` vẫn công khai; không có dữ liệu giáo viên trong mã.
- Chưa có giới hạn số lần đăng nhập sai. Nếu cần, thêm ở `api/login.js`.
- `HUONG_DAN.txt` (quy trình Netlify cũ) không còn áp dụng khi đã dùng Vercel.
