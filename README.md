# ART DICTIONARY — English–Vietnamese Art Vocabulary

Website từ điển Mĩ thuật Anh–Việt dành cho hoạt động học tập lớp 8–9. Bản này gồm bộ thuật ngữ nền trong tài liệu hướng dẫn và các công cụ bổ sung cho học sinh/quản trị viên.

## 1. Tính năng

### Không gian học sinh
- Tra cứu tiếng Anh hoặc tiếng Việt; có thể tìm nghĩa tiếng Việt không dấu.
- Lọc theo 4 chủ đề: Art Elements, Graphic Design, Fashion & Patterns, Art & Heritage.
- Xem chi tiết thuật ngữ, IPA (nếu có), ví dụ, nghĩa và gợi ý hình minh họa.
- Nghe phát âm bằng giọng đọc của trình duyệt.
- Lưu yêu thích, đánh dấu đã học, học bằng flashcard và làm quiz nhanh.
- Mục tiêu từ vựng mỗi ngày, bộ hẹn giờ tập trung 5/15/25 phút và sổ tay từ vựng cá nhân.
- Sổ tay và tiến độ học được lưu trên trình duyệt hiện tại.

### Không gian quản trị viên
- Chọn vai trò Quản trị viên ở màn hình mở đầu và nhập mật khẩu; nếu không đăng nhập admin, có thể quay lại hoặc tiếp tục với quyền học sinh.
- Thêm mục từ mới: English, Vietnamese meaning, category, IPA, giải thích/gợi ý hình ảnh, ví dụ và bản dịch.
- Sửa hoặc xóa những từ do admin thêm.
- Từ mới lập tức xuất hiện trong tìm kiếm, lọc, flashcard và quiz.
- Tìm/lọc kho từ do admin tạo.
- Xuất từ admin dưới dạng JSON hoặc CSV; nhập lại JSON để khôi phục/chuyển dữ liệu.

## 2. Mật khẩu demo

Mật khẩu admin mặc định của bản demo: **ART2026!**

Có thể thay đổi trong `assets/js/admin-config.js`:

```js
window.ART_ADMIN_CONFIG = {
  password: 'MAT_KHAU_MOI_CUA_BAN',
  sessionKey: 'artDictionaryRole'
};
```

**Quan trọng về bảo mật:** Đây là website tĩnh chạy trên trình duyệt. Mật khẩu trên chỉ là cổng khóa giao diện ở mức demo; bất kỳ ai có quyền truy cập mã nguồn cũng có thể đọc hoặc thay đổi kiểm tra mật khẩu. Các từ admin thêm được lưu trong `localStorage` của trình duyệt đang sử dụng, không tự động đồng bộ đến thiết bị khác hoặc chia sẻ cho mọi học sinh. Không dùng cơ chế này để bảo vệ dữ liệu nhạy cảm hoặc để phân quyền thật trên website công khai. Muốn có đăng nhập admin an toàn và dữ liệu chung cho cả lớp, cần kết nối backend/database có xác thực (ví dụ Firebase hoặc Supabase với Security Rules/RLS).

## 3. Chạy website trên máy tính

### Windows
1. Giải nén thư mục dự án.
2. Cài Python 3 nếu máy chưa có.
3. Nhấp đúp `run-local.bat`.
4. Mở `http://localhost:8000` nếu trình duyệt chưa tự mở.

### macOS / Linux
Mở Terminal tại thư mục dự án rồi chạy:

```bash
./run-local.sh
```

Hoặc:

```bash
python3 -m http.server 8000
```

Mở `http://localhost:8000`.

Không nên chỉ mở file `index.html` bằng cách nhấp đúp nếu muốn thử đầy đủ tính năng lưu dữ liệu/QR; dùng local web server sẽ ổn định hơn.

## 4. Xuất bản website

### Netlify
1. Giữ nguyên cấu trúc thư mục.
2. Đăng nhập Netlify và chọn Add new site → Deploy manually.
3. Kéo thả toàn bộ thư mục dự án đã giải nén (thư mục chứa `index.html`, `assets/`, `data/`).
4. Mở URL HTTPS Netlify cấp để kiểm tra trên điện thoại.
5. Dán URL thật vào mục Mã QR để tạo QR cho học sinh.

### GitHub Pages
1. Tạo repository và tải toàn bộ nội dung thư mục dự án lên nhánh `main`.
2. Vào Settings → Pages.
3. Chọn Deploy from a branch, chọn `main` và thư mục `/ (root)`.
4. Lưu cấu hình, chờ GitHub Pages xuất bản rồi kiểm tra URL.

Trước khi phát hành, hãy thay mật khẩu demo trong `admin-config.js`. Nhắc lại: đổi mật khẩu trong file tĩnh không biến nó thành xác thực an toàn.

## 5. Cấu trúc thư mục

```text
art-dictionary-website/
├── index.html
├── README.md
├── run-local.bat
├── run-local.sh
├── assets/
│   ├── css/styles.css
│   ├── img/art-hero.svg
│   ├── img/favicon.svg
│   └── js/
│       ├── admin-config.js
│       ├── role-admin.js
│       ├── terms.js
│       └── app.js
└── data/terms.csv
```

## 6. Chỉnh sửa nội dung

- Dữ liệu thuật ngữ nền: `assets/js/terms.js`.
- Bảng dữ liệu tiện rà soát: `data/terms.csv`.
- Giao diện và responsive: `assets/css/styles.css`.
- Chức năng từ điển, flashcard, quiz: `assets/js/app.js`.
- Cổng vai trò, quản trị từ mới, sổ tay cá nhân và bộ hẹn giờ: `assets/js/role-admin.js`.
- Mật khẩu demo: `assets/js/admin-config.js`.

Khi thêm từ trong Admin Studio, dữ liệu sẽ được lưu trên trình duyệt bằng localStorage. Nên dùng nút Xuất JSON định kỳ để sao lưu. Nút Nhập JSON có thể nhập mảng thuật ngữ đã xuất hoặc file JSON có thuộc tính `terms` chứa mảng đó.

## 7. Lưu ý nội dung và tài nguyên

- Danh sách nền được lấy từ tài liệu Word do người dùng cung cấp. Một số câu ví dụ có tính chất gợi ý/nháp nên giáo viên cần rà soát trước khi dùng chính thức.
- Phát âm bằng SpeechSynthesis phụ thuộc giọng đọc được cài trên thiết bị; khác nhau giữa trình duyệt và hệ điều hành.
- QR cần kết nối Internet để tải thư viện QR từ CDN. Hãy quét thử QR thực tế trước khi in.
- Hình ảnh/video tham khảo bên ngoài cần được kiểm tra giấy phép, tác giả và quyền nhúng trước khi đưa vào lớp học.
