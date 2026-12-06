# Đưa ART DICTIONARY lên GitHub Pages

1. Đăng nhập GitHub và tạo repository mới, ví dụ `art-dictionary`.
2. Chọn Public, tạo repository.
3. Mở repository → Add file → Upload files.
4. Giải nén gói này trên máy. Mở thư mục `art-dictionary-website` rồi tải **toàn bộ nội dung bên trong** lên repository (đảm bảo `index.html` nằm ở root, cùng cấp với `assets/` và `data/`).
5. Commit changes.
6. Vào Settings → Pages.
7. Trong Build and deployment, chọn `Deploy from a branch`; Branch chọn `main`, Folder chọn `/ (root)`; Save.
8. Đợi GitHub Actions chạy xong. Link thường có dạng `https://TEN-GITHUB.github.io/art-dictionary/`.

## Lưu ý
- Đây là website tĩnh; học sinh mở link không cần đăng nhập.
- Mật khẩu Admin demo hiện tại là `ART2026!`. Đây chỉ là khóa giao diện phía trình duyệt, không phải bảo mật thực sự; không dùng cho dữ liệu nhạy cảm.
- Từ do Admin thêm, tiến độ học và sổ tay cá nhân lưu trong localStorage của chính trình duyệt đó, không tự đồng bộ sang thiết bị/học sinh khác.
- Muốn Admin thêm từ một lần và tất cả học sinh đều thấy thì cần backend/cơ sở dữ liệu chung; yêu cầu đó nằm ngoài phạm vi xuất bản GitHub Pages thuần.
