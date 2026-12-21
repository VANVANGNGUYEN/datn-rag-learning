# Khởi tạo MySQL

Nếu đã tạo database trước đó, đăng nhập MySQL bằng tài khoản quản trị rồi chạy `SOURCE E:/datn/database/practice-migration.sql;` để bổ sung bảng lưu lượt luyện tập. Bước này không xóa dữ liệu hiện có.

Yêu cầu: MySQL Server 8.0 trở lên đang chạy.

## Chạy trong MySQL Command Line Client

Đăng nhập bằng `root`, sau đó chạy:

```sql
SOURCE E:/datn/database/schema.sql;
SOURCE E:/datn/database/seed.sql;
USE datn_learning;
SHOW TABLES;
```

Đường dẫn trong lệnh `SOURCE` dùng dấu `/` dù đang chạy Windows.

Kết quả mong đợi:

- Database `datn_learning` được tạo với bảng mã `utf8mb4`.
- Có các bảng theo cấu trúc trong `schema.sql`, bao gồm lịch sử hội thoại, thực hành, báo lỗi câu hỏi và lớp học.
- Khóa học `JS_BASIC` và 10 chủ đề được thêm.

## Tạo tài khoản cho ứng dụng

Với cơ sở dữ liệu đã tạo trước đó, đăng nhập MySQL bằng `root` và chạy `SOURCE E:/datn/database/course-classes-migration.sql;`, sau đó `SOURCE E:/datn/database/class-groups-migration.sql;` để bổ sung bảng lớp và nhóm học viên.

Không dùng `root` trong Node.js. Sao chép `create-app-user.sql.example` thành `create-app-user.sql`, thay mật khẩu mạnh rồi chạy file đó bằng `root`.

Tài khoản `datn_app` chỉ có quyền `SELECT`, `INSERT`, `UPDATE`, `DELETE` trên database của đồ án; không có quyền tạo/xóa database hoặc quản lý tài khoản.

## Kiểm tra nhanh

```sql
SELECT VERSION();
SELECT COUNT(*) AS table_count
FROM information_schema.tables
WHERE table_schema = 'datn_learning';

SELECT COUNT(*) AS topic_count
FROM datn_learning.topics;
```
